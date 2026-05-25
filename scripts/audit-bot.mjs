#!/usr/bin/env node
// Audit the bot's parsing layer against a representative slice of the 10 archetypes.
// We can't load React state, so we exercise just the pure parsing functions:
//   _normalizeIntent, _parseEntryIntent, _parseAmt, _extractMonthYear, _scoredCategories
// + check which top-level regexes in processAndSend would catch each query.

// Inline minimal copies of the parser functions
function _levenshtein(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] : 1 + Math.min(dp[i - 1][j - 1], dp[i - 1][j], dp[i][j - 1]);
  }
  return dp[m][n];
}
function _fuzzyScore(hw, cw) {
  if (hw === cw) return 1;
  const stem = (w) => w.replace(/ies$/, "y").replace(/es$/, "").replace(/s$/, "");
  if (stem(hw) === stem(cw)) return 0.95;
  if (cw.startsWith(hw) || hw.startsWith(cw)) return 0.85;
  if (cw.includes(hw) || hw.includes(cw)) return 0.75;
  const maxLen = Math.max(hw.length, cw.length);
  if (maxLen < 3) return 0;
  return Math.max(0, 1 - _levenshtein(hw, cw) / maxLen);
}
const _INTENT_KEYWORDS = ["balance","expenses","expense","income","savings","saving","investments","investment","portfolio","salary","spending","summary","overview","budget","remaining","total","show","check","rent","invest","contribute","deposit","withdraw","profit","return","annual","monthly","yearly","year","trend","history","limit","room","available","cash","tfsa","rrsp","fhsa","ppf","lic","mortgage","insurance","interest","previous","current","top","biggest","daily","weekly","combined","family","percent","percentage","compare","breakdown","health","performance","rate","burn","household","joint","highest","largest"];
const _STOP_WORDS = new Set(["with","without","from","into","onto","over","under","about","that","this","these","those","what","when","where","which","while","whether","whose","whom","were","will","would","could","should","shall","might","than","then","also","just","like","much","many","more","most","some","such","said","says","need","want","wants","does","done","didn","make","made","take","give","gave","get","got","goes","come","came","know","knew","think","really","very","quite","have","having","being","been","were","they","them","their","there","please","thanks","thank","around","across","behind","before","after","because","since","yes","sure","okay","cool","wait"]);
function _normalizeIntent(lower) {
  return lower.split(/\s+/).map(w => {
    if (w.length < 4) return w;
    if (_STOP_WORDS.has(w)) return w;
    let best = w, bestScore = 0.84;
    for (const kw of _INTENT_KEYWORDS) { const s = _fuzzyScore(w, kw); if (s > bestScore) { bestScore = s; best = kw; } }
    return best;
  }).join(" ");
}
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
  const SUBTRACT_RE = /\b(reduce|minus|subtract|deduct|decrease|less|take off|cut|lower|remove|withdraw|take|adjust.*down)\b/;
  const DELETE_ONLY_RE = /\b(clear|undo|reset|delete|zero)\b/;
  const hasSubtractVerb = SUBTRACT_RE.test(lower);
  const hasAmount = /\d/.test(lower);
  const isDelete = (DELETE_ONLY_RE.test(lower) || (hasSubtractVerb && !hasAmount)) && !/\b(add|log|record|set|update|put)\b/.test(lower);
  const hasAction = /\b(add|set|record|log|enter|update|change|put|save|track|spent|pay|paid|invest|deposited|received|got|transferred|contributed|bought|charged|deducted|maxed|deposit|replace|correct|fix|edit|sent|send|wired|slapped|dropped|dumped|came\s+out|drained|moved|allocated|stashed|saved|adjust)\b/.test(lower);
  const hasAssign = /\b(is|was|=)\b/.test(lower);
  const hasPlus   = /\+\s*\d/.test(lower);
  if (isDelete) return { intent: "DELETE", amount: 0, isDelete: true };
  const isSubtract = hasSubtractVerb && hasAmount;
  if (!isSubtract && !hasAction && !hasAssign && !hasPlus) return null;
  if (!hasAmount) return null;
  const amt = _parseAmt(lower);
  if (amt == null || amt < 0 || amt > 1_000_000_000) return null;
  if (isSubtract) return { intent: "SUBTRACT", amount: amt };
  const isReplace = /\b(change|update|set|replace|correct|fix|edit|override)\b/.test(lower) || hasAssign;
  return { intent: isReplace ? "REPLACE" : "ADD", amount: amt };
}

