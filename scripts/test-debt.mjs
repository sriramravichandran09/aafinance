// Sanity tests for the debt engine. Run: node scripts/test-debt.mjs
import { readFileSync } from "fs";
import { dirname, resolve } from "path";
import { fileURLToPath } from "url";
import ts from "typescript";

const __dirname = dirname(fileURLToPath(import.meta.url));
const file = resolve(__dirname, "../src/utils/debtEngine.js");
const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
});
const mod = { exports: {} };
new Function("exports", "module", outputText)(mod.exports, mod);
const { amortize, simulatePrepayment, paymentFor } = mod.exports;

let pass = 0, fail = 0;
const approx = (a, b, tol = 1) => Math.abs(a - b) <= tol;
function ok(name, cond) { if (cond) { pass++; console.log("✅ " + name); } else { fail++; console.log("❌ " + name); } }

// 1) Known mortgage payment: $300k, 5% annual, 30y monthly ≈ $1610.46/mo
const m = paymentFor(300000, 0.05 / 12, 360);
ok("paymentFor 30y mortgage ≈ 1610", approx(m, 1610.46, 1));

// 2) Car loan amortizes to zero by the end of tenure
const car = { initialPrincipal: 45000, amortizationYears: 5, paymentFrequency: "monthly",
  history: [{ effectiveFromPeriod: 0, annualInterestRate: 0.0649 }] };
const a = amortize(car);
ok("car loan pays off within tenure", a.paidOff && a.payoffPeriod <= a.nTotal);
ok("car loan total paid > principal", a.totalPaid > 45000);
ok("car loan ~60 periods", a.payoffPeriod === 60);

// 3) Mid-tenure rate hike increases lifetime interest
const carHike = { ...car, history: [
  { effectiveFromPeriod: 0, annualInterestRate: 0.0649 },
  { effectiveFromPeriod: 12, annualInterestRate: 0.0899 },
] };
const aHike = amortize(carHike);
ok("rate hike raises total interest", aHike.totalInterest > a.totalInterest);

// 4) Extra payment reduces interest and shortens the loan
const sim = simulatePrepayment(car, { period: 3, amount: 5000 });
ok("prepayment saves interest", sim.interestSaved > 0);
ok("prepayment shortens tenure", sim.periodsSaved > 0);

// 5) Zero-interest loan: payment = principal / n, no interest
const z = amortize({ initialPrincipal: 12000, amortizationYears: 1, paymentFrequency: "monthly",
  history: [{ effectiveFromPeriod: 0, annualInterestRate: 0 }] });
ok("0% loan has no interest", approx(z.totalInterest, 0, 0.01) && approx(z.monthlyPayment, 1000, 0.01));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
