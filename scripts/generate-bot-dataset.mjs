#!/usr/bin/env node
// Generates a balanced corpus of ~5,200 utterance/intent pairs for the ZyncBot NLP layer.
//
// Inputs are parameterised — pass user + spouse names so the corpus reflects this user's setup.
// Defaults are kept neutral so the script also works as a generic seed.
//
// Usage:
//   node scripts/generate-bot-dataset.mjs                              # generic
//   node scripts/generate-bot-dataset.mjs --me sri --spouse saru        # personalised
//
// Output: public/bot-dataset.json — checked at runtime by the chat intent classifier.

import { writeFileSync, mkdirSync } from "fs";
import { dirname } from "path";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, arr) => {
    if (a.startsWith("--")) acc.push([a.slice(2), arr[i + 1]]);
    return acc;
  }, [])
);
const ME     = (args.me     || "sri").toLowerCase();
const SPOUSE = (args.spouse || "saru").toLowerCase();
const TARGET_COUNT = Number(args.count || 5200);

const incomeCategories = [
  `${SPOUSE} salary`, `${ME} salary`, "emp contribution", "other income", "canada cra amt",
  "freelance income", "rental income", "interest income", "dividend income",
];
const expenseCategories = [
  "rent", "hydro bill", "day care", `${ME} - credit card`, `${SPOUSE} - credit card`, "debit card",
  "car emi", "car extra emi", "car insurance", "miscellaneous", "loan",
  "groceries", "utilities", "internet", "phone bill", "subscription", "transport",
];
const investmentCategories = [
  `${ME} tfsa`, `${SPOUSE} tfsa`, `${ME} fhsa`, `${SPOUSE} fhsa`, `${ME} rrsp`, `${SPOUSE} rrsp`,
  `${ME} emp profit sharing`, `${SPOUSE} emp profit sharing`,
  `${ME} indian stocks`, `${SPOUSE} indian stocks`, `${ME} canada stocks`, `${SPOUSE} canada stocks`,
  `${ME} saving act`, `${SPOUSE} savings act`,
  "captain chitti investment", "gold", `${ME} pension`, `${SPOUSE} pension`,
  `${ME} ppf`, `${SPOUSE} ppf`, `${ME} lic`, "aarin lic", `${ME} insurance`, `${SPOUSE} insurance`,
  "blr plot", "mutual funds", "etf",
];

const verbs = {
  log_income:     ["add", "log", "record", "enter", "set", "received", "got paid", "credited", "tracked", "put", "deposited"],
  log_expense:    ["add", "log", "record", "spent", "paid", "charged", "deducted", "drained", "put on", "dropped on"],
  log_investment: ["add", "invested", "put into", "saved in", "stashed", "contributed", "deposited to", "moved to", "allocated"],
  action_clear:   ["clear", "undo", "reset", "delete", "remove", "wipe", "zero out", "cancel"],
};

const fillers = ["", "for this month", "in the app", "right now", "today", "for the portfolio", "under my account", "to the ledger", "real quick"];
const months  = ["january","february","march","april","may","june","july","august","september","october","november","december","this month","last month","next month"];
const amounts = ["100","250","500","1200","2300","4500","5800","1500+2500","50+120","3000","12.30","4.50","16500","7000"];

const dataset = [];

// 1) Income
for (const v of verbs.log_income) for (const c of incomeCategories) for (const a of amounts) for (const m of months) {
  dataset.push({ utterance: `${v} ${c} ${a} for ${m}`, intent: "log_income", category: c });
  dataset.push({ utterance: `${c} is ${a} in ${m}`,    intent: "log_income", category: c });
}

// 2) Expense
for (const v of verbs.log_expense) for (const c of expenseCategories) for (const a of amounts) {
  const f = fillers[Math.floor(Math.random() * fillers.length)];
  dataset.push({ utterance: `${v} ${a} on ${c} ${f}`.trim(), intent: "log_expense", category: c });
  dataset.push({ utterance: `paid ${c} bill ${a}`,            intent: "log_expense", category: c });
}