// Top-level regexes from processAndSend (NEW handlers added)
const TOP_LEVEL = [
  ["greeting (whole-msg)", /^(hi|hello|hey(?:\s+bot)?|yo|sup|howdy|hiya|good\s*(morning|afternoon|evening|night|noon|day)|morning|evening|afternoon|noon|night|greetings|namaste|bonjour|hola|ciao|ola|salut|konnichiwa|shalom|wake\s+up|gn|g\.n\.)[\s!.\,]*$/i],
  ["date_query",     /\b(what.*day|today.*date|date.*today|what.*date|what.*today|what day|current date|today is|day today|what time|current time)\b/],
  ["fx_rate",        /\b(fx|forex|exchange rate|conversion rate|currency rate|cad to inr|usd to inr|inr to cad|inr to usd|dollar to rupee|rupee to dollar|convert.*to (inr|cad|usd))\b/],
  ["net_worth",      /\b(net worth|networth|total wealth|total assets?|how (rich|wealthy)|how much (i|we) (have|own)|all my money|total money|my wealth|our wealth|asset.*liability|liability.*asset)\b/],
  ["max_out",        /\b(max(?:imum)?\s+out|maxout|fill (?:up|in)|fill my|top up|top off|hit (?:the )?limit|reach (?:the )?limit|contribute (?:the )?max(?:imum)?)\b/],
  ["affordability",  /\b(can (?:i|we) afford|do (?:i|we) have (?:room|enough|the cash) for|enough for|can (?:i|we) (?:spend|spare|swing|stretch to|buy)|afford (?:a |an )?\d|will it fit|fits (?:in|into) (?:my|our) (?:budget|cash))\b/],
  ["comparison",     /\b(who (?:earns?|spent|spends?|saves?|invested|invests?|paid|owes?)|whose (?:rrsp|tfsa|fhsa|ppf|salary|income|credit card|emi)|compare (?:me|us|my|our|spouse|wife|husband|salary|income|investments?|expenses?))\b/],
  ["portfolio_add",  /\b(portfolio|stock|share|holding|ticker)\b/, /\b(add|buy|log|record|track|invest)\b/],
  ["cat_add",        /\b(add|create|new|make)\b/, /\b(category|cat|section|entry type|type)\b/],
  ["cat_delete",     /\b(delete|remove|drop)\b/, /\b(category|cat)\b/],
  ["how_to_log",     /\b(how\s+(to|do\s+i|can\s+i)|how\s+do\s+we)\b/, /\b(add|log|record|track|enter|set)\b/],
  ["app_info",       /\b(what.*app|what.*this|what.*zync|app.*do|how.*work|how.*use|benefit|feature|guide|explain|about this|about my|my finances)\b/],
  ["spouse_name",    /\b(spouse|wife|husband|partner|better half)\b/, /\b(name|who|what|called|call)\b/],
  ["my_name",        /\b(my name|who am i|what.*my name|what.*called)\b/],
  ["joke",           /\b(joke|funny|laugh|cheer|motivate?|quote|fun fact|inspire|entertain)\b/],
  ["help",           /\b(help|what can you|commands|how to use)\b/],
  ["budget_health",  /\b(budget health|budget check|budget status|over budget|on budget|all limits|limit check|overspent|overspending|budget analysis|budget breakdown|budget overview|budget situation|budget looking|my budget|check.*budget|budget.*check|am i.*budget|are we.*budget|budget summary)\b/],
  ["reminders",      /\b(what.*log|should i log|what.*add.*today|reminders?|remind me|to.*do.*list|pending.*entries?|missing.*entries?|what.*missing|not.*logged|haven.*logged)\b/],
];

const RANGE_RE = /\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)\b\s*(?:to|through|thru|until|and|&|-|–|—)\s*\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)\b/i;

