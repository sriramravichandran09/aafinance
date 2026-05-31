// botEngine.js — pure ZyncBot intent engine, extracted from ChatTab so it can be
// replayed in tests/CI without React, Capacitor, or App.jsx. ALL externals (ledger
// helpers, callbacks, state) are injected via `ctx`; the only static import is the
// pure amortization engine. `createBot(ctx)` returns `processIntent(text)`.
import { currentStatus, periodsToLabel, periodsPerYear, liabilityExpensesForMonth, nextPaymentDate, simulateRecurringExtra, simulatePrepayment } from "../utils/debtEngine.js";

export function createBot(ctx) {
  const {
    MONTHS, MONTHS_FULL, NOW, ls, fC, fS, getMD, secSum, rrspYearRange, rrspContributed, getEffectiveLim, _getSmartReminders,
    scheduleLoanReminder, scheduleReminderAt,
    data, cats, yr, mo, cfg, user, lims, port, cadInr, liabilities, plan,
    onSetData, onSetDataFor, onSetLim, onAddCat, onDeleteCat, onSetTheme, onSetLiabilities, onSetPort,
    triggerSync, onEnableBio, onDisableBio, isGuest, bioEnabled,
    pendingSlot, setPendingSlot, lastWriteRef,
  } = ctx;

const CURRENCY_MARKET_DEFAULTS = {
  CAD: { market:"TSE", tickerEx:"SHOP", nameEx:"Shopify" },
  INR: { market:"NSE", tickerEx:"RELIANCE", nameEx:"Reliance Industries" },
  USD: { market:"NYSE", tickerEx:"AAPL", nameEx:"Apple" },
  GBP: { market:"LON", tickerEx:"HSBA", nameEx:"HSBC" },
  AUD: { market:"ASX", tickerEx:"CBA", nameEx:"CommBank" },
  SGD: { market:"SGX", tickerEx:"D05", nameEx:"DBS" },
  AED: { market:"DFM", tickerEx:"EMAAR", nameEx:"Emaar Properties" },
};


// Normalise a stored liability record into the shape the amortization engine expects.
function _liabToEngine(l) {
  const rate = parseFloat(l.annualInterestRate) || 0;
  return {
    initialPrincipal: parseFloat(l.initialPrincipal) || 0,
    amortizationYears: parseFloat(l.amortizationYears) || 0,
    paymentFrequency: l.paymentFrequency || "monthly",
    startDate: l.startDate || null,
    history: l.history?.length ? l.history : [{ effectiveFromPeriod: 0, annualInterestRate: rate / 100 }],
    extraPayments: l.extraPayments || [],
  };
}

// Current annual interest rate of a stored liability, as a percentage (e.g. 5.5).
// Prefers the latest history step (stored as a decimal); falls back to the percent field.
function rateAtPeriodPct(l) {
  if (l.history?.length) {
    const latest = [...l.history].sort((a, b) => (a.effectiveFromPeriod || 0) - (b.effectiveFromPeriod || 0)).at(-1);
    if (latest && Number.isFinite(latest.annualInterestRate)) {
      return Math.round(latest.annualInterestRate * 1000) / 10; // decimal → %
    }
  }
  return Math.round((parseFloat(l.annualInterestRate) || 0) * 10) / 10;
}

// ─── ZYNCBOT CHAT AI ─────────────────────────────────────────────────────────
const CHAT_GREETINGS = [
  "Hey! Welcome back. Want to log something or check how you're doing? 💪",
  "Hi! Ready to crunch some numbers? Tell me what to track 📊",
  "Hello! ZyncBot here. Add an entry or ask about your finances — I'm all yours 🎯",
  "Hey there! Let's keep your finances on track. What's up? 👋",
  "Good to see you! Log an expense, income, or investment — or just ask me anything 😄",
];
const CHAT_QUOTES = [
  "💡 Fun fact: 'Budget' comes from the French 'bougette' — little bag. Your little bag says hi.",
  "😄 A budget is just a mathematical confirmation of your suspicions.",
  "🎯 Finance rule #1: Don't spend money you don't have. Rule #2: See rule #1.",
  "💸 Money doesn't grow on trees — but expenses sure do!",
  "🤑 Rich people stay rich by living like they're broke. Broke people stay broke by living like they're rich.",
  "📊 The best time to invest was 20 years ago. The second best time? Right after reading this.",
  "💰 Your wallet called. It said it misses you. Please stop spending.",
  "🎪 Compound interest: the eighth wonder of the world — unless your credit card finds it first.",
  "🧾 Budgeting is telling your money where to go instead of wondering where it went.",
  "🏦 The secret to wealth? Spend less than you earn. Revolutionary, I know.",
];
function _chatFallbacks(cats, spouseEx) {
  const expCats  = cats.exp  || [];
  const earnCats = cats.earn || [];
  const invCats  = cats.inv  || [];
  const eName = (c) => c ? c.n.toLowerCase().split(/\s+/).filter(w => w.length > 1).slice(-1)[0] || c.k.split("_")[0] : null;
  const exp1 = eName(expCats[0]) || "rent";
  const sal1 = eName(earnCats[0]) || "salary";
  const inv1 = eName(invCats[0]) || "invest";
  const spPfx = spouseEx ? spouseEx + " " : "";
  return [
    `I didn't quite catch that 🤔 Try: "add ${sal1} 2500", "${exp1} 1500", or "how am I doing?"`,
    `Not sure what you mean! Try: "add ${exp1} 1500", "show expenses", or "${spPfx}${sal1} 4500" 😄`,
    `I'm great with numbers but not mind-reading! Try "how am I doing?" or "add ${inv1} 500" 📊`,
  ];
}

function _pickRandom(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

function _timeOfDay() {
  const h = new Date().getHours();
  if (h < 5 || h >= 22) return "night";
  if (h < 12) return "morning";
  if (h < 17) return "afternoon";
  return "evening";
}

function _generateEntryReply({ verb, catName, amount, existing, newVal, newTot, secLabel, moLabel, tMo, mo, tYr, yr, earn, lim, contrib }) {
  const big = amount >= 500;
  const veryBig = amount >= 2000;
  const tod = _timeOfDay();
  const expSection = secLabel === "Expenses";
  const budgetPct = earn > 0 && expSection ? Math.round((newTot / earn) * 100) : 0;
  const budgetOver = earn > 0 && expSection && newTot > earn;
  const budgetWarn = earn > 0 && expSection && !budgetOver && budgetPct >= 80;
  const notCurMo = tMo !== mo || tYr !== yr;

  let opening;
  if (verb === "delete") {
    opening = _pickRandom(["🗑 Cleared!", "🗑 Removed!", "🗑 Zeroed out!", "🗑 Done — wiped!"]);
  } else if (verb === "subtract") {
    opening = _pickRandom(["✂️ Trimmed down!", "✅ Reduced!", "📉 Adjusted down!", "✅ Subtracted!"]);
  } else if (veryBig) {
    opening = _pickRandom(["💸 Whoa, big one!", "😮 That's a hefty amount!", "💰 Large entry — logged!"]);
  } else if (big) {
    opening = _pickRandom(["✅ Noted — sizeable one!", "📝 Got it — significant amount.", "✅ Logged — that's a big one."]);
  } else if (tod === "morning") {
    opening = _pickRandom(["☀️ Morning entry saved!", "✅ Great start — logged!", "✅ Saved!"]);
  } else if (tod === "evening") {
    opening = _pickRandom(["🌙 Evening update saved!", "✅ Logged for the night!", "✅ Got it!"]);
  } else {
    opening = _pickRandom(["✅ Done!", "✅ Saved!", "✅ Logged!", "✅ Got it!"]);
  }

  let msg = `${opening} **${catName}**`;
  if (verb === "delete") {
    msg += existing > 0 ? ` cleared (was **${fC(existing)}**)` : " cleared";
    if (notCurMo) msg += ` for **${moLabel}**`;
  } else if (verb === "subtract") {
    msg += ` − ${fC(amount)} → **${fC(newVal)}**`;
    if (notCurMo) msg += ` for **${moLabel}**`;
    msg += `\n\n${moLabel} ${secLabel}: **${fC(newTot)}**`;
  } else if (verb === "replace") {
    msg += ` → **${fC(newVal)}**`;
    if (existing > 0) msg += `\n*${fC(existing)} → ${fC(newVal)}*`;
    if (notCurMo) msg += ` for **${moLabel}**`;
    msg += `\n\n${moLabel} ${secLabel}: **${fC(newTot)}**`;
  } else {
    msg += existing > 0 ? ` **+${fC(amount)}** → **${fC(newVal)}**` : ` → **${fC(newVal)}**`;
    if (notCurMo) msg += ` for **${moLabel}**`;
    msg += `\n\n${moLabel} ${secLabel}: **${fC(newTot)}**`;
  }

  if (budgetOver) {
    msg += `\n\n🚨 **Budget alert!** Expenses at **${budgetPct}%** of income for ${moLabel} — over the edge!`;
  } else if (budgetWarn) {
    msg += `\n\n⚠️ Expenses at **${budgetPct}%** of income — getting close to the limit.`;
  }

  if (lim != null && verb !== "delete" && verb !== "subtract") {
    const totalAfter = (contrib || 0) + newVal;
    const remaining = lim - totalAfter;
    if (remaining < 0) msg += `\n⚠️ **Over annual limit by ${fC(Math.abs(remaining))}!** Cap: ${fC(lim)}`;
    else msg += `\nAnnual limit: ${fC(lim)} — **${fC(remaining)} remaining**`;
  }

  return msg;
}

function _shuffleSeeded(arr, seed) {
  const a = [...arr]; let s = seed;
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    const j = Math.abs(s) % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function _levenshtein(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  const dp = Array.from({ length: m + 1 }, (_, i) => Array.from({ length: n + 1 }, (__, j) => j === 0 ? i : 0));
  for (let j = 1; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      dp[i][j] = a[i-1] === b[j-1] ? dp[i-1][j-1] : 1 + Math.min(dp[i-1][j], dp[i][j-1], dp[i-1][j-1]);
  return dp[m][n];
}

// Intent keyword normalizer — corrects typos in known intent/finance words before regex matching
const _INTENT_KEYWORDS = [
  "balance","expenses","expense","income","savings","saving","investments","investment",
  "portfolio","salary","spending","summary","overview","budget","remaining","total",
  "show","check","rent","invest","contribute","deposit","withdraw","profit","return",
  "annual","monthly","yearly","year","trend","history","limit","room","available","cash",
  "tfsa","rrsp","fhsa","ppf","lic","mortgage","insurance","interest","previous","current",
  "top","biggest","daily","weekly","combined","family","percent","percentage","compare",
  "breakdown","health","performance","rate","burn","household","joint","highest","largest",
];
// Common English words that should never be fuzzy-expanded into finance keywords.
// Without this list, "with" → "withdraw", "from" → no match, "this" → no match, etc.,
// causing real bugs like "max out my rrsp with 16500" being parsed as a subtract.
const _STOP_WORDS = new Set([
  "with","without","from","into","onto","over","under","about","that","this","these","those",
  "what","when","where","which","while","whether","whose","whom","were","will","would","could",
  "should","shall","might","than","then","also","just","like","much","many","more","most",
  "some","such","said","says","need","want","wants","does","done","didn","make","made","take",
  "give","gave","get","got","goes","come","came","know","knew","think","really","very","quite",
  "have","having","being","been","were","they","them","their","there","please","thanks","thank",
  "around","across","behind","before","after","because","since","yes","sure","okay","cool","wait",
]);

function _normalizeIntent(lower) {
  return lower.split(/\s+/).map(w => {
    if (w.length < 4) return w;
    if (_STOP_WORDS.has(w)) return w;
    let best = w, bestScore = 0.84;
    for (const kw of _INTENT_KEYWORDS) {
      const s = _fuzzyScore(w, kw);
      if (s > bestScore) { bestScore = s; best = kw; }
    }
    return best;
  }).join(" ");
}

function _fuzzyScore(hw, cw) {
  if (hw === cw) return 1;
  // Plural/singular alignment: "grocery" ↔ "groceries", "bills" ↔ "bill", "loans" ↔ "loan".
  const stem = (w) => w.replace(/ies$/, "y").replace(/es$/, "").replace(/s$/, "");
  if (stem(hw) === stem(cw)) return 0.95;
  // Anagram check: same letters, different order ("tsfa" ↔ "tfsa", "rrsp" transpositions).
  if (hw.length === cw.length && hw.length >= 3 && hw.split("").sort().join("") === cw.split("").sort().join("")) return 0.88;
  if (cw.startsWith(hw) || hw.startsWith(cw)) return 0.85;
  if (cw.includes(hw) || hw.includes(cw)) return 0.75;
  const maxLen = Math.max(hw.length, cw.length);
  if (maxLen < 3) return 0;
  const d = _levenshtein(hw, cw);
  return Math.max(0, 1 - d / maxLen);
}

function _scoredCategories(hint, cats) {
  if (!hint || hint.length < 2) return [];
  const hintWords = hint.toLowerCase().split(/\s+/).filter(w => w.length > 1);
  if (!hintWords.length) return [];
  const results = [];
  ["earn","exp","inv"].forEach(sec => {
    (cats[sec] || []).forEach(cat => {
      const catWords    = cat.n.toLowerCase().split(/[\s\-_\/]+/);
      const catKeyWords = cat.k.toLowerCase().replace(/_/g," ").split(" ");
      let score = 0;
      hintWords.forEach(hw => {
        const nameFuzz = Math.max(...catWords.map(cw => _fuzzyScore(hw, cw)));
        if (nameFuzz >= 0.99)      score += 6;
        else if (nameFuzz >= 0.85) score += 4;
        else if (nameFuzz >= 0.75) score += 2.5;
        const keyFuzz = Math.max(...catKeyWords.map(kw => _fuzzyScore(hw, kw)));
        if (keyFuzz >= 0.85) score += 1.5;
        else if (keyFuzz >= 0.75) score += 0.8;
      });
      if (score >= 2) results.push({ ...cat, sec, _score: score });
    });
  });
  return results.sort((a, b) => b._score - a._score);
}

function _findCategoryForChat(hint, cats) {
  const results = _scoredCategories(hint, cats);
  return results.length ? results[0] : null;
}

// Detects a month range like "march to may", "jan and feb", "feb through april" — returns
// { fromMo, toMo, yr } or null if no range found. Used for range-aware queries.
function _extractMonthRange(lower, curYr) {
  const mNames = ["january","february","march","april","may","june","july","august","september","october","november","december"];
  const mShort = ["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];
  const re = /\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)\b\s*(?:to|thro?u?gh|thru|til|till|until|untill|and|&|ro|tho|too|t0|tot|-|–|—)\s*\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)\b/i;
  const m = lower.match(re);
  if (!m) return null;
  const toIdx = (s) => { const i = mNames.indexOf(s.toLowerCase()); return i >= 0 ? i : mShort.indexOf(s.toLowerCase()); };
  const fromMo = toIdx(m[1]);
  const toMo   = toIdx(m[2]);
  if (fromMo < 0 || toMo < 0) return null;
  const yrM = lower.match(/\b(20\d\d)\b/);
  return { fromMo, toMo, yr: yrM ? parseInt(yrM[1]) : curYr };
}

function _extractMonthYear(lower, curYr, curMo) {
  const mNames = ["january","february","march","april","may","june","july","august","september","october","november","december"];
  const mShort = ["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];
  if (/\bthis\s+month\b/.test(lower)) return { mo: curMo, yr: curYr };
  if (/\b(last year|previous year|prior year)\b/.test(lower)) return { mo: 11, yr: curYr - 1 };
  if (/\b(this year|current year)\b/.test(lower)) return { mo: curMo, yr: curYr };
  if (/\b(last|previous|prior)\s+month\b/.test(lower)) {
    return curMo === 0 ? { mo: 11, yr: curYr - 1 } : { mo: curMo - 1, yr: curYr };
  }
  // 4-digit year like 2026
  const yrMatch = lower.match(/\b(20\d\d)\b/);
  if (yrMatch) {
    const parsedYr = parseInt(yrMatch[1]);
    for (let i = 0; i < 12; i++) {
      if (lower.includes(mNames[i]) || new RegExp("\\b" + mShort[i] + "\\b").test(lower))
        return { mo: i, yr: parsedYr };
    }
    return { mo: curMo, yr: parsedYr };
  }
  for (let i = 0; i < 12; i++) {
    if (lower.includes(mNames[i]) || new RegExp("\\b" + mShort[i] + "\\b").test(lower))
      return { mo: i, yr: curYr };
  }
  return { mo: curMo, yr: curYr };
}

// Parse amount strings with k/l/m/cr suffixes and lakh/lac/crore/million words
function _parseAmt(s) {
  const m = s.match(/\b(\d[\d,]*(?:\.\d+)?)\s*(k|l|m|cr|lakh|lac|crore|thousand|million)?\b/i);
  if (!m) return null;
  const base = parseFloat(m[1].replace(/,/g, ""));
  const suf = (m[2] || "").toLowerCase();
  if (suf === "k" || suf === "thousand") return base * 1000;
  if (suf === "l" || suf === "lakh" || suf === "lac") return base * 100000;
  if (suf === "m" || suf === "million") return base * 1000000;
  if (suf === "cr" || suf === "crore") return base * 10000000;
  return base;
}

function _parseEntryIntent(lower) {
  const SUBTRACT_RE = /\b(reduce|minus|subtract|deduct|decrease|less|take off|cut|lower|remove|withdraw|take)\b/;
  const DELETE_ONLY_RE = /\b(clear|undo|reset|delete|zero|wipe|scrap|erase|blank)\b/;
  const hasSubtractVerb = SUBTRACT_RE.test(lower);
  const hasAmount = /\d/.test(lower);

  // Pure delete (no amount, uses clear/undo/reset/delete/zero or remove-without-amount)
  const isDelete = (DELETE_ONLY_RE.test(lower) || (hasSubtractVerb && !hasAmount)) &&
    !/\b(add|log|record|set|update|put)\b/.test(lower);

  const hasAction = /\b(add|set|record|log|enter|update|change|put|save|track|spent|pay|paid|invest|deposited|received|got|transferred|contributed|bought|charged|deducted|maxed|deposit|replace|correct|fix|edit|sent|send|wired|slapped|dropped|dumped|came\s+out|drained|moved|allocated|stashed|saved|adjust)\b/.test(lower);
  const hasAssign = /\b(is|was|=)\b/.test(lower);
  const hasPlus   = /\+\s*\d/.test(lower);

  if (isDelete) {
    const hint = lower
      .replace(/\b(clear|undo|reset|delete|remove|zero|reduce|subtract|deduct|decrease|withdraw|take|cut|lower|out|made|a|mistake|wrong|amount|that|the|entry|for|my|our)\b/g," ")
      .replace(/\s+/g," ").trim();
    return { amount: 0, categoryHint: hint, isDelete: true };
  }

  // Subtract intent: "reduce 1000 from rent", "minus 500 from credit card", "remove 1000 from X"
  const isSubtract = hasSubtractVerb && hasAmount;

  if (!isSubtract && !hasAction && !hasAssign && !hasPlus) return null;
  if (!hasAmount) return null;
  const amountMatch = lower.match(/\b(\d[\d,]*(?:\.\d+)?)\s*(k|l|m|cr|lakh|lac|crore|thousand|million)?\b/i);
  if (!amountMatch) return null;
  const _base = parseFloat(amountMatch[1].replace(/,/g,""));
  const _suf  = (amountMatch[2]||"").toLowerCase();
  const amount = _suf==="k"||_suf==="thousand" ? _base*1000 :
                 _suf==="l"||_suf==="lakh"||_suf==="lac" ? _base*100000 :
                 _suf==="m"||_suf==="million" ? _base*1000000 :
                 _suf==="cr"||_suf==="crore" ? _base*10000000 : _base;
  // Allow 0 as a valid amount — "log 0 for other income" zeroes an entry; previously rejected.
  if (amount == null || amount < 0 || amount > 1_000_000_000) return null;

  const STOP = /\b(change|add|set|record|log|enter|update|put|save|track|spent|pay|paid|invest|deposited|received|got|transferred|contributed|bought|charged|deducted|maxed|deposit|replace|correct|fix|edit|override|reduce|minus|subtract|deduct|decrease|less|remove|withdraw|take|cut|lower|lakh|lac|crore|thousand|million|from|off|by|for|this|current|last|month|january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec|is|was|to|into|in|as|a|an|the|and|&|our|my|we|=)\b/g;
  const hint = lower
    .replace(STOP," ")
    .replace(/\b\d[\d,]*(?:\.\d+)?\s*(?:k|l|m|cr|lakh|lac|crore|thousand|million)?\b/gi," ")
    .replace(/[$₹€£]/g,"")
    .replace(/\s+/g," ").trim();

  if (isSubtract) return { amount, categoryHint: hint, isDelete: false, isReplace: false, isSubtract: true };

  // Determine if this is a replace (set) or add (accumulate) intent
  const isReplace =
    /\b(change|update|set|replace|correct|fix|edit|override)\b/.test(lower) || hasAssign
      ? true
      : /\b(add|log|record|got|received|deposited|bought|charged|contributed|maxed|deposit)\b/.test(lower)
        ? false
        : null; // ambiguous — caller will decide
  return { amount, categoryHint: hint, isDelete: false, isReplace };
}

function _ageAdvice(cfg, earn) {
  if (!cfg?.dob) return "";
  const age = Math.floor((Date.now() - new Date(cfg.dob).getTime()) / (365.25 * 24 * 3600 * 1000));
  if (!isFinite(age) || age < 18 || age > 90) return "";
  const milestones = [[30,1],[40,3],[50,6],[60,8],[65,10]];
  const next = milestones.find(([a]) => a > age);
  const monthlySalary = earn;
  const annualSalary = monthlySalary * 12;
  if (!next || annualSalary <= 0) return `\n\n👤 Age **${age}** — keep saving consistently toward retirement.`;
  const [targetAge, mult] = next;
  const target = annualSalary * mult;
  return `\n\n👤 Age **${age}** — by ${targetAge}, aim to have **${fS(target)}** (${mult}× annual salary of ${fS(annualSalary)}) saved toward retirement.`;
}

function _chatSummary(data, cats, yr, mo, cfg) {
  const earn = secSum(data, yr, mo, "earn");
  const exp  = secSum(data, yr, mo, "exp");
  const inv  = secSum(data, yr, mo, "inv");
  const cash = earn - exp - inv;
  const savRate = earn > 0 ? Math.round(((earn - exp) / earn) * 100) : 0;
  const invRate = earn > 0 ? Math.round((inv / earn) * 100) : 0;
  const prevMo = mo === 0 ? 11 : mo - 1;
  const prevYr = mo === 0 ? yr - 1 : yr;
  const pEarn  = secSum(data, prevYr, prevMo, "earn");
  const pExp   = secSum(data, prevYr, prevMo, "exp");
  const pInv   = secSum(data, prevYr, prevMo, "inv");
  const trend = (cur, prev) => {
    if (!prev) return "";
    const p = Math.round(((cur - prev) / prev) * 100);
    return p > 0 ? ` ↑${p}%` : p < 0 ? ` ↓${Math.abs(p)}%` : "";
  };
  const md = getMD(data, yr, mo);
  let topExpName = null, topExpVal = 0;
  (cats.exp || []).forEach(c => {
    const v = parseFloat(md.exp?.[c.k] || 0);
    if (v > topExpVal) { topExpVal = v; topExpName = c.n; }
  });
  let msg = `📊 **${MONTHS_FULL[mo]} ${yr} Snapshot**\n\n`;
  msg += `💰 Income:    ${fS(earn)}${trend(earn, pEarn)}\n`;
  msg += `🛒 Expenses:  ${fS(exp)}${trend(exp, pExp)}\n`;
  msg += `📈 Invested:  ${fS(inv)}${trend(inv, pInv)}\n`;
  msg += `💵 Cash left: ${fS(cash)}\n`;
  if (earn > 0) {
    msg += `\n🎯 Savings rate: **${savRate}%**`;
    if (savRate >= 30)     msg += " — excellent! 🏆";
    else if (savRate >= 20) msg += " — solid work! 💪";
    else if (savRate >= 10) msg += " — room to grow 📈";
    else                    msg += " — let's work on this 🤝";
    msg += `\n📦 Investment rate: **${invRate}%**`;
  }
  if (topExpName && topExpVal > 0) msg += `\n\n🔍 Top expense: **${topExpName}** (${fS(topExpVal)})`;
  msg += _ageAdvice(cfg, earn);
  return msg;
}

function _chatTrend(data, cats, yr, mo) {
  const months = [];
  for (let i = 5; i >= 0; i--) {
    let m = mo - i, y = yr;
    if (m < 0) { m += 12; y -= 1; }
    months.push({ m, y, label: MONTHS[m] + " '" + String(y).slice(-2) });
  }
  let hasData = false;
  let msg = `📈 **6-Month Trend**\n\n`;
  months.forEach(({ m, y, label }) => {
    const e = secSum(data, y, m, "earn");
    const x = secSum(data, y, m, "exp");
    const v = secSum(data, y, m, "inv");
    if (e > 0 || x > 0 || v > 0) {
      hasData = true;
      msg += `**${label}** — in: ${fS(e)}, out: ${fS(x)}, inv: ${fS(v)}\n`;
    } else {
      msg += `**${label}** — no data\n`;
    }
  });
  if (!hasData) return "No data yet to show trends. Start adding entries and I'll give you insights! 🚀";
  const curExp  = secSum(data, yr, mo, "exp");
  const curEarn = secSum(data, yr, mo, "earn");
  const prevMo  = mo === 0 ? 11 : mo - 1;
  const prevYr  = mo === 0 ? yr - 1 : yr;
  const prevExp = secSum(data, prevYr, prevMo, "exp");
  msg += "\n";
  if (prevExp > 0 && curExp > prevExp * 1.1)      msg += "⚠️ Spending is up vs last month — watch those outflows!";
  else if (prevExp > 0 && curExp < prevExp * 0.9) msg += "✅ Great! Spending is down from last month.";
  if (curEarn > 0 && curExp > 0) {
    msg += `\n📊 This month expense ratio: **${Math.round((curExp / curEarn) * 100)}%** of income`;
  }
  return msg;
}

function _chatSection(sec, data, cats, yr, mo, isYear = false) {
  const labels = { earn: "Income", exp: "Expenses", inv: "Investments" };
  const emojis = { earn: "💰", exp: "🛒", inv: "📈" };
  if (isYear) {
    // Aggregate all months Jan–current
    const catTotals = {};
    let total = 0;
    for (let m = 0; m <= mo; m++) {
      const s = secSum(data, yr, m, sec);
      total += s;
      const md = getMD(data, yr, m);
      (cats[sec] || []).forEach(c => {
        catTotals[c.k] = (catTotals[c.k] || 0) + (parseFloat(md?.[sec]?.[c.k] || 0));
      });
    }
    const items = (cats[sec] || [])
      .map(c => ({ name: c.n, val: catTotals[c.k] || 0 }))
      .filter(c => c.val > 0)
      .sort((a, b) => b.val - a.val);
    let msg = `${emojis[sec]} **${labels[sec]} — Jan–${MONTHS[mo]} ${yr} (YTD)**\n\nTotal: **${fS(total)}**\n\n`;
    if (!items.length) {
      msg += `No entries yet for ${yr}.`;
    } else {
      items.forEach(({ name, val }) => {
        const pct = total > 0 ? Math.round((val / total) * 100) : 0;
        msg += `• ${name}: **${fS(val)}** (${pct}%)\n`;
      });
    }
    return msg;
  }
  const total = secSum(data, yr, mo, sec);
  const md = getMD(data, yr, mo);
  const items = (cats[sec] || [])
    .map(c => ({ name: c.n, val: parseFloat(md?.[sec]?.[c.k] || 0) }))
    .filter(c => c.val > 0)
    .sort((a, b) => b.val - a.val);
  let msg = `${emojis[sec]} **${labels[sec]} — ${MONTHS_FULL[mo]} ${yr}**\n\nTotal: **${fS(total)}**\n\n`;
  if (!items.length) {
    msg += `No entries yet. Try: "add [category] [amount]"`;
  } else {
    items.forEach(({ name, val }) => {
      const pct = total > 0 ? Math.round((val / total) * 100) : 0;
      msg += `• ${name}: **${fS(val)}** (${pct}%)\n`;
    });
  }
  return msg;
}

function _topCats(sec, data, cats, yr, mo, n = 5, isYear = false) {
  const items = (cats[sec] || []).map(c => {
    let val = 0;
    if (isYear) {
      for (let m = 0; m <= mo; m++) val += parseFloat(getMD(data, yr, m)?.[sec]?.[c.k] || 0);
    } else {
      val = parseFloat(getMD(data, yr, mo)?.[sec]?.[c.k] || 0);
    }
    return { name: c.n, val };
  }).filter(c => c.val > 0).sort((a, b) => b.val - a.val);
  return items.slice(0, n);
}

function _chatCategoryTrend(cat, data, yr, mo) {
  const months = [];
  for (let i = 5; i >= 0; i--) {
    let m = mo - i, y = yr;
    if (m < 0) { m += 12; y -= 1; }
    months.push({ m, y, label: MONTHS[m] + " '" + String(y).slice(-2) });
  }
  const values = months.map(({ m, y }) => parseFloat(getMD(data, y, m)?.[cat.sec]?.[cat.k] || 0));
  if (!values.some(v => v > 0))
    return `No data for **${cat.n}** in the past 6 months. Start logging to see trends! 📊`;
  const maxVal = Math.max(...values);
  let msg = `📈 **${cat.n} — 6-Month History**\n\n`;
  months.forEach(({ label }, i) => {
    const v = values[i];
    const bars = maxVal > 0 && v > 0 ? "▇".repeat(Math.max(1, Math.round((v / maxVal) * 6))) : "";
    msg += `**${label}**: ${v > 0 ? fC(v) : "—"}  ${bars}\n`;
  });
  const nonZero = values.filter(v => v > 0);
  if (nonZero.length >= 2) {
    const latest = values[5], prev = values[4];
    if (latest > 0 && prev > 0) {
      const pct = Math.round(((latest - prev) / prev) * 100);
      if (pct > 10)       msg += `\n⚠️ Up **${pct}%** from last month.`;
      else if (pct < -10) msg += `\n✅ Down **${Math.abs(pct)}%** from last month.`;
      else                msg += `\n✅ Stable month-over-month.`;
    }
    const avg = Math.round(nonZero.reduce((s, v) => s + v, 0) / nonZero.length);
    msg += `\n📊 6-month avg: **${fC(avg)}/month**`;
  }
  return msg;
}

function _chatBudgetHealth(data, cats, yr, mo, lims) {
  const moLabel = MONTHS_FULL[mo] + " " + yr;
  const earn = secSum(data, yr, mo, "earn");
  const exp  = secSum(data, yr, mo, "exp");
  const expPct = earn > 0 ? Math.round((exp / earn) * 100) : 0;
  const over = [], near = [], ok = [];
  ["earn","exp","inv"].forEach(sec => {
    (cats[sec] || []).forEach(c => {
      const lim = getEffectiveLim(c, yr, mo, lims);
      if (lim == null) return;
      const val = parseFloat(getMD(data, yr, mo)?.[sec]?.[c.k] || 0);
      const pct = lim > 0 ? Math.round((val / lim) * 100) : 0;
      if (pct >= 100)     over.push({ name: c.n, val, lim, pct });
      else if (pct >= 80) near.push({ name: c.n, val, lim, pct });
      else if (val > 0)   ok.push({ name: c.n, val, lim, pct });
    });
  });
  let msg = `🏦 **Budget Health — ${moLabel}**\n\n`;
  if (earn > 0) {
    const status = expPct >= 100 ? "🚨 Over budget" : expPct >= 80 ? "⚠️ Getting close" : expPct >= 50 ? "📊 Moderate" : "✅ Healthy";
    msg += `Overall: **${expPct}%** of income in expenses — ${status}\n`;
  }
  if (!over.length && !near.length && !ok.length) {
    msg += `\nNo category limits set yet. Add limits in **Settings → Categories** to track budget health.`;
    return msg.trim();
  }
  if (over.length) {
    msg += `\n🚨 **Over limit:**\n`;
    over.forEach(c => { msg += `• ${c.name}: ${fC(c.val)} / ${fC(c.lim)} (${c.pct}%)\n`; });
  }
  if (near.length) {
    msg += `\n⚠️ **Near limit (≥80%):**\n`;
    near.forEach(c => { msg += `• ${c.name}: ${fC(c.val)} / ${fC(c.lim)} (${c.pct}%) — **${fC(c.lim - c.val)} left**\n`; });
  }
  if (ok.length) {
    msg += `\n✅ **On track:**\n`;
    ok.forEach(c => { msg += `• ${c.name}: ${fC(c.val)} / ${fC(c.lim)} (${c.pct}%)\n`; });
  }
  return msg.trim();
}

  // ── derived per-user helpers (recomputed from ctx) ──
  const displayName  = cfg?.displayName  || (user || "").split("@")[0] || "friend";
  const spouseName   = cfg?.spouseName   || "";
  // Build personalized examples from actual categories
  const myEx     = displayName.toLowerCase().split(" ")[0];
  const spouseEx = spouseName ? spouseName.toLowerCase().split(" ")[0] : null;

  // Ownership helpers — prefer the explicit `o` field on each category;
  // fall back to legacy name-prefix matching for users who saved data before
  // the `o` field existed.
  const _isSpouseCat = (c) => c?.o === "spouse"
    || (c && c.o === undefined && spouseEx && c.k.toLowerCase().startsWith(spouseEx));
  const _isSelfCat   = (c) => c?.o === "self"
    || (c && c.o === undefined && myEx && c.k.toLowerCase().startsWith(myEx));

  // Resolve whose account a query refers to: "spouse"/"self"/null (unspecified).
  // Maps BOTH the literal first name AND generic relation words to an owner, so
  // "spouse tfsa", "wife rrsp", "my tfsa" each isolate one person. Used by the
  // account-balance, limit/room, and set-limit handlers.
  const _ownerIntent = (lower) => {
    const words = lower.split(/\s+/).filter(Boolean);
    // Match a query word to a first-name: exact, fuzzy (typo), OR a nickname prefix
    // ("sri" → "sriram", "saru" → "saru"). Prefix needs ≥3 chars to avoid noise.
    const matchesName = (nm) => {
      if (!nm) return false;
      return words.some(w =>
        w.length >= 2 && (
          w === nm ||
          _fuzzyScore(w, nm) >= 0.8 ||
          (w.length >= 3 && nm.startsWith(w)) ||
          (nm.length >= 3 && w.startsWith(nm))
        ));
    };
    // Also align against the actual owner prefixes on the user's category keys, in
    // case the display name differs from how categories were keyed.
    const spousePrefixes = [...new Set((cats.inv||[]).concat(cats.earn||[],cats.exp||[]).filter(_isSpouseCat).map(c=>c.k.split("_")[0]).filter(p=>p.length>=2))];
    const selfPrefixes   = [...new Set((cats.inv||[]).concat(cats.earn||[],cats.exp||[]).filter(_isSelfCat).map(c=>c.k.split("_")[0]).filter(p=>p.length>=2))];
    const matchesPrefix = (prefs) => prefs.some(p => words.some(w => w.length>=3 && (w===p || p.startsWith(w) || w.startsWith(p) || _fuzzyScore(w,p)>=0.8)));

    if (matchesName(spouseEx) || matchesPrefix(spousePrefixes)) return "spouse";
    if (matchesName(myEx)     || matchesPrefix(selfPrefixes))   return "self";
    if (/\b(spouse|wife|husband|partner|hers|her|his)\b/.test(lower)) return "spouse";
    if (/\b(my|mine|myself|my own)\b/.test(lower)) return "self";
    return null;
  };
  // Filter a list of account categories to the intended owner (no-op when null).
  const _filterByOwner = (list, owner) =>
    owner === "spouse" ? list.filter(_isSpouseCat)
    : owner === "self" ? list.filter(c => _isSelfCat(c) || !_isSpouseCat(c))
    : list;
  const _ownerLabel = (owner) => owner === "spouse" ? (spouseName || "Spouse") : owner === "self" ? displayName : null;

  const _eName = (c) => c ? c.n.toLowerCase().split(/\s+/).filter(w => w.length > 1).slice(-1)[0] || c.k.split("_")[0] : null;
  const earnCats = cats.earn || [], expCats = cats.exp || [], invCats = cats.inv || [];
  const salCat  = earnCats.find(c => /salary|income|pay|wage/i.test(c.n)) || earnCats[0];
  const expCat  = expCats.find(c => /rent|mortgage|grocery|food|utilit/i.test(c.n)) || expCats[0];
  const expCat2 = expCats.find(c => c !== expCat) || expCat;
  const invCat  = invCats[0];
  const salName = _eName(salCat) || "salary";
  const expName = _eName(expCat) || "rent";
  const invName = _eName(invCat) || "invest";
  const salEx = `${salName} 4500`;
  const invEx = `${invName} 1000`;
  // Dynamic account chips from actual investment categories (TFSA, PPF, RRSP, etc.)
  const acctChips = invCats
    .filter(c => /tfsa|rrsp|fhsa|ppf|lic|401k|isa|pension|nps|epf|ulip/i.test(c.n))
    .slice(0, 3)
    .map(c => `${c.n} balance`);

  function _commitWrite(yr2, mo2, sec, k, newVal, label) {
    const prev = String(getMD(data, yr2, mo2)?.[sec]?.[k] ?? "");
    lastWriteRef.current = { yr: yr2, mo: mo2, sec, k, prev, label };
    onSetDataFor(yr2, mo2, sec, k, newVal);
  }

  function processIntent(text) {
    const lower = _normalizeIntent(text.toLowerCase().trim());
    const nowYr = NOW.getFullYear();
    const nowMo = NOW.getMonth();
    const { mo: tMo, yr: tYr } = _extractMonthYear(lower, nowYr, nowMo);
    const moLabel = MONTHS_FULL[tMo] + " " + tYr;
    const earn = secSum(data, tYr, tMo, "earn");
    const isYearQuery = /\b(year|years|yearly|annual|ytd|this year|last year|previous year|prior year|current year|20\d\d)\b/.test(lower);
    const _hasPersonPrefix = (myEx && new RegExp(`\\b${myEx}\\b`).test(lower)) ||
                             (spouseEx && new RegExp(`\\b${spouseEx}\\b`).test(lower));

    // ── Undo last write — short, single-word command, runs before pending-slot logic
    if (!pendingSlot && /^(undo|undo last|undo that|revert|revert last)\s*\.?$/i.test(text.trim())) {
      const u = lastWriteRef.current;
      if (!u) return { text: `Nothing recent to undo.` };
      lastWriteRef.current = null;
      const lab = u.label || "that entry";
      const monLabel = MONTHS_FULL[u.mo] + " " + u.yr;
      const prevDisplay = u.prev === "" || u.prev === "0" ? "(empty)" : fC(parseFloat(u.prev) || 0);
      return {
        text: `↩️ Reverted **${lab}** for ${monLabel} back to ${prevDisplay}.`,
        action: () => onSetDataFor(u.yr, u.mo, u.sec, u.k, u.prev),
      };
    }

    // ── Pending slot resolution
    if (pendingSlot) {
      // ── Exit / cancel any pending conversation
      if (/^(no|exit|cancel|stop|quit|back|leave|nevermind|nope|abort|bye|done|end)$/i.test(text.trim())) {
        setPendingSlot(null);
        return { text: `Okay, cancelled! What else can I help you with?` };
      }

      // ── Portfolio: ticker step
      if (pendingSlot.type === "port_ticker") {
        const ticker = text.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
        if (!ticker || ticker.length < 1) return { text: `That doesn't look like a ticker. Try something like **AAPL**, **KILO**, or **RELIANCE**.` };
        setPendingSlot({ type: "port_shares", ticker });
        return { text: `Got it — **${ticker}**. How many shares, and at what buy price?\n\nReply: "25 shares at 60" or just "25 60"` };
      }

      // ── Portfolio: shares + price step
      if (pendingSlot.type === "port_shares") {
        const { ticker } = pendingSlot;
        const posMatch  = lower.match(/\b(\d+(?:\.\d+)?)\s*(?:shares?|units?|qty|shr)/i);
        const priceMatch = lower.match(/(?:at|@|price|for|each|per)\s*[$₹]?\s*(\d+(?:\.\d+)?)/i);
        const numMatches = lower.match(/\b\d+(?:\.\d+)?\b/g) || [];
        const pos = posMatch ? parseFloat(posMatch[1]) : (numMatches[0] ? parseFloat(numMatches[0]) : 0);
        const avg = priceMatch ? parseFloat(priceMatch[1]) : (numMatches[1] ? parseFloat(numMatches[1]) : 0);
        if (!pos) return { text: `How many shares of **${ticker}**? e.g. "25 shares at 60"` };
        setPendingSlot({ type: "port_market", ticker, pos, avg });
        const priceStr = avg > 0 ? ` @ ${avg}` : "";
        const userCur  = (cfg?.baseCur || "CAD").toUpperCase();
        const userMkt  = CURRENCY_MARKET_DEFAULTS[userCur]?.market || "TSE";
        const curName  = { CAD:"Canada", INR:"India", USD:"US", GBP:"UK", AUD:"Australia", SGD:"Singapore", AED:"UAE" }[userCur] || userCur;
        return { text: `**${pos} shares** of **${ticker}**${priceStr}.\n\nWhich market? Default is **${curName} (${userCur}/${userMkt})** — reply **"yes"** to use it, or pick another:\n\n"canada", "india", "us", "uk", or "other".` };
      }

      // ── Portfolio: market / currency step
      if (pendingSlot.type === "port_market") {
        const { ticker, pos, avg } = pendingSlot;
        const userCur = (cfg?.baseCur || "CAD").toUpperCase();
        const userMkt = CURRENCY_MARKET_DEFAULTS[userCur]?.market || "TSE";
        let cur, market;
        if (/\b(india|inr|nse|bse|rupee|indian)\b/.test(lower))        { cur = "INR"; market = "NSE"; }
        else if (/\b(canada|cad|tse|tsx|canadian)\b/.test(lower))      { cur = "CAD"; market = "TSE"; }
        else if (/\b(us|usa|usd|nyse|nasdaq|american)\b/.test(lower))  { cur = "USD"; market = "NYSE"; }
        else if (/\b(uk|gbp|lse|british)\b/.test(lower))               { cur = "GBP"; market = "LSE"; }
        else if (/\b(yes|y|yep|default|same|primary|home)\b/.test(lower)) { cur = userCur; market = userMkt; }
        else if (/\b(no|other|skip|global|intl)\b/.test(lower))        { cur = userCur; market = userMkt; }
        else return { text: `Please reply: **"yes"** (default ${userCur}/${userMkt}), **"canada"**, **"india"**, **"us"**, **"uk"**, or **"other"**.` };
        setPendingSlot(null);
        const symMap = { INR:"₹", USD:"$", GBP:"£", CAD:"CA$" };
        const sym = symMap[cur] || "";
        const rate = cur === "INR" ? (cadInr ? 1/cadInr : 0.016) : cur === "USD" ? 1.36 : cur === "GBP" ? 1.7 : 1;
        const mv = pos * (avg || 0);
        const newHolding = { name: ticker, cur, ticker, market, pos, avg: avg || 0, price: avg || 0, mvCAD: mv*rate, buyCAD: mv*rate, profit: 0, pct: 0 };
        const newPort = [...(port||[]), newHolding];
        return {
          text: `✅ Added **${ticker}** to your portfolio!\n\n• **${pos} shares** @ ${avg > 0 ? sym + avg : "market price"}\n• Market: **${market}** (${cur})\n\nOpen the **Portfolio tab** to see live quotes.`,
          action: () => onSetPort && onSetPort(newPort),
        };
      }

      // ── Category add: name step (also detect inline section)
      if (pendingSlot.type === "cat_name") {
        const raw = text.trim();
        // Strip leading action verbs
        const stripped = raw.replace(/^(add|create|new|make)\s+/i, "").trim();
        // Detect inline section
        const secMatch = stripped.match(/\b(?:in|under|for|to)\s+(earn|income|spend|expense|exp|invest|investment|saving)\b/i);
        let inlineSec = null;
        if (secMatch) {
          const sw = secMatch[1].toLowerCase();
          inlineSec = /earn|income/.test(sw) ? "earn" : /spend|expense|exp/.test(sw) ? "exp" : "inv";
        }
        const catName = secMatch ? stripped.slice(0, secMatch.index).trim() : stripped;
        if (!catName || catName.length < 2) return { text: `What should we call this category? e.g. "Side Hustle" or "Gym Membership"` };
        if (inlineSec) {
          setPendingSlot(null);
          const key = catName.toLowerCase().replace(/[^a-z0-9]/g, "_").slice(0, 18) + "_" + Date.now().toString(36).slice(-4);
          const secLabel = { earn:"Earnings", exp:"Expenses", inv:"Investments" }[inlineSec];
          return {
            text: `✅ Added **${catName}** to your **${secLabel}** categories!\n\nYou can now log entries for it from the tab or just tell me here.`,
            action: () => onAddCat && onAddCat(inlineSec, { k: key, n: catName, i: "plus", lim: null }),
          };
        }
        setPendingSlot({ type: "cat_sec", catName });
        return { text: `Great — **${catName}**! Which section should it go under?\n\n• **"earn"** — Income\n• **"spend"** — Expenses\n• **"invest"** — Investments` };
      }

      // ── Category add: section step
      if (pendingSlot.type === "cat_sec") {
        const { catName } = pendingSlot;
        let sec;
        if (/\b(earn|earns|earning|earnings|income|salary|revenue)\b/.test(lower))                                sec = "earn";
        else if (/\b(spend|spending|expense|expenses|exp|cost|costs|payment|bill)\b/.test(lower))                 sec = "exp";
        else if (/\b(invest|investing|investment|investments|saving|savings|rrsp|tfsa|portfolio|fund)\b/.test(lower)) sec = "inv";
        else return { text: `Which section?\n• **"earn"** — Income\n• **"spend"** — Expenses\n• **"invest"** — Investments` };
        setPendingSlot(null);
        const key = catName.toLowerCase().replace(/[^a-z0-9]/g, "_").slice(0, 18) + "_" + Date.now().toString(36).slice(-4);
        const secLabel = { earn:"Earnings", exp:"Expenses", inv:"Investments" }[sec];
        return {
          text: `✅ Added **${catName}** to your **${secLabel}** categories!\n\nYou can now log entries for it from the tab or just tell me here.`,
          action: () => onAddCat && onAddCat(sec, { k: key, n: catName, i: "plus", lim: null }),
        };
      }

      // ── Category delete: name step (user replies with category name)
      if (pendingSlot.type === "cat_delete_name") {
        if (/\b(cancel|no|nevermind|never mind|skip)\b/.test(lower)) {
          setPendingSlot(null);
          return { text: `Okay, no category deleted.` };
        }
        const dnFound = lower.length >= 2 ? _scoredCategories(lower, cats)[0] : null;
        if (!dnFound || dnFound._score < 1.5) {
          return { text: `I couldn't find a category matching "**${text.trim()}**".\n\nTry a clearer name, or "cancel" to stop.` };
        }
        const dnSec = cats.earn?.some(c=>c.k===dnFound.k) ? "earn" : cats.inv?.some(c=>c.k===dnFound.k) ? "inv" : "exp";
        setPendingSlot({ type: "cat_delete_confirm", cat: dnFound, sec: dnSec });
        return { text: `Are you sure you want to delete **${dnFound.n}**?\n\nThis removes it from your categories (existing entries are kept in data).\n\nReply **"yes"** to confirm or **"no"** to cancel.` };
      }

      // ── Category delete: confirm step
      if (pendingSlot.type === "cat_delete_confirm") {
        const { cat: dc, sec: ds } = pendingSlot;
        if (/\b(yes|confirm|delete|remove|go ahead|ok|sure|yep|yeah)\b/.test(lower)) {
          setPendingSlot(null);
          return {
            text: `🗑 Deleted **${dc.n}** from your categories.`,
            action: () => onDeleteCat && onDeleteCat(ds, dc.k),
          };
        }
        if (/\b(no|cancel|keep|stop|nevermind)\b/.test(lower)) {
          setPendingSlot(null);
          return { text: `Okay, kept **${dc.n}** — no changes made.` };
        }
        return { text: `Reply **"yes"** to delete **${dc.n}**, or **"no"** to keep it.` };
      }

      // ── Disambiguation: user vs spouse selection
      if (pendingSlot.type === "disambig") {
        const { candidates, amount, tYr: pYr, tMo: pMo, isReplace: pReplace } = pendingSlot;
        const myName  = displayName.split(" ")[0];
        const spName  = spouseName ? spouseName.split(" ")[0] : null;
        // Match reply to a candidate
        let chosen = null;
        const lc = lower;
        if (spName && (lc.includes(spName.toLowerCase()) || /\b(spouse|wife|husband|her|his|partner)\b/.test(lc)))
          chosen = candidates.find(_isSpouseCat);
        if (!chosen && (lc.includes(myName.toLowerCase()) || /\b(my|me|mine|i\b|myself|own)\b/.test(lc)))
          chosen = candidates.find(c => _isSelfCat(c) || !_isSpouseCat(c)) || candidates[0];
        if (!chosen && /^(1|first|a|me|my|mine)$/.test(lc)) chosen = candidates[0];
        if (!chosen && /^(2|second|b|spouse|her|his)$/.test(lc)) chosen = candidates[1];
        if (!chosen) return { text: `Please reply with **"${myName}"** or **"${spName || "spouse"}"** to pick whose entry to update.` };

        setPendingSlot(null);
        const existing  = parseFloat(getMD(data, pYr, pMo)?.[chosen.sec]?.[chosen.k] || 0);
        const secLabel  = { earn:"Income", exp:"Expenses", inv:"Investments" }[chosen.sec];
        const pLabel    = MONTHS_FULL[pMo] + " " + pYr;
        if (pReplace === true || pReplace === false && existing === 0) {
          const newVal = pReplace === false ? Math.round((existing + amount)*100)/100 : amount;
          return { text: `✅ Set **${chosen.n}** to **${fC(newVal)}** for ${pLabel}.`, action: () => _commitWrite(pYr, pMo, chosen.sec, chosen.k, String(newVal), chosen.n) };
        }
        if (existing === 0) {
          return { text: `✅ Added **${fC(amount)}** to **${chosen.n}** for ${pLabel}.`, action: () => _commitWrite(pYr, pMo, chosen.sec, chosen.k, String(amount), chosen.n) };
        }
        // Existing value — ask replace/add
        setPendingSlot({ catMatch: chosen, amount, tYr: pYr, tMo: pMo });
        return { text: `**${chosen.n}** already has **${fC(existing)}** for ${pLabel}.\n\nReply **"replace"** to set to ${fC(amount)}, **"add"** to total ${fC(existing + amount)}, or **"cancel"**.` };
      }

      // ── Low-confidence category confirmation
      if (pendingSlot.type === "confirm_cat") {
        const { catMatch: cm, entry: e, tYr: pYr, tMo: pMo } = pendingSlot;
        const moLabel2 = MONTHS_FULL[pMo] + " " + pYr;
        if (/^(no|nope|wrong|incorrect|nevermind|never mind|n)$/.test(text.trim().toLowerCase())) {
          setPendingSlot(null);
          return { text: `Okay, cancelled. Try a more specific name next time.` };
        }
        if (/^(yes|y|yep|yeah|sure|ok|okay|right|correct|confirm)$/.test(text.trim().toLowerCase()) ||
            /\b(yes|that.?s right|correct|confirm)\b/.test(lower)) {
          setPendingSlot(null);
          const existing = parseFloat(getMD(data, pYr, pMo)?.[cm.sec]?.[cm.k] || 0);
          const secLabel = { earn:"Income", exp:"Expenses", inv:"Investments" }[cm.sec];
          const earn2 = secSum(data, pYr, pMo, "earn");
          if (e.isDelete) {
            if (existing === 0) return { text: `**${cm.n}** already has no entry for ${moLabel2}.` };
            const newTot = secSum(data, pYr, pMo, cm.sec) - existing;
            return {
              text: _generateEntryReply({ verb:"delete", catName:cm.n, amount:0, existing, newVal:0, newTot, secLabel, moLabel: moLabel2, tMo: pMo, mo, tYr: pYr, yr, earn: earn2 }),
              action: () => _commitWrite(pYr, pMo, cm.sec, cm.k, "0", cm.n),
            };
          }
          if (e.isSubtract) {
            if (existing === 0) return { text: `**${cm.n}** has no entry for ${moLabel2} to reduce.` };
            const newVal = Math.max(0, Math.round((existing - e.amount) * 100) / 100);
            const newTot = secSum(data, pYr, pMo, cm.sec) - existing + newVal;
            return { text: _generateEntryReply({ verb:"subtract", catName:cm.n, amount:e.amount, existing, newVal, newTot, secLabel, moLabel: moLabel2, tMo: pMo, mo, tYr: pYr, yr, earn: earn2 }), action: () => _commitWrite(pYr, pMo, cm.sec, cm.k, String(newVal), cm.n) };
          }
          if (e.isReplace === true) {
            const newTot = secSum(data, pYr, pMo, cm.sec) - existing + e.amount;
            const lim = getEffectiveLim(cm, pYr, pMo, lims);
            const contrib = lim != null ? rrspContributed(data, pYr, pMo, cm.sec, cm.k) : null;
            return { text: _generateEntryReply({ verb:"replace", catName:cm.n, amount:e.amount, existing, newVal:e.amount, newTot, secLabel, moLabel: moLabel2, tMo: pMo, mo, tYr: pYr, yr, earn: earn2, lim, contrib }), action: () => _commitWrite(pYr, pMo, cm.sec, cm.k, String(e.amount), cm.n) };
          }
          if (e.isReplace === false || existing === 0) {
            const newVal = Math.round((existing + e.amount) * 100) / 100;
            const newTot = secSum(data, pYr, pMo, cm.sec) + e.amount;
            const lim = getEffectiveLim(cm, pYr, pMo, lims);
            const contrib = lim != null ? rrspContributed(data, pYr, pMo, cm.sec, cm.k) : null;
            return { text: _generateEntryReply({ verb:"add", catName:cm.n, amount:e.amount, existing, newVal, newTot, secLabel, moLabel: moLabel2, tMo: pMo, mo, tYr: pYr, yr, earn: earn2, lim, contrib }), action: () => _commitWrite(pYr, pMo, cm.sec, cm.k, String(newVal), cm.n) };
          }
          setPendingSlot({ catMatch: cm, amount: e.amount, tYr: pYr, tMo: pMo });
          return { text: `Found **${cm.n}** with **${fC(existing)}** for ${moLabel2}.\n\nDid you mean to:\n• **Replace** it → set to ${fC(e.amount)}\n• **Add** it → total becomes ${fC(Math.round((existing + e.amount)*100)/100)}\n\nReply "replace" or "add" (or "cancel")` };
        }
        const verb = e.isDelete ? "clear it" : e.isSubtract ? `reduce by ${fC(e.amount)}` : e.isReplace ? `replace with ${fC(e.amount)}` : `log ${fC(e.amount)}`;
        return { text: `Did you mean **${cm.n}**? Reply **"yes"** to ${verb}, or **"no"** to cancel.` };
      }

      // ── Replace-or-add clarification
      const { catMatch, amount, tYr: pYr, tMo: pMo } = pendingSlot;
      const pLabel = MONTHS_FULL[pMo] + " " + pYr;
      if (/\b(replace|change|set|update|override|overwrite|new value|just|only)\b/.test(lower) ||
          /^(r|replace|yes replace|set it|change it)$/.test(lower)) {
        setPendingSlot(null);
        const secLabel = { earn:"Income", exp:"Expenses", inv:"Investments" }[catMatch.sec];
        return { text: `✅ Replaced **${catMatch.n}** with **${fC(amount)}** for ${pLabel}.\n\n${pLabel} ${secLabel}: **${fC(secSum(data,pYr,pMo,catMatch.sec) - parseFloat(getMD(data,pYr,pMo)?.[catMatch.sec]?.[catMatch.k]||0) + amount)}**`, action: () => _commitWrite(pYr, pMo, catMatch.sec, catMatch.k, String(amount), catMatch.n) };
      }
      if (/\b(add|accumulate|both|combine|plus|on top|include|yes add)\b/.test(lower) ||
          /^(a|add it|add|yes|combine)$/.test(lower)) {
        setPendingSlot(null);
        const existing = parseFloat(getMD(data,pYr,pMo)?.[catMatch.sec]?.[catMatch.k]||0);
        const newVal   = Math.round((existing + amount)*100)/100;
        const secLabel = { earn:"Income", exp:"Expenses", inv:"Investments" }[catMatch.sec];
        return { text: `✅ Added **${fC(amount)}** to **${catMatch.n}**.\n${fC(existing)} → **${fC(newVal)}**\n\n${pLabel} ${secLabel}: **${fC(secSum(data,pYr,pMo,catMatch.sec) + amount)}**`, action: () => _commitWrite(pYr, pMo, catMatch.sec, catMatch.k, String(newVal), catMatch.n) };
      }
      if (/\b(cancel|no|nevermind|never mind|skip|ignore)\b/.test(lower)) {
        setPendingSlot(null);
        return { text: `Okay, cancelled. No changes made to **${catMatch.n}**.` };
      }
      // Unrecognized reply — remind
      return { text: `Still waiting — reply **"replace"** to set **${catMatch.n}** to ${fC(amount)}, **"add"** to add it on top of ${fC(parseFloat(getMD(data,pYr,pMo)?.[catMatch.sec]?.[catMatch.k]||0))}, or **"cancel"** to do nothing.` };
    }

    // ── Greeting — fire ONLY when the whole message is a greeting (no real intent buried).
    // "hey bot, can you clear that?" must NOT be intercepted here.
    const trimmedLower = lower.trim();
    const isPureGreeting = /^(hi|hello|hey(?:\s+bot)?|yo|sup|howdy|hiya|good\s*(morning|afternoon|evening|night|noon|day)|morning|evening|afternoon|noon|night|greetings|namaste|bonjour|hola|ciao|ola|salut|konnichiwa|shalom|wake\s+up|gn|g\.n\.)[\s!.\,]*$/i.test(trimmedLower);
    if (isPureGreeting) return { text: _pickRandom(CHAT_GREETINGS) };
    // ── Thanks / acknowledgements
    if (/^(thanks?(?:\s+bot)?|thank you|thx|ty|appreciated|appreciate it|cool thanks|nice|awesome|great|perfect|good job|well done|good bot|love it)[\s!.\,]*$/i.test(trimmedLower)) {
      return { text: _pickRandom(["You're welcome! 🙌", "Anytime! 💪", "Glad I could help 😊", "Always here for your money matters 💰", "🤖 happy to help!"]) };
    }

    // ── Date / time queries
    // Guard: a "due date" question about a loan/payment is NOT a "what's today" question —
    // let it fall through to the next-payment handler.
    if ((/\b(what.*day|today.*date|date.*today|what.*date|what.*today|what day|current date|today is|day today|what time|current time)\b/.test(lower) ||
        /^(date|time|today|day)$/.test(lower)) &&
        !/\b(loan|mortgage|emi|payment|due|liabilit|debt|car)\b/.test(lower)) {
      const days = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
      const d = NOW;
      const dayName = days[d.getDay()];
      const dateStr = `${dayName}, ${MONTHS_FULL[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
      return { text: `📅 Today is **${dateStr}**` };
    }

    // ── FX / currency conversion
    if (/\b(fx|forex|exchange rate|conversion rate|currency rate|cad to inr|usd to inr|inr to cad|inr to usd|dollar to rupee|rupee to dollar|convert.*to (inr|cad|usd))\b/.test(lower) ||
        /^(rate|fx)$/.test(trimmedLower)) {
      const base = (cfg?.baseCur || "CAD").toUpperCase();
      const conv = (cfg?.convCur || "INR").toUpperCase();
      if (!cadInr || cadInr === 1) return { text: `💱 ${base}/${conv} rate not loaded yet. Open Settings → tap the FX chip to refresh.` };
      return { text: `💱 **1 ${base} = ${cadInr.toFixed(2)} ${conv}**\n\nSo:\n• 100 ${base} = ${(100 * cadInr).toFixed(2)} ${conv}\n• 1,000 ${conv} = ${(1000 / cadInr).toFixed(2)} ${base}` };
    }

    // ── Theme change: "change theme to dark", "switch to light mode", "auto mode", "dark mode"
    if (/\b(theme|mode|dark|light|auto|system)\b/.test(lower) && /\b(change|switch|set|use|enable|toggle|turn on|activate|go to)\b/.test(lower)) {
      const wantDark  = /\bdark\b/.test(lower);
      const wantLight = /\blight\b/.test(lower);
      const wantAuto  = /\b(auto|system|automatic)\b/.test(lower);
      const target = wantDark ? "dark" : wantLight ? "light" : wantAuto ? "system" : null;
      if (target && onSetTheme) {
        onSetTheme(target);
        const label = target === "system" ? "Auto (follows device)" : target === "dark" ? "Dark mode" : "Light mode";
        return { text: `🎨 Switched to **${label}**.` };
      }
      if (!onSetTheme) return { text: `Theme changes aren't wired yet — tap **Hub → Theme** to cycle through Auto / Light / Dark.` };
    }

    // ── Face ID / biometric toggle: "enable face id", "turn off biometric unlock", "activate faceid"
    if (/\b(face\s?id|faceid|biometric|biometrics|touch\s?id|touchid|fingerprint)\b/.test(lower)) {
      const wantOff = /\b(disable|turn off|deactivate|remove|stop|off)\b/.test(lower);
      const wantOn  = /\b(enable|turn on|activate|set up|setup|add|on|use)\b/.test(lower);
      if (wantOff) {
        if (!bioEnabled) return { text: `Face ID quick-unlock is already off. 🔓` };
        return {
          text: `🔓 Turning off Face ID quick-unlock…`,
          async: async () => { await (onDisableBio?.()); return "Face ID quick-unlock is now off."; },
        };
      }
      if (wantOn || /\b(face\s?id|faceid|biometric|touch\s?id)\b/.test(lower)) {
        if (bioEnabled) return { text: `Face ID quick-unlock is already enabled. 🛡️` };
        return {
          text: `🛡️ Opening Face ID enrollment…`,
          async: async () => { await (onEnableBio?.()); return "Face ID step complete — if you approved it, quick-unlock is now on."; },
        };
      }
    }

    // ── Drive sync: "sync my data right now", "trigger google drive backup", "refresh from cloud"
    // Imperative only — excludes "where are tax backups sent?" style questions (no how/where/what).
    const _syncImperative =
      (/\b(sync|push|upload|flush)\b/.test(lower) && /\b(now|data|drive|cloud|google|right now|today|please|my)\b/.test(lower)) ||
      (/\b(backup|back up)\b/.test(lower) && /\b(now|trigger|run|drive|cloud|google|right now|do a|please)\b/.test(lower)) ||
      /^(sync|sync now|backup now|back up now)$/.test(trimmedLower);
    if (_syncImperative && !/\b(how|where|what|why|tax|runway)\b/.test(lower)) {
      if (isGuest) return { text: `You're in offline/guest mode 🔒 — there's no Google Drive linked, so everything is saved locally on this device. Sign in with Google from the login screen to enable cloud sync.` };
      if (!triggerSync) return { text: `Sync isn't available right now.` };
      return {
        text: `☁️ Flushing your latest changes to Google Drive…`,
        async: async () => {
          const r = await triggerSync();
          return r?.ok ? `✅ ${r.message}` : `⚠️ ${r?.message || "Sync didn't complete."}`;
        },
      };
    }

    // ── Loan helpers shared by the liability handlers below ─────────────────────
    const _liabList = (liabilities && liabilities.length) ? liabilities : (ls.get(`aaFamLiab_${user}`) || []);
    // Returns { loan, explicit }. `explicit` is true only when the user named the loan
    // or there's a single loan — so mutating handlers can confirm before acting on a
    // class/default guess when several loans exist.
    const _findLoan = () => {
      if (!_liabList.length) return { loan: null, explicit: false };
      const named = _liabList.find(l => l.name && lower.includes(l.name.toLowerCase().split(" ")[0]));
      if (named) return { loan: named, explicit: true };
      if (_liabList.length === 1) return { loan: _liabList[0], explicit: true };
      // Class words ("mortgage"/"home", "car"/"auto") resolve to a loan of that class.
      // If exactly ONE loan matches the class, treat it as explicit — "mortgage" can only
      // mean the single mortgage-class loan, so no need to re-ask "which loan?".
      const classMatches = _liabList.filter(l =>
        ((/\b(mortgage|home)\b/.test(lower)) && /mortgage/.test(l.loanClass || "")) ||
        ((/\b(car|auto|vehicle)\b/.test(lower)) && /car/.test(l.loanClass || "")) ||
        ((/\b(personal)\b/.test(lower)) && /personal/.test(l.loanClass || "")) ||
        ((/\b(student)\b/.test(lower)) && /student/.test(l.loanClass || "")));
      if (classMatches.length === 1) return { loan: classMatches[0], explicit: true };
      return { loan: classMatches[0] || null, explicit: false };
    };
    const _fmtDate = (d) => d instanceof Date && !isNaN(d)
      ? `${MONTHS_FULL[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}` : "—";
    const _freqWord = (f) => ({ monthly: "month", biweekly: "2 weeks", weekly: "week" }[f] || "month");

    // ── Relative-time reminder: "remind me in 10 mins (for the loan payment)" ─────
    // A reminder with an explicit "in N minutes/hours" is a one-off alarm, not the
    // day-before loan reminder. Handle it generically so it doesn't fall through to
    // the loan-date reminder (which would set it for the wrong time).
    {
      const relMatch = lower.match(/\bin\s+(\d+)\s*(min|mins|minute|minutes|hour|hours|hr|hrs)\b/);
      const wantsRem = /\b(remind|reminder|notify|alert|ping me|set.*reminder|set.*alarm)\b/.test(lower);
      if (relMatch && wantsRem) {
        const n = parseInt(relMatch[1], 10);
        const unit = relMatch[2];
        const ms = /hour|hr/.test(unit) ? n * 3600000 : n * 60000;
        const at = new Date(Date.now() + ms);
        // If a loan is named/implied, personalise the reminder; otherwise generic.
        const loanGuess = _findLoan().loan;
        const aboutLoan = loanGuess && /\b(loan|mortgage|emi|payment|home|car|debt)\b/.test(lower);
        const label = aboutLoan
          ? `${loanGuess.name || "loan"} payment`
          : (lower.replace(/.*\b(for|about|to)\b/, "").trim() || "your reminder");
        const unitLbl = /hour|hr/.test(unit) ? `${n} hour${n === 1 ? "" : "s"}` : `${n} minute${n === 1 ? "" : "s"}`;
        return {
          text: `⏰ Setting a reminder in ${unitLbl}…`,
          async: async () => {
            const r = await scheduleReminderAt({
              title: aboutLoan ? `${loanGuess.name || "Loan"} payment` : "Reminder",
              body: aboutLoan
                ? `Reminder about your ${loanGuess.name || "loan"} payment.`
                : `Reminder: ${label}.`,
              at,
              tag: aboutLoan ? `loan_${loanGuess.id}` : "adhoc",
            });
            if (r.ok) return `✅ Done — I'll remind you in ${unitLbl} (at ${r.at.getHours()}:${String(r.at.getMinutes()).padStart(2, "0")}).`;
            if (r.reason === "denied") return `I need notification permission. Enable it in iOS Settings → ZyncFin → Notifications, then ask again.`;
            if (r.reason === "web") return `Reminders fire on your iPhone — open ZyncFin on your phone and ask again.`;
            return `Couldn't set that reminder just now — please try again.`;
          },
        };
      }
    }

    // ── Hypothetical prepayment / what-if SIMULATION (never mutates) ─────────────
    // Must run BEFORE the logging handler so questions like "if I add 1k how much can I
    // save", "how much would I save if I prepay 10000", "simulate paying 500 extra",
    // "what happens if I throw 15k at the mortgage" SIMULATE rather than LOG a payment.
    // Recurring framing ("every", "each", "along with biweekly/monthly") → recurring sim.
    {
      const hypothetical = /\b(if i|would i|how much.*(save|sooner|faster|quicker|shave|cut|less)|simulate|what.*(happen|if)|what would.*(do|happen|save)|suppose|imagine|hypothetical|projection|model|can i afford to (prepay|pay|add|put))\b/.test(lower);
      const aboutPrepay = /\b(extra|excess|prepay|prepaid|prepayment|lump|additional|toward|towards|pay\s+down|overpay|advance|add|put|throw|chuck|drop)/.test(lower);
      // Loan context: an explicit loan word, OR a frequency word + "save" (e.g. "add 100
      // along with biweekly how much can I save" — clearly about a loan), OR "prepay(ment)".
      const loanWord = /\b(mortgage|loan|liabilit|emi|debt|car loan|home loan)\b/.test(lower) ||
                       /\bprepay/.test(lower) ||
                       (/\b(biweekly|bi-?weekly|weekly|monthly)\b/.test(lower) && /\b(save|saving|sooner|payoff|pay\s*off)\b/.test(lower));
      if (_liabList.length > 0 && hypothetical && aboutPrepay && loanWord && /\d/.test(lower)) {
        // Resolve the loan: named/class first; if only a frequency word is given, match a
        // loan with that payment frequency; else the sole loan; else ask.
        let { loan, explicit } = _findLoan();
        if (!explicit) {
          const freqWant = /\bbi-?weekly\b/.test(lower) ? "biweekly" : /\bweekly\b/.test(lower) ? "weekly" : /\bmonthly\b/.test(lower) ? "monthly" : null;
          if (freqWant) {
            const byFreq = _liabList.filter(l => (l.paymentFrequency || "monthly") === freqWant);
            if (byFreq.length === 1) { loan = byFreq[0]; explicit = true; }
          }
        }
        if (!loan || (!explicit && _liabList.length > 1)) {
          return { text: `Which loan should I model that on — ${_liabList.map(l => l.name || "loan").join(", ")}? e.g. "if I prepay 5000 on ${_liabList[0].name || "the mortgage"} how much do I save?"` };
        }
        const amt = _parseAmt(lower) || 0;
        if (amt <= 0) return { text: `How much extra should I model on **${loan.name || "the loan"}**? e.g. "if I prepay 5000 on it, how much do I save?"` };
        const engineLoan = _liabToEngine(loan);
        const recurring = /\b(every|each|recurring|per\s+(payment|month|week)|monthly|biweekly|bi-?weekly|weekly|along with)\b/.test(lower);
        if (recurring) {
          const sim = simulateRecurringExtra(engineLoan, amt);
          const freq = _freqWord(loan.paymentFrequency || "monthly");
          const savedLbl = periodsToLabel(sim.periodsSaved, sim.base.periodsPerYear);
          const baseLeft = periodsToLabel(Math.max(0, sim.base.payoffPeriod - currentStatus(engineLoan).elapsedPeriods), sim.base.periodsPerYear);
          return { text: `🔮 **What-if on ${loan.name || "your loan"}** — extra **${fC(amt)}** every ${freq} (nothing logged):\n\n• Closes around **${_fmtDate(sim.newPayoffDate)}**\n• That's **${savedLbl} sooner** (vs. ~${baseLeft} left now)\n• Total interest saved: **${fC(sim.interestSaved)}**\n\nWant to log the first one? Say "pay an extra ${Math.round(amt)} on ${(loan.name || "the loan").split(" ")[0].toLowerCase()}".` };
        }
        const st = currentStatus(engineLoan);
        const period = Math.max(0, Math.min(st.elapsedPeriods, st.payoffPeriod - 1));
        const sim = simulatePrepayment(engineLoan, { period, amount: amt });
        const savedLbl = periodsToLabel(sim.periodsSaved, st.periodsPerYear);
        return { text: `🔮 **What-if on ${loan.name || "your loan"}** — one-time prepayment of **${fC(amt)}** (nothing logged):\n\n• Interest saved: **${fC(sim.interestSaved)}**\n• Time shaved off: **${savedLbl}**\n\nWant to actually log it? Say "prepay ${Math.round(amt)} on ${(loan.name || "the loan").split(" ")[0].toLowerCase()}".` };
      }
    }

    // ── Loan extra / excess / prepayment (ACTUAL logging) ───────────────────────
    // "pay an extra 500 on my mortgage", "make an excess payment of 1000",
    // "prepay 2000 on the home loan", "put an extra 100 toward the car loan",
    // "add 500 to home loan" (a bare add to a loan = a prepayment, never an expense row)
    if (_liabList.length > 0 &&
        /\b(mortgage|loan|liabilit|emi|debt|car loan|home loan)\b/.test(lower) &&
        /\b(extra|excess|prepay|prepayment|lump|additional|toward|towards|pay\s+down|put\s+down|overpay|advance|add|put)\b/.test(lower) &&
        /\d/.test(lower) && !/\b(every|each|recurring|monthly\s+extra)\b/.test(lower)) {
      const { loan, explicit } = _findLoan();
      if (!loan || (!explicit && _liabList.length > 1)) {
        return { text: `Which loan — ${_liabList.map(l => l.name || "loan").join(", ")}? e.g. "pay an extra 500 on ${_liabList[0].name || "the mortgage"}".` };
      }
      const amt = _parseAmt(lower) || 0;
      if (amt <= 0) return { text: `How much extra would you like to put toward **${loan.name || "the loan"}**? e.g. "pay an extra 500 on it".` };
      const engineLoan = _liabToEngine(loan);
      const st = currentStatus(engineLoan);
      const period = Math.max(0, Math.min(st.elapsedPeriods, st.payoffPeriod - 1));
      const extra = { period, amount: amt };
      const sim = simulatePrepayment(engineLoan, extra);
      // Dedup the current period so repeated prepayments replace (not stack) — same
      // behaviour as the Flow-tab edit sheet's onPrepayLiability, keeping the two paths
      // consistent and idempotent on re-entry.
      const updated = {
        ...loan,
        extraPayments: [...(loan.extraPayments || []).filter(ep => ep.period !== period), extra],
      };
      onSetLiabilities((liabilities || _liabList).map(l => l.id === loan.id ? updated : l));
      const newSt = currentStatus(_liabToEngine(updated));
      const left = periodsToLabel(Math.max(0, newSt.payoffPeriod - newSt.elapsedPeriods), newSt.periodsPerYear);
      const savedLbl = periodsToLabel(sim.periodsSaved, st.periodsPerYear);
      return { text: `🏦 Logged a **${fC(amt)}** extra payment on **${loan.name || "your loan"}**.\n\n• New balance: **${fC(newSt.balanceNow)}**\n• Interest saved: **${fC(sim.interestSaved)}**\n• Time shaved off: **${savedLbl}**\n• Now payoff in **${left}**\n\n_See the payment chart in the Flow tab for the full picture._` };
    }

    // ── Recurring extra payment "what-if" → accelerated close date ───────────────
    // "if I pay an extra 100 every payment when do I close?", "extra 200 each month payoff"
    if (_liabList.length > 0 &&
        /\b(mortgage|loan|liabilit|emi|debt|car loan|home loan|pay)\b/.test(lower) &&
        /\b(extra|additional|more)\b/.test(lower) && /\d/.test(lower) &&
        /\b(every|each|recurring|per\s+(payment|month)|monthly)\b/.test(lower)) {
      const { loan, explicit } = _findLoan();
      if (!loan || (!explicit && _liabList.length > 1)) {
        return { text: `Which loan should I model that on — ${_liabList.map(l => l.name || "loan").join(", ")}?` };
      }
      const amt = _parseAmt(lower) || 0;
      if (amt <= 0) return { text: `How much extra per payment? e.g. "if I pay an extra 100 every payment on **${loan.name || "the mortgage"}**, when do I close?"` };
      const engineLoan = _liabToEngine(loan);
      const sim = simulateRecurringExtra(engineLoan, amt);
      const freq = _freqWord(loan.paymentFrequency || "monthly");
      const savedLbl = periodsToLabel(sim.periodsSaved, sim.base.periodsPerYear);
      const baseLeft = periodsToLabel(Math.max(0, sim.base.payoffPeriod - currentStatus(engineLoan).elapsedPeriods), sim.base.periodsPerYear);
      return { text: `🔮 **What-if on ${loan.name || "your loan"}** — extra **${fC(amt)}** every ${freq}:\n\n• Closes around **${_fmtDate(sim.newPayoffDate)}**\n• That's **${savedLbl} sooner** (vs. ~${baseLeft} left now)\n• Total interest saved: **${fC(sim.interestSaved)}**\n\nWant me to log the first one? Say "pay an extra ${Math.round(amt)} on ${(loan.name || "the loan").split(" ")[0].toLowerCase()}".` };
    }

    // ── Next payment date (+ optional reminder) ──────────────────────────────────
    // "when is my next mortgage payment?", "next payment date", "remind me about the loan payment"
    {
      const wantsReminder = /\b(remind|reminder|notify|notification|alert|tell me when|ping me)\b/.test(lower);
      const asksNext = /\b(next|upcoming|due|when.*(pay|payment|emi)|payment date|due date)\b/.test(lower) &&
                       /\b(mortgage|loan|liabilit|emi|payment|debt|car loan|home loan)\b/.test(lower);
      // Bare "when is next due" / "when is the next payment" with no explicit loan word:
      // if there's exactly one loan it can only mean that loan — answer it rather than
      // bailing to the generic "I'm not sure" fallback.
      const asksNextBare = _liabList.length === 1 &&
                           /\bnext\b/.test(lower) &&
                           /\b(due|payment|pay|when)\b/.test(lower);
      // Also match "remind me about the home payment", "remind me about EMI", etc.
      const wantsLoanReminder = wantsReminder && /\b(mortgage|loan|liabilit|emi|payment|debt|car|home|pay)\b/.test(lower);
      if (_liabList.length > 0 && (asksNext || asksNextBare || wantsLoanReminder)) {
        const loan = _findLoan().loan || _liabList[0];
        const next = nextPaymentDate(_liabToEngine(loan));
        if (!next) return { text: `🎉 **${loan.name || "That loan"}** looks fully paid off — no upcoming payments.` };
        const daysAway = Math.max(0, Math.ceil((next.date - new Date()) / 86400000));
        const base = `🗓 **${loan.name || "Your loan"}** — next payment of **${fC(next.amount)}** is due **${_fmtDate(next.date)}** (${daysAway === 0 ? "today" : `in ${daysAway} day${daysAway === 1 ? "" : "s"}`}).`;
        if (wantsReminder) {
          return {
            text: `${base}\n\n⏰ Setting a reminder…`,
            async: async () => {
              const r = await scheduleLoanReminder({
                loanId: loan.id,
                loanName: loan.name || "Loan",
                date: next.date,
                body: `Your ${loan.name || "loan"} payment of ${fC(next.amount)} is due ${_fmtDate(next.date)}.`,
              });
              if (r.ok) return `✅ Reminder set — I'll notify you the day before (${_fmtDate(r.at)}).`;
              if (r.reason === "denied") return `I need notification permission to set that. Enable it in iOS Settings → ZyncFin → Notifications, then ask again.`;
              if (r.reason === "web") return `Reminders fire on your iPhone — open ZyncFin on your phone and ask again to schedule it there.`;
              return `Couldn't set the reminder just now. The payment is still due ${_fmtDate(next.date)}.`;
            },
          };
        }
        return { text: `${base}\n\n_Want a heads-up? Say "remind me about the ${(loan.name || "loan").split(" ")[0].toLowerCase()} payment".`+`_` };
      }
    }

    // ── Liability rate / frequency modification ────────────────────────────────
    // "change mortgage interest rate to 5.45%", "set car loan to biweekly",
    // "update home loan rate to 6.2% starting period 12"
    // Guarded so read-only questions ("what's my rate", "interest saved", "how much
    // interest will I pay") do NOT fall in here: require a mutation verb AND a target
    // value (a % or an explicit frequency word). "save"/"saved" never enters (that's the
    // savings report below). "what/how much" with no change verb never enters.
    const _hasMutVerb = /\b(change|update|set|switch|make|adjust|revise)\b/.test(lower);
    const _hasNewRate = /\d{1,2}(?:\.\d{1,3})?\s*%/.test(lower);
    const _hasFreqWord = /\b(biweekly|bi-weekly|weekly|monthly)\b/.test(lower);
    const _isReadOnly = /\b(what|how much|tell me|show|saved|saving|savings)\b/.test(lower) && !_hasMutVerb;
    if ((liabilities && liabilities.length > 0) &&
        /\b(mortgage|loan|liabilit|emi|debt|car loan|home loan)\b/.test(lower) &&
        /\b(rate|interest|biweekly|bi-weekly|weekly|monthly|frequency)\b/.test(lower) &&
        _hasMutVerb && (_hasNewRate || _hasFreqWord) && !_isReadOnly) {
      // Locate the target loan. _findLoan treats a unique name/class match as explicit
      // ("car loan" → the only car-class loan), so we don't re-ask when it's unambiguous.
      const _fl = _findLoan();
      const named = _fl.explicit ? _fl.loan : null;
      const byClass = _fl.loan;
      const loan = named || byClass || (liabilities.length === 1 ? liabilities[0] : null);

      // Frequency change
      const freqWant = /\bbi-?weekly\b/.test(lower) ? "biweekly" : /\bweekly\b/.test(lower) ? "weekly" : /\bmonthly\b/.test(lower) ? "monthly" : null;
      // Rate change: capture a percentage like 5.45 or 6.2%
      const rateMatch = lower.match(/(\d{1,2}(?:\.\d{1,3})?)\s*%/);
      const periodMatch = lower.match(/\b(?:period|month)\s*(\d{1,3})\b/) || lower.match(/\bstarting\s+(?:at\s+)?(?:period\s+)?(\d{1,3})\b/);

      if (!loan) {
        const names = liabilities.map(l => l.name || "loan").join(", ");
        return { text: `Which loan do you mean — ${names}? Try "change **${liabilities[0].name || "mortgage"}** rate to 5.5%".` };
      }
      if (!freqWant && !rateMatch) {
        return { text: `Tell me the new value — e.g. "change **${loan.name}** rate to **5.45%**" or "set **${loan.name}** to **biweekly**".` };
      }

      // With multiple loans, never silently mutate a class/default match — confirm which
      // one unless the user named it explicitly. ("mortgage" with 3 loans → ask.)
      if (!named && liabilities.length > 1) {
        const names = liabilities.map(l => l.name || "loan").join(", ");
        const tgt = (byClass || liabilities[0]).name || "that loan";
        const val = rateMatch ? `${rateMatch[1]}%` : freqWant;
        return { text: `You have ${liabilities.length} loans — **${names}**. Which one should I set to **${val}**?\n\ne.g. "change **${tgt}** rate to ${rateMatch ? rateMatch[1] + "%" : freqWant}".` };
      }

      // Apply the mutation immutably and re-amortize for the confirmation numbers.
      const applyAndReport = () => {
        let updated = { ...loan };
        let changeDesc = "";
        if (rateMatch) {
          const newRatePct = parseFloat(rateMatch[1]);
          const fromPeriod = periodMatch ? Math.max(0, parseInt(periodMatch[1], 10) - 1) : 0;
          const baseHist = (loan.history && loan.history.length)
            ? loan.history
            : (loan.annualInterestRate ? [{ effectiveFromPeriod: 0, annualInterestRate: parseFloat(loan.annualInterestRate) / 100 }] : []);
          const nextHist = [...baseHist.filter(h => h.effectiveFromPeriod !== fromPeriod), { effectiveFromPeriod: fromPeriod, annualInterestRate: newRatePct / 100 }]
            .sort((a, b) => a.effectiveFromPeriod - b.effectiveFromPeriod);
          updated = { ...updated, history: nextHist, ...(fromPeriod === 0 ? { annualInterestRate: String(newRatePct) } : {}) };
          changeDesc = `rate → **${newRatePct}%**${fromPeriod > 0 ? ` from period ${fromPeriod + 1}` : ""}`;
        }
        if (freqWant) {
          updated = { ...updated, paymentFrequency: freqWant };
          changeDesc = changeDesc ? `${changeDesc} · payments → **${freqWant}**` : `payments → **${freqWant}**`;
        }
        onSetLiabilities((liabilities || []).map(l => l.id === loan.id ? updated : l));
        const st = currentStatus(_liabToEngine(updated));
        const left = periodsToLabel(Math.max(0, st.payoffPeriod - st.elapsedPeriods), st.periodsPerYear);
        return `🏦 Updated **${loan.name || "loan"}** — ${changeDesc}.\n\nRe-amortized: balance **${fC(st.balanceNow)}**, payment **${fC(st.monthlyPayment)}**/${(updated.paymentFrequency || "monthly").slice(0,2)}, payoff in **${left}**, projected interest **${fC(st.totalInterest)}**.`;
      };
      return { text: applyAndReport() };
    }

    // ── Read-only loan info: rate / total interest (no mutation) ─────────────────
    // "what's my mortgage interest rate", "how much interest will I pay in total on the
    // home loan". These are questions, not changes — they must not hit the mutation handler.
    if (_liabList.length > 0 &&
        /\b(what|how much|tell me|show)\b/.test(lower) &&
        /\b(rate|interest)\b/.test(lower) &&
        !/\b(saved|saving|savings)\b/.test(lower) &&
        !/\d{1,2}(?:\.\d{1,3})?\s*%/.test(lower)) {
      const { loan, explicit } = _findLoan();
      const targets = (explicit && loan) ? [loan] : _liabList;
      const asksTotalInterest = /\b(total|in total|overall|altogether|lifetime|how much interest)\b/.test(lower) ||
                                /\binterest\b.*\bpay\b/.test(lower) || /\bpay\b.*\binterest\b/.test(lower);
      let lines = "";
      for (const l of targets) {
        const st = currentStatus(_liabToEngine(l));
        const ratePct = (rateAtPeriodPct(l));
        lines += asksTotalInterest
          ? `\n• **${l.name || "Loan"}** — projected total interest **${fC(st.totalInterest)}** (rate ${ratePct}%)`
          : `\n• **${l.name || "Loan"}** — interest rate **${ratePct}%**, payment ${fC(st.monthlyPayment)}/${(l.paymentFrequency||"monthly").slice(0,2)}`;
      }
      const head = asksTotalInterest ? `💸 **Projected interest**` : `📊 **Loan rate${targets.length > 1 ? "s" : ""}**`;
      return { text: `${head}${lines}` };
    }

    // ── Prepayment savings report ────────────────────────────────────────────────
    // "prepayment savings", "how much interest have I saved", "interest saved on my mortgage"
    if (_liabList.length > 0 &&
        /\b(saved|saving|savings)\b/.test(lower) &&
        /\b(prepay|prepaid|interest|extra\s+payment|extra|early|payoff|pay\s*off)/.test(lower)) {
      const { loan, explicit } = _findLoan();
      const targets = (explicit && loan) ? [loan] : _liabList;
      let lines = "", totalSaved = 0, any = false;
      for (const l of targets) {
        const eng = _liabToEngine(l);
        const extras = eng.extraPayments || [];
        if (!extras.length) continue;
        any = true;
        const withExtra = currentStatus(eng);
        const base = currentStatus({ ...eng, extraPayments: [] });
        const intSaved = Math.max(0, base.totalInterest - withExtra.totalInterest);
        const perSaved = Math.max(0, base.payoffPeriod - withExtra.payoffPeriod);
        totalSaved += intSaved;
        const paidExtra = extras.reduce((s, e) => s + (e.amount || 0), 0);
        lines += `\n• **${l.name || "Loan"}** — ${extras.length} prepayment${extras.length > 1 ? "s" : ""} totalling ${fC(paidExtra)} → interest saved **${fC(intSaved)}**, payoff **${periodsToLabel(perSaved, withExtra.periodsPerYear)} sooner**`;
      }
      if (!any) {
        const nm = (targets[0]?.name || "the mortgage");
        return { text: `No prepayments recorded yet on ${targets.length === 1 ? `**${nm}**` : "your loans"}. 🏦\n\nLog one any time — say "pay an extra 500 on ${nm.split(" ")[0].toLowerCase()}" — and I'll track the interest saved here.` };
      }
      return { text: `💰 **Prepayment savings**${lines}${targets.length > 1 && any ? `\n\n**Total interest saved so far: ${fC(totalSaved)}**` : ""}` };
    }

    // ── Predictive next-month headroom audit ────────────────────────────────────
    // "analyze next month's projections", "how much room next month if I add $400",
    // "check affordable headroom for next month"
    if (/\b(next month|forecast|projection|projections|headroom|forward|predict|upcoming month)\b/.test(lower) ||
        (/\bafford|room\b/.test(lower) && /\bnext\b/.test(lower))) {
      // Next calendar month relative to the app's "today".
      let pMo = nowMo + 1, pYr = nowYr;
      if (pMo > 11) { pMo = 0; pYr += 1; }

      // 1) Projected income — prefer the plan for next month, else this month's actual, else
      //    a rolling 3-month average of earnings (validated base salaries dominate this).
      const planNext = (typeof plan !== "undefined" && plan?.[pYr]?.[pMo]?.earn) ? Object.values(plan[pYr][pMo].earn).reduce((s, v) => s + (parseFloat(v) || 0), 0) : 0;
      const earnThis = secSum(data, nowYr, nowMo, "earn");
      let earnRoll = 0, earnN = 0;
      for (let i = 0; i < 3; i++) { let m = nowMo - i, y = nowYr; if (m < 0) { m += 12; y--; } const e = secSum(data, y, m, "earn"); if (e > 0) { earnRoll += e; earnN++; } }
      earnRoll = earnN ? earnRoll / earnN : 0;
      const projIncome = planNext || earnThis || earnRoll;

      // 2) Fixed outlays — recurring liability EMIs for next month (auto-streamed from the engine).
      const liabMap = liabilities && liabilities.length ? liabilityExpensesForMonth(liabilities, pYr, pMo) : {};
      const fixedDebt = Object.values(liabMap).reduce((s, v) => s + (parseFloat(v) || 0), 0);

      // 3) Discretionary spend velocity — rolling 3-month average of NON-liability expenses.
      let expRoll = 0, expN = 0;
      for (let i = 0; i < 3; i++) {
        let m = nowMo - i, y = nowYr; if (m < 0) { m += 12; y--; }
        const md2 = getMD(data, y, m)?.exp || {};
        const total = Object.entries(md2).reduce((s, [k, v]) => s + (k.startsWith("liab_") ? 0 : (parseFloat(v) || 0)), 0);
        if (total > 0) { expRoll += total; expN++; }
      }
      const discretionary = expN ? expRoll / expN : 0;

      // 4) Optional hypothetical expense the user is testing ("...if I add a $400 expense").
      const addMatch = lower.match(/(?:add|adding|with|extra|plus|spend)\D{0,12}?[$₹]?\s*(\d[\d,]*(?:\.\d+)?)/);
      const hypothetical = addMatch ? parseFloat(addMatch[1].replace(/,/g, "")) : 0;

      const projExpense = fixedDebt + discretionary + hypothetical;
      const headroom = projIncome - projExpense;
      const daysNext = new Date(pYr, pMo + 1, 0).getDate();
      const perDay = headroom > 0 ? headroom / daysNext : 0;

      const card = {
        kind: "headroom",
        monthLabel: `${MONTHS_FULL[pMo]} ${pYr}`,
        projIncome, fixedDebt, discretionary, hypothetical, projExpense, headroom, perDay, daysNext,
      };
      const verdict = headroom >= 0
        ? `You're projected to have **${fC(headroom)}** of headroom next month (~${fC(perDay)}/day).`
        : `Heads up — next month projects a **${fC(Math.abs(headroom))}** shortfall. Trim discretionary spend or defer the new cost.`;
      const hypoLine = hypothetical ? ` after the extra ${fC(hypothetical)} you mentioned,` : "";
      return {
        text: `🔮 **${MONTHS_FULL[pMo]} ${pYr} projection**${hypoLine ? `${hypoLine}` : ""}\n\n${verdict}`,
        card,
      };
    }

    // ── Net worth — sum portfolio MV + invested totals minus current credit-card / loan balances
    if (/\b(net worth|networth|total wealth|total assets?|how (rich|wealthy)|how much (i|we) (have|own)|all my money|total money|my wealth|our wealth|asset.*liability|liability.*asset)\b/.test(lower) ||
        /^(net worth|networth|wealth|assets)$/.test(trimmedLower)) {
      const portMV = (port || []).reduce((s, p) => s + (p.mvCAD || 0), 0);
      // YTD invested
      let ytdInv = 0;
      for (let m = 0; m <= nowMo; m++) ytdInv += secSum(data, nowYr, m, "inv");
      // YTD credit card + loan balances (proxy for debt)
      const debtCats = (cats.exp || []).filter(c => /loan|credit|emi|debt/i.test(c.n));
      let ytdDebt = 0;
      for (let m = 0; m <= nowMo; m++) for (const c of debtCats) ytdDebt += parseFloat(getMD(data, nowYr, m)?.exp?.[c.k] || 0);
      const estimated = portMV + ytdInv - ytdDebt;
      return { text: `💎 **Net Worth (rough estimate)**\n\n• Portfolio market value: **${fC(portMV)}**\n• YTD invested + saved: **${fC(ytdInv)}**\n• YTD credit card / loan flow: **${fC(ytdDebt)}**\n\n**Approx total: ${fC(estimated)}**\n\n_Note: this is a rough indicator from your logged data, not an accounting figure._` };
    }

    // ── Portfolio: conversational stock adding
    if (/\b(portfolio|stock|share|holding|ticker)\b/.test(lower) && /\b(add|buy|log|record|track|invest)\b/.test(lower)) {
      const STOP_WORDS = ["ADD","BUY","LOG","TO","THE","MY","AT","IN","OF","AND","OR","A","AN","FOR","STOCK","SHARE","SHARES","PORTFOLIO","HOLDING","TICKER","INVEST","RECORD","TRACK"];
      const allCaps = text.match(/\b[A-Z]{1,5}\b/g) || [];
      const ticker = allCaps.find(w => !STOP_WORDS.includes(w)) || "";
      const posMatch = lower.match(/\b(\d+(?:\.\d+)?)\s*(?:shares?|units?|qty|shr)/i);
      const priceMatch = lower.match(/(?:at|@|price|for|each|per)\s*[$₹]?\s*(\d+(?:\.\d+)?)/i);
      const numMatches = lower.match(/\b\d+(?:\.\d+)?\b/g) || [];
      const pos = posMatch ? parseFloat(posMatch[1]) : (ticker && numMatches[0] ? parseFloat(numMatches[0]) : 0);
      const avg = priceMatch ? parseFloat(priceMatch[1]) : (ticker && numMatches[1] ? parseFloat(numMatches[1]) : 0);

      if (!ticker) {
        setPendingSlot({ type: "port_ticker" });
        return { text: `Let's add a stock to your portfolio! 📈\n\nWhat's the **ticker symbol**?\n(e.g. AAPL, KILO, RELIANCE)` };
      }
      if (!pos) {
        setPendingSlot({ type: "port_shares", ticker });
        return { text: `Got it — **${ticker}**. How many shares, and at what buy price?\n\ne.g. "25 shares at 60" or just "25 60"` };
      }
      setPendingSlot({ type: "port_market", ticker, pos, avg });
      const priceStr = avg > 0 ? ` @ ${avg}` : "";
      return { text: `**${pos} shares** of **${ticker}**${priceStr}.\n\nIs this from **Canada (CAD/TSE)** or **India (INR/NSE)**?\n\nReply: "canada", "india", "us", or "other".` };
    }

    // ── Multi-month batch add: "add rent 2300 jan to april", "add rent jan - april 2300"
    {
      const _mN2 = ["january","february","march","april","may","june","july","august","september","october","november","december"];
      const _mS2 = ["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];
      const _allMPat2 = [..._mN2,..._mS2].join("|");
      // Connector is typo-tolerant: covers "to" slips ("ro", "tot", "t0"), "and", dashes,
      // and through/till/until variants — so "jan ro may" / "jan and may" register as ranges.
      const _CONN = "to|thro?u?gh|thru|til|till|until|untill|and|&|ro|tho|too|t0|tot|2|-|–|—";
      const _rangeRe = new RegExp(`\\b(${_allMPat2})\\b\\s*(?:${_CONN})\\s*\\b(${_allMPat2})\\b`,"i");
      const _rangeMatch = lower.match(_rangeRe);
      if (_rangeMatch && /\b(add|log|record|set|put)\b/.test(lower) && /\d/.test(lower) && !/\b(category|cat)\b/.test(lower)) {
        const _moIdx2 = (s) => {
          const sl = s.toLowerCase();
          const fi = _mN2.indexOf(sl);
          if (fi >= 0) return fi;
          return _mS2.indexOf(sl);
        };
        const m1 = _moIdx2(_rangeMatch[1]), m2 = _moIdx2(_rangeMatch[2]);
        if (m1 >= 0 && m2 >= 0) {
          const amt = _parseAmt(lower) || 0;
          if (amt > 0) {
            // Strip month range + amount words to get category hint
            const _catHintRaw = lower
              .replace(_rangeRe, " ")
              .replace(/\b(add|log|record|set|put|from|in|to|for|this|year|month)\b/g, " ")
              .replace(/\d[\d,.]*\s*(k|l|m|cr|lakh|lac|crore|thousand|million)?/gi, " ")
              .replace(/\s+/g, " ").trim();
            const _batchCat = _catHintRaw.length >= 2 ? _findCategoryForChat(_catHintRaw, cats) : null;
            if (_batchCat) {
              const startMo = Math.min(m1, m2), endMo = Math.max(m1, m2);
              const moCount = endMo - startMo + 1;
              const addedLabels = [];
              for (let mi = startMo; mi <= endMo; mi++) {
                const bYr = mi > nowMo ? nowYr - 1 : nowYr;
                addedLabels.push(MONTHS[mi] + " " + bYr);
                onSetDataFor(bYr, mi, _batchCat.sec, _batchCat.k, String(amt));
              }
              return { text: `✅ Added **${fC(amt)}** to **${_batchCat.n}** for ${moCount} months:\n${addedLabels.map(l => `• ${l}`).join("\n")}` };
            }
            return { text: `Got the range **${MONTHS[m1]}–${MONTHS[m2]}** and amount **${fC(amt)}**. Which category?\n\ne.g. "add rent ${Math.round(amt)} jan to ${MONTHS[m2]}"` };
          }
        }
      }
    }

    // ── Add a new category
    if (/\b(add|create|new|make)\b/.test(lower) && /\b(category|cat|section|entry type|type)\b/.test(lower)) {
      // Check if name and section are already in the message
      const stripped = lower.replace(/\b(add|create|new|make)\b/, "").replace(/\b(category|cat|entry type|type)\b/, "").trim();
      const secMatch = stripped.match(/\b(?:in|under|for|to)\s+(earn|income|spend|expense|exp|invest|investment|saving)\b/i);
      let inlineSec = null;
      if (secMatch) {
        const sw = secMatch[1].toLowerCase();
        inlineSec = /earn|income/.test(sw) ? "earn" : /spend|expense|exp/.test(sw) ? "exp" : "inv";
      }
      const catName = secMatch ? stripped.slice(0, secMatch.index).trim() : stripped;
      if (catName && catName.length >= 2 && inlineSec) {
        const key = catName.toLowerCase().replace(/[^a-z0-9]/g, "_").slice(0, 18) + "_" + Date.now().toString(36).slice(-4);
        const secLabel = { earn:"Earnings", exp:"Expenses", inv:"Investments" }[inlineSec];
        return {
          text: `✅ Added **${catName}** to your **${secLabel}** categories!\n\nYou can now log entries for it from the tab or just tell me here.`,
          action: () => onAddCat && onAddCat(inlineSec, { k: key, n: catName, i: "plus", lim: null }),
        };
      }
      setPendingSlot({ type: "cat_name" });
      return { text: `Sure! What should we call this new category?\n\ne.g. "Side Hustle", "Gym Membership", "Car Loan"` };
    }

    // ── Delete a category
    if (/\b(delete|remove|drop)\b/.test(lower) && /\b(category|cat)\b/.test(lower)) {
      const hint = lower.replace(/\b(delete|remove|drop|category|cat)\b/g, " ").replace(/\s+/g, " ").trim();
      const found = hint.length >= 2 ? _scoredCategories(hint, cats)[0] : null;
      if (!found || found._score < 1.5) {
        setPendingSlot({ type: "cat_delete_name" });
        return { text: `Which category would you like to delete?\n\ne.g. "rent", "gym", "car loan"\n\nType a category name.` };
      }
      const sec = cats.earn?.some(c=>c.k===found.k) ? "earn" : cats.inv?.some(c=>c.k===found.k) ? "inv" : "exp";
      setPendingSlot({ type: "cat_delete_confirm", cat: found, sec });
      return { text: `Are you sure you want to delete **${found.n}**?\n\nThis removes it from your categories (existing entries are kept in data).\n\nReply **"yes"** to confirm or **"no"** to cancel.` };
    }

    // ── How-to guide: "how to add income", "how to add category", "how do I log expenses"
    if (/\b(how\s+(to|do\s+i|can\s+i)|how\s+do\s+we)\b/.test(lower) && /\b(add|log|record|track|enter|set)\b/.test(lower)) {
      const isCategory = /\b(category|cat|type|section)\b/.test(lower);
      const isSec = /\b(income|earn|salary)\b/.test(lower) ? "earn" : /\b(invest|investment|saving)\b/.test(lower) ? "inv" : "exp";
      if (isCategory) {
        return { text: `➕ **How to add a category:**\n\n1. Say **"add category [name] in [section]"** — e.g. "add category Gym in expenses"\n2. Or just say **"add category"** and I'll guide you step by step\n3. Or go to **Settings → Categories** to manage them visually\n\nSections: **earn** (Income), **spend** (Expenses), **invest** (Investments)` };
      }
      const secLabel = isSec === "earn" ? "income" : isSec === "inv" ? "investments" : "expenses";
      const example  = isSec === "earn" ? `"${salName} 5000"` : isSec === "inv" ? `"${invName} 500"` : `"${expName} 2300"`;
      return { text: `📝 **How to log ${secLabel}:**\n\n• **Quick:** Just type the name + amount — ${example}\n• **Specific month:** "add ${expName} 2300 in March"\n• **Multi-month:** "add ${expName} 2300 jan to april"\n• **With action verb:** "add rent 2300" or "set rent 2300"\n• **Via tab:** Tap **${isSec === "earn" ? "Earn" : isSec === "inv" ? "Invest" : "Spend"}** tab → tap any category row\n\nTip: I understand typos, so "${expName.split(" ")[0].slice(0,-1)}t ${Math.round(Math.random()*1000+500)}" still works! 😊` };
    }

    // ── Conceptual FAQ — accurate answers to the common "how does X work?" questions,
    // grounded in how the app actually behaves. Checked before the generic app overview.
    if (!/\d/.test(lower) || /\b(stale|grace|how long|how often)\b/.test(lower)) {
      // FX staleness
      if (/\b(stale|fx|exchange rate|cad\/?inr|currency rate)\b/.test(lower) && /\b(stale|how long|when|refresh|update|cache|old)\b/.test(lower)) {
        return { text: `💱 **About the FX rate**\n\nThe CAD/INR rate is cached in app state and tagged **⚠ stale** once it wasn't fetched today (i.e. the stored date ≠ today). It refreshes when you open Settings and tap the FX chip, and on the scheduled live-price fetch windows. It uses interbank mid-market rates — it doesn't model bank conversion spreads, so treat it as indicative.` };
      }
      // Dopamine buffer / impulse
      if (/\b(dopamine|impulse|24[- ]?hour|wishlist|cooling)\b/.test(lower)) {
        return { text: `🧠 **24-Hour Dopamine Buffer** (Flow tab)\n\nDrop a tempting purchase in and it's held for 24h instead of logged. While it's in the buffer it is **not** subtracted from your "Left to spend" — it only becomes a real expense if you confirm it after the countdown. The opportunity-cost note (e.g. "= X days of mortgage interest") is derived from your logged loan interest, to make the trade-off concrete.` };
      }
      // Family sync / collision
      if (/\b(collision|conflict|same time|both.*add|simultaneous|merge|two devices|partner.*add|overwrite)\b/.test(lower)) {
        return { text: `👨‍👩‍👧 **Family sync & collisions**\n\nEach device edits locally first. The shared \`ZyncFin-Family.json\` on Drive uses an **editor lock** — only the lock-holder pushes, and changes are **merged** (not blindly overwritten) when they reconnect. If you both edit fully offline, the merge reconciles per-category on next sync rather than dropping one side's data.` };
      }
      // Encryption
      if (/\b(encrypt|encryption|aes|secure|enclave|passphrase|key)\b/.test(lower)) {
        return { text: `🔐 **Encryption**\n\nThe family Drive file is encrypted client-side with **AES-GCM**, with the key derived from the passphrase you share with your spouse out-of-band. Plain text never leaves your device unencrypted, and the session/credentials live in the iOS secure storage (Preferences/Keychain), not in localStorage.` };
      }
      // Face ID grace window
      if (/\b(face\s?id|biometric|grace|unlock)\b/.test(lower) && /\b(how long|grace|window|again|re-?check|expire|12)\b/.test(lower)) {
        return { text: `🛡️ **Face ID grace window**\n\nAfter you unlock, ZyncFin won't re-challenge for biometrics for **12 hours** of activity — so a quick reopen or refresh doesn't nag you, while a real idle gap still re-locks. You can toggle Face ID from the Hub, or just tell me "enable Face ID".` };
      }
      // Offline / guest data sovereignty
      if (/\b(offline|guest|local|leave my (phone|device)|data sovereignty|localstorage|private)\b/.test(lower) && /\b(leave|local|stay|stored|store|safe|private|where|data)\b/.test(lower)) {
        return { text: `🔒 **Offline / guest mode**\n\nIn Run-Offline (guest) mode your data is stored only in on-device \`localStorage\` — nothing is sent to Google Drive. If you later sign in with Google, your local data **merges** into the cloud file rather than being wiped. All parsing and forecasting here runs fully on-device.` };
      }
      // Tax export
      if (/\b(tax)\b/.test(lower) && /\b(export|exporter|runway|bundle|cra|deduct|deductible|filing|csv)\b/.test(lower)) {
        return { text: `📑 **Tax export**\n\nUse **Hub → Backup → Export CSV** to generate a spreadsheet of your ledger for any month / year / custom range — that's the data you'd hand to an accountant or filing tool. Category-level deductible tagging (e.g. Day Care for CRA) is on the roadmap; for now, export the CSV and filter the relevant rows. Guest users can export locally without Drive.` };
      }
    }

    // ── App explanation / guidance
    if (/\b(what.*app|what.*this|what.*zync|app.*do|how.*work|how.*use|benefit|feature|guide|explain|about this|about my|my finances)\b/.test(lower) && !/\d/.test(lower)) {
      const allCatText = invCats.map(c => (c.n + " " + c.k).toLowerCase()).join(" ");
      const isCA = /tfsa|rrsp|fhsa/.test(allCatText);
      const isIN = /\bppf\b|\blic\b|\bnps\b|\bepf\b|\bulip\b/.test(allCatText);
      const isUS = /401k|roth|\bira\b|\bhsa\b/.test(allCatText);
      const isUK = /\bisa\b|\bsipp\b/.test(allCatText);
      const acctList = isCA ? "RRSP, TFSA, FHSA" : isIN ? "PPF, LIC, NPS, EPF" : isUS ? "401k, IRA, HSA" : isUK ? "ISA, SIPP" : invCats.slice(0,3).map(c=>c.n).join(", ") || "investment accounts";
      const retirementLine = isIN ? "Plan for retirement with PPF/NPS milestones" : isCA ? "Plan for retirement with RRSP/TFSA tracking" : isUS ? "Plan for retirement with 401k/IRA tracking" : "Plan for retirement with investment milestones";
      return { text: `**ZyncFin** is your family finance tracker 📊\n\n**What it does:**\n• Track monthly **income, expenses & investments** for you and your spouse\n• Monitor accounts like ${acctList}\n• Track your **stock portfolio** with live prices\n• Set **spending limits** and see alerts\n• Yearly and monthly trend analysis\n\n**Benefits:**\n• Know exactly where your money goes\n• ${retirementLine}\n• Both spouses' finances in one place\n\n**How to use:**\n• Tap **Earn / Spend / Invest** tabs to log entries\n• Or just tell me — "${expName} 2300" or "${salName} 5000"\n• **Portfolio tab** — add stocks with live values\n• **Yearly tab** — 12-month overview\n\nAsk me anything! 😊` };
    }

    // ── Liability / loan queries — reads the per-user liability store directly.
    // Only intercept when the user actually has tracked loans, OR the phrasing is clearly
    // about the amortization tracker (so the expense-based "total debt" estimate below
    // still answers when nothing is tracked yet).
    const _liabsForQuery = ls.get(`aaFamLiab_${user}`) || [];
    const _liabTrackerPhrase = /\b(mortgage|liabilit|amortization|amortisation|prepay|prepayment|payoff|pay off|emi)\b/.test(lower);
    if ((/\b(loan|loans|mortgage|liabilit|debt|emi|car loan|payoff|pay off|amortization|amortisation|prepay|prepayment|balance owed|outstanding)\b/.test(lower)) &&
        (_liabsForQuery.length > 0 || _liabTrackerPhrase)) {
      const liabs = _liabsForQuery;
      if (!liabs.length) {
        return { text: `You don't have any loans tracked yet. 🏦\n\nAdd one in the **Flow tab → Liabilities → ＋ Add loan** — mortgage, car loan, or a personal line. I'll then track the amortization, payoff date, and any prepayment savings.` };
      }
      // Optionally target a specific loan — by name keyword OR by class word
      // ("car"/"mortgage"/"home"). _findLoan resolves a unique class match as explicit,
      // so "when will the car loan be paid off" targets just the car loan.
      const byName = liabs.find(l => l.name && lower.includes(l.name.toLowerCase().split(" ")[0]));
      const fl = _findLoan();
      const named = byName || (fl.explicit ? fl.loan : null);
      const targets = named ? [named] : liabs;
      let totalBal = 0, totalInt = 0;
      let lines = "";
      for (const l of targets) {
        const st = currentStatus(_liabToEngine(l));
        totalBal += st.balanceNow; totalInt += st.totalInterest;
        const left = periodsToLabel(Math.max(0, st.payoffPeriod - st.elapsedPeriods), st.periodsPerYear);
        lines += `\n• **${l.name || "Loan"}** — balance ${fC(st.balanceNow)}, ${fC(st.monthlyPayment)}/${(l.paymentFrequency||"monthly").slice(0,2)}, payoff in ${left}`;
      }
      const header = named
        ? `🏦 **${named.name}**`
        : `🏦 **Your liabilities** (${liabs.length})\n\nTotal outstanding: **${fC(totalBal)}** · projected interest **${fC(totalInt)}**`;
      return { text: `${header}${lines}\n\n_Tip: in the Flow tab, enter more than the scheduled payment on a loan to log a prepayment and see interest saved._` };
    }

    // ── Export / CSV / backup guidance (stands alone — doesn't need the word "settings")
    if (/\b(export|csv|backup|back up)\b/.test(lower) ||
        (/\bdownload\b/.test(lower) && /\b(data|spreadsheet|ledger|transactions?)\b/.test(lower))) {
      const isTax = /\btax\b/.test(lower);
      return { text: `📑 **${isTax ? "Tax export" : "Export / Backup"}**\n\nGo to **Hub → Backup**:\n• **Export CSV** — a spreadsheet of your ledger for any **month / year / custom range** (that's what you'd hand an accountant or import into Excel${isTax ? "/your tax tool" : ""}).\n• **Export JSON** — a full snapshot you can restore later.\n• **Restore** — load a snapshot back.\n\n${isGuest ? "You're in offline/guest mode — exports save locally to this device, no Google Drive needed." : "Exports save to your device via the share sheet; cloud backup syncs separately to Google Drive."}` };
    }

    // ── Hub / settings how-to guidance
    if (/\b(hub|settings?|preference|configure|setup|set up)\b/.test(lower) &&
        /\b(change|how|where|set|update|edit|enable|turn|switch|customize|customise|export|backup|currency|theme|accent|face id|biometric|colou?r)\b/.test(lower)) {
      return { text: `⚙️ **Hub (settings) quick guide**\n\nTap the **Hub** tab, then:\n• **Personal Info** — your name, spouse name, date of birth\n• **Currency** — base currency + the conversion-mirror currency (e.g. CAD → INR/USD) and live FX\n• **Accent Colors** — pick a highlight colour per section (Pulse / Flow / Vault / Hub)\n• **Theme** — Light / Dark / Auto\n• **Face ID** — toggle biometric quick-unlock\n• **Backup** — export a JSON snapshot, or a **CSV** for any month / year / custom range, and restore\n• **Family Sharing** — share an encrypted workspace with your spouse\n\nSwipe right (or tap ‹) to go back to the Hub. The app version shows at the bottom of the Hub.` };
    }

    // ── Spouse / personal info queries
    if (/\b(spouse|wife|husband|partner|better half)\b/.test(lower) && /\b(name|who|what|called|call)\b/.test(lower)) {
      if (spouseName) return { text: `Your spouse's name is **${spouseName}** 😊` };
      return { text: `I don't have a spouse name on file. You can add it in Settings → Personal Info → Edit.` };
    }
    if (/\b(my name|who am i|what.*my name|what.*called)\b/.test(lower))
      return { text: `You're **${displayName}**! 😊` };

    // ── Joke / quote
    if (/\b(joke|funny|laugh|cheer|motivate?|quote|fun fact|inspire|entertain)\b/.test(lower))
      return { text: _pickRandom(CHAT_QUOTES) };

    // ── Help
    if (/\b(help|what can you|commands|how to use)\b/.test(lower))
      return { text: `Here's what I can do:\n\n📝 **Add entries:**\n• "${salEx}" or "${expName} 2300"\n• "paid ${_eName(expCat2) || expName} 150" or "${invEx}"\n\n🔄 **Change values:**\n• "change ${expName} to 2360"\n• "set ${myEx} ${salName} to 5800"\n\n🗑 **Delete entries:**\n• "clear ${expName}" or "undo ${invName}"\n\n📊 **Query:**\n• "how much is ${_eName(expCat2) || expName}?"\n• "${expName} trend" or "top 3 expenses"\n• "what % goes to ${expName}?"\n\n📈 **Analysis:**\n• "how am I doing?" or "budget health"\n• "spending trend" or "6 month overview"\n• "daily spending" or "combined income"` };

    // ── Budget health check
    if ((/\b(budget health|budget check|budget status|over budget|on budget|all limits|limit check|overspent|overspending|budget analysis|budget breakdown|budget overview|budget situation|budget looking|my budget|check.*budget|budget.*check|am i.*budget|are we.*budget|budget summary)\b/.test(lower) ||
         /^budget$/.test(lower) || /^(show|check|my|our)\s+budget$/.test(lower)) &&
        !/\b(set|update|change)\b/.test(lower))
      return { text: _chatBudgetHealth(data, cats, tYr, tMo, lims) };

    // ── Smart reminders: "what should I log", "reminders", "what to add today"
    // Exclude loan-payment reminders (handled above) and "remind me about X"
    if (/\b(what.*log|should i log|what.*add.*today|reminders?|remind me|to.*do.*list|pending.*entries?|missing.*entries?|what.*missing|not.*logged|haven.*logged)\b/.test(lower) &&
        !/\b(add|set|record)\b/.test(lower) &&
        !/\b(mortgage|loan|liabilit|emi|payment|debt|car|home|pay)\b/.test(lower)) {
      const rems = _getSmartReminders(data, cats, nowYr, nowMo);
      const curMonthLabel = MONTHS_FULL[nowMo] + " " + nowYr;
      if (!rems.length) return { text: `✅ **All caught up for ${curMonthLabel}!**\n\nNo recurring entries seem to be missing. Great job staying on top of your finances! 🎉` };
      let msg = `📋 **Pending for ${curMonthLabel}**\n\nBased on your past ${rems[0].streak} months, these look missing:\n\n`;
      rems.slice(0, 8).forEach(r => {
        msg += `• **${r.name}** (${r.secLabel}) — usually ~${fC(r.avg)}\n`;
      });
      msg += `\nTap or say the name + amount to log it. e.g. "${rems[0].name.split(" ")[0]} ${Math.round(rems[0].avg)}"`;
      return { text: msg.trim() };
    }

    // ── Summary / overview — also catches "savings rate", "financial health"; yearly summary → YTD
    if (/\b(how.*doing|how.*\bwe\b.*(doing|going|stand)|how.*family|how.*financ|status|report|summary|overview|snapshot|wealth|net worth|balance\s*check|money\s*check|savings?\s*rate|saving\s*rate|financial\s*health|financial\s*status|financial\s*summary|financial\s*dashboard|overall|overall summary|big\s*picture|dashboard|family.*doing|family.*status)\b/.test(lower) &&
        !/\b(owe|owed|debt|loan|loans|mortgage)\b/.test(lower) &&
        !/\b(cash|tfsa|rrsp|fhsa|ppf|lic|nps|epf|401k|pension)\b/.test(lower) &&
        !/\b(6|six).?month\b/.test(lower) &&
        !/\b(q[1-4]|quarter|quarterly)\b/.test(lower) &&
        !/\b(income|earn|expenses?|spend|invest)\b/.test(lower)) {
      if (isYearQuery) {
        // "yearly summary" / "annual summary" → full YTD view
        let yrEarn = 0, yrExp = 0, yrInv = 0;
        for (let m = 0; m <= tMo; m++) { yrEarn += secSum(data, tYr, m, "earn"); yrExp += secSum(data, tYr, m, "exp"); yrInv += secSum(data, tYr, m, "inv"); }
        const yrCash = yrEarn - yrExp - yrInv;
        const savRate = yrEarn > 0 ? Math.round(((yrEarn - yrExp) / yrEarn) * 100) : 0;
        const invRate = yrEarn > 0 ? Math.round((yrInv / yrEarn) * 100) : 0;
        return { text: `📅 **Yearly Summary — Jan–${MONTHS[tMo]} ${tYr}**\n\n💰 Income:   ${fS(yrEarn)}\n🛒 Expenses: ${fS(yrExp)}\n📈 Invested: ${fS(yrInv)}\n💵 Net cash: ${fS(yrCash)}\n\n🎯 Savings rate: **${savRate}%**\n📦 Investment rate: **${invRate}%**` };
      }
      return { text: _chatSummary(data, cats, tYr, tMo, cfg) };
    }

    // ── Savings goal: "save 20k by December", "savings goal", "am I on track", "goal progress"
    if (/\b(savings? goal|saving goal|set.*goal|goal.*of|goal progress|reach.*goal|save.*\d.*(by|before|until)|goal.*\d|savings? target|financial goal)\b/.test(lower) &&
        !/\b(savings? rate|saving rate)\b/.test(lower) && !/\b(add|log|record|set\s+\w+\s+\d)\b/.test(lower)) {
      const amtMatch = lower.match(/\b(\d[\d,]*(?:\.\d+)?)\s*(k|l|m|cr|lakh|lac|crore|thousand|million)?\b/i);
      let goalAmt = 0;
      if (amtMatch) {
        const _b = parseFloat(amtMatch[1].replace(/,/g,"")), _s = (amtMatch[2]||"").toLowerCase();
        goalAmt = _s==="k"||_s==="thousand"?_b*1000:_s==="l"||_s==="lakh"||_s==="lac"?_b*100000:_s==="m"||_s==="million"?_b*1000000:_s==="cr"||_s==="crore"?_b*10000000:_b;
      }
      const gEarn = secSum(data, tYr, tMo, "earn");
      const gExp  = secSum(data, tYr, tMo, "exp");
      const monthlySav = gEarn - gExp;
      if (!goalAmt) {
        const savRate = gEarn > 0 ? Math.round((monthlySav / gEarn) * 100) : 0;
        return { text: `🎯 **Savings Tracker — ${moLabel}**\n\nMonthly savings: **${fS(monthlySav)}**\n📊 Savings rate: **${savRate}%**\n📅 Annualized: **${fS(monthlySav * 12)}**\n\nSet a goal: "save 50k by December" or "goal of 20000"` };
      }
      if (monthlySav <= 0) {
        return { text: `🎯 **Goal: ${fS(goalAmt)}**\n\n⚠️ You're currently spending more than you earn. Build some savings first.\n\nEarning: ${fS(gEarn)} | Spending: ${fS(gExp)}` };
      }
      const monthsNeeded = Math.ceil(goalAmt / monthlySav);
      const targetDate = new Date(tYr, tMo + monthsNeeded, 1);
      const targetMo = targetDate.getMonth(), targetYr = targetDate.getFullYear();
      const _mn = ["january","february","march","april","may","june","july","august","september","october","november","december"];
      const _ms = ["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];
      let deadlineMo = null;
      for (let i = 0; i < 12; i++) { if (lower.includes(_mn[i]) || new RegExp("\\b"+_ms[i]+"\\b").test(lower)) { deadlineMo = i; break; } }
      let msg = `🎯 **Savings Goal: ${fS(goalAmt)}**\n\n💰 Monthly savings: **${fS(monthlySav)}** (${fS(gEarn)} − ${fS(gExp)})\n📅 At this rate: **${monthsNeeded} months** → ${MONTHS_FULL[targetMo % 12]} ${targetYr}`;
      if (deadlineMo != null) {
        const deadlineYr = deadlineMo < tMo ? tYr + 1 : tYr;
        const mLeft = (deadlineYr - tYr) * 12 + (deadlineMo - tMo);
        const projected = monthlySav * mLeft;
        const gap = goalAmt - projected;
        msg += `\n\n🗓 By **${MONTHS_FULL[deadlineMo]} ${deadlineYr}** (${mLeft} months):\n  Projected: **${fS(projected)}**\n  `;
        msg += gap <= 0 ? `✅ **On track!** (surplus ${fS(Math.abs(gap))})` : `⚠️ Short by **${fS(gap)}** — need **${fS(Math.ceil(gap/mLeft))}/month more**`;
      }
      return { text: msg };
    }

    // ── Quarterly breakdown: "Q1 expenses", "second quarter income", "quarterly summary"
    if (/\b(q1|q2|q3|q4|first quarter|second quarter|third quarter|fourth quarter|quarterly breakdown|quarterly summary|quarterly report|quarterly income|quarterly expenses|quarterly invest|quarterly overview)\b/.test(lower)) {
      const qMap = { q1:1, first:1, q2:2, second:2, q3:3, third:3, q4:4, fourth:4 };
      const qMatch = lower.match(/\b(q1|q2|q3|q4|first|second|third|fourth)\b/);
      const qNum = qMatch ? qMap[qMatch[1]] : null;
      const qYr = isYearQuery && /\b(last year|previous year)\b/.test(lower) ? tYr - 1 : tYr;
      if (qNum) {
        const qStart = (qNum - 1) * 3;
        const qMonths = [qStart, qStart+1, qStart+2];
        const qLabels = qMonths.map(m => MONTHS[m]).join("–");
        let qEarn = 0, qExp = 0, qInv = 0;
        qMonths.forEach(m => { qEarn += secSum(data, qYr, m, "earn"); qExp += secSum(data, qYr, m, "exp"); qInv += secSum(data, qYr, m, "inv"); });
        const qCash = qEarn - qExp - qInv;
        const savRate = qEarn > 0 ? Math.round(((qEarn - qExp) / qEarn) * 100) : 0;
        let msg = `📅 **Q${qNum} Summary — ${qLabels} ${qYr}**\n\n💰 Income:   ${fS(qEarn)}\n🛒 Expenses: ${fS(qExp)}\n📈 Invested: ${fS(qInv)}\n💵 Net cash: ${fS(qCash)}`;
        if (qEarn > 0) msg += `\n\n🎯 Savings rate: **${savRate}%**`;
        return { text: msg };
      }
      // All quarters
      const quarters = [[0,1,2],[3,4,5],[6,7,8],[9,10,11]];
      let msg = `📅 **Quarterly Breakdown — ${qYr}**\n\n`;
      let hasAny = false;
      quarters.forEach((months, qi) => {
        const maxM = months[2];
        if (qYr >= nowYr && maxM > nowMo) return;
        let qEarn = 0, qExp = 0, qInv = 0;
        months.forEach(m => { qEarn += secSum(data, qYr, m, "earn"); qExp += secSum(data, qYr, m, "exp"); qInv += secSum(data, qYr, m, "inv"); });
        if (qEarn === 0 && qExp === 0 && qInv === 0) return;
        hasAny = true;
        const ql = months.map(m => MONTHS[m]).join("–");
        const savR = qEarn > 0 ? Math.round(((qEarn - qExp) / qEarn) * 100) : 0;
        msg += `**Q${qi+1}** (${ql}): in ${fS(qEarn)}, out ${fS(qExp)}, inv ${fS(qInv)} — ${savR}% saved\n`;
      });
      if (!hasAny) msg += `No data yet for ${qYr}.`;
      return { text: msg.trim() };
    }

    // ── Combined / family income: "combined income", "family income", "both salaries", "how much do we earn together"
    if (/\b(combined|family income|household income|joint income|both.*salary|all.*salary|total family|earn together|income together|both.*earn|all.*earn|our.*salary|our.*income|total.*income|how much.*earn|what.*we.*earn|what.*our.*income)\b/.test(lower) &&
        !/\b(add|log|record|set)\b/.test(lower) && !/\b(compare|comparison|vs|who)\b/.test(lower)) {
      const md = getMD(data, tYr, tMo);
      const earnItems = (cats.earn || [])
        .map(c => ({ name: c.n, val: parseFloat(md?.earn?.[c.k] || 0) }))
        .filter(c => c.val > 0).sort((a, b) => b.val - a.val);
      if (!earnItems.length) return { text: `No income logged for ${moLabel} yet.` };
      const exp = secSum(data, tYr, tMo, "exp");
      const inv = secSum(data, tYr, tMo, "inv");
      const cash = earn - exp - inv;
      let msg = `💰 **Family Income — ${moLabel}**\n\nTotal: **${fS(earn)}**\n\n`;
      earnItems.forEach(c => {
        const pct = earn > 0 ? Math.round((c.val / earn) * 100) : 0;
        msg += `• **${c.name}**: ${fC(c.val)} (${pct}%)\n`;
      });
      msg += `\n💸 After expenses & investments: **${fS(cash)}** remaining`;
      return { text: msg.trim() };
    }

    // ── Person income comparison: "who earns more", "my salary vs spouse", "compare our income"
    // Typo-tolerant: a fuzzy "earn-ish" word + a fuzzy "compare-ish" word also triggers, so
    // "wjo earns more", "who earn more", "whoo erns moar", "comapre our incom" all resolve.
    const _cmpWords = lower.split(/\s+/).filter(Boolean);
    const _cmpHas = (targets, thr = 0.74) => _cmpWords.some(w => w.length >= 2 && targets.some(t => w === t || _fuzzyScore(w, t) >= thr));
    const _cmpExact =
      /\b(who earns more|who makes more|whose salary is higher|whose income is more|whose salary|whose income)\b/.test(lower) ||
      (/\b(salary|income|earn)\b/.test(lower) && /\bvs\b/.test(lower) && /\b(spouse|wife|husband|partner|my|our)\b/.test(lower)) ||
      (/\b(compare|comparison)\b/.test(lower) && /\b(salary|income|earnings?)\b/.test(lower) && /\b(spouse|wife|husband|partner|both|our)\b/.test(lower)) ||
      (/\b(compare|comparison)\b/.test(lower) && /\b(our|both)\b/.test(lower) && /\b(income|salary|earn)\b/.test(lower));
    const _cmpFuzzy =
      _cmpHas(["earn", "earns", "earning", "earnings", "salary", "salaries", "income", "make", "makes"]) &&
      _cmpHas(["who", "whose", "more", "higher", "most", "compare", "comparison", "vs", "versus", "than", "between"]);
    if ((_cmpExact || _cmpFuzzy) && !/\b(add|log|record|set)\b/.test(lower)) {
      if (!spouseName) return { text: `I don't have a spouse configured. Add one in **Settings → Personal Info**.` };
      const pmd = getMD(data, tYr, tMo);
      let myEarn = 0, spEarn = 0, sharedEarn = 0;
      (cats.earn || []).forEach(c => {
        const v = parseFloat(pmd?.earn?.[c.k] || 0);
        // Attribution rules:
        //  • spouse-owned (o:spouse / spouse-name key)      → spouse
        //  • self-owned (o:self / user-name key)            → you
        //  • untagged but salary-type ("Salary","Paycheck") → you (a person's pay)
        //  • everything else untagged (Other Income, Employer Contrib, CRA, Interest,
        //    Dividends…)                                    → shared/common
        const isSalaryLike = /\b(salary|salaries|paycheck|pay\s?check|payslip|wage|wages|take\s?home)\b/i.test(c.n);
        if (_isSpouseCat(c)) spEarn += v;
        else if (_isSelfCat(c)) myEarn += v;
        else if (isSalaryLike) myEarn += v;
        else sharedEarn += v;
      });
      const pTotal = myEarn + spEarn + sharedEarn;
      const myPct  = pTotal > 0 ? Math.round((myEarn / pTotal) * 100) : 0;
      const spPct  = pTotal > 0 ? Math.round((spEarn / pTotal) * 100) : 0;
      const leader = myEarn >= spEarn ? displayName : spouseName;
      // If we only matched via fuzzy (the user mistyped), confirm what we understood.
      let msg = (!_cmpExact && _cmpFuzzy) ? `_Did you mean **"who earns more?"** — here's the comparison:_\n\n` : "";
      msg += `💰 **Income Comparison — ${moLabel}**\n\n`;
      msg += `👤 **${displayName}**: ${fS(myEarn)} (${myPct}%)\n`;
      msg += `👤 **${spouseName}**: ${fS(spEarn)} (${spPct}%)\n`;
      if (sharedEarn > 0) msg += `📦 **Shared/Other**: ${fS(sharedEarn)} (${100 - myPct - spPct}%)\n`;
      msg += `\nCombined: **${fS(pTotal)}**\n`;
      if (myEarn === 0 && spEarn === 0) msg += `\n⚠️ No person-specific income logged for ${moLabel} yet.`;
      else msg += myEarn === spEarn ? `\n📊 Equal contribution!` : `\n📊 **${leader}** earns more this month.`;
      return { text: msg };
    }

    // ── Explain change: "what changed", "why did expenses go up", "biggest movers"
    if ((/\b(what changed|what's changed|whats changed|what is different|what's different|explain (the )?change|why (did|is|are) .* (up|down|higher|lower|more|less|spike|jump|drop|fall)|why (am i|i am) (spending|earning|saving)|biggest (movers|changes|swings)|top movers)\b/.test(lower) ||
         /\b(spending|expenses|income|investments|earnings) (up|down|higher|lower|spike|jump|drop|fall)\b/.test(lower)) &&
        !/\b(add|log|record|set)\b/.test(lower)) {
      const prevMo = tMo === 0 ? 11 : tMo - 1;
      const prevYr = tMo === 0 ? tYr - 1 : tYr;
      const prevLabel = MONTHS_FULL[prevMo] + " " + prevYr;
      const sec = /\b(income|earn|salary|revenue|earning)\b/.test(lower) ? "earn" :
                  /\b(invest|saving|investment)\b/.test(lower) ? "inv" : "exp";
      const secLabel = { earn:"Income", exp:"Expenses", inv:"Investments" }[sec];
      const emoji   = { earn:"💰", exp:"🛒", inv:"📈" }[sec];
      const movers = [];
      (cats[sec] || []).forEach(c => {
        const now  = parseFloat(getMD(data, tYr, tMo)?.[sec]?.[c.k] || 0);
        const prev = parseFloat(getMD(data, prevYr, prevMo)?.[sec]?.[c.k] || 0);
        const delta = now - prev;
        if (Math.abs(delta) >= 1) movers.push({ name:c.n, now, prev, delta });
      });
      const nowTot  = secSum(data, tYr, tMo, sec);
      const prevTot = secSum(data, prevYr, prevMo, sec);
      const totDelta = nowTot - prevTot;
      if (!movers.length && Math.abs(totDelta) < 1) {
        return { text: `No notable change in ${secLabel.toLowerCase()} between ${prevLabel} and ${moLabel}.` };
      }
      movers.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
      const ups   = movers.filter(m => m.delta > 0).slice(0, 3);
      const downs = movers.filter(m => m.delta < 0).slice(0, 3);
      const arrow = totDelta > 0 ? "📈" : totDelta < 0 ? "📉" : "➖";
      let msg = `${emoji} **${secLabel} change — ${prevLabel} → ${moLabel}**\n\n`;
      msg += `${arrow} Total: ${fC(prevTot)} → **${fC(nowTot)}** (${totDelta >= 0 ? "+" : ""}${fC(totDelta)})\n`;
      if (ups.length) {
        msg += `\n**Up:**\n`;
        ups.forEach(m => { msg += `• ${m.name}: ${fC(m.prev)} → ${fC(m.now)} (+${fC(m.delta)})\n`; });
      }
      if (downs.length) {
        msg += `\n**Down:**\n`;
        downs.forEach(m => { msg += `• ${m.name}: ${fC(m.prev)} → ${fC(m.now)} (${fC(m.delta)})\n`; });
      }
      return { text: msg.trim() };
    }

    // ── Top N categories: "top 3 expenses", "biggest expenses", "where is my money going"
    if ((/\b(top|biggest|highest|most expensive|most costly|largest|heavy spending|heavy expense)\b/.test(lower) ||
         /\bwhere.*\b(money|budget|income|salary|funds)\b/.test(lower) ||
         /\bwhat.*\b(eating|eats|draining|drains|taking|takes|take|taken|costing|costs)\b/.test(lower) ||
         /\b(spending most|costing most|draining most)\b/.test(lower)) &&
        !/\b(add|log|record|set)\b/.test(lower) && !/\d{3,}/.test(lower)) {
      const nMatch = lower.match(/\b([2-9]|10)\b/);
      const n = nMatch ? parseInt(nMatch[1]) : 5;
      const sec = /\b(income|earn|salary|revenue)\b/.test(lower) ? "earn" :
                  /\b(invest|saving|investment)\b/.test(lower) ? "inv" : "exp";
      const secLabel = { earn:"Income", exp:"Expenses", inv:"Investments" }[sec];
      const emojis   = { earn:"💰", exp:"🛒", inv:"📈" }[sec];
      const top = _topCats(sec, data, cats, tYr, tMo, n, isYearQuery);
      let total = secSum(data, tYr, tMo, sec);
      if (isYearQuery) { total = 0; for (let m = 0; m <= tMo; m++) total += secSum(data, tYr, m, sec); }
      const periodLabel = isYearQuery ? `Jan–${MONTHS[tMo]} ${tYr} YTD` : moLabel;
      if (!top.length) return { text: `No ${secLabel.toLowerCase()} logged for ${periodLabel} yet.` };
      let msg = `${emojis} **Top ${top.length} ${secLabel} — ${periodLabel}**\n\nTotal: **${fS(total)}**\n\n`;
      top.forEach((c, i) => {
        const pct = total > 0 ? Math.round((c.val / total) * 100) : 0;
        msg += `${i + 1}. **${c.name}**: ${fC(c.val)} (${pct}%)\n`;
      });
      return { text: msg.trim() };
    }

    // ── Daily spending rate: "daily spending", "per day expenses", "burn rate"
    if (/\b(daily|per day|each day|day rate|burn rate|weekly spending|weekly rate)\b/.test(lower) &&
        !/\b(add|log|record|set)\b/.test(lower)) {
      const exp = secSum(data, tYr, tMo, "exp");
      const daysInMonth = new Date(tYr, tMo + 1, 0).getDate();
      const isCurrentMonth = tYr === nowYr && tMo === nowMo;
      const daysElapsed = isCurrentMonth ? new Date().getDate() : daysInMonth;
      const dailyRate = daysElapsed > 0 ? exp / daysElapsed : 0;
      const weeklyRate = dailyRate * 7;
      const projectedMonth = dailyRate * daysInMonth;
      let msg = `📊 **Spending Rate — ${moLabel}**\n\n`;
      msg += `💸 Daily avg: **${fC(dailyRate)}/day**\n`;
      msg += `📅 Weekly avg: **${fC(weeklyRate)}/week**\n`;
      if (isCurrentMonth && daysElapsed < daysInMonth) {
        msg += `📈 Projected month-end: **${fC(projectedMonth)}**`;
        if (earn > 0) {
          const projPct = Math.round((projectedMonth / earn) * 100);
          msg += ` — ${projPct >= 100 ? "🚨 Will exceed income!" : projPct >= 80 ? "⚠️ High" : "✅ On track"} (${projPct}% of income)`;
        }
      }
      return { text: msg.trim() };
    }

    // ── Rolling / monthly average: "3-month average expenses", "rolling average", "monthly average rent"
    if (/\b(rolling average|rolling avg|monthly average|average per month|avg.*per month|month.*average|average.*month|3.?month avg|6.?month avg)\b/.test(lower) &&
        !/\b(add|log|record|set)\b/.test(lower)) {
      const nMatch = lower.match(/\b([2-9]|10|11|12)\b/);
      const ravgN = nMatch ? parseInt(nMatch[1]) : 3;
      const ravgSec = /\b(income|earn|salary|revenue)\b/.test(lower) ? "earn" : /\b(invest|investment|saving)\b/.test(lower) ? "inv" : "exp";
      const ravgLabel = { earn:"Income", exp:"Expenses", inv:"Investments" }[ravgSec];
      // Check for specific category (e.g. "6 month average rent")
      const RAVG_STOP = /\b(rolling|average|avg|monthly|per|month|3|6|12|income|earn|salary|revenue|invest|investment|saving|expense|expenses?)\b/g;
      const ravgHint = lower.replace(RAVG_STOP, " ").replace(/[?!.]/g, "").replace(/\s+/g, " ").trim();
      const ravgCat = ravgHint.length >= 2 ? _findCategoryForChat(ravgHint, cats) : null;
      const ravgMonths = [];
      for (let i = ravgN - 1; i >= 0; i--) {
        let m = tMo - i, y = tYr;
        if (m < 0) { m += 12; y--; }
        ravgMonths.push({ m, y, label: MONTHS[m] + " '" + String(y).slice(-2) });
      }
      const ravgVals = ravgCat
        ? ravgMonths.map(({ m, y }) => parseFloat(getMD(data, y, m)?.[ravgCat.sec]?.[ravgCat.k] || 0))
        : ravgMonths.map(({ m, y }) => secSum(data, y, m, ravgSec));
      const ravgTotal = ravgVals.reduce((s, v) => s + v, 0);
      const ravgAvg = ravgTotal / ravgN;
      const ravgNonZero = ravgVals.filter(v => v > 0);
      const ravgTitle = ravgCat ? ravgCat.n : ravgLabel;
      let msg = `📊 **${ravgN}-Month Rolling Average — ${ravgTitle}**\n\n`;
      ravgMonths.forEach(({ label }, i) => { msg += `**${label}**: ${ravgVals[i] > 0 ? fC(ravgVals[i]) : "—"}\n`; });
      msg += `\n📈 Average: **${fC(ravgAvg)}/month**`;
      if (ravgNonZero.length < ravgN) msg += ` (${ravgN - ravgNonZero.length} month(s) with no data)`;
      return { text: msg.trim() };
    }

    // ── Section queries — year, named-month, and last-month-specific
    const isNamedMonthQuery = /\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)\b/.test(lower);
    const isMonthSpecific = isYearQuery || isNamedMonthQuery || /\b(last|previous|prior)\s+month\b/.test(lower);
    if (/\b(income|earn|earnings|salary|revenue)\b/.test(lower) && !/\b(add|log|record|set)\b/.test(lower) && isMonthSpecific && !_hasPersonPrefix)
      return { text: _chatSection("earn", data, cats, tYr, tMo, isYearQuery) };
    if (/\b(expenses?|spend|spending|costs?)\b/.test(lower) && isMonthSpecific && !_hasPersonPrefix)
      return { text: _chatSection("exp", data, cats, tYr, tMo, isYearQuery) };
    if (/\b(invest|investments?|savings?)\b/.test(lower) && !/\b(add|log|record|set|put|buy)\b/.test(lower) && isMonthSpecific && !_hasPersonPrefix)
      return { text: _chatSection("inv", data, cats, tYr, tMo, isYearQuery) };

    // ── Category-specific trend: "rent trend", "how has grocery changed", "electricity history"
    if (/\b(trend|over time|history|changed|increasing|decreasing|going up|going down|month.?by.?month)\b/.test(lower) &&
        !/\b(6.?month|six.?month)\b/.test(lower) && !isYearQuery &&
        !/\b(income|earn|earnings|salary|expenses?|spend|invest|investments?)\b/.test(lower)) {
      const CTREND_STOP = /\b(trend|over|time|history|changed|changing|increasing|decreasing|getting|going|up|down|compare|monthly|month|by|show|me|my|our|the|for|how|has|is|are|been|was|this|last|year|check|tell|about|what|its|a|an|track|tracking)\b/g;
      const ctHint = lower.replace(CTREND_STOP, " ").replace(/[?!.,]/g, "").replace(/\s+/g, " ").trim();
      if (ctHint.length >= 2) {
        const cat = _findCategoryForChat(ctHint, cats);
        if (cat && cat._score >= 2.5) return { text: _chatCategoryTrend(cat, data, tYr, tMo) };
      }
    }

    // ── Asset / investment allocation: "investment breakdown", "asset allocation", "where is my money invested"
    if (/\b(asset.?allocation|investment.?allocation|investment.?breakdown|invest.?breakdown|where.*invested|how.*invested|portfolio.?allocation|what.*invested|allocation.?view|invest.*split|where.*money.*invest)\b/.test(lower) &&
        !/\b(add|log|record|set)\b/.test(lower)) {
      const aTotal = isYearQuery
        ? (() => { let t = 0; for (let m = 0; m <= tMo; m++) t += secSum(data, tYr, m, "inv"); return t; })()
        : secSum(data, tYr, tMo, "inv");
      const aPeriod = isYearQuery ? `Jan–${MONTHS[tMo]} ${tYr} (YTD)` : moLabel;
      if (!aTotal) return { text: `No investments logged for ${aPeriod} yet.\n\nTry: "add RRSP 500" or "add stocks 1000"` };
      const aItems = (cats.inv || []).map(c => {
        let v = 0;
        if (isYearQuery) { for (let m = 0; m <= tMo; m++) v += parseFloat(getMD(data, tYr, m)?.inv?.[c.k] || 0); }
        else { v = parseFloat(getMD(data, tYr, tMo)?.inv?.[c.k] || 0); }
        return { name: c.n, val: v };
      }).filter(c => c.val > 0).sort((a, b) => b.val - a.val);
      let msg = `📈 **Investment Allocation — ${aPeriod}**\n\nTotal: **${fS(aTotal)}**\n\n`;
      aItems.forEach(c => {
        const pct = Math.round((c.val / aTotal) * 100);
        const bars = "▇".repeat(Math.max(1, Math.round(pct / 10)));
        msg += `• **${c.name}**: ${fC(c.val)} (${pct}%) ${bars}\n`;
      });
      return { text: msg.trim() };
    }

    // ── Month-vs-month comparison: "compare January vs March", "Jan vs Apr", "compare last 2 months"
    {
      const _mN = ["january","february","march","april","may","june","july","august","september","october","november","december"];
      const _mS = ["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];
      const allMPat = [..._mN,..._mS].join("|");
      const mvmRe = new RegExp(`\\b(${allMPat})\\b.*\\b(vs\\.?|versus|compared? to|and)\\b.*\\b(${allMPat})\\b`,"i");
      const mvmMatch = mvmRe.test(lower) ||
        /\b(month.?vs.?month|compare.*months?|months?.*comparison|month.*to.*month|compare.*last.*\d.*months?|last.*\d.*months?.*compar)\b/.test(lower);
      if (mvmMatch) {
        const foundMos = [];
        for (let i = 0; i < 12; i++) { if (lower.includes(_mN[i]) || new RegExp("\\b"+_mS[i]+"\\b").test(lower)) foundMos.push(i); }
        const m1 = foundMos[0] ?? (tMo === 0 ? 11 : tMo - 1);
        const m2 = foundMos[1] ?? tMo;
        const y1 = m1 > tMo ? tYr - 1 : tYr;
        const y2 = tYr;
        const e1 = secSum(data,y1,m1,"earn"), e2 = secSum(data,y2,m2,"earn");
        const x1 = secSum(data,y1,m1,"exp"),  x2 = secSum(data,y2,m2,"exp");
        const v1 = secSum(data,y1,m1,"inv"),  v2 = secSum(data,y2,m2,"inv");
        const c1 = e1-x1-v1, c2 = e2-x2-v2;
        const diffStr = (a, b) => { if (!b) return ""; const p = Math.round(((a-b)/b)*100); return p>0?` ↑${p}%`:p<0?` ↓${Math.abs(p)}%`:" (=)"; };
        let msg = `📊 **Month Comparison**\n**${MONTHS_FULL[m1]} ${y1}** → **${MONTHS_FULL[m2]} ${y2}**\n\n`;
        msg += `💰 Income:   ${fS(e1)} → ${fS(e2)}${diffStr(e2,e1)}\n`;
        msg += `🛒 Expenses: ${fS(x1)} → ${fS(x2)}${diffStr(x2,x1)}\n`;
        msg += `📈 Invested: ${fS(v1)} → ${fS(v2)}${diffStr(v2,v1)}\n`;
        msg += `💵 Net cash: ${fS(c1)} → ${fS(c2)}${diffStr(c2,c1)}`;
        return { text: msg };
      }
    }

    // ── 6-month trend — allow "spending trend" / "income trend" through when "trend" is explicit
    if (/\b(trend|compar|vs|previous|history|6.?month|six.?month|over.?time|historical)\b/.test(lower) && !isYearQuery &&
        (!/\b(income|earn|earnings|salary|expenses?|spend|invest|investments?)\b/.test(lower) ||
         /\btrend\b/.test(lower)))
      return { text: _chatTrend(data, cats, tYr, tMo) };

    // ── Limit / room queries
    if (/\b(room|limit|remaining|space|capacity|headroom|how close|maxed|how much more|can i add|can i invest)\b/.test(lower) &&
        /\b(rrsp|tfsa|fhsa|resp|401k|isa|sipp|ppf|nps|epf)\b/.test(lower) &&
        !/\b(set|update|change)\b/.test(lower)) {
      const accountType = lower.includes("rrsp") ? "rrsp" : lower.includes("fhsa") ? "fhsa" : lower.includes("resp") ? "resp" : lower.includes("401k") ? "401k" : lower.includes("isa") ? "isa" : lower.includes("sipp") ? "sipp" : lower.includes("ppf") ? "ppf" : lower.includes("nps") ? "nps" : lower.includes("epf") ? "epf" : "tfsa";
      // Resolve whose account is meant from name / relation words (spouse vs self).
      const owner = _ownerIntent(lower);
      const allSecs = [...(cats.earn||[]), ...(cats.exp||[]), ...(cats.inv||[])];
      const matches = _filterByOwner(allSecs.filter(c => c.k.toLowerCase().includes(accountType)), owner);
      if (matches.length) {
        const ol = _ownerLabel(owner);
        const personLabel = ol ? ` — ${ol}` : "";
        let reply = `📊 **${accountType.toUpperCase()} Limits${personLabel}**\n\n`;
        matches.forEach(c => {
          const sec = cats.earn?.find(x => x.k === c.k) ? "earn" : cats.inv?.find(x => x.k === c.k) ? "inv" : "exp";
          const lim = getEffectiveLim(c, tYr, tMo, lims);
          if (lim == null) { reply += `• **${c.n}**: no limit set\n`; return; }
          const contributed = rrspContributed(data, tYr, tMo, sec, c.k);
          const current     = parseFloat(getMD(data, tYr, tMo)?.[sec]?.[c.k] || 0);
          const total       = contributed + current;
          const room        = Math.max(0, lim - total);
          const pct         = lim > 0 ? Math.round((total / lim) * 100) : 0;
          reply += `• **${c.n}**: ${fC(total)} / ${fC(lim)} used (${pct}%) — **${fC(room)} room left**\n`;
        });
        return { text: reply.trim() };
      }
      return { text: `I couldn't find a ${accountType.toUpperCase()} account${_ownerLabel(owner) ? " for " + _ownerLabel(owner) : ""}. Check your categories in Settings.` };
    }

    // ── Account balance shorthand: "TFSA", "TFSA balance", "show TFSA", "spouse RRSP", "spouse TFSA this year"
    if (/\b(rrsp|tfsa|fhsa|ppf|lic|nps|epf|401k|pension|resp|529|ssy|isa|sipp|ulip|elss|roth|hsa)\b/.test(lower) &&
        !/\b(add|log|record|set|invest|pay|reduce|change|update)\b/.test(lower) && !/\d/.test(lower)) {
      const accountType = lower.includes("rrsp") ? "rrsp" : lower.includes("fhsa") ? "fhsa" : lower.includes("ppf") ? "ppf" : lower.includes("lic") ? "lic" : lower.includes("nps") ? "nps" : lower.includes("epf") ? "epf" : lower.includes("401k") ? "401k" : lower.includes("pension") ? "pension" : lower.includes("resp") ? "resp" : lower.includes("529") ? "529" : lower.includes("ssy") ? "ssy" : lower.includes("sipp") ? "sipp" : lower.includes("isa") ? "isa" : lower.includes("ulip") ? "ulip" : lower.includes("elss") ? "elss" : lower.includes("roth") ? "roth" : lower.includes("hsa") ? "hsa" : "tfsa";
      const allSecs = [...(cats.earn||[]), ...(cats.exp||[]), ...(cats.inv||[])];
      // Resolve whose account is meant from name / relation words (spouse vs self).
      const owner = _ownerIntent(lower);
      const matches = _filterByOwner(allSecs.filter(c => c.k.toLowerCase().includes(accountType)), owner);
      if (matches.length) {
        const periodLabel = isYearQuery ? `Jan–${MONTHS[tMo]} ${tYr} (YTD)` : moLabel;
        let reply = `📌 **${accountType.toUpperCase()} ${isYearQuery ? "YTD Total" : "Balance"}** — ${periodLabel}\n\n`;
        matches.forEach(c => {
          const sec = cats.earn?.find(x=>x.k===c.k)?"earn":cats.inv?.find(x=>x.k===c.k)?"inv":"exp";
          if (isYearQuery) {
            let ytdTotal = 0;
            for (let m = 0; m <= tMo; m++) ytdTotal += parseFloat(getMD(data, tYr, m)?.[sec]?.[c.k] || 0);
            const lim = getEffectiveLim(c, tYr, tMo, lims);
            let line = `• **${c.n}**: ${fC(ytdTotal)}`;
            if (lim != null) {
              const remaining = lim - ytdTotal;
              if (remaining < 0) line += ` ⚠️ over by ${fC(Math.abs(remaining))} / ${fC(lim)}`;
              else line += ` / ${fC(lim)} (${fC(remaining)} left)`;
            }
            reply += line + "\n";
          } else {
            const val = parseFloat(getMD(data, tYr, tMo)?.[sec]?.[c.k] || 0);
            const lim = getEffectiveLim(c, tYr, tMo, lims);
            let line = `• **${c.n}**: ${fC(val)}`;
            if (lim != null && val > 0) {
              const contrib = rrspContributed(data, tYr, tMo, sec, c.k);
              const totalSoFar = contrib + val;
              const remaining = lim - totalSoFar;
              if (remaining < 0) line += ` ⚠️ over annual cap by ${fC(Math.abs(remaining))}`;
              else line += ` (${fC(remaining)} annual room left)`;
            }
            reply += line + "\n";
          }
        });
        return { text: reply.trim() };
      }
      return { text: `I couldn't find a **${accountType.toUpperCase()}** account${_ownerLabel(owner) ? ` for ${_ownerLabel(owner)}` : ""}. Check your categories in **Settings → Categories**.` };
    }

    // ── Query portfolio holding by name: "what is the blr plot worth" / "how much is AAPL"
    if (port && port.length > 0 && /\b(worth|value of|price of)\b/.test(lower)) {
      const PSTOP = /\b(what|is|are|worth|value|price|of|how|much|the|my|our|current|now|check|tell|me|show)\b/g;
      const pHint = lower.replace(PSTOP, " ").replace(/[?!.]/g, "").replace(/\s+/g, " ").trim();
      if (pHint.length >= 2 && !/\b(expense|income|invest|rent|salary|earn|tfsa|rrsp|fhsa)\b/.test(pHint)) {
        let bestMatch = null, bestScore = 0.7;
        for (const h of port) {
          const hWords = h.name.toLowerCase().split(/[\s\-_.]+/);
          const qWords = pHint.split(/\s+/);
          let score = 0;
          qWords.forEach(qw => { hWords.forEach(hw => { score = Math.max(score, _fuzzyScore(qw, hw)); }); });
          if (score > bestScore) { bestScore = score; bestMatch = h; }
        }
        if (bestMatch) {
          const pl = bestMatch.profit || 0;
          const pSign = pl >= 0 ? "+" : "";
          const nativeSym = { INR:"₹", USD:"$", GBP:"£", CAD:"CA$" }[bestMatch.cur] || "";
          const priceStr = bestMatch.price || bestMatch.avg ? `${nativeSym}${(bestMatch.price || bestMatch.avg).toLocaleString()}` : "n/a";
          const nativeVal = bestMatch.pos > 0 && bestMatch.price ? bestMatch.pos * bestMatch.price : null;
          let valStr = fC(bestMatch.mvCAD || 0);
          if (nativeVal && bestMatch.cur && bestMatch.cur !== "CAD") valStr += ` (${nativeSym}${nativeVal.toLocaleString()})`;
          let reply = `📈 **${bestMatch.name}**\n\nValue: **${valStr}**\nP&L: **${pSign}${fC(pl)}** (${pSign}${(bestMatch.pct || 0).toFixed(1)}%)`;
          if (bestMatch.pos) reply += `\n${bestMatch.pos} shares @ ${priceStr}`;
          return { text: reply };
        }
      }
    }

    // ── Debt / loan summary: "total debt", "loan balance", "debt to income ratio", "how much do I owe"
    if (/\b(total debt|debt total|all loans|debt to income|dti ratio|how much.*owe|what.*owe|credit card.*(balance|total)|outstanding debt|debt summary|my debt|our debt|loan balance|loan summary|total loans)\b/.test(lower) &&
        !/\b(add|log|record|set)\b/.test(lower)) {
      const debtCats = (cats.exp || []).filter(c => /loan|debt|credit|card|mortgage|emi|borrow|repay|finance|payment|hire|lease/i.test(c.n + " " + c.k));
      if (!debtCats.length) return { text: `No loan or debt categories found.\n\nTo track debt, add categories like "Car Loan", "Credit Card", or "Mortgage" under Expenses.\n\nTry: "add category car loan in expenses"` };
      const dmd = getMD(data, tYr, tMo);
      let dTotal = 0;
      let msg = `💳 **Debt Payments — ${moLabel}**\n\n`;
      debtCats.forEach(c => {
        const v = parseFloat(dmd?.exp?.[c.k] || 0);
        dTotal += v;
        msg += `• **${c.n}**: ${v > 0 ? fC(v) : "—"}\n`;
      });
      msg += `\nTotal debt payments: **${fS(dTotal)}**`;
      if (earn > 0 && dTotal > 0) {
        const dti = Math.round((dTotal / earn) * 100);
        msg += `\n📊 Debt-to-income ratio: **${dti}%**`;
        msg += dti > 40 ? ` ⚠️ High — advisors suggest keeping DTI under 36%` : dti > 20 ? ` — moderate` : ` ✅ Healthy`;
      }
      return { text: msg.trim() };
    }

    // ── General category limit query: "how much room in daycare" / "what's the limit on rent"
    if (/\b(room|limit|remaining|headroom|how close|how much more|can i spend more)\b/.test(lower) && !/\b(rrsp|tfsa|fhsa)\b/.test(lower) && !/\b(set|update|change)\b/.test(lower)) {
      const LSTOP = /\b(room|limit|remaining|headroom|left|in|on|for|my|our|the|is|are|what|how|much|close|can|i|more|spend|still)\b/g;
      const limHint = lower.replace(LSTOP, " ").replace(/[?!.]/g, "").replace(/\s+/g, " ").trim();
      if (limHint.length >= 2) {
        const cat = _findCategoryForChat(limHint, cats);
        if (cat) {
          const lim = getEffectiveLim(cat, tYr, tMo, lims);
          const val = parseFloat(getMD(data, tYr, tMo)?.[cat.sec]?.[cat.k] || 0);
          if (lim != null) {
            const room = Math.max(0, lim - val);
            const pct = lim > 0 ? Math.round((val / lim) * 100) : 0;
            const status = pct >= 100 ? "🚨 Over limit!" : pct >= 80 ? "⚠️ Almost there" : "✅ On track";
            return { text: `📊 **${cat.n}** limit — ${moLabel}\n\nSpent: **${fC(val)}** / ${fC(lim)} (${pct}%)\nRoom left: **${fC(room)}**\n\n${status}` };
          }
          return { text: `**${cat.n}** has no limit set. Current value: **${fC(val)}**\n\nSet one in Settings → Categories.` };
        }
      }
    }

    // ── Multi-category sum: "rent + groceries total", "food and transport combined"
    if (!/\b(add|log|record|set)\b/.test(lower) && !/\d/.test(lower)) {
      const mcAndMatch = lower.match(/([\w][\w\s]{1,18}?)\s*(?:\+|&)\s*([\w][\w\s]{1,18})/) ||
        lower.match(/([\w][\w\s]{1,18}?)\s+(?:and|plus|with)\s+([\w][\w\s]{1,18})\s+(?:total|combined|together|sum)/);
      if (mcAndMatch) {
        const _mcStrip = (s) => s.trim().replace(/\b(total|combined|together|sum|and|plus)\b/gi, "").replace(/\s+/g, " ").trim();
        const h1 = _mcStrip(mcAndMatch[1]), h2 = _mcStrip(mcAndMatch[2]);
        const mc1 = h1.length >= 2 ? _findCategoryForChat(h1, cats) : null;
        const mc2 = h2.length >= 2 ? _findCategoryForChat(h2, cats) : null;
        if (mc1 && mc2 && mc1.k !== mc2.k && mc1._score >= 2 && mc2._score >= 2) {
          const v1 = parseFloat(getMD(data, tYr, tMo)?.[mc1.sec]?.[mc1.k] || 0);
          const v2 = parseFloat(getMD(data, tYr, tMo)?.[mc2.sec]?.[mc2.k] || 0);
          const combined = v1 + v2;
          let msg = `📊 **Combined — ${moLabel}**\n\n• **${mc1.n}**: ${fC(v1)}\n• **${mc2.n}**: ${fC(v2)}\n\n= **${fS(combined)}**`;
          if (earn > 0 && combined > 0) msg += `\n\n📊 **${Math.round((combined / earn) * 100)}%** of income (${fS(earn)})`;
          return { text: msg };
        }
      }
    }

    // ── Percentage / ratio query: "what % goes to rent", "rent as percentage of income", "rent as fraction of salary"
    if ((/\bpercent(?:age)?\b/.test(lower) || lower.includes("%") || /\b(fraction|ratio|proportion|share)\b/.test(lower)) &&
        !/\b(add|log|record|set)\b/.test(lower) && !/\d{3,}/.test(lower) &&
        !/\b(invest(?:ed|ment)?\s+vs|vs\s+invest|spend(?:ing)?\s+vs|vs\s+spend|income\s+vs|vs\s+income|savings?\s+vs|vs\s+savings?)\b/.test(lower)) {
      const PCT_STOP = /\b(what|percent|percentage|fraction|ratio|proportion|share|of|income|earnings|salary|wages|goes|is|the|my|our|for|how|much|does|a|an|as|takes|take|represent|represents|out)\b/g;
      const pHint = lower.replace(PCT_STOP, " ").replace(/[%?!.,]/g, " ").replace(/\s+/g, " ").trim();
      if (pHint.length >= 2) {
        const cat = _findCategoryForChat(pHint, cats);
        if (cat) {
          const val = parseFloat(getMD(data, tYr, tMo)?.[cat.sec]?.[cat.k] || 0);
          if (val === 0) return { text: `**${cat.n}** has no entry for ${moLabel}.` };
          const secTot = secSum(data, tYr, tMo, cat.sec);
          const secLabel = { earn:"Income", exp:"Expenses", inv:"Investments" }[cat.sec];
          const incPct = earn > 0 ? Math.round((val / earn) * 100) : null;
          const secPct = secTot > 0 ? Math.round((val / secTot) * 100) : null;
          let reply = `📊 **${cat.n}** breakdown — ${moLabel}\n\nAmount: **${fC(val)}**`;
          if (incPct != null) reply += `\n💰 **${incPct}%** of total income (${fS(earn)})`;
          if (secPct != null && cat.sec !== "earn") reply += `\n🛒 **${secPct}%** of ${secLabel.toLowerCase()} (${fC(secTot)})`;
          return { text: reply };
        }
      }
    }

    // ── Query category value
    if (/\b(how much|what is|what'?s|what did|show me|tell me|check|display|get|show)\b/.test(lower) && (!/\d/.test(lower) || isYearQuery)) {
      const QUERY_STOP = /\b(how much|what is|what'?s|what did|show me|tell me|check|display|get|show|is|are|at|we|our|did|i|my|the|for|in|on|to|this|month|total|balance|spend|spent|earn|got|have|do|does|worth)\b/g;
      const qHint = lower.replace(QUERY_STOP," ").replace(/[?!.]/g,"").replace(/\s+/g," ").trim();

      // Section-level queries
      if (/\b(expenses?|spend|spending|costs?)\b/.test(lower)) return { text: _chatSection("exp", data, cats, tYr, tMo, isYearQuery) };
      if (/\b(income|earn|earnings|salary|revenue)\b/.test(lower)) return { text: _chatSection("earn", data, cats, tYr, tMo, isYearQuery) };
      if (/\bportfolio\b/.test(lower)) {
        if (!port || port.length === 0) return { text: `📈 Your portfolio is empty. Say "add portfolio" to start!` };
        const totMV = port.reduce((s, p) => s + (p.mvCAD||0), 0);
        const totBuy = port.reduce((s, p) => s + (p.buyCAD||0), 0);
        const totPL  = totMV - totBuy;
        const totPct = totBuy > 0 ? (totPL / totBuy) * 100 : 0;
        const sign = totPL >= 0 ? "+" : "";
        let msg = `📈 **Portfolio**\n\n💼 Value: **${fC(totMV)}** | P&L: **${sign}${fC(totPL)}** | Return: **${sign}${totPct.toFixed(2)}%**\n\n`;
        port.forEach(p => { msg += `• **${p.name}** — ${fC(p.mvCAD||0)} (${(p.pct||0) >= 0 ? "+" : ""}${(p.pct||0).toFixed(1)}%)\n`; });
        return { text: msg.trim() };
      }
      if (/\b(invest|investments?|savings?)\b/.test(lower)) return { text: _chatSection("inv", data, cats, tYr, tMo, isYearQuery) };

      if (qHint.length >= 2) {
        const cat = _findCategoryForChat(qHint, cats);
        if (cat) {
          const val = parseFloat(getMD(data, tYr, tMo)?.[cat.sec]?.[cat.k] || 0);
          const secLabel = { earn:"Income", exp:"Expense", inv:"Investment" }[cat.sec];
          const lim = getEffectiveLim(cat, tYr, tMo, lims);
          let reply = `📌 **${cat.n}** (${secLabel}) — ${moLabel}\n\nCurrent: **${fC(val)}**`;
          if (lim != null && val > 0) reply += `\nLimit: ${fC(lim)} (${Math.round((val/lim)*100)}% used)`;
          if (val === 0) reply += `\n\nNothing logged yet for ${moLabel}.`;
          return { text: reply };
        }
      }
    }

    // ── Section-level show queries with no number (or year-only query)
    const noAmt = !/\d/.test(lower) || isYearQuery;
    if (/\b(expenses?|spend|spending|costs?)\b/.test(lower) && noAmt && !_hasPersonPrefix)
      return { text: _chatSection("exp", data, cats, tYr, tMo, isYearQuery) };
    if (/\b(income|earn|earnings|revenue|salary)\b/.test(lower) && noAmt && !/\b(add|log|record|set)\b/.test(lower) && !_hasPersonPrefix)
      return { text: _chatSection("earn", data, cats, tYr, tMo, isYearQuery) };
    if (/\bportfolio\b/.test(lower) && !/\d/.test(lower) && !/\b(add|log|record|set|put|buy)\b/.test(lower)) {
      if (!port || port.length === 0) return { text: `📈 Your portfolio is empty.\n\nSay "add portfolio" to start tracking stocks!` };
      const totMV = port.reduce((s, p) => s + (p.mvCAD||0), 0);
      const totBuy = port.reduce((s, p) => s + (p.buyCAD||0), 0);
      const totPL  = totMV - totBuy;
      const totPct = totBuy > 0 ? (totPL / totBuy) * 100 : 0;
      const sign   = totPL >= 0 ? "+" : "";
      let msg = `📈 **Portfolio Summary**\n\n`;
      msg += `💼 Total Value: **${fC(totMV)}**\n`;
      msg += `📊 Total P&L:   **${sign}${fC(totPL)}**\n`;
      msg += `📉 Return:       **${sign}${totPct.toFixed(2)}%**\n\n`;
      port.forEach(p => {
        const pl = p.profit||0;
        const pSign = pl >= 0 ? "+" : "";
        msg += `• **${p.name}** — ${fC(p.mvCAD||0)} (${pSign}${(p.pct||0).toFixed(1)}%)\n`;
      });
      return { text: msg.trim() };
    }
    if (/\b(invest|investments?|savings?)\b/.test(lower) && noAmt && !/\b(add|log|record|set|put|buy)\b/.test(lower))
      return { text: _chatSection("inv", data, cats, tYr, tMo, isYearQuery) };

    // ── Year-to-date summary
    if (/\b(year.?to.?date|ytd|this year|annual total|yearly total|full year)\b/.test(lower)) {
      let yrEarn = 0, yrExp = 0, yrInv = 0;
      for (let m = 0; m <= tMo; m++) { yrEarn += secSum(data, tYr, m, "earn"); yrExp += secSum(data, tYr, m, "exp"); yrInv += secSum(data, tYr, m, "inv"); }
      const yrCash = yrEarn - yrExp - yrInv;
      const savRate = yrEarn > 0 ? Math.round(((yrEarn - yrExp) / yrEarn) * 100) : 0;
      return { text: `📅 **Year to Date — Jan–${MONTHS[tMo]} ${tYr}**\n\n💰 Income:   ${fS(yrEarn)}\n🛒 Expenses: ${fS(yrExp)}\n📈 Invested: ${fS(yrInv)}\n💵 Net cash: ${fS(yrCash)}\n\n🎯 Savings rate: **${savRate}%**` };
    }

    // ── Tax estimate: "rough tax", "how much tax", "tax this year", "estimate my income tax"
    if (/\b(tax estimate|estimate.*tax|how much.*tax|rough tax|income tax estimate|tax.*this year|annual tax|tax.*year|owe.*tax|tax.*owe)\b/.test(lower) &&
        !/\b(add|log|record|set)\b/.test(lower)) {
      let taxIncome = 0;
      if (isYearQuery) {
        for (let m = 0; m <= tMo; m++) taxIncome += secSum(data, tYr, m, "earn");
        if (tMo < 11) taxIncome = (taxIncome / (tMo + 1)) * 12;
      } else { taxIncome = earn * 12; }
      if (!taxIncome) return { text: `No income data to estimate tax. Log your income first.` };
      const allCatText = [...(cats.earn||[]),...(cats.exp||[]),...(cats.inv||[])].map(c=>(c.n+" "+c.k).toLowerCase()).join(" ");
      const isCA = /tfsa|rrsp|fhsa/.test(allCatText), isIN = /\bppf\b|\blic\b|\bnps\b|\bepf\b/.test(allCatText), isUS = /401k|roth|\bira\b/.test(allCatText);
      let taxAmt = 0, regionNote = "";
      if (isIN) {
        if (taxIncome<=300000) taxAmt=0; else if (taxIncome<=600000) taxAmt=(taxIncome-300000)*.05;
        else if (taxIncome<=900000) taxAmt=15000+(taxIncome-600000)*.10; else if (taxIncome<=1200000) taxAmt=45000+(taxIncome-900000)*.15;
        else if (taxIncome<=1500000) taxAmt=90000+(taxIncome-1200000)*.20; else taxAmt=150000+(taxIncome-1500000)*.30;
        taxAmt=taxAmt*1.04; regionNote=`India — 2024 New Tax Regime + 4% cess (verify current rates)`;
      } else if (isCA) {
        if (taxIncome<=55867) taxAmt=taxIncome*.15; else if (taxIncome<=111733) taxAmt=8380+(taxIncome-55867)*.205;
        else if (taxIncome<=154906) taxAmt=19879+(taxIncome-111733)*.26; else if (taxIncome<=220000) taxAmt=31105+(taxIncome-154906)*.29;
        else taxAmt=50099+(taxIncome-220000)*.33; regionNote=`Canada Federal — 2024 brackets (+ provincial applies, verify current rates)`;
      } else if (isUS) {
        if (taxIncome<=11600) taxAmt=taxIncome*.10; else if (taxIncome<=47150) taxAmt=1160+(taxIncome-11600)*.12;
        else if (taxIncome<=100525) taxAmt=5426+(taxIncome-47150)*.22; else if (taxIncome<=191950) taxAmt=17169+(taxIncome-100525)*.24;
        else taxAmt=39110+(taxIncome-191950)*.32; regionNote=`US Federal — 2024 brackets, single filer (verify current rates)`;
      } else { taxAmt=taxIncome*.20; regionNote=`Generic ~20% estimate (configure region for accuracy)`; }
      const effRate = Math.round((taxAmt/taxIncome)*100);
      return { text: `📑 **Tax Estimate — ${tYr}**\n\nEstimated annual income: **${fS(taxIncome)}**\nEstimated tax: **${fS(taxAmt)}** (${effRate}% effective)\nMonthly equivalent: **${fS(taxAmt/12)}/month**\n\n📍 ${regionNote}\n\n⚠️ Brackets shown are 2024 rates and may be outdated. Consult a tax advisor for accuracy.` };
    }

    // ── Cash / net balance query
    const isCashBalanceQuery =
      (/\bcash\b/.test(lower) && /\b(balance|left|available|on hand|in hand|remaining|how much)\b/.test(lower)) ||
      /\b(money left|funds left|funds available|what'?s? left|net left|left over|leftover|how much left|how much remaining|remaining balance|remaining budget|how much do i have left|what do i have left|how much money do i have|how much have i got|what do i have right now)\b/.test(lower) ||
      (/\bhow much\b/.test(lower) && /\b(money|cash|funds)\b/.test(lower) && !/\b(earn|income|salary|expenses?|spend|invest|rent|tfsa|rrsp|fhsa|ppf|lic|nps|epf|401k|pension|resp|isa)\b/.test(lower)) ||
      (isYearQuery && /\bbalance\b/.test(lower) && !/\b(rrsp|tfsa|fhsa|ppf|lic|nps|epf|401k|pension|resp|isa)\b/.test(lower));
    if (isCashBalanceQuery) {
      if (isYearQuery) {
        let yrEarn = 0, yrExp = 0, yrInv = 0;
        for (let m = 0; m <= tMo; m++) { yrEarn += secSum(data, tYr, m, "earn"); yrExp += secSum(data, tYr, m, "exp"); yrInv += secSum(data, tYr, m, "inv"); }
        const yrCash = yrEarn - yrExp - yrInv;
        return { text: `💵 **Cash Balance — Jan–${MONTHS[tMo]} ${tYr} (YTD)**\n\nIncome: ${fS(yrEarn)}\n− Expenses: ${fS(yrExp)}\n− Invested: ${fS(yrInv)}\n= **${fS(yrCash)}**` };
      }
      const earn = secSum(data, tYr, tMo, "earn");
      const exp  = secSum(data, tYr, tMo, "exp");
      const inv  = secSum(data, tYr, tMo, "inv");
      const cash = earn - exp - inv;
      return { text: `💵 **Cash Balance — ${moLabel}**\n\nIncome: ${fS(earn)}\n− Expenses: ${fS(exp)}\n− Invested: ${fS(inv)}\n= **${fS(cash)}**` };
    }

    // ── Set limit: "set tfsa limit 7000", "set spouse fhsa limit 8000"
    if (/\b(set|update|change)\b/.test(lower) && /\b(limit|cap|max|ceiling)\b/.test(lower) && /\d/.test(lower)) {
      const amt = _parseAmt(lower) || 0;
      if (amt > 0) {
        const accountType = lower.includes("rrsp") ? "rrsp" : lower.includes("fhsa") ? "fhsa" : lower.includes("tfsa") ? "tfsa" : null;
        const allSecs = [...(cats.earn||[]), ...(cats.exp||[]), ...(cats.inv||[])];
        // Resolve whose account is meant from name / relation words (spouse vs self).
        const owner = _ownerIntent(lower);
        const candidates = accountType
          ? _filterByOwner(allSecs.filter(c => c.k.includes(accountType)), owner)
          : null;
        const hint = lower.replace(/\b(set|update|change|limit|cap|max|ceiling|to|for|at)\b/g," ").replace(/\d[\d,.]*/g," ").replace(/\s+/g," ").trim();
        const catMatch = candidates?.[0] || _findCategoryForChat(hint, cats);
        if (catMatch && onSetLim) {
          const { startYr: sYr } = rrspYearRange(tYr, tMo);
          onSetLim(catMatch.k, sYr, amt);
          return { text: `✅ Set **${catMatch.n}** limit to **${fC(amt)}** for ${sYr}–${String(sYr+1).slice(-2)}.` };
        }
        return { text: `I couldn't find that account to set the limit. Try "set ${myEx || "my"} TFSA limit 7000"${spouseEx ? ` or "set ${spouseEx} FHSA limit 8000"` : ""}.` };
      }
    }

    // ── Affordability check: "can I afford X?", "can we afford X?", "do I have room for X?"
    if (/\b(can i afford|can we afford|do i have room for|enough for|can i buy|can we buy|afford a|afford the|is there enough for)\b/.test(lower) &&
        !/\b(add|log|record|set)\b/.test(lower)) {
      const afAmt = _parseAmt(lower) || 0;
      const afEarn = secSum(data, tYr, tMo, "earn");
      const afExp  = secSum(data, tYr, tMo, "exp");
      const afInv  = secSum(data, tYr, tMo, "inv");
      const afCash = afEarn - afExp - afInv;
      if (!afEarn) return { text: `No income logged for ${moLabel} yet — I can't check affordability without knowing your income.` };
      if (afAmt > 0) {
        const afterBuy = afCash - afAmt;
        const canAfford = afCash >= afAmt;
        let msg = `💰 **Can you afford it? — ${moLabel}**\n\nCash available: **${fS(afCash)}**\nCost: **${fS(afAmt)}**\nAfter purchase: **${fS(afterBuy)}**\n\n`;
        if (canAfford) {
          msg += afterBuy < afEarn * 0.1 ? `⚠️ **Technically yes** — but it leaves you with very little buffer (${Math.round((afterBuy/afEarn)*100)}% of income).` : `✅ **Yes, you can afford it!**`;
        } else {
          msg += `⚠️ **Tight** — you'd be **${fS(Math.abs(afterBuy))}** short this month.`;
        }
        return { text: msg };
      }
      return { text: `💰 **Cash position — ${moLabel}**\n\nIncome: ${fS(afEarn)}\n− Expenses: ${fS(afExp)}\n− Invested: ${fS(afInv)}\n= **${fS(afCash)}** available\n\nTell me the amount: "can I afford 500?"` };
    }

    // ── Bare category name (no verb, no amount): "rent?", "coffee", "uber january".
    // Treat as a value query for that one category when it strongly matches a single
    // category — fixes the dead-end where a lone category name fell through to fallback.
    if (!/\d/.test(lower) &&
        !/\b(add|set|record|log|enter|update|change|put|save|track|spent|pay|paid|invest|deposited|received|got|bought|charged|maxed|replace|correct|fix|edit|reduce|minus|subtract|remove|clear|undo|reset|delete|zero|wipe|scrap)\b/.test(lower)) {
      const bareHint = lower
        .replace(/\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)\b/g, " ")
        .replace(/\b(this|last|previous|prior|current|month|year|ytd|how much|what'?s?|for|in|my|our|the)\b/g, " ")
        .replace(/[?!.,]/g, "").replace(/\s+/g, " ").trim();
      if (bareHint.length >= 2) {
        const bareMatches = _scoredCategories(bareHint, cats);
        if (bareMatches[0] && bareMatches[0]._score >= 4) {
          const cat = bareMatches[0];
          const val = parseFloat(getMD(data, tYr, tMo)?.[cat.sec]?.[cat.k] || 0);
          const secLabel = { earn:"Income", exp:"Expense", inv:"Investment" }[cat.sec];
          const lim = getEffectiveLim(cat, tYr, tMo, lims);
          let reply = `📌 **${cat.n}** (${secLabel}) — ${moLabel}\n\nCurrent: **${fC(val)}**`;
          if (lim != null && val > 0) reply += `\nLimit: ${fC(lim)} (${Math.round((val / lim) * 100)}% used)`;
          if (val === 0) reply += `\n\nNothing logged yet for ${moLabel}.`;
          return { text: reply };
        }
      }
    }

    // ── Parse entry / delete intent (substitute spouse references → spouse name first)
    const intentLower = spouseEx
      ? lower.replace(/\b(my\s+)?(wife|husband|better\s+half|spouse)\b/gi, spouseEx).replace(/\bmy\s+partner\b/gi, spouseEx)
      : lower;
    // Short-form inference: "rent 2300", "salary 5800", "groceries 120" — no verb but obvious intent.
    // If the message has a number + remaining words match a category strongly, synthesize an "add" entry.
    const wordCount = intentLower.split(/\s+/).filter(Boolean).length;
    const hasNoVerb = !/\b(add|set|record|log|enter|update|change|put|save|track|spent|pay|paid|invest|deposited|received|got|transferred|contributed|bought|charged|deducted|maxed|deposit|replace|correct|fix|edit|reduce|minus|subtract|deduct|decrease|remove|withdraw|clear|undo|reset|delete|zero)\b/.test(intentLower);
    const looksLikeCatAmt = wordCount >= 2 && wordCount <= 8 && hasNoVerb && /\d/.test(intentLower);
    let entry = null;
    if (looksLikeCatAmt) {
      // Strip Indian/USD currency words AND the amount itself before scoring
      const wordsOnly = intentLower
        .replace(/\b\d[\d,]*(?:\.\d+)?\s*(?:k|l|m|cr|lakh|lac|crore|thousand|million)?\b/gi, "")
        .replace(/\b(rupees?|rs|inr|usd|cad|gbp|dollars?|pounds?|euros?)\b/gi, "")
        .replace(/\s+/g, " ").trim();
      const topCats = _scoredCategories(wordsOnly, cats);
      // Threshold lowered from 4 → 3 so "grocery 120" (singular vs plural) and similar near-misses pass.
      if (topCats[0] && topCats[0]._score >= 3) {
        entry = _parseEntryIntent("add " + intentLower);
      }
    }
    if (!entry) entry = _parseEntryIntent(intentLower);
    if (entry) {
      let catMatch = null;
      if (entry.categoryHint) {
        const topMatches = _scoredCategories(entry.categoryHint, cats);
        const explicitSpouse = !!(spouseEx && new RegExp(`\\b${spouseEx}\\b`).test(intentLower));
        // Self detection: user's first name, or bare possessive ("my/me/mine/myself") —
        // intentLower has already had "my wife/husband/spouse" → spouseEx, so a remaining
        // "my" is unambiguously self-referential.
        const explicitSelf   = !!(
          (myEx && new RegExp(`\\b${myEx}\\b`).test(intentLower)) ||
          (!explicitSpouse && /\b(my|me|mine|myself)\b/.test(intentLower))
        );

        if (explicitSpouse && !explicitSelf) {
          // User named the spouse — must route to a spouse-owned cat.
          const spouseHit = topMatches.find(_isSpouseCat);
          if (spouseHit) {
            catMatch = spouseHit;
          } else if (topMatches.length > 0 && entry.amount > 0 && !entry.isDelete) {
            // No spouse-owned variant yet — auto-create one (owned by the spouse) and
            // write the amount to it in a single confirmed action, instead of erroring out.
            const base = topMatches[0];
            const sec = base.sec;
            const secLabel = { earn:"Income", exp:"Expenses", inv:"Investments" }[sec];
            const spFirst = spouseName.split(" ")[0];
            const newName = `${spFirst} ${base.n}`;
            const newKey  = `${spouseEx}_${base.n.toLowerCase().replace(/[^a-z0-9]/g, "_").slice(0, 14)}_${Date.now().toString(36).slice(-4)}`;
            const newCat  = { k: newKey, n: newName, i: base.i || "plus", lim: null, o: "spouse", sec };
            const pLabel  = MONTHS_FULL[tMo] + " " + tYr;
            return {
              text: `✅ Created **${newName}** under **${secLabel}** (owned by ${spouseName}) and logged **${fC(entry.amount)}** for ${pLabel}.`,
              action: () => {
                onAddCat && onAddCat(sec, newCat);
                _commitWrite(tYr, tMo, sec, newKey, String(entry.amount), newName);
              },
            };
          } else if (topMatches.length > 0) {
            const sec = topMatches[0].sec;
            const secLabel = { earn:"Earnings", exp:"Expenses", inv:"Investments" }[sec];
            return { text: `I don't see a **${spouseName}**-specific category matching "**${entry.categoryHint}**".\n\nAdd **"${spouseName} ${topMatches[0].n}"** under the **${secLabel}** tab (+ button), then try again.` };
          }
        } else if (explicitSelf && !explicitSpouse) {
          // User named themselves — prefer self/owner-less cat
          catMatch = topMatches.find(c => _isSelfCat(c) || !_isSpouseCat(c)) || topMatches[0] || null;
        } else if (!entry.isDelete && topMatches.length >= 2) {
          // Neither name mentioned — prompt only if both variants exist and scores are close
          const top2 = topMatches.slice(0, 2);
          const scoresClose = top2[1]._score >= top2[0]._score * 0.75;
          const hasSpouseVariant = top2.some(_isSpouseCat);
          const hasMyVariant     = top2.some(c => _isSelfCat(c) || (!_isSpouseCat(c) && c.o !== "spouse"));
          if (scoresClose && spouseName && hasSpouseVariant && hasMyVariant) {
            const myLabel  = top2.find(c => !_isSpouseCat(c))?.n || displayName;
            const spLabel  = top2.find(_isSpouseCat)?.n || spouseName;
            setPendingSlot({ type:"disambig", candidates: top2, amount: entry.amount, tYr, tMo, isReplace: entry.isReplace });
            return { text: `Whose **${entry.categoryHint}** — **${displayName}** (${myLabel}) or **${spouseName}** (${spLabel})?\n\nReply with the name or say "mine" / "spouse".` };
          }
          catMatch = topMatches[0];
        } else if (topMatches.length > 0) {
          catMatch = topMatches[0];
        }
      }
      if (!catMatch) catMatch = _findCategoryForChat(entry.categoryHint, cats);

      // Low-confidence — confirm before mutating to avoid silent typo writes
      if (catMatch && catMatch._score < 3 && (entry.isDelete || entry.amount > 0)) {
        const verb = entry.isDelete ? "clear it" : entry.isSubtract ? `reduce by ${fC(entry.amount)}` : entry.isReplace ? `replace with ${fC(entry.amount)}` : `log ${fC(entry.amount)}`;
        setPendingSlot({ type:"confirm_cat", catMatch, entry, tYr, tMo });
        return { text: `Did you mean **${catMatch.n}**? Reply **"yes"** to ${verb}, or **"no"** to cancel.` };
      }

      // Delete
      if (entry.isDelete) {
        if (catMatch) {
          const existing = parseFloat(getMD(data, tYr, tMo)?.[catMatch.sec]?.[catMatch.k] || 0);
          if (existing === 0) return { text: `**${catMatch.n}** already has no entry for ${moLabel}.` };
          const secLabel = { earn:"Income", exp:"Expenses", inv:"Investments" }[catMatch.sec];
          const newTot = secSum(data, tYr, tMo, catMatch.sec) - existing;
          return {
            text: _generateEntryReply({ verb:"delete", catName:catMatch.n, amount:0, existing, newVal:0, newTot, secLabel, moLabel, tMo, mo, tYr, yr, earn }),
            action: () => _commitWrite(tYr, tMo, catMatch.sec, catMatch.k, "0", catMatch.n),
          };
        }
        return { text: `I couldn't find that category to clear. Try "clear rent" or "undo salary".` };
      }

      // Subtract / Reduce
      if (entry.isSubtract && catMatch) {
        const existing = parseFloat(getMD(data, tYr, tMo)?.[catMatch.sec]?.[catMatch.k] || 0);
        const secLabel = { earn:"Income", exp:"Expenses", inv:"Investments" }[catMatch.sec];
        if (existing === 0) return { text: `**${catMatch.n}** has no entry for ${moLabel} to reduce.` };
        const newVal = Math.max(0, Math.round((existing - entry.amount) * 100) / 100);
        const newTot = secSum(data, tYr, tMo, catMatch.sec) - existing + newVal;
        return { text: _generateEntryReply({ verb:"subtract", catName:catMatch.n, amount:entry.amount, existing, newVal, newTot, secLabel, moLabel, tMo, mo, tYr, yr, earn }), action: () => _commitWrite(tYr, tMo, catMatch.sec, catMatch.k, String(newVal), catMatch.n) };
      }
      if (entry.isSubtract) return { text: `I couldn't find that category to reduce. Try "reduce 500 from rent" or "minus 500 credit card".` };

      // Add / Replace / Ambiguous
      if (catMatch) {
        const existing = parseFloat(getMD(data, tYr, tMo)?.[catMatch.sec]?.[catMatch.k] || 0);
        const secLabel = { earn:"Income", exp:"Expenses", inv:"Investments" }[catMatch.sec];

        // Explicit replace (change/update/set/is/was)
        if (entry.isReplace === true) {
          const newTot = secSum(data, tYr, tMo, catMatch.sec) - existing + entry.amount;
          const lim = getEffectiveLim(catMatch, tYr, tMo, lims);
          const contrib = lim != null ? rrspContributed(data, tYr, tMo, catMatch.sec, catMatch.k) : null;
          return { text: _generateEntryReply({ verb:"replace", catName:catMatch.n, amount:entry.amount, existing, newVal:entry.amount, newTot, secLabel, moLabel, tMo, mo, tYr, yr, earn, lim, contrib }), action: () => _commitWrite(tYr, tMo, catMatch.sec, catMatch.k, String(entry.amount), catMatch.n) };
        }

        // Explicit add (add/log/got/received…)
        if (entry.isReplace === false || existing === 0) {
          const newVal = Math.round((existing + entry.amount) * 100) / 100;
          const newTot = secSum(data, tYr, tMo, catMatch.sec) + entry.amount;
          const lim = getEffectiveLim(catMatch, tYr, tMo, lims);
          const contrib = lim != null ? rrspContributed(data, tYr, tMo, catMatch.sec, catMatch.k) : null;
          return { text: _generateEntryReply({ verb:"add", catName:catMatch.n, amount:entry.amount, existing, newVal, newTot, secLabel, moLabel, tMo, mo, tYr, yr, earn, lim, contrib }), action: () => _commitWrite(tYr, tMo, catMatch.sec, catMatch.k, String(newVal), catMatch.n) };
        }

        // Ambiguous — existing value present, ask user
        setPendingSlot({ catMatch, amount: entry.amount, tYr, tMo });
        return { text: `Found **${catMatch.n}** with **${fC(existing)}** for ${moLabel}.\n\nDid you mean to:\n• **Replace** it → set to ${fC(entry.amount)}\n• **Add** it → total becomes ${fC(Math.round((existing + entry.amount)*100)/100)}\n\nReply "replace" or "add" (or "cancel")` };
      }

      // Slot fill — have amount, need category
      return { text: `I see **${fC(entry.amount)}** — which category?\n• "add ${salName} ${entry.amount}"\n• "add ${expName} ${entry.amount}"\n${invCat ? `• "add ${invName} ${entry.amount}"\n` : ""}\nType "help" for all options.` };
    }

    // ── Action verb with no amount → slot fill
    if (/\b(add|log|record|set|change|update|track|pay|spend|invest)\b/.test(lower) && !/\d/.test(lower)) {
      const catHint = lower.replace(/\b(add|log|record|set|change|update|track|pay|spend|invest|for|this|month|last|in|to|a|an|the|my|our)\b/g," ").replace(/\s+/g," ").trim();
      const cat = catHint.length >= 2 ? _findCategoryForChat(catHint, cats) : null;
      if (cat) return { text: `How much for **${cat.n}**? e.g. "set ${cat.n.split(" ")[0].toLowerCase()} 2360" or "add ${cat.n.split(" ")[0].toLowerCase()} 2360"` };
      return { text: `How much and for what? Try: "add rent 2300" or "change rent to 2360"` };
    }

    // ── Spouse-vs-self comparisons: "who earns more", "compare credit cards", "whose tfsa is bigger"
    if (/\b(who (?:earns?|spent|spends?|saves?|invested|invests?|paid|owes?)|whose (?:rrsp|tfsa|fhsa|ppf|salary|income|credit card|emi)|compare (?:me|us|my|our|spouse|wife|husband|salary|income|investments?|expenses?))\b/.test(lower) && spouseName) {
      const isInv = /\b(invest|rrsp|tfsa|fhsa|ppf|saved|saving)\b/.test(lower);
      const isExp = /\b(spent|spends|expense|credit card|emi|owe)\b/.test(lower);
      const sec   = isInv ? "inv" : isExp ? "exp" : "earn";
      const secLabel = { earn:"income", inv:"investment", exp:"spending" }[sec];
      let myTotal = 0, spTotal = 0;
      const span = isYearQuery ? `Jan–${MONTHS[nowMo]} ${nowYr}` : moLabel;
      const monthsToScan = isYearQuery ? Array.from({length: nowMo+1}, (_,i) => [nowYr, i]) : [[tYr, tMo]];
      for (const [y, m] of monthsToScan) {
        for (const c of (cats[sec] || [])) {
          const v = parseFloat(getMD(data, y, m)?.[sec]?.[c.k] || 0);
          if (c.o === "self") myTotal += v;
          else if (c.o === "spouse") spTotal += v;
        }
      }
      if (myTotal === 0 && spTotal === 0) return { text: `No ${secLabel} entries to compare for ${span}.` };
      const winner = myTotal > spTotal ? displayName : spouseName;
      const wVal = Math.max(myTotal, spTotal), lVal = Math.min(myTotal, spTotal);
      const diff = wVal - lVal;
      return { text: `⚖️ **${secLabel.charAt(0).toUpperCase() + secLabel.slice(1)} — ${span}**\n\n• **${displayName}:** ${fC(myTotal)}\n• **${spouseName}:** ${fC(spTotal)}\n\n**${winner}** leads by **${fC(diff)}** (${lVal > 0 ? `${Math.round(diff / lVal * 100)}% more` : "—"}).` };
    }

    // ── Affordability: "can I afford 500", "do we have room for a 2000 vacation"
    if (/\b(can (?:i|we) afford|do (?:i|we) have (?:room|enough|the cash) for|enough for|can (?:i|we) (?:spend|spare|swing|stretch to|buy)|afford (?:a |an )?\d|will it fit|fits (?:in|into) (?:my|our) (?:budget|cash))\b/.test(lower)) {
      const amtMatch = lower.match(/\b(\d[\d,]*(?:\.\d+)?)\s*(k|l|m|cr|lakh|lac|crore|thousand|million)?\b/i);
      if (!amtMatch) return { text: `Tell me the amount, e.g. "can I afford 500?"` };
      const amt = _parseAmt(amtMatch[0]);
      const e = secSum(data, nowYr, nowMo, "earn");
      const x = secSum(data, nowYr, nowMo, "exp");
      const i = secSum(data, nowYr, nowMo, "inv");
      const surplus = e - x - i;
      const verdict = surplus >= amt * 1.5 ? "✅ **Comfortable.** You'd still have a healthy buffer."
                    : surplus >= amt       ? "🟢 **Yes, but tight.** Most of this month's surplus would go to it."
                    : surplus > 0          ? `🟡 **Stretched.** You only have ${fC(surplus)} surplus left this month.`
                    :                        "🔴 **Not this month.** You're already negative cash flow.";
      return { text: `💸 **Can you afford ${fC(amt)}?**\n\nThis month so far:\n• Income: ${fC(e)}\n• Expenses: ${fC(x)}\n• Invested: ${fC(i)}\n• **Surplus: ${fC(surplus)}**\n\n${verdict}` };
    }

    // ── "Am I saving enough?" — savings rate vs the recommended 20% rule
    if (/\b(am i saving enough|are we saving enough|saving enough|do (?:i|we) save enough|enough savings?|saving rate|saving.*rate|how much.*saving|on track.*saving)\b/.test(lower)) {
      const e = secSum(data, nowYr, nowMo, "earn");
      const x = secSum(data, nowYr, nowMo, "exp");
      const i = secSum(data, nowYr, nowMo, "inv");
      if (e <= 0) return { text: `📊 Log your income for ${MONTHS_FULL[nowMo]} first — then I can tell you if you're on track. The general rule of thumb is **save/invest ≥ 20% of income**.` };
      const savRate = ((e - x - i) / e) * 100;
      const invRate = (i / e) * 100;
      const combined = savRate + invRate; // total going-to-future
      let verdict;
      if (combined >= 30)      verdict = "🏆 **Crushing it.** You're well above the 20% benchmark.";
      else if (combined >= 20) verdict = "✅ **On track.** Hitting the classic 20% rule.";
      else if (combined >= 10) verdict = "🟡 **Could improve.** Aim for 20%+ for a comfortable retirement buffer.";
      else if (combined >= 0)  verdict = "🔴 **Light.** Less than 10% to the future — see if any expenses can shift.";
      else                     verdict = "⛔ **Negative.** You're spending + investing more than you earn this month.";
      return { text: `💎 **Saving health — ${MONTHS_FULL[nowMo]} ${nowYr}**\n\n• Income: ${fC(e)}\n• Expenses: ${fC(x)} (${e>0?Math.round(x/e*100):0}%)\n• Invested: ${fC(i)} (${e>0?Math.round(invRate):0}%)\n• Cash kept: ${fC(e-x-i)} (${e>0?Math.round(savRate):0}%)\n\n${verdict}` };
    }

    // ── "Max out" / "fill up" — set a limit-capable category to its remaining annual room
    if (/\b(max(?:imum)?\s+out|maxout|fill (?:up|in)|fill my|top up|top off|top off to (?:the )?limit|hit (?:the )?limit|reach (?:the )?limit|contribute (?:the )?max(?:imum)?)\b/.test(lower)) {
      const hint = lower
        .replace(/\b(max|maximum|out|fill|up|top|off|hit|reach|the|limit|contribute|my|our|please|can|you|to|in|for)\b/gi, " ")
        .replace(/\b20\d\d\b/g, "")
        .replace(/\s+/g, " ").trim();
      const cat = _findCategoryForChat(hint, cats);
      if (cat && cat._score >= 2 && cat.sec === "inv") {
        const lim = getEffectiveLim(cat, nowYr, nowMo, lims);
        if (lim == null) return { text: `**${cat.n}** doesn't have an annual contribution limit set. Add one from the Invest tab to enable max-out.` };
        let ytd = 0;
        for (let m = 0; m <= nowMo; m++) ytd += parseFloat(getMD(data, nowYr, m)?.inv?.[cat.k] || 0);
        const room = Math.max(0, lim - ytd);
        if (room <= 0) return { text: `✅ **${cat.n}** is already maxed out for ${nowYr}.\nYTD: ${fC(ytd)} / Cap: ${fC(lim)}` };
        const curVal = parseFloat(getMD(data, nowYr, nowMo)?.inv?.[cat.k] || 0);
        const newVal = curVal + room;
        return {
          text: `🎯 **${cat.n}** has **${fC(room)}** room left for ${nowYr}.\n\nI'll add **${fC(room)}** to ${MONTHS_FULL[nowMo]} to max it out.\nNew ${MONTHS[nowMo]} value: **${fC(newVal)}** (was ${fC(curVal)}).`,
          action: () => _commitWrite(nowYr, nowMo, "inv", cat.k, String(newVal), cat.n),
        };
      }
    }

    // ── Range query: "how much did we spend on daycare in march and april", "rent feb to may"
    {
      const range = _extractMonthRange(lower, nowYr);
      if (range && (/\b(how much|total|sum|spend|spent|cost|paid|invested|earned)\b/.test(lower) || /\b(rent|salary|tfsa|rrsp|ppf|loan|insurance|emi)\b/.test(lower))) {
        // Strip the range and verbs to get the category hint
        const hint = lower
          .replace(/\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)\b/gi, "")
          .replace(/\b(to|through|thru|until|and|&|how much|total|sum|spend|spent|cost|paid|invested|earned|did|we|on|in|of|the|for|my|our|combined|across|over)\b/gi, "")
          .replace(/\b20\d\d\b/g, "")
          .replace(/\s+/g, " ").trim();
        const cat = _findCategoryForChat(hint, cats);
        if (cat && cat._score >= 2) {
          const { fromMo, toMo, yr: rYr } = range;
          const lo = Math.min(fromMo, toMo), hi = Math.max(fromMo, toMo);
          let sum = 0;
          const breakdown = [];
          for (let m = lo; m <= hi; m++) {
            const v = parseFloat(getMD(data, rYr, m)?.[cat.sec]?.[cat.k] || 0);
            sum += v;
            breakdown.push(`• ${MONTHS[m]} ${rYr}: ${fC(v)}`);
          }
          const secLabel = { earn:"income", exp:"spending", inv:"invested" }[cat.sec];
          return { text: `📊 **${cat.n}** — ${MONTHS[lo]}–${MONTHS[hi]} ${rYr}\n\n${breakdown.join("\n")}\n\n**Total ${secLabel}: ${fC(sum)}**` };
        }
      }
    }

    // ── Smart single-word / short-phrase fallback
    // Strip filler words and year numbers, then fuzzy-match a category or known intent
    const SMART_STRIP = /\b(what|is|are|show|me|my|current|this|month|the|for|how|much|value|amount|check|get|display|tell|about|in|of|at|on|a|an|please|can|you|our|its)\b/g;
    const smartHint = lower.replace(SMART_STRIP," ").replace(/\b20\d\d\b/g," ").replace(/[?!.,]/g,"").replace(/\s+/g," ").trim();
    if (smartHint.length >= 2 && (!/\d/.test(smartHint) || isYearQuery)) {
      const hWords = smartHint.split(/\s+/);
      // Balance / cash intent — skip if query contains an account type (handled above)
      const _hasAccountType = /\b(rrsp|tfsa|fhsa|ppf|lic|nps|epf|401k|pension|resp|isa)\b/.test(lower);
      if (!_hasAccountType && hWords.some(w => _fuzzyScore(w, "balance") >= 0.82 || _fuzzyScore(w, "cash") >= 0.85)) {
        const earn = secSum(data, tYr, tMo, "earn");
        const exp  = secSum(data, tYr, tMo, "exp");
        const inv  = secSum(data, tYr, tMo, "inv");
        return { text: `💵 **Cash Balance — ${moLabel}**\n\nIncome: ${fS(earn)}\n− Expenses: ${fS(exp)}\n− Invested: ${fS(inv)}\n= **${fS(earn - exp - inv)}**` };
      }
      // Category lookup
      const cat = _findCategoryForChat(smartHint, cats);
      if (cat && cat._score >= 2) {
        const secLabel = { earn:"Income", exp:"Expense", inv:"Investment" }[cat.sec];
        const lim = getEffectiveLim(cat, tYr, tMo, lims);
        if (isYearQuery) {
          let ytdTotal = 0;
          for (let m = 0; m <= tMo; m++) ytdTotal += parseFloat(getMD(data, tYr, m)?.[cat.sec]?.[cat.k] || 0);
          let reply = `📌 **${cat.n}** (${secLabel}) — Jan–${MONTHS[tMo]} ${tYr} (YTD)\n\nTotal: **${fC(ytdTotal)}**`;
          if (lim != null) {
            const remaining = lim - ytdTotal;
            if (remaining < 0) reply += `\n⚠️ Over limit by **${fC(Math.abs(remaining))}** — Cap: ${fC(lim)}`;
            else reply += `\nLimit: ${fC(lim)} (${fC(remaining)} remaining)`;
          }
          if (ytdTotal === 0) reply += `\n\nNothing logged yet for ${tYr}.`;
          return { text: reply };
        }
        const val = parseFloat(getMD(data, tYr, tMo)?.[cat.sec]?.[cat.k] || 0);
        const prevMoIdx = tMo === 0 ? 11 : tMo - 1;
        const prevYrIdx = tMo === 0 ? tYr - 1 : tYr;
        const prevVal = parseFloat(getMD(data, prevYrIdx, prevMoIdx)?.[cat.sec]?.[cat.k] || 0);
        let reply = `📌 **${cat.n}** (${secLabel}) — ${moLabel}\n\nCurrent: **${fC(val)}**`;
        if (val > 0 && prevVal > 0) {
          const chgPct = Math.round(((val - prevVal) / prevVal) * 100);
          if (chgPct > 5)       reply += ` ↑${chgPct}% vs last month`;
          else if (chgPct < -5) reply += ` ↓${Math.abs(chgPct)}% vs last month`;
          else                  reply += ` (stable vs last month)`;
        } else if (val > 0 && prevVal === 0) {
          reply += ` (new this month)`;
        }
        if (cat.sec === "exp" && earn > 0 && val > 0)
          reply += `\n💰 **${Math.round((val / earn) * 100)}%** of income`;
        if (lim != null && val > 0) reply += `\nLimit: ${fC(lim)} — **${fC(Math.max(0, lim - val))} left** (${Math.round((val / lim) * 100)}% used)`;
        if (val === 0) reply += `\n\nNothing logged yet for ${moLabel}.`;
        return { text: reply };
      }
    }

    // ── Smarter fallback: instead of a generic "I didn't catch that", show what we tried
    // to understand + offer the top 3 categories that matched the user's words (if any) + actionable
    // suggestions for rephrasing.
    {
      const hint = lower.replace(/\b(what|how|much|is|are|was|were|did|do|i|we|the|a|an|to|of|in|on|for|me|my|our|please|can|you|show)\b/g, " ").replace(/\s+/g, " ").trim();
      const guesses = _scoredCategories(hint, cats).slice(0, 3);
      const hasAmt = /\d/.test(lower);
      let msg = `🤔 I'm not sure what you meant by "${text.trim()}".`;
      if (guesses.length) {
        msg += `\n\n**Did you mean one of these?**\n` + guesses.map(g => `• **${g.n}** — try "${hasAmt ? g.n.toLowerCase() + " " + (lower.match(/\d[\d,]*(?:\.\d+)?/) || ["100"])[0] : "show " + g.n.toLowerCase()}"`).join("\n");
      } else {
        msg += `\n\nTry something like:\n• **Log:** "add ${expName} 2300" or "${salName} 4500"\n• **Query:** "how am I doing?", "show expenses", "net worth"\n• **Specific month:** "rent in march" or "tfsa ytd"\n• **Help:** "help" for the full command list`;
      }
      return { text: msg };
    }
  }

  return processIntent;
}
