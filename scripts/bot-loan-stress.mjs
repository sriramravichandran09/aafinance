// bot-loan-stress.mjs — 50 realistic loan/liability questions run through the REAL engine.
// Flags every fallback ("I'm not sure") and lets us eyeball the actual answers. Run:
//   node scripts/bot-loan-stress.mjs
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createBot } from "../src/chat/botEngine.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const NOW = new Date("2026-05-29");
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const MONTHS_FULL = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const fC = (n) => "$" + (Math.round((n + Number.EPSILON) * 100) / 100).toLocaleString();
const fS = fC;

// Two-loan fixture so disambiguation & class-matching are exercised; one biweekly, one monthly.
const liabilities = [
  { id: "L1", name: "Home Loan", loanClass: "mortgage", initialPrincipal: 450000, amortizationYears: 25, paymentFrequency: "monthly", startDate: "2023-01-01", annualInterestRate: "5.5", history: [{ effectiveFromPeriod: 0, annualInterestRate: 0.055 }], extraPayments: [{ period: 20, amount: 5000 }] },
  { id: "L2", name: "Trax Loan", loanClass: "car", initialPrincipal: 40000, amortizationYears: 5, paymentFrequency: "biweekly", startDate: "2024-06-01", annualInterestRate: "7", history: [{ effectiveFromPeriod: 0, annualInterestRate: 0.07 }], extraPayments: [] },
];
const cfg = { displayName: "Sriram", spouseName: "Priya", baseCur: "CAD", convCur: "INR" };
const ls = { get: (k) => (String(k).startsWith("aaFamLiab_") ? liabilities : null), set: () => {} };

function makeCtx() {
  return {
    MONTHS, MONTHS_FULL, NOW, ls, fC, fS,
    getMD: () => ({}), secSum: () => 0, rrspYearRange: () => [], rrspContributed: () => 0, getEffectiveLim: () => 0, _getSmartReminders: () => [],
    scheduleLoanReminder: async () => ({ ok: true, at: NOW }),
    scheduleReminderAt: async ({ at }) => ({ ok: true, at: at || NOW }),
    data: { 2026: { 4: { earn:{}, exp:{}, inv:{} } } }, cats: { earn:[], exp:[], inv:[] },
    cfg, user: "u", lims: {}, port: [], cadInr: 62.1, liabilities, plan: undefined,
    yr: 2026, mo: 4,
    onSetData: () => {}, onSetDataFor: () => {}, onSetLim: () => {}, onAddCat: () => {}, onDeleteCat: () => {},
    onSetTheme: () => {}, onSetLiabilities: () => {}, onSetPort: () => {},
    triggerSync: async () => ({}), onEnableBio: async () => {}, onDisableBio: async () => {},
    isGuest: false, bioEnabled: false,
    pendingSlot: null, setPendingSlot: () => {}, lastWriteRef: { current: null },
  };
}

const FALLBACK = ["I'm not sure what you meant by", "didn't quite catch", "Not sure what you mean!", "great with numbers but not mind-reading"];
const isFallback = (t) => !!t && FALLBACK.some((m) => t.includes(m));
function ask(text) { const bot = createBot(makeCtx()); try { return bot(text); } catch (e) { return { text: "💥 CRASH: " + e.message, _crash: true }; } }

// 50 realistic loan questions a user would actually type.
const QUERIES = [
  // — what-if savings simulations (the user's examples) —
  "if I add 100 along with biweekly how much can I save",
  "if I add 1k in prepayment how much can I save",
  "if I pay an extra 200 every month on home loan when do I close",
  "what if I add 500 extra each payment to the car loan",
  "how much interest would I save if I prepay 10000 on the mortgage",
  "if I pay 2000 extra now how much sooner is the home loan done",
  "show me the prepayment savings if I put 5000 on home loan",
  "what would 300 extra biweekly do to my car loan",
  "simulate paying an extra 1000 on the mortgage",
  "if I throw 15k at the home loan what happens",
  // — logging actual prepayments —
  "add 500 to home loan",
  "prepay 1000 on the mortgage",
  "put an extra 250 toward the car loan",
  "pay an extra 2000 on home loan",
  "I paid 600 extra on the mortgage this month",
  "log a lump sum of 3000 on home loan",
  "make an excess payment of 750 on car loan",
  "advance 1200 on the mortgage",
  "overpay 400 on home loan",
  "add 100 prepayment to trax loan",
  // — next payment / due dates —
  "when is my next home loan payment",
  "when is the next car loan payment due",
  "when is next loan due",
  "next mortgage payment date",
  "how much is my next home loan payment",
  "when is my next EMI",
  "what's the next due date on the car loan",
  "when do I pay the mortgage next",
  // — reminders —
  "remind me about the home loan payment",
  "remind me in 10 mins for the home loan payment",
  "set a reminder for my mortgage payment",
  "notify me before the car loan is due",
  "remind me in 2 hours",
  "ping me when the home loan payment is coming up",
  // — balances / status / payoff —
  "what's my home loan balance",
  "how much do I owe on the mortgage",
  "when will the car loan be paid off",
  "show my loan payoff",
  "how many years left on the home loan",
  "what's my total debt",
  "how much interest will I pay on the mortgage in total",
  // — prepayment savings reports —
  "prepayment savings",
  "how much interest have I saved",
  "interest saved on my mortgage",
  "how much have my prepayments saved me",
  // — rate / frequency —
  "change home loan rate to 4.9%",
  "switch car loan to monthly",
  "set home loan to biweekly",
  "what's my mortgage interest rate",
  // — edge / phrasing —
  "can I afford to prepay 5000 on the home loan",
];

let fallbacks = [], crashes = [];
console.log(`\n=== ${QUERIES.length} loan queries ===\n`);
QUERIES.forEach((q, i) => {
  const r = ask(q);
  const t = (r.text || "").replace(/\n+/g, " ⏎ ").slice(0, 130);
  const flag = r._crash ? "💥" : isFallback(r.text) ? "❌" : "✅";
  if (r._crash) crashes.push(q);
  else if (isFallback(r.text)) fallbacks.push(q);
  console.log(`${flag} [${String(i + 1).padStart(2)}] "${q}"`);
  console.log(`        → ${t}`);
});

console.log(`\n=== SUMMARY: ${QUERIES.length - fallbacks.length - crashes.length} answered, ${fallbacks.length} fallback, ${crashes.length} crash ===`);
if (fallbacks.length) { console.log("\nFALLBACKS:"); fallbacks.forEach(q => console.log(`  • ${q}`)); }
if (crashes.length) { console.log("\nCRASHES:"); crashes.forEach(q => console.log(`  • ${q}`)); }

// CI gate: any loan query that falls back or crashes is a regression.
if (fallbacks.length || crashes.length) process.exit(1);
console.log("\n✅ bot-loan-stress: all 50 loan queries answered (no fallbacks, no crashes)");