function checkTopLevel(lower) {
  for (const r of TOP_LEVEL) {
    const [name, ...regexes] = r;
    if (regexes.every(re => re.test(lower))) return name;
  }
  if (RANGE_RE.test(lower) && /\b(how much|total|sum|spend|spent|cost|paid|invested|earned|rent|salary|tfsa|rrsp|ppf|loan|insurance|emi)\b/.test(lower)) return "range_query";
  // Secondary "show <section>" handlers — fire when no digit + no action verb
  const noAmt = !/\d/.test(lower);
  const noVerb = !/\b(add|log|record|set|put|buy)\b/.test(lower);
  if (/\b(expenses?|spend|spending|costs?)\b/.test(lower) && noAmt) return "section_expenses";
  if (/\b(income|earn|earnings|revenue|salary)\b/.test(lower) && noAmt && noVerb) return "section_income";
  if (/\bportfolio\b/.test(lower) && noAmt && noVerb) return "section_portfolio";
  if (/\b(invest|investments?|savings?)\b/.test(lower) && noAmt && noVerb) return "section_invest";
  if (/\b(tax estimate|estimate.*tax|how much.*tax|rough tax|income tax estimate|tax.*this year|annual tax|tax.*year|owe.*tax|tax.*owe)\b/.test(lower)) return "tax_estimate";
  if (/\b(am i saving enough|saving enough|do i save enough|saving rate|how much.*saving)\b/.test(lower)) return "saving_enough";
  if (/\b(still owe|owe on|loan balance|outstanding|debt total|total debt|how much.*owe|what.*owe|credit card.*(balance|total)|outstanding debt|debt summary|my debt|our debt|loan summary|total loans)\b/.test(lower)) return "debt_query";
  if (/\b(price of|value of|worth of|what.*worth)\b/.test(lower)) return "price_query";
  if (/\b(trend|6\s*month|six\s*month|pattern|over\s*time|history|historical)/i.test(lower) || /\boverview\b/.test(lower)) return "trend_query";
  // High-level summary handler — the real code has guards (must not contain investment-type or income/expense), but accepts this set
  if (/\b(how.*doing|how.*we|how.*family|status|report|summary|overview|snapshot|wealth|financial|overall|big\s*picture|dashboard|family.*doing|family.*status)\b/i.test(lower) &&
      !/\b(cash|tfsa|rrsp|fhsa|ppf|lic|nps|epf|401k|pension)\b/i.test(lower) &&
      !/\b(income|earn|expenses?|spend|invest)\b/i.test(lower)) return "summary";
  if (/^(thanks?(?:\s+bot)?|thank you|thx|ty|appreciated|appreciate it|cool thanks|nice|awesome|great|perfect|good job|well done|good bot|love it)[\s!.\,]*$/i.test(lower.trim())) return "thanks";
  return null;
}

// Simulate the user's category roster for short-form path testing
const MOCK_CATS = {
  earn: ["saru salary","sri salary","emp contribution","other income","canada cra amt","freelance income","rental income"].map(n => ({ n, k: n.replace(/\s/g,"_") })),
  exp:  ["rent","hydro bill","day care","sri credit card","saru credit card","debit card","car emi","car extra emi","car insurance","miscellaneous","loan","groceries","utilities"].map(n => ({ n, k: n.replace(/\s/g,"_") })),
  inv:  ["sri tfsa","saru tfsa","sri fhsa","saru fhsa","sri rrsp","saru rrsp","sri emp profit sharing","saru emp profit sharing","sri indian stocks","saru indian stocks","sri saving act","saru savings act","saru canada stocks","captain chitti investment","gold","sri pension","saru pension","saru ppf","sri ppf","sri lic","aarin lic","sri insurance","saru insurance","blr plot"].map(n => ({ n, k: n.replace(/\s/g,"_") })),
};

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

function trySmartFallback(lower) {
  const SMART_STRIP = /\b(what|is|are|show|me|my|current|this|month|the|for|how|much|value|amount|check|get|display|tell|about|in|of|at|on|a|an|please|can|you|our|its)\b/g;
  const smartHint = lower.replace(SMART_STRIP," ").replace(/\b20\d\d\b/g," ").replace(/[?!.,]/g,"").replace(/\s+/g," ").trim();
  if (smartHint.length >= 2) {
    if (/\d/.test(smartHint) && !/\b(year|annual|ytd)\b/.test(lower)) return null; // hard-no path
    const cat = _scoredCategories(smartHint, MOCK_CATS)[0];
    if (cat && cat._score >= 2) return "SMART_CATEGORY:" + cat.n;
  }
  return null;
}