// 3) Investment
for (const v of verbs.log_investment) for (const c of investmentCategories) for (const a of amounts) {
  dataset.push({ utterance: `${v} ${a} into ${c}`, intent: "log_investment", category: c });
  dataset.push({ utterance: `allocated ${a} to ${c}`, intent: "log_investment", category: c });
}

// 4) Queries
const queryTemplates = [
  ["how much did we spend on [CAT]", "query_category"],
  ["what is the total for [CAT]",    "query_category"],
  ["show me [CAT] balance",          "query_category"],
  ["how much room left in [CAT]",    "query_limits"],
  ["check the limit for [CAT]",      "query_limits"],
  ["is [CAT] maxed out",             "query_limits"],
  ["what is [CAT] worth right now",  "query_portfolio"],
  ["show market value of [CAT]",     "query_portfolio"],
  ["p&l for [CAT]",                  "query_portfolio"],
];
const allCategories = [...incomeCategories, ...expenseCategories, ...investmentCategories];
for (const [t, intent] of queryTemplates) for (const c of allCategories) {
  dataset.push({ utterance: t.replace("[CAT]", c), intent, category: c });
}

// 5) Clear actions
for (const v of verbs.action_clear) for (const c of allCategories) {
  dataset.push({ utterance: `${v} ${c}`,          intent: "action_clear", category: c });
  dataset.push({ utterance: `please ${v} my ${c}`,intent: "action_clear", category: c });
}

// 6) Global summaries
const summaryQueries = [
  "how am i doing", "show my expenses", "income summary", "spending trend", "6 month overview",
  "what is our cash balance", "show my total investments", "overall profit amount", "cad to inr rate",
  "net worth", "savings rate", "budget health", "quarterly breakdown", "yearly summary",
];
for (const q of summaryQueries) {
  dataset.push({ utterance: q,                 intent: "query_summary" });
  dataset.push({ utterance: `can you show the ${q}`, intent: "query_summary" });
  dataset.push({ utterance: `${q} dashboard`,  intent: "query_summary" });
}

// 7) Polite/verbose padding (Archetype 8)
const politePrefixes = ["could you please ", "would you mind ", "i'd like to ", "hey bot ", "please ", ""];
for (const p of politePrefixes) for (const q of summaryQueries.slice(0, 6)) {
  dataset.push({ utterance: `${p}${q}`.trim(), intent: "query_summary" });
}

// 8) Direct-executive style (Archetype 7) — short keyword-only
for (const c of expenseCategories) for (const a of ["2300", "1500", "450"]) {
  dataset.push({ utterance: `${c} ${a}`, intent: "log_expense", category: c });
}
for (const c of incomeCategories) for (const a of ["5800", "4500"]) {
  dataset.push({ utterance: `${c} ${a}`, intent: "log_income", category: c });
}

// 9) Typos & shorthand (Archetype 4)
const typoMap = {
  rent: ["rant", "rnt"],
  hydro: ["hydroo", "hidro"],
  groceries: ["grosery", "groseries"],
  miscellaneous: ["misclaneus", "misclanous", "misc"],
  insurance: ["insrance", "insurnce"],
  tfsa: ["tsfa", "tsfaa"],
  rrsp: ["rsp", "rrsp"],
};
for (const [right, wrongs] of Object.entries(typoMap)) for (const w of wrongs) for (const a of ["500", "2300"]) {
  dataset.push({ utterance: `add ${w} ${a}`, intent: "log_expense", category: right });
}

// Shuffle + truncate to target
for (let i = dataset.length - 1; i > 0; i--) {
  const j = Math.floor(Math.random() * (i + 1));
  [dataset[i], dataset[j]] = [dataset[j], dataset[i]];
}
const final = dataset.slice(0, TARGET_COUNT);

const outPath = "public/bot-dataset.json";
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify({ generatedAt: new Date().toISOString(), me: ME, spouse: SPOUSE, count: final.length, examples: final }, null, 2));
console.log(`✅ Wrote ${final.length} utterance/intent pairs to ${outPath} (me=${ME}, spouse=${SPOUSE})`);
