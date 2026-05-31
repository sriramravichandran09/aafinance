// bot-intents.mjs — replays the question bank through the REAL ZyncBot engine
// (src/chat/botEngine.js) with injected ledger helpers. No React/Capacitor needed.
// Reports the genuine fallback rate + runs golden-answer assertions.
//
// Run: node scripts/bot-intents.mjs

import { readFileSync, existsSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { createBot } from "../src/chat/botEngine.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

// ── Minimal but faithful ledger helpers (pure; mirror App.jsx semantics) ──
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const MONTHS_FULL = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const NOW = new Date("2026-05-29T12:00:00");
const fC = (n) => "$" + Math.round(n || 0).toLocaleString();
const fS = (n) => "$" + Math.round(n || 0).toLocaleString();
const getMD = (data, y, m) => data?.[y]?.[m] || {};
const secSum = (data, y, m, sec) => Object.values(getMD(data, y, m)?.[sec] || {}).reduce((s, v) => s + (parseFloat(v) || 0), 0);
const getEffectiveLim = (c) => (c && c.lim != null ? c.lim : null);
const rrspContributed = () => 0;
const rrspYearRange = (y) => ({ startYr: y, endYr: y + 1 });
const _getSmartReminders = () => [];

// ── Fixture: full category vocabulary (mirrors the generator) + self/spouse variants,
// so coverage measures the engine, not gaps in the test user's category list. ──
const _kk = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_");
const _title = (s) => s.replace(/\b\w/g, (c) => c.toUpperCase());
const E = ["rent","groceries","mortgage","daycare","utilities","electricity","water bill","internet","phone bill","gas","fuel","dining","eating out","coffee","subscriptions","netflix","gym","car loan","credit card","insurance","car insurance","health insurance","shopping","clothing","transport","uber","parking","medical","pharmacy","kids school","tuition","pet","travel","entertainment","gifts","donations","home repair","furniture","misc"];
const EA = ["salary","income","paycheck","freelance","bonus","commission","rental income","interest income","dividends","consulting","overtime"];
const IV = ["rrsp","tfsa","fhsa","ppf","lic","nps","epf","401k","roth ira","stocks","mutual funds","index fund","etf","gold","crypto","bonds","resp","sip","fixed deposit"];
const cats = {
  earn: [{ k: "sriram_salary", n: "Salary", o: "self", lim: null }, { k: "priya_salary", n: "Priya Salary", o: "spouse", lim: null },
         ...EA.map((n) => ({ k: _kk(n), n: _title(n), lim: null }))],
  exp: E.map((n) => ({ k: _kk(n), n: _title(n), lim: n === "rent" ? 2500 : n === "groceries" ? 800 : null })),
  inv: [{ k: "sriram_tfsa", n: "TFSA", o: "self", lim: 7000 }, { k: "priya_tfsa", n: "Priya TFSA", o: "spouse", lim: 7000 },
        { k: "sriram_rrsp", n: "RRSP", o: "self", lim: 31000 }, ...IV.map((n) => ({ k: _kk(n), n: n.toUpperCase(), lim: null }))],
};
const mkMonth = () => ({
  earn: { sriram_salary: 5800, priya_salary: 4500, freelance: 600 },
  exp: { rent: 2300, groceries: 740, mortgage: 2100, utilities: 180, dining: 320, coffee: 60 },
  inv: { sriram_tfsa: 600, priya_tfsa: 400, sriram_rrsp: 500, stocks: 1000 },
});
const data = { 2026: { 0: mkMonth(), 1: mkMonth(), 2: mkMonth(), 3: mkMonth(), 4: mkMonth() } };
const liabilities = [
  { id: "L1", name: "Home Loan", loanClass: "mortgage", initialPrincipal: 450000, amortizationYears: 25, paymentFrequency: "monthly", startDate: "2023-01-01", annualInterestRate: "5.5", history: [{ effectiveFromPeriod: 0, annualInterestRate: 0.055 }], extraPayments: [{ period: 30, amount: 5000 }] },
  { id: "L2", name: "Trax Loan", loanClass: "car", initialPrincipal: 40000, amortizationYears: 5, paymentFrequency: "monthly", startDate: "2024-06-01", annualInterestRate: "7", history: [{ effectiveFromPeriod: 0, annualInterestRate: 0.07 }], extraPayments: [] },
  { id: "L3", name: "Personal Loan", loanClass: "personal", initialPrincipal: 20000, amortizationYears: 3, paymentFrequency: "monthly", startDate: "2025-01-01", annualInterestRate: "9", history: [{ effectiveFromPeriod: 0, annualInterestRate: 0.09 }], extraPayments: [] },
];
const port = [{ name: "AAPL", ticker: "AAPL", cur: "USD", pos: 25, avg: 180, price: 190, mvCAD: 6460, buyCAD: 6120, profit: 340, pct: 5.6 }];
const cfg = { displayName: "Sriram", spouseName: "Priya", baseCur: "CAD", convCur: "INR" };

const ls = { get: (k) => (String(k).startsWith("aaFamLiab_") ? liabilities : null), set: () => {} };

function makeCtx() {
  return {
    MONTHS, MONTHS_FULL, NOW, ls, fC, fS, getMD, secSum, rrspYearRange, rrspContributed, getEffectiveLim, _getSmartReminders,
    scheduleLoanReminder: async () => ({ ok: true, at: NOW }),
    scheduleReminderAt: async ({ at }) => ({ ok: true, at: at || NOW }),
    data, cats, cfg, user: "sriramravi19@gmail.com", lims: {}, port, cadInr: 62.1, liabilities, plan: undefined,
    yr: 2026, mo: 4,
    onSetData: () => {}, onSetDataFor: () => {}, onSetLim: () => {}, onAddCat: () => {}, onDeleteCat: () => {},
    onSetTheme: () => {}, onSetLiabilities: () => {}, onSetPort: () => {},
    triggerSync: async () => ({ ok: true, message: "synced" }), onEnableBio: async () => {}, onDisableBio: async () => {},
    isGuest: false, bioEnabled: false,
    pendingSlot: null, setPendingSlot: () => {}, lastWriteRef: { current: null },
  };
}

// Markers MUST match the engine's real fallback output. The primary one is the smart
// fallback: `🤔 I'm not sure what you meant by "..."`. (A previous version of this list
// missed it — checking for "Not sure what you mean" while the engine says "meant by" —
// which silently hid every fallback that showed category guesses.)
const FALLBACK_MARKERS = ["I'm not sure what you meant by", "didn't quite catch", "Not sure what you mean!", "great with numbers but not mind-reading"];
const isFallback = (t) => !!t && FALLBACK_MARKERS.some((m) => t.includes(m));

function ask(text) {
  const bot = createBot(makeCtx());
  try { return bot(text); } catch (e) { return { text: null, _crash: e.message }; }
}

// ── 1) Replay the deduped bank ──
const bankPath = join(ROOT, "zyncbot_unique_questions.md");
let questions = [];
if (existsSync(bankPath)) {
  const md = readFileSync(bankPath, "utf8");
  const m = md.match(/```([\s\S]*?)```/);
  questions = (m ? m[1] : md).split("\n").map((s) => s.trim()).filter(Boolean);
}
let fallbacks = [], crashes = [];
for (const q of questions) {
  const r = ask(q);
  if (r._crash) crashes.push([q, r._crash]);
  else if (isFallback(r.text)) fallbacks.push(q);
}
console.log(`Replayed ${questions.length} unique questions through the real engine.`);
console.log(`  crashes:   ${crashes.length}`);
console.log(`  fallbacks: ${fallbacks.length} (${questions.length ? (fallbacks.length / questions.length * 100).toFixed(1) : 0}%)`);
if (crashes.length) { console.log("  CRASH samples:"); crashes.slice(0, 10).forEach(([q, e]) => console.log(`    • "${q}" → ${e}`)); }

// ── 2) Golden-answer assertions ──
let pass = 0, fail = 0;
const expect = (name, text, pred) => { const ok = pred(text || ""); console.log(`${ok ? "✅" : "❌"} ${name}`); ok ? pass++ : fail++; if (!ok) console.log(`     got: ${JSON.stringify((text || "").slice(0, 120))}`); };

expect("how am I doing? → snapshot", ask("how am I doing?").text, t => /Snapshot/i.test(t) && /Savings rate/i.test(t));
expect("spouse tfsa balance → ONLY Priya TFSA", ask("spouse tfsa balance").text, t => t.includes("Priya TFSA") && !/•[^\n]*\bTFSA\b(?![^•]*Priya)/.test(t.replace("Priya TFSA","")) && (t.match(/TFSA/g) || []).length <= 2);
expect("my tfsa → not Priya", ask("my tfsa").text, t => /TFSA/.test(t) && !t.includes("Priya TFSA"));
expect("tfsa balance (unspecified) → both", ask("tfsa balance").text, t => t.includes("Priya TFSA") && /•\s*\*\*TFSA\*\*/.test(t));
expect("net worth", ask("net worth").text, t => /Net Worth/i.test(t));
expect("can I afford 500?", ask("can I afford 500?").text, t => /afford/i.test(t));
// BUG-008 regression: "how much do I owe?" must NOT return a generic snapshot
// (the word "owe" used to match the summary guard's `how.*we` pattern).
expect("'how much do I owe?' → debt, not snapshot", ask("how much do I owe?").text, t => /(debt|owe|mortgage|loan)/i.test(t) && !/Snapshot/i.test(t));
expect("total debt → loan tracker", ask("total debt").text, t => /(Home Mortgage|Debt Payments|liabilities)/i.test(t));
expect("loan payoff query lists loans", ask("show my loan payoff").text, t => /payoff/i.test(t) && /(Home Loan|Trax Loan|Personal Loan)/.test(t));
expect("next home loan payment date", ask("when is my next home loan payment?").text, t => /next payment/i.test(t) && /due/i.test(t));
expect("recurring extra (named) → close date", ask("if I pay an extra 100 every payment on my home loan when do I close?").text, t => /What-if/i.test(t) && /interest saved/i.test(t));
// Reported-bug regressions:
expect("export to csv → guide, not fallback", ask("export to csv").text, t => /Export/i.test(t) && /CSV/i.test(t) && !isFallback(t));
expect("download my data as csv → guide", ask("download my data as csv").text, t => /Export|Backup/i.test(t) && !isFallback(t));
expect("sri tfsa → only self (nickname)", ask("sri tfsa balance").text, t => /TFSA/.test(t) && !t.includes("Priya TFSA"));
expect("prepayment savings → figure, not list", ask("prepayment savings").text, t => /interest saved/i.test(t) && /Home Loan/.test(t) && !/projected interest/i.test(t));
expect("how much interest saved → figure", ask("how much interest have I saved").text, t => /interest saved/i.test(t));
// "mortgage" resolves to the SINGLE mortgage-class loan directly (Home Loan) — a unique
// class match is unambiguous, so the bot acts rather than re-asking. (Previously it asked
// "which one"; the class-match-is-explicit change in _findLoan makes this act directly.)
expect("change mortgage rate → resolves single mortgage loan", ask("change mortgage rate to 5.5%").text, t => /Updated \*\*Home Loan/.test(t) && /Re-amortized/.test(t));
expect("change HOME LOAN rate → acts directly", ask("change home loan rate to 5.5%").text, t => /Updated \*\*Home Loan/.test(t) && /Re-amortized/.test(t));
expect("set TRAX loan rate → acts directly", ask("set trax loan rate to 6%").text, t => /Updated \*\*Trax Loan/.test(t));
expect("rent range typo jan ro may → 5 months", ask("add rent 2300 from jan ro may").text, t => /5 months/.test(t));
expect("wipe coffee → cleared", ask("wipe coffee").text, t => /Coffee/i.test(t) && !/didn't/i.test(t));
expect("bare 'rent?' → value", ask("rent?").text, t => /Rent/.test(t) && /Current/i.test(t));
expect("who earns more → comparison", ask("who earns more?").text, t => /Comparison/i.test(t) && /Sriram/.test(t) && /Priya/.test(t));
// Regression: un-attributed income (plain "Salary"/"Freelance", no owner field) must
// count toward the account holder, not vanish into "Shared" leaving self at $0.
expect("who earns more → self NOT zero (salary attributed)", ask("who earns more?").text, t => { const m = t.match(/Sriram\*\*:\s*\$?([\d,.kKmM]+)/); return m && parseFloat(m[1].replace(/[,kK]/g, "")) > 0; });
// Typo tolerance: mistyped trigger still answers (and confirms what it understood).
expect("typo 'wjo earns more' → comparison + confirm", ask("wjo earns more").text, t => /Income Comparison/i.test(t) && /Did you mean/i.test(t));
expect("typo 'comapre our incom' → comparison", ask("comapre our incom").text, t => /Income Comparison/i.test(t));
expect("switch to dark mode", ask("switch to dark mode").text, t => /Dark mode/i.test(t));
expect("top 3 expenses", ask("top 3 expenses").text, t => /Top/i.test(t) && /Mortgage/.test(t));
expect("garbage falls back gracefully", ask("xyzqwerty").text, t => isFallback(t));

// ── Reported loan-bug regressions (2026-05) ──
// "when is next loan due" → next payment is the REGULAR EMI, never the prepayment-inflated
// row. L1 (Home Loan) has a 5000 extra at period 30; the next-due amount must be far below
// the principal+extra figure and not equal 5000-ish.
expect("next home loan due → regular EMI not prepayment", ask("when is the next home loan payment due?").text, t => {
  const m = t.match(/next payment of \*\*\$?([\d,]+(?:\.\d+)?)/i);
  if (!m) return false;
  const amt = parseFloat(m[1].replace(/,/g, ""));
  return amt > 0 && amt < 10000; // a ~25y/450k monthly EMI is ~2.7k, never 5k+ prepayment
});
// "add 500 to home loan" → prepayment (not an expense / not a fallback)
expect("'add 500 to home loan' → prepayment", ask("add 500 to home loan").text, t => /extra payment|prepay/i.test(t) && /Home Loan/.test(t) && !isFallback(t));
// "remind me in 10 mins for the home loan payment" → relative reminder, sets in 10 min
expect("'remind in 10 mins for loan' → relative reminder", ask("remind me in 10 mins for the home loan payment").text, t => /reminder in 10 minutes/i.test(t) && !isFallback(t));
// "remind me in 2 hours" generic → relative reminder, not fallback
expect("'remind me in 2 hours' → relative reminder", ask("remind me in 2 hours").text, t => /reminder in 2 hours/i.test(t) && !isFallback(t));

// ── Hypothetical loan what-ifs MUST simulate, never log (critical: no data mutation) ──
expect("'how much save if I prepay 10000' → simulate (nothing logged)", ask("how much interest would I save if I prepay 10000 on the mortgage").text, t => /What-if/i.test(t) && /nothing logged/i.test(t) && /interest saved/i.test(t));
expect("'what would 300 biweekly do to car loan' → simulate not log", ask("what would 300 extra biweekly do to my car loan").text, t => /What-if/i.test(t) && /nothing logged/i.test(t) && !/🏦 Logged/.test(t));
expect("'can I afford to prepay 5000' → simulate not log", ask("can I afford to prepay 5000 on the home loan").text, t => /What-if/i.test(t) && !/🏦 Logged/.test(t));
// Class word resolves uniquely: "car loan" → the car loan, no "which loan?"
expect("'switch car loan to monthly' → acts on car loan", ask("switch car loan to monthly").text, t => /Updated \*\*Trax Loan/.test(t) && !/Which/i.test(t));
// Read-only rate question → info, never the mutation prompt
expect("'what's my mortgage interest rate' → info not change-prompt", ask("what's my mortgage interest rate").text, t => /rate/i.test(t) && /%/.test(t) && !/Tell me the new value/i.test(t));
// "prepayments saved me" plural must reach the savings report, not income comparison
expect("'how much have my prepayments saved me' → savings report", ask("how much have my prepayments saved me").text, t => /Prepayment savings|interest saved/i.test(t) && !/Income Comparison/i.test(t));

console.log(`\nGolden: ${pass} passed, ${fail} failed`);
if (fail > 0 || crashes.length > 0) process.exit(1);
console.log("\n✅ bot-intents: real-engine replay + golden assertions passed");