function tryShortFormAdd(lower) {
  const wordCount = lower.split(/\s+/).filter(Boolean).length;
  const hasNoVerb = !/\b(add|set|record|log|enter|update|change|put|save|track|spent|pay|paid|invest|deposited|received|got|transferred|contributed|bought|charged|deducted|maxed|deposit|replace|correct|fix|edit|reduce|minus|subtract|deduct|decrease|remove|withdraw|clear|undo|reset|delete|zero|sent|came|slapped|dropped|dumped)\b/.test(lower);
  if (!(wordCount >= 2 && wordCount <= 8 && hasNoVerb && /\d/.test(lower))) return null;
  const wordsOnly = lower
    .replace(/\b\d[\d,]*(?:\.\d+)?\s*(?:k|l|m|cr|lakh|lac|crore|thousand|million)?\b/gi, "")
    .replace(/\b(rupees?|rs|inr|usd|cad|gbp|dollars?|pounds?|euros?)\b/gi, "")
    .replace(/\s+/g, " ").trim();
  const cat = _scoredCategories(wordsOnly, MOCK_CATS)[0];
  if (cat && cat._score >= 3) return "SHORT_ADD:" + cat.n;
  return null;
}

// Test queries from the 10 archetypes
const tests = [
  // Archetype 1: Cross-border immigrant
  ["sent 50000 inr to saru ppf 2034 this morning", "log_investment"],
  ["what is the current price of my blr plot in cad?", "query"],
  ["check the live cad to inr rate right now", "query_fx"],
  ["added 12000 rupees to sri ppf account", "log_investment"],
  ["convert my portfolio total to inr", "query_portfolio"],
  // Archetype 2: Tech professional
  ["max out my sri rrsp with 16500", "log_investment"],
  ["put 7000 into saru tfsa for the year", "log_investment"],
  ["how much room left in my sri fhsa?", "query_limits"],
  ["log 1500 to saru emp profit sharing", "log_investment"],
  ["is my rrsp capacity reached for 2026?", "query_limits"],
  // Archetype 3: Busy parent
  ["day care bill came out 1400 in april", "log_expense"],
  ["add 200 to captain chitti investment", "log_investment"],
  ["paid aarin lic premium of 150", "log_expense"],
  ["saru credit card was charged 450 for kid clothes", "log_expense"],
  ["how much did we spend on daycare in march and april?", "query_range"],
  // Archetype 4: Messy typer
  ["add rant 2300 apr", "log_expense"],
  ["hydro bil was 145", "log_expense"],
  ["put 500 in sri rsp", "log_investment"],
  ["saru tsfa +200", "log_investment"],
  ["car emi dductd 450", "log_expense"],
  ["clear out the misclaneus stuff", "action_clear"],
  // Archetype 5: Debt crusher
  ["slapped an extra 500 on car extra emi", "log_expense"],
  ["how much do we still owe on the loan?", "query"],
  ["log loan installment of 350 for march", "log_expense"],
  ["clear the extra emi input for this month", "action_clear"],
  // Archetype 6: Freelancer
  ["got an extra 1200 in other income today", "log_income"],
  ["adjust sri salary down by 400 for march", "log_subtract"],
  ["received a canada cra amt payment of 320", "log_income"],
  ["log 0 for other income this month", "log_income"],
  // Archetype 7: Executive
  ["rent 2300", "log_expense"],
  ["sri salary 5800", "log_income"],
  ["show expenses", "summary"],
  ["clear daycare", "action_clear"],
  ["portfolio status", "query_portfolio"],
  // Archetype 8: Polite
  ["could you please record that we received 300 from the CRA?", "log_income"],
  ["hey bot, I accidentally added 150 to debit card, can you clear that?", "action_clear"],
  ["I am checking to see how much money is currently remaining in our savings act", "query"],
  ["would you mind showing me the trend for our investments over time?", "query_trend"],
  // Archetype 9: Analytical investor
  ["what is our overall profit percentage on the front page?", "query_portfolio"],
  ["show the market value change % for stocks", "query_portfolio"],
  ["what percentage of our income went to investments vs expenses?", "query"],
  ["are my saving rates up compared to last month?", "query"],
  ["give me a complete breakdown of overall profit amount", "query_summary"],
  // Archetype 10: Minimalist
  ["spent 4.50 on debit card for coffee", "log_expense"],
  ["add 12.30 to miscellaneous", "log_expense"],
  ["undo the 5 dollar charge on saru credit card", "action_clear"],
  ["reset my miscellaneous account to zero", "action_clear"],
  ["did we log any other income under twenty dollars?", "query"],
  // Other realistic asks
  ["net worth", "summary"],
  ["am I saving enough?", "query"],
  ["tax estimate", "query"],
  ["can I afford 500?", "query"],
  ["who earns more this year?", "query"],

  // === EXTENDED STRESS-TEST SET (50 more) ===
  // Polite/verbose
  ["could you please tell me my net worth", "query"],
  ["I would like to know my saving rate", "query"],
  ["would you mind showing me last month's expenses", "query"],
  ["hey bot can you record 2500 for rent today", "log_expense"],
  ["please add 500 to my tfsa account", "log_investment"],
  ["I just paid 145 for the hydro bill", "log_expense"],
  // Hyper-casual / mobile typer
  ["rent2300", "log_expense"],
  ["sl 5800", "log_income"],
  ["tfsa 200", "log_investment"],
  ["grocery 120", "log_expense"],
  ["+200 saru tfsa", "log_investment"],
  ["cc1 450", "log_expense"],
  // Indian/NRI
  ["transferred 50000 rupees to ppf", "log_investment"],
  ["sent 2 lakh to saru ppf", "log_investment"],
  ["paid 25k in rent this month", "log_expense"],
  ["1.5 lakh from cra refund", "log_income"],
  ["50k saru tfsa", "log_investment"],
  // Queries
  ["how much rent did we pay this year", "query_category"],
  ["total spend on groceries", "query_category"],
  ["my tfsa balance please", "query_category"],
  ["show daycare ytd", "query_category"],
  ["what is my rrsp worth", "query_category"],
  ["how much do I have in tfsa", "query_category"],
  // Comparisons
  ["who has more in their tfsa", "comparison"],
  ["whose credit card spend is higher", "comparison"],
  ["compare my and saru rrsp", "comparison"],
  // Action verbs
  ["zero out the misc", "action_clear"],
  ["wipe loan entry", "action_clear"],
  ["remove the rent for april", "action_clear"],
  ["delete tfsa 500", "action_clear"],
  ["reset insurance", "action_clear"],
  // Summary
  ["overall summary", "summary"],
  ["my financial dashboard", "summary"],
  ["show big picture", "summary"],
  ["how is the family doing", "summary"],
  // Trend
  ["show me my spending trend", "query_trend"],
  ["6 month overview", "query_trend"],
  ["spending pattern last 6 months", "query_trend"],
  // Range
  ["rent feb to may", "range"],
  ["tfsa march through june", "range"],
  ["how much groceries from january to march", "range"],
  // Limits
  ["how much room left in saru tfsa", "query_limits"],
  ["max contribution rrsp this year", "max_out"],
  ["fill up my fhsa", "max_out"],
  // Affordability
  ["can we afford a 2000 vacation", "affordability"],
  ["do I have room for a 500 expense", "affordability"],
  // FX
  ["what is the dollar to rupee rate", "fx"],
  ["convert 1000 cad to inr", "fx"],
  // Misc
  ["thanks bot", "greeting_only"],
  ["good night", "greeting_only"],
];

