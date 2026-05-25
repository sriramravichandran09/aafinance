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
  const SUBTRACT_RE = /\b(reduce|minus|subtract|deduct|decrease|less|take off|cut|lower|remove|withdraw|take)\b/;
  const DELETE_ONLY_RE = /\b(clear|undo|reset|delete|zero)\b/;
  const hasSubtractVerb = SUBTRACT_RE.test(lower);
  const hasAmount = /\d/.test(lower);
  const isDelete = (DELETE_ONLY_RE.test(lower) || (hasSubtractVerb && !hasAmount)) && !/\b(add|log|record|set|update|put)\b/.test(lower);
  const hasAction = /\b(add|set|record|log|enter|update|change|put|save|track|spent|pay|paid|invest|deposited|received|got|transferred|contributed|bought|charged|deducted|maxed|deposit|replace|correct|fix|edit)\b/.test(lower);
  const hasAssign = /\b(is|was|=)\b/.test(lower);
  const hasPlus   = /\+\s*\d/.test(lower);
  if (isDelete) return { intent: "DELETE", amount: 0, isDelete: true };
  const isSubtract = hasSubtractVerb && hasAmount;
  if (!isSubtract && !hasAction && !hasAssign && !hasPlus) return null;
  if (!hasAmount) return null;
  const amt = _parseAmt(lower);
  if (!amt || amt > 1_000_000_000) return null;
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
];

// Run
let detected = 0, ambiguous = 0, missed = 0;
const results = [];
for (const [q, expected] of tests) {
  const lower = q.toLowerCase().trim();
  const norm = _normalizeIntent(lower);
  const top = checkTopLevel(norm);
  const entry = _parseEntryIntent(norm);
  let outcome = "MISS";
  if (top)         outcome = `TOP:${top}`;
  else if (entry)  outcome = `ENTRY:${entry.intent}`;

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
