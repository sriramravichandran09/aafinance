// SSR smoke test for the ZyncFin 2.0 tab/components. Renders each with realistic mock props
// and asserts no exception is thrown + key strings appear. Catches undefined-ref / bad-destructure
// bugs without needing a browser or auth. Run: node scripts/smoke-tabs.mjs
//
// Uses TypeScript's transpileModule to compile JSX on the fly, and react-dom/server to render.

import { readFileSync } from "fs";
import { dirname, resolve } from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";
import React from "react";
import { renderToString } from "react-dom/server";
import ts from "typescript";

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(__dirname, "../src");
const require = createRequire(import.meta.url);

// Minimal JSX module loader (resolves relative .jsx/.js, transpiles with TypeScript, caches).
const cache = new Map();
function load(absPath) {
  let file = absPath;
  if (!file.endsWith(".jsx") && !file.endsWith(".js")) {
    file = file + (tryExists(file + ".jsx") ? ".jsx" : ".js");
  }
  if (cache.has(file)) return cache.get(file);
  const code = readFileSync(file, "utf8");
  const { outputText: js } = ts.transpileModule(code, {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    fileName: file,
  });
  const module = { exports: {} };
  const localRequire = (spec) => {
    if (spec === "react") return React;
    if (spec === "react/jsx-runtime") return require("react/jsx-runtime");
    if (spec === "react/jsx-dev-runtime") return require("react/jsx-dev-runtime");
    if (spec === "react-dom/server") return { renderToString };
    if (spec.startsWith(".")) return load(resolve(dirname(file), spec));
    return require(spec);
  };
  const fn = new Function("require", "module", "exports", js);
  fn(localRequire, module, module.exports);
  cache.set(file, module.exports);
  return module.exports;
}
function tryExists(p) { try { readFileSync(p); return true; } catch { return false; } }

// ── Mock data ────────────────────────────────────────────────────────────────
const cats = {
  earn: [{ k:"earn_sal1", n:"Salary", i:"user" }],
  exp:  [{ k:"exp_rent", n:"Rent", i:"home" }, { k:"exp_groc", n:"Groceries", i:"cart" }],
  inv:  [{ k:"inv_tfsa1", n:"TFSA", i:"trending", lim:7000 }],
};
const data = { 2026: { 4: { earn:{ earn_sal1:5800 }, exp:{ exp_rent:2300, exp_groc:600 }, inv:{ inv_tfsa1:500 } } } };
const plan = { 2026: { 4: { earn:{}, exp:{ exp_rent:2400 }, inv:{} } } };
const lims = { inv_tfsa1: { 2026: 7000 } };
const port = [{ name:"AAPL", mvCAD:12000, buyCAD:10000, pos:50, price:240, cur:"CAD", ticker:"AAPL" }];

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const MONTHS_FULL = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const fC = (n) => "$" + Math.round(n || 0).toLocaleString();
const fS = (n) => "$" + Math.round(n || 0);
const getMD = (d, y, m) => d?.[y]?.[m] || { earn:{}, exp:{}, inv:{} };
const secSum = (d, y, m, sec) => Object.values(getMD(d, y, m)[sec] || {}).reduce((s, v) => s + (parseFloat(v) || 0), 0);
const getEffectiveLim = (cat, y) => (lims[cat.k]?.[y] ?? cat.lim ?? null);
const portSum = { mv: 12000, profit: 2000, pct: 20 };
const noop = () => {};
const CalcInput = ({ value }) => React.createElement("input", { defaultValue: value, readOnly: true });
const BarChartSVG = () => React.createElement("div", null, "chart");
const PortfolioTab = () => React.createElement("div", null, "portfolio-component");

// ── Test runner ────────────────────────────────────────────────────────────────
let pass = 0, fail = 0;
function check(name, fn, mustInclude = []) {
  try {
    const html = renderToString(React.createElement(fn.Comp, fn.props));
    const missing = mustInclude.filter(s => !html.includes(s));
    if (missing.length) { console.log(`❌ ${name} — rendered but missing: ${missing.join(", ")}`); fail++; }
    else { console.log(`✅ ${name}`); pass++; }
  } catch (e) {
    console.log(`❌ ${name} — threw: ${e.message}`); fail++;
  }
}

const BudgetTab   = load(resolve(SRC, "budget/BudgetTab.jsx")).default;
const OverviewTab = load(resolve(SRC, "tabs/OverviewTab.jsx")).default;
const SaveTab     = load(resolve(SRC, "tabs/SaveTab.jsx")).default;
const ToolsTab    = load(resolve(SRC, "tabs/ToolsTab.jsx")).default;

check("BudgetTab", { Comp: BudgetTab, props: {
  yr:2026, mo:4, cats, data, plan,
  onSetData:noop, onSetPlan:noop, onAddCat:noop, onRenameCat:noop, onSetYr:noop, onSetMo:noop,
  fC, fS, MONTHS, MONTHS_FULL, getMD, secSum,
  impulseItems:[], onSetImpulse:noop,
  liabilities:[], liabBaselineMap:{}, onPrepayLiability:noop, onSetLiabilities:noop,
}}, ["Income", "Expenses", "Rent", "Left this month", "Liabilities"]);

check("OverviewTab", { Comp: OverviewTab, props: {
  user:"sri@x.com", cfg:{ displayName:"Sri", convCur:"INR", baseCur:"CAD" }, yr:2026, mo:4, data, port, portSum, fC, fS,
  fI:(n,r)=>"₹"+Math.round((n||0)*(r||0)),
  MONTHS, MONTHS_FULL, secSum, BarChartSVG, onOpenChat:noop, onGoTab:noop,
  showInr:true, cadInr:61.5, onToggleInr:noop, fxDate:"2026-05-30",
  onSetYr:noop, availableYears:[2025, 2026],
  liabilities:[{ id:"liab_x", name:"Home Loan", loanClass:"mortgage", initialPrincipal:400000, amortizationYears:25, annualInterestRate:5, paymentFrequency:"monthly", startDate:"2024-01-01" }],
  impulseItems:[], onSetImpulse:noop,
}}, ["net worth", "ZyncBot", "Insights", "In My Pocket Today", "Savings rate", "6-month trend", "₹", "year to date", "Liabilities", "Home Loan", "Impulse buffer"]);

check("SaveTab", { Comp: SaveTab, props: {
  portSum, fC, fS, yr:2026, mo:4, data, cats, lims,
  getEffectiveLim, MONTHS, MONTHS_FULL, getMD, onSetData:noop, onSetLim:noop,
  onRenameCat:noop, onAddCat:noop, CalcInput,
  PortfolioTab, portfolioProps:{},
}}, ["YTD Contributed", "TFSA", "portfolio-component", "Add investment"]);

check("ToolsTab", { Comp: ToolsTab, props: {
  user:"sri@x.com", cfg:{ displayName:"Sri" }, theme:"dark", bioEmail:"sri@x.com",
  accentVars:{}, onSetAccent:noop, onCycleTheme:noop, onToggleBio:noop, onOpenSettings:noop,
  appVersion:"2026.05.30.0000",
}}, ["Hub", "Categories", "Face ID", "Theme", "Accent Colors", "ZyncFin · v"]);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