// Run
let detected = 0, ambiguous = 0, missed = 0;
const results = [];
for (const [q, expected] of tests) {
  const lower = q.toLowerCase().trim();
  const norm = _normalizeIntent(lower);
  const top = checkTopLevel(norm);
  const entry = _parseEntryIntent(norm);
  const shortAdd = tryShortFormAdd(norm);
  const smart = trySmartFallback(norm);
  let outcome = "MISS";
  if (top)             outcome = `TOP:${top}`;
  else if (shortAdd)   outcome = shortAdd;
  else if (entry)      outcome = `ENTRY:${entry.intent}`;
  else if (smart)      outcome = smart;

  const ok = outcome !== "MISS";
  if (ok) detected++;
  else missed++;
  results.push({ query: q, expected, outcome });
}

console.log(`\n=== BOT AUDIT ===\nTotal queries: ${tests.length}\nDetected (some intent fires): ${detected}\nMissed (fallback fires): ${missed}\nCoverage: ${Math.round(detected / tests.length * 100)}%\n`);
console.log("BY-QUERY OUTCOME:");
for (const r of results) {
  const tag = r.outcome === "MISS" ? "❌ MISS" : "✅";
  console.log(`${tag.padEnd(8)} expected:${r.expected.padEnd(16)} → ${r.outcome.padEnd(22)} :: "${r.query}"`);
}
