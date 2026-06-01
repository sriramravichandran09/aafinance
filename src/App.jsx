import { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense, memo } from "react";

// Lazy chunk: ChatTab is ~2000 lines and only loads when the user opens the ZyncBot fab.
// Saves ~25-30% of the initial JS bundle.
const ChatTab = lazy(() => import("./chat/ChatTab.jsx"));
import BarChartSVG from "./components/BarChartSVG";
import BudgetTab2 from "./budget/BudgetTab.jsx";
import OverviewTab from "./tabs/OverviewTab.jsx";
import SaveTab from "./tabs/SaveTab.jsx";
import ToolsTab from "./tabs/ToolsTab.jsx";
import OnboardingCarousel from "./components/OnboardingCarousel.jsx";
import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";
import { StatusBar, Style } from "@capacitor/status-bar";
import { SplashScreen } from "@capacitor/splash-screen";
import { BiometricAuth } from "@aparajita/capacitor-biometric-auth";
import { Keyboard, KeyboardResize } from "@capacitor/keyboard";
import { signInWithGoogle, signOutGoogle, refreshGoogleAccessToken } from "./auth/googleAuth";
import { initSessionManager, destroySessionManager, recordActivity } from "./auth/sessionManager";
import { liabilityExpensesForMonth, liabilityScheduledForMonth, liabilityCategories, recordLiabilityPayment } from "./utils/debtEngine";
import { exportTextFile } from "./utils/exportFile";
import { CAT_EMOJI } from "./components/orb.js";
import { tapMedium, selection as hapticSelection } from "./utils/haptics.js";
import { downloadSnapshot, uploadSnapshot } from "./sync/driveSync";
import { gatherSnapshot, applySnapshot, hasLocalData, snapshotFingerprint } from "./sync/dataSnapshot";
import { inviteFamilyMember, listIncomingFamilyShares, downloadFamilyFile, listOwnedFamilyMembers, removeFamilyMember, pushFamilyFile, releaseFamilyLock, isLockHeldBy, isLockStale, peekFamilyFile } from "./sync/familyShare";
import { getSavedPassphrase, savePassphrase } from "./sync/familyCrypto";
import { diffPayload, applyPending, countPending } from "./sync/mergeSnapshot";

// ─── CONSTANTS ───────────────────────────────────────────────────────────────
export const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
export const MONTHS_FULL = ["January","February","March","April","May","June","July","August","September","October","November","December"];
export const NOW = new Date();
const CK = "aaFamCfg6", FXK = "aaFamFx6", THEME_K = "aaFamTheme";
const GUEST_EMAIL = "guest@local";
// Workspace-aware per-user keys. Solo: `aaFam6_<email>`. Family: same + `_fam_<owner>`.
// Each workspace's data lives in its own localStorage slot so switching doesn't clobber.
function wsSuffix(ws) { return ws && ws.kind === "family" && ws.ownerEmail ? `_fam_${ws.ownerEmail}` : ""; }
const SK_USER   = (email, ws) => `aaFam6_${email}${wsSuffix(ws)}`;
const CATK_USER = (email, ws) => `aaFamCats6_${email}${wsSuffix(ws)}`;
const PK_USER   = (email, ws) => `aaFamPort6_${email}${wsSuffix(ws)}`;
const LIMK_USER = (email, ws) => `aaFamLims6_${email}${wsSuffix(ws)}`;
const CK_USER   = (email, ws) => `aaFamCfg6_${email}${wsSuffix(ws)}`;
const PLANK_USER = (email, ws) => `aaFamPlan6_${email}${wsSuffix(ws)}`;
const APP_VERSION = "2026.06.01.2040";

// ─── AURORA design tokens (ZyncFin 2.0) ───────────────────────────────────────
// Per-section accents drive the gradient hero color. CSS vars are injected at
// runtime and can be overridden by the user via the accent picker in Tools.
const AURORA_DARK = `
  --bg:#07080f;--bg-1:#0d0f1c;--bg-2:#131627;--bg-3:#1a1d2e;
  --tx:#e8eaf6;--tx-mut:rgba(232,234,246,.55);--tx-dim:rgba(232,234,246,.30);
  --acc-overview:#9b7ff4;--acc-budget:#14b8a6;--acc-save:#ffb84d;--acc-tools:#ff5f72;
  --income:#2dd4bf;--expense:#ff5f72;--invest:#4d9fff;--balance:#a3e635;
  --orb-1:#ffa726;--orb-2:#42a5f5;--orb-3:#ab47bc;--orb-4:#ef5350;
  --orb-5:#26c6da;--orb-6:#66bb6a;--orb-7:#ec407a;--orb-8:#ffca28;
  --r-card:20px;--r-pill:999px;--r-tile:18px;
`;
const AURORA_LIGHT = `
  --bg:#ffffff;--bg-1:#f5f5f7;--bg-2:#eeeef2;--bg-3:#e6e7ed;
  --tx:#0d0f1c;--tx-mut:rgba(13,15,28,.62);--tx-dim:rgba(13,15,28,.34);
  --acc-overview:#7a5cf0;--acc-budget:#0e8c84;--acc-save:#d99820;--acc-tools:#e0455a;
  --income:#10a99c;--expense:#e0455a;--invest:#3f7be0;--balance:#7da82c;
  --orb-1:#f29027;--orb-2:#2f8be0;--orb-3:#8b35a8;--orb-4:#d83b3b;
  --orb-5:#1eb2c8;--orb-6:#3da155;--orb-7:#d62d6c;--orb-8:#e6ad15;
  --r-card:20px;--r-pill:999px;--r-tile:18px;
`;

const THEME_CSS = {
  dark: `:root{
    ${AURORA_DARK}
    --aa-bg:#000000;--aa-bg2:#141414;--aa-bg3:#0a0a0a;
    --aa-card:#141414;--aa-card2:#111111;
    --aa-border:rgba(255,255,255,.10);--aa-border2:rgba(255,255,255,.16);--aa-line:rgba(255,255,255,.08);
    --aa-text:#ffffff;--aa-text2:rgba(255,255,255,.82);--aa-text3:rgba(255,255,255,.55);--aa-text4:rgba(255,255,255,.32);
    --aa-input:rgba(255,255,255,.08);--aa-input-border:rgba(255,255,255,.14);
    --aa-hero:#141414;--aa-yr:#141414;--aa-port:#141414;
    --aa-sheet-row:rgba(255,255,255,.05);
    --aa-bubble:#2a2c34;--aa-bubble-tx:#ffffff;
    --aa-acc-earn:#00c878;--aa-acc-exp:#e05068;--aa-acc-inv:#3b8bf0;
    --aa-odk2:#ffffff;--aa-odk3:rgba(255,255,255,.78);--aa-odk4:rgba(255,255,255,.50);
    --aa-odk-card:rgba(255,255,255,.07);--aa-odk-border:rgba(255,255,255,.10);}`,
  light: `:root{
    ${AURORA_LIGHT}
    --aa-bg:#ffffff;--aa-bg2:#f5f5f7;--aa-bg3:#fafafa;
    --aa-card:#f5f5f7;--aa-card2:#f0f0f2;
    --aa-border:rgba(0,0,0,.10);--aa-border2:rgba(0,0,0,.16);--aa-line:rgba(0,0,0,.07);
    --aa-text:#000000;--aa-text2:rgba(0,0,0,.70);--aa-text3:rgba(0,0,0,.48);--aa-text4:rgba(0,0,0,.28);
    --aa-input:rgba(0,0,0,.06);--aa-input-border:rgba(0,0,0,.12);
    --aa-hero:#f5f5f7;--aa-yr:#f5f5f7;--aa-port:#f5f5f7;
    --aa-sheet-row:rgba(0,0,0,.04);
    --aa-bubble:#e4e5ea;--aa-bubble-tx:#000000;
    --aa-acc-earn:#007a47;--aa-acc-exp:#c42d40;--aa-acc-inv:#1a5cc8;
    --aa-odk2:#000000;--aa-odk3:rgba(0,0,0,.68);--aa-odk4:rgba(0,0,0,.44);
    --aa-odk-card:rgba(0,0,0,.05);--aa-odk-border:rgba(0,0,0,.10);}`
};
const SESSION_KEY    = "aaFamSess";
// How long after the last activity a Face-ID-enrolled user can re-open/refresh the
// app without being challenged again. Stops the "asks for Face ID on every refresh"
// annoyance while still locking after a real idle gap.
// Grace window after which a re-open requires re-authentication (Face ID / Google).
// Kept short — like a banking app — so "opening after some time" always re-challenges.
// Only covers accidental reloads and quick task-switches, NOT a genuine idle gap.
const BIO_UNLOCK_GRACE_MS = 2 * 60 * 1000; // 2 minutes
const LIVE_PX_KEY    = "aaFamLivePx";
// Hours of day (24h) at which to auto-fetch live prices
const LIVE_FETCH_HOURS_WEEKDAY = [9.583, 13.0, 16.0]; // 09:35, 13:00, 16:00
const LIVE_FETCH_HOURS_WEEKEND = [9.583];               // 09:35 only

const DEFAULT_CFG = {};

// Maps category key → SVG icon code for CatIcon component
const KEY_TO_ICON = {
  // earn
  earn_sal1:"user",     earn_sal2:"user",     earn_emp:"building",  earn_other:"plus",
  earn_cra:"landmark",  earn_rent_r:"home",
  // exp
  exp_rent:"home",      exp_hydro:"bolt",     exp_groc:"cart",      exp_cc1:"card",
  exp_cc2:"card",       exp_car:"car",        exp_ins:"shield",     exp_misc:"package",
  exp_school:"users",   exp_util:"bolt",
  // inv
  inv_tfsa1:"trending", inv_tfsa2:"trending", inv_rrsp1:"lock",     inv_rrsp2:"lock",
  inv_fhsa1:"key",      inv_fhsa2:"key",      inv_sav:"coin",       inv_ppf1:"file",      inv_ppf2:"file",
  inv_mf:"chart",       inv_lic:"shield",     inv_nps:"lock",       inv_gold:"coin",
  inv_401k1:"lock",     inv_401k2:"lock",     inv_ira1:"trending",  inv_ira2:"trending",
  inv_hsa:"health",     inv_brok:"chart",     inv_isa1:"trending",  inv_isa2:"trending",
  inv_pension:"lock",   inv_ret1:"lock",      inv_ret2:"lock",      inv_stock:"chart",
};

// Generic fallback categories — used only when a user has no saved categories yet
// (i.e. before onboarding completes). buildTemplate() is the source of truth for
// real category sets. The `o` field tags ownership for self/spouse disambiguation.
const DCATS = {
  earn: [
    { k:"earn_sal1",  n:"Salary",            i:"user",     lim:null, o:"self" },
    { k:"earn_other", n:"Other Income",      i:"plus",     lim:null, o:null  },
  ],
  exp: [
    { k:"exp_rent",   n:"Rent / Mortgage",   i:"home",     lim:null, o:null  },
    { k:"exp_groc",   n:"Groceries",         i:"cart",     lim:null, o:null  },
    { k:"exp_util",   n:"Utilities",         i:"bolt",     lim:null, o:null  },
    { k:"exp_cc1",    n:"Credit Card",       i:"card",     lim:null, o:"self" },
    { k:"exp_misc",   n:"Miscellaneous",     i:"package",  lim:null, o:null  },
  ],
  inv: [
    { k:"inv_sav",    n:"Savings",           i:"coin",     lim:null, o:null  },
  ],
};

const ACC = { earn:"var(--aa-acc-earn)", exp:"var(--aa-acc-exp)", inv:"var(--aa-acc-inv)" };
const IBG = { earn:"rgba(0,200,120,.12)", exp:"rgba(224,80,104,.12)", inv:"rgba(59,139,240,.12)" };
const CHART_COLORS = ["#00f0b0","#a87eff","#d96070","#ffb84d","#34d9c3","#f472b6","#facc15","#60a5fa"];

// ─── CURRENCY GLOBALS (synced from cfg each render) ──────────────────────────
let _baseCur = "CAD";
let _convCur = "INR";
function curLocale(c) {
  return ({CAD:"en-CA",USD:"en-US",EUR:"de-DE",GBP:"en-GB",AUD:"en-AU",INR:"en-IN",SGD:"en-SG",NZD:"en-NZ",AED:"en-AE",JPY:"ja-JP"})[c?.toUpperCase()] || "en-US";
}
function curSymbol(c) {
  return ({CAD:"$",USD:"$",AUD:"$",SGD:"$",NZD:"$",EUR:"€",GBP:"£",INR:"₹",JPY:"¥",AED:"د.إ"})[c?.toUpperCase()] || "$";
}

// ─── HELPERS ─────────────────────────────────────────────────────────────────
export const ls = {
  get: (k) => { try { return JSON.parse(localStorage.getItem(k)) || null; } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del: (k) => { try { localStorage.removeItem(k); } catch {} },
};

export const fC = (n) => { try { return new Intl.NumberFormat(curLocale(_baseCur), { style:"currency", currency:_baseCur||"CAD", maximumFractionDigits:0 }).format(n||0); } catch { return String(n||0); } };
const fI = (n, rate) => { if (!rate) return ""; try { return new Intl.NumberFormat(curLocale(_convCur), { style:"currency", currency:_convCur||"INR", maximumFractionDigits:0 }).format((n||0)*rate); } catch { return ""; } };
export const fS = (n) => {
  const a = Math.abs(n||0), sym = curSymbol(_baseCur), neg = n < 0 ? "-" : "";
  const trim = (x) => x.replace(/\.0$/, "");
  if (_baseCur === "INR") {
    if (a >= 10000000) return neg + sym + trim((a/10000000).toFixed(1)) + "Cr";
    if (a >= 100000)   return neg + sym + trim((a/100000).toFixed(1)) + "L";
    if (a >= 1000)     return neg + sym + trim((a/1000).toFixed(1)) + "k";
  } else {
    if (a >= 1000000) return neg + sym + trim((a/1000000).toFixed(1)) + "M";
    if (a >= 100000)  return neg + sym + (a/1000).toFixed(0) + "k";
    if (a >= 1000)    return neg + sym + trim((a/1000).toFixed(1)) + "k";
  }
  return fC(n);
};

function calcExpr(expr) {
  if (!expr && expr !== 0) return { ok:true, v:0 };
  let s = String(expr).trim().replace(/,/g,"");
  if (s.startsWith("=")) s = s.slice(1);
  if (!/^[\d\s+\-*/.()×÷]+$/.test(s)) return { ok:false, e:"Invalid characters" };
  s = s.replace(/×/g,"*").replace(/÷/g,"/");
  try {
    // eslint-disable-next-line no-new-func
    const r = Function('"use strict";return(' + s + ')')();
    if (!isFinite(r)) return { ok:false, e:"Division by zero" };
    return { ok:true, v: Math.round(r * 100) / 100 };
  } catch { return { ok:false, e:"Bad expression" }; }
}

function emptyMonth() {
  return {
    earn: Object.fromEntries(DCATS.earn.map(c => [c.k, ""])),
    exp:  Object.fromEntries(DCATS.exp.map(c  => [c.k, ""])),
    inv:  Object.fromEntries(DCATS.inv.map(c  => [c.k, ""])),
  };
}

export function getMD(data, y, m) {
  return data?.[y]?.[m] || { earn:{}, exp:{}, inv:{} };
}

// Replaces literal "Spouse" in default category names with the user's spouse's actual name.
export function resolveN(name, spouseName) {
  if (!spouseName) return name;
  return name.replace(/\bSpouse\b/g, spouseName);
}

// Suggests categories the user has logged in 2+ recent months but not the current one.
// Used by both HomeTab (To Log This Month card) and ChatTab (smart reminders).
export function _getSmartReminders(data, cats, nowYr, nowMo) {
  const reminders = [];
  const allCats = [
    ...(cats.earn||[]).map(c => ({...c, sec:"earn"})),
    ...(cats.exp||[]).map(c => ({...c, sec:"exp"})),
    ...(cats.inv||[]).map(c => ({...c, sec:"inv"})),
  ];
  const secLabel = { earn:"Income", exp:"Expense", inv:"Investment" };
  allCats.forEach(c => {
    let streak = 0;
    const pastAmts = [];
    for (let i = 1; i <= 3; i++) {
      let m = nowMo - i, y = nowYr;
      if (m < 0) { m += 12; y--; }
      const v = parseFloat(getMD(data, y, m)?.[c.sec]?.[c.k] || 0);
      if (v > 0) { streak++; pastAmts.push(v); }
      else break;
    }
    if (streak >= 2) {
      const curVal = parseFloat(getMD(data, nowYr, nowMo)?.[c.sec]?.[c.k] || 0);
      if (curVal === 0) {
        const avg = pastAmts.reduce((s, v) => s + v, 0) / pastAmts.length;
        reminders.push({ name: c.n, sec: c.sec, secLabel: secLabel[c.sec], key: c.k, avg, streak });
      }
    }
  });
  return reminders;
}
function setMD(data, y, m, sec, k, v) {
  const d = JSON.parse(JSON.stringify(data));
  if (!d[y]) d[y] = {};
  if (!d[y][m]) d[y][m] = { earn:{}, exp:{}, inv:{} };
  d[y][m][sec][k] = v;
  return d;
}
export function secSum(data, y, m, sec) {
  const md = getMD(data, y, m);
  return Object.values(md[sec] || {}).reduce((a, v) => a + (parseFloat(v)||0), 0);
}
function yrSum(data, y, sec) {
  let t = 0;
  for (let mo = 0; mo < 12; mo++) t += secSum(data, y, mo, sec);
  return t;
}

// Fiscal-year start month derived from base currency:
//   CAD → March (RRSP convention),  INR → April,  others → January.
// Returning a number (0–11) keeps callers simple.
function fyStartMonth() {
  const c = (_baseCur || "CAD").toUpperCase();
  if (c === "CAD") return 2;
  if (c === "INR") return 3;
  return 0;
}

// Contribution period: fyStartMonth(startYr) → (fyStartMonth-1)(startYr+1).
// Months before fyStartMonth belong to the PREVIOUS year's period.
export function rrspYearRange(yr, mo) {
  const startMo = fyStartMonth();
  const startYr = mo < startMo ? yr - 1 : yr;
  return { startYr, endYr: startYr + 1, startMo };
}

// Sum contributions for sec/k from the start of the fiscal period
// UP TO (not including) the current month — tells you what's left to contribute this month
export function rrspContributed(data, yr, mo, sec, k) {
  const { startYr, startMo } = rrspYearRange(yr, mo);
  let total = 0;
  let curYr = startYr, curMo = startMo;
  while (curYr < yr || (curYr === yr && curMo < mo)) {
    total += parseFloat(getMD(data, curYr, curMo)?.[sec]?.[k] || 0) || 0;
    curMo++;
    if (curMo > 11) { curMo = 0; curYr++; }
  }
  return total;
}

// Returns "RRSP", "TFSA", "FHSA", or "Limit" based on category key
function limType(k) {
  if (k.includes("rrsp")) return "RRSP";
  if (k.includes("tfsa")) return "TFSA";
  if (k.includes("fhsa")) return "FHSA";
  return "Limit";
}

// Returns the effective limit for a category — year-specific override if set, else DCATS default
export function getEffectiveLim(cat, yr, mo, lims) {
  const { startYr } = rrspYearRange(yr, mo);
  const stored = lims?.[cat.k]?.[startYr];
  if (stored != null) return stored;
  if (cat.lim == null) return null;
  return cat.lim;
}

// ─── STYLES ──────────────────────────────────────────────────────────────────
const S = {
  app: { display:"flex", flexDirection:"column", height:"100dvh", background:"var(--aa-bg)", color:"var(--aa-text)", fontFamily:"'Inter',system-ui,-apple-system,sans-serif", overflow:"hidden", position:"relative" },
  // topbar — owns safe-area-inset-top so Hero doesn't need it
  topbar: { display:"flex", alignItems:"center", justifyContent:"space-between", padding:"12px 18px 10px", paddingTop:"calc(12px + env(safe-area-inset-top, 0px))", borderBottom:"1px solid var(--aa-border)", flexShrink:0, background:"var(--aa-bg)" },
  brand: { display:"flex", alignItems:"center", gap:8 },
  brandIco: { width:30, height:30, borderRadius:8, background:"rgba(0,200,120,.12)", border:"1px solid rgba(0,200,120,.20)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:15, flexShrink:0 },
  brandName: { fontSize:15, fontWeight:800, letterSpacing:"-.6px", fontFamily:"'Inter',system-ui,sans-serif" },
  topRight: { display:"flex", alignItems:"center", gap:8 },
  fxChip: { padding:"5px 9px", background:"rgba(255,184,77,.08)", border:"1px solid rgba(255,184,77,.18)", borderRadius:8, fontSize:10, fontWeight:700, color:"#e8a530", fontFamily:"'Inter',monospace", cursor:"pointer", letterSpacing:.2 },
  uChip: { display:"flex", alignItems:"center", gap:5, padding:"5px 10px 5px 5px", background:"var(--aa-card)", border:"1px solid var(--aa-border2)", borderRadius:20, cursor:"pointer", fontSize:11, fontWeight:600, color:"var(--aa-text2)" },
  uAv: { width:22, height:22, borderRadius:"50%", background:"linear-gradient(135deg,#00c878,#3b8bf0)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:8, fontWeight:800, color:"#000", flexShrink:0 },
  // timebar
  timebar: { display:"flex", alignItems:"center", gap:6, padding:"7px 18px", borderBottom:"1px solid var(--aa-border)", flexShrink:0, background:"var(--aa-bg)" },
  yrSel: { display:"flex", alignItems:"center", gap:4, padding:"5px 10px", background:"var(--aa-bg2)", border:"1px solid var(--aa-border2)", borderRadius:8, fontSize:12, fontWeight:700, flexShrink:0, color:"var(--aa-text)" },
  // content
  // Tabs are full-bleed (hero touches the edges) and manage their own inner padding,
  // so the content scroller has no horizontal padding (kills the stray side gutter).
  // Left/right safe-area guards handle iPhone landscape notch areas.
  content: { flex:1, overflowY:"auto", overflowX:"hidden", padding:0, paddingBottom:"calc(24px + env(safe-area-inset-bottom, 0px))", paddingLeft:"env(safe-area-inset-left, 0px)", paddingRight:"env(safe-area-inset-right, 0px)", background:"var(--aa-bg)" },
  // bnav
  bnav: { display:"flex", background:"var(--aa-bg)", borderTop:"1px solid var(--aa-border)", padding:"6px 0 0", paddingBottom:"calc(10px + env(safe-area-inset-bottom, 0px))", flexShrink:0 },
};

// ─── TINY UI ATOMS ───────────────────────────────────────────────────────────
function Pill({ active, onClick, children, color = "#00e5a0", small }) {
  return (
    <button onClick={onClick} style={{
      padding: small ? "4px 10px" : "6px 14px",
      borderRadius: 20, border: "none", cursor: "pointer",
      fontFamily: "inherit", fontSize: small ? 10 : 12, fontWeight: 600,
      background: active ? color : "var(--aa-input)",
      color: active ? "#000" : "var(--aa-text2)",
      flexShrink: 0, transition: "all .15s",
      boxShadow: active ? `0 2px 10px ${color}44` : "none",
    }}>{children}</button>
  );
}

function NavIcon({ id, active, size = 22 }) {
  const c  = active ? "var(--aa-text)" : "var(--aa-text3)";
  const sw = active ? 2.1 : 1.5;
  const p  = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: c, strokeWidth: sw, strokeLinecap: "round", strokeLinejoin: "round" };
  if (id === "home") return <svg {...p}><path d="M3 9.5L12 3l9 6.5V21a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V9.5z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>;
  if (id === "earn") return <svg {...p}><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>;
  if (id === "exp")  return <svg {...p}><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>;
  if (id === "inv")  return <svg {...p}><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/><line x1="21" y1="20" x2="3" y2="20"/></svg>;
  if (id === "port") return <svg {...p}><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>;
  if (id === "yr")   return <svg {...p}><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>;
  if (id === "ai")   return <svg {...p}><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/><line x1="9" y1="12" x2="9" y2="12"/><line x1="12" y1="12" x2="12" y2="12"/><line x1="15" y1="12" x2="15" y2="12"/></svg>;
  return null;
}

function NavBtn({ active, id, label, onClick }) {
  return (
    <button onClick={() => { if (!active) hapticSelection(); onClick(); }} style={{
      flex:1, display:"flex", flexDirection:"column", alignItems:"center", gap:4,
      padding:"6px 0 4px", border:"none", background:"transparent",
      cursor:"pointer", fontFamily:"'Inter',system-ui,sans-serif", position:"relative",
    }}>
      {/* Active indicator pill above the icon */}
      <span style={{
        position:"absolute", top:0, width:24, height:3, borderRadius:2,
        background: active ? "var(--acc-overview)" : "transparent",
        opacity: active ? 1 : 0, transition:"opacity .2s",
      }} />
      <div style={{ transform: active ? "translateY(1px) scale(1.06)" : "scale(1)", transition:"transform .2s" }}>
        <NavIcon id={id} active={active} />
      </div>
      <span style={{ fontSize:9, fontWeight: active ? 700 : 400, color: active ? "var(--aa-text)" : "var(--aa-text3)", letterSpacing:.6, textTransform:"uppercase", transition:"color .2s" }}>{label}</span>
    </button>
  );
}

// Category SVG icon — renders known icon codes as SVG, emojis as text fallback
function CatIcon({ k: catKey, i: fallback, size = 14, color = "currentColor" }) {
  const code = catKey ? (KEY_TO_ICON[catKey] || null) : null;
  const p = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: color, strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" };
  if (code === "user")     return <svg {...p}><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>;
  if (code === "building") return <svg {...p}><rect x="3" y="3" width="18" height="18" rx="1"/><path d="M8 3v18M16 3v18M3 9h18M3 15h18"/></svg>;
  if (code === "plus")     return <svg {...p}><circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>;
  if (code === "landmark") return <svg {...p}><line x1="3" y1="22" x2="21" y2="22"/><path d="M3 11h18L12 2z"/><line x1="6" y1="11" x2="6" y2="22"/><line x1="10" y1="11" x2="10" y2="22"/><line x1="14" y1="11" x2="14" y2="22"/><line x1="18" y1="11" x2="18" y2="22"/></svg>;
  if (code === "home")     return <svg {...p}><path d="M3 9.5L12 3l9 6.5V21a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V9.5z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>;
  if (code === "bolt")     return <svg {...p}><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>;
  if (code === "users")    return <svg {...p}><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>;
  if (code === "card")     return <svg {...p}><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>;
  if (code === "wallet")   return <svg {...p}><path d="M20 12V22H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h14v8z"/><path d="M20 12H14a2 2 0 0 0 0 4h6"/></svg>;
  if (code === "car")      return <svg {...p}><path d="M5 17H3a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1l2-4h12l2 4h1a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-2"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/></svg>;
  if (code === "shield")   return <svg {...p}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>;
  if (code === "package")  return <svg {...p}><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>;
  if (code === "trending") return <svg {...p}><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>;
  if (code === "lock")     return <svg {...p}><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>;
  if (code === "key")      return <svg {...p}><circle cx="7.5" cy="15.5" r="5.5"/><path d="M21 2l-9.6 9.6M15.5 7.5l3 3L21 8l-3-3"/></svg>;
  if (code === "globe")    return <svg {...p}><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>;
  if (code === "coin")     return <svg {...p}><circle cx="12" cy="12" r="8"/><path d="M12 8v2m0 4v2m-2-4.5h3.5a1.5 1.5 0 0 1 0 3H10"/></svg>;
  if (code === "leaf")     return <svg {...p}><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>;
  if (code === "star")     return <svg {...p}><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>;
  if (code === "file")     return <svg {...p}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>;
  if (code === "map")      return <svg {...p}><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>;
  if (code === "cart")     return <svg {...p}><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>;
  if (code === "health")   return <svg {...p}><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>;
  if (code === "chart")    return <svg {...p}><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/><line x1="21" y1="20" x2="3" y2="20"/></svg>;
  // Unknown code — render emoji/text as-is
  return <span style={{ fontSize: size * 0.85, lineHeight: 1, display:"inline-flex" }}>{fallback}</span>;
}

function TabBtn({ active, onClick, children }) {
  return (
    <button onClick={onClick} style={{
      padding:"8px 13px", fontSize:11, fontWeight:600,
      color: active ? "var(--aa-text)" : "var(--aa-text2)",
      cursor:"pointer", borderBottom: active ? "2px solid var(--aa-acc-earn)" : "2px solid transparent",
      borderTop:"none", borderLeft:"none", borderRight:"none",
      background:"none", whiteSpace:"nowrap", flexShrink:0,
      fontFamily:"inherit", transition:"all .15s",
    }}>{children}</button>
  );
}

export function Card({ children, style={} }) {
  return (
    <div style={{ background:"var(--aa-card)", border:"1px solid var(--aa-border)", borderRadius:16, padding:"14px 16px", marginBottom:10, ...style }}>
      {children}
    </div>
  );
}

function SLabel({ children }) {
  return <div style={{ fontSize:10, fontWeight:700, letterSpacing:1.4, textTransform:"uppercase", color:"var(--aa-text3)", paddingBottom:7, paddingTop:12, display:"flex", alignItems:"center", gap:8 }}>
    {children}
    <div style={{ flex:1, height:1, background:"var(--aa-line)" }} />
  </div>;
}

function Toast({ msg }) {
  if (!msg) return null;
  return (
    <div key={msg} className="zf-toast" style={{ position:"absolute", bottom:72, left:"50%", transform:"translateX(-50%)", background:"var(--aa-bg2)", border:"1px solid var(--aa-border2)", borderRadius:10, padding:"10px 18px", fontSize:12, fontWeight:600, maxWidth:"min(360px, calc(100vw - 32px))", textAlign:"center", lineHeight:1.45, zIndex:100, pointerEvents:"none", color:"var(--aa-text)", boxShadow:"0 8px 28px rgba(0,0,0,.4)" }}>
      {msg}
    </div>
  );
}

// ─── FIRST-TIME TIPS ─────────────────────────────────────────────────────────
const TIP_KEY = (sec) => `aaFamTip_${sec}`;
const TIPS = {
  home: { title:"Welcome to ZyncFin", body:"Your monthly financial dashboard. See income, expenses, and investments at a glance. Swipe left or right to navigate between sections." },
  earn: { title:"Track your income", body:"Enter earnings for each source. Tap a category to update the amount. Use + to add new income types — salary, freelance, or any other source." },
  exp:  { title:"Track your spending", body:"Record monthly expenses by category. You can type math like 500+200 and ZyncFin calculates the total. Tap + to add custom expense categories." },
  inv:  { title:"Track investments", body:"Log contributions to RRSP, TFSA, FHSA, stocks, and savings. Categories with a yearly limit show your contribution progress automatically." },
  port: { title:"Your portfolio", body:"Add stock holdings with a ticker symbol to fetch live market prices. See total portfolio value and profit/loss at a glance." },
  yr:   { title:"Annual overview", body:"See all 12 months side by side. Tap any month row to jump to that month's detail. Summary cards show your annual income, spending, and net savings." },
};

function TipCard({ sec }) {
  const [dismissed, setDismissed] = useState(() => !!ls.get(TIP_KEY(sec)));
  if (dismissed) return null;
  const tip = TIPS[sec];
  if (!tip) return null;
  return (
    <div style={{ background:"rgba(0,200,120,.06)", border:"1px solid rgba(0,200,120,.16)", borderRadius:14, padding:"14px 16px", marginBottom:14, position:"relative" }}>
      <div style={{ fontSize:11, fontWeight:700, color:"var(--aa-acc-earn)", letterSpacing:.6, marginBottom:5, textTransform:"uppercase" }}>
        💡 {tip.title}
      </div>
      <div style={{ fontSize:12, color:"var(--aa-text2)", lineHeight:1.7, paddingRight:24 }}>
        {tip.body}
      </div>
      <button
        onClick={() => { ls.set(TIP_KEY(sec), true); setDismissed(true); }}
        style={{ position:"absolute", top:10, right:10, background:"none", border:"none", cursor:"pointer", color:"var(--aa-text3)", fontSize:15, padding:"2px 6px", fontFamily:"inherit", lineHeight:1 }}
      >✕</button>
    </div>
  );
}

// ─── CALC INPUT ──────────────────────────────────────────────────────────────
function CalcInput({ value, onChange, accent }) {
  const [raw, setRaw] = useState(value || "");
  const [preview, setPreview] = useState(null);

  useEffect(() => { setRaw(value || ""); }, [value]);

  function handleChange(e) {
    const v = e.target.value;
    setRaw(v);
    if (v && /[+\-*\/=×÷]/.test(v)) {
      const r = calcExpr(v);
      setPreview(r.ok ? { ok:true, text:"= " + fC(r.v), val:r.v } : { ok:false, text:r.e });
    } else {
      setPreview(null);
    }
  }

  function commit() {
    const r = calcExpr(raw);
    if (r.ok) {
      const finalVal = String(r.v);
      setRaw(finalVal);
      setPreview(null);
      onChange(finalVal);
    }
  }

  return (
    <div>
      <div style={{ position:"relative", display:"flex", alignItems:"center" }}>
        <span style={{ position:"absolute", left:10, color:"var(--aa-text3)", fontSize:13, fontWeight:700, fontFamily:"monospace" }}>$</span>
        <input
          value={raw}
          onChange={handleChange}
          onKeyDown={e => e.key === "Enter" && commit()}
          onBlur={commit}
          inputMode="decimal"
          enterKeyHint="done"
          placeholder="0 or =1500+2500"
          style={{
            width:"100%", padding:"9px 36px 9px 26px",
            background:"var(--aa-input)", border:`1px solid ${preview?.ok === false ? "#ff5f72" : preview ? accent+"88" : "var(--aa-border2)"}`,
            borderRadius:9, color:"var(--aa-text)", fontFamily:"monospace", fontSize:13, fontWeight:600, outline:"none",
            boxShadow: preview?.ok ? `0 0 0 2px ${accent}18` : "none",
          }}
        />
        <button onClick={commit} style={{ position:"absolute", right:8, background:"none", border:"none", color:accent, fontSize:14, cursor:"pointer", padding:3, fontWeight:700 }}>✓</button>
      </div>
      {preview && (
        <div style={{ fontSize:11, fontFamily:"monospace", color: preview.ok ? accent : "#ff5f72", marginTop:3, paddingLeft:2 }}>
          {preview.text}
        </div>
      )}
    </div>
  );
}

// ─── ONBOARDING TEMPLATE BUILDER ─────────────────────────────────────────────
function buildTemplate(name, married, spouseName, country) {
  const A  = (name?.trim())      || "Me";
  const sp = married ? ((spouseName?.trim()) || "Spouse") : null;
  const templates = {
    Canada: {
      earn: [
        { k:"earn_sal1",  n:`${A} Salary`,         i:"user",     lim:null, o:"self"   },
        ...(married ? [{ k:"earn_sal2", n:`${sp} Salary`,   i:"user",     lim:null, o:"spouse" }] : []),
        { k:"earn_emp",   n:"Employer Contrib.",    i:"building", lim:null, o:null     },
        { k:"earn_other", n:"Other Income",         i:"plus",     lim:null, o:null     },
        { k:"earn_cra",   n:"CRA / Tax Refund",     i:"landmark", lim:null, o:null     },
      ],
      exp: [
        { k:"exp_rent",   n:"Rent / Mortgage",      i:"home",     lim:null, o:null     },
        { k:"exp_hydro",  n:"Hydro / Utilities",    i:"bolt",     lim:null, o:null     },
        { k:"exp_groc",   n:"Groceries",            i:"cart",     lim:null, o:null     },
        { k:"exp_cc1",    n:`${A} Credit Card`,     i:"card",     lim:null, o:"self"   },
        ...(married ? [{ k:"exp_cc2", n:`${sp} Credit Card`, i:"card", lim:null, o:"spouse" }] : []),
        { k:"exp_car",    n:"Car / Transport",      i:"car",      lim:null, o:null     },
        { k:"exp_ins",    n:"Insurance",            i:"shield",   lim:null, o:null     },
        { k:"exp_misc",   n:"Miscellaneous",        i:"package",  lim:null, o:null     },
      ],
      inv: [
        { k:"inv_tfsa1",  n:`${A} TFSA`,            i:"trending", lim:7000,  o:"self"   },
        ...(married ? [{ k:"inv_tfsa2", n:`${sp} TFSA`,   i:"trending", lim:7000,  o:"spouse" }] : []),
        { k:"inv_rrsp1",  n:`${A} RRSP`,            i:"lock",     lim:31560, o:"self"   },
        ...(married ? [{ k:"inv_rrsp2", n:`${sp} RRSP`,   i:"lock",     lim:31560, o:"spouse" }] : []),
        { k:"inv_fhsa1",  n:`${A} FHSA`,            i:"key",      lim:8000,  o:"self"   },
        ...(married ? [{ k:"inv_fhsa2", n:`${sp} FHSA`,   i:"key",      lim:8000,  o:"spouse" }] : []),
        { k:"inv_sav",    n:"Savings",              i:"coin",     lim:null,  o:null     },
      ],
    },
    India: {
      earn: [
        { k:"earn_sal1",  n:`${A} Salary`,          i:"user",     lim:null, o:"self"   },
        ...(married ? [{ k:"earn_sal2", n:`${sp} Salary`,   i:"user",     lim:null, o:"spouse" }] : []),
        { k:"earn_other", n:"Other Income",         i:"plus",     lim:null, o:null     },
        { k:"earn_rent_r",n:"Rental Income",        i:"home",     lim:null, o:null     },
      ],
      exp: [
        { k:"exp_rent",   n:"Rent / EMI",           i:"home",     lim:null, o:null     },
        { k:"exp_groc",   n:"Groceries",            i:"cart",     lim:null, o:null     },
        { k:"exp_cc1",    n:`${A} Credit Card`,     i:"card",     lim:null, o:"self"   },
        ...(married ? [{ k:"exp_cc2", n:`${sp} Credit Card`, i:"card", lim:null, o:"spouse" }] : []),
        { k:"exp_school", n:"School / Daycare",     i:"users",    lim:null, o:null     },
        { k:"exp_util",   n:"Utilities",            i:"bolt",     lim:null, o:null     },
        { k:"exp_misc",   n:"Miscellaneous",        i:"package",  lim:null, o:null     },
      ],
      inv: [
        { k:"inv_ppf1",   n:`${A} PPF`,             i:"file",     lim:150000, o:"self"   },
        ...(married ? [{ k:"inv_ppf2", n:`${sp} PPF`,     i:"file",     lim:150000, o:"spouse" }] : []),
        { k:"inv_mf",     n:"Mutual Funds",         i:"chart",    lim:null,   o:null     },
        { k:"inv_lic",    n:"LIC / Insurance",      i:"shield",   lim:null,   o:null     },
        { k:"inv_nps",    n:"NPS",                  i:"lock",     lim:null,   o:null     },
        { k:"inv_gold",   n:"Gold",                 i:"coin",     lim:null,   o:null     },
        { k:"inv_sav",    n:"Savings",              i:"coin",     lim:null,   o:null     },
      ],
    },
    USA: {
      earn: [
        { k:"earn_sal1",  n:`${A} Salary`,          i:"user",     lim:null, o:"self"   },
        ...(married ? [{ k:"earn_sal2", n:`${sp} Salary`,  i:"user",     lim:null, o:"spouse" }] : []),
        { k:"earn_other", n:"Other Income",         i:"plus",     lim:null, o:null     },
      ],
      exp: [
        { k:"exp_rent",   n:"Rent / Mortgage",      i:"home",     lim:null, o:null     },
        { k:"exp_groc",   n:"Groceries",            i:"cart",     lim:null, o:null     },
        { k:"exp_cc1",    n:`${A} Credit Card`,     i:"card",     lim:null, o:"self"   },
        ...(married ? [{ k:"exp_cc2", n:`${sp} Credit Card`, i:"card", lim:null, o:"spouse" }] : []),
        { k:"exp_car",    n:"Car / Transport",      i:"car",      lim:null, o:null     },
        { k:"exp_ins",    n:"Insurance",            i:"shield",   lim:null, o:null     },
        { k:"exp_misc",   n:"Miscellaneous",        i:"package",  lim:null, o:null     },
      ],
      inv: [
        { k:"inv_401k1",  n:`${A} 401(k)`,          i:"lock",     lim:23000, o:"self"   },
        ...(married ? [{ k:"inv_401k2", n:`${sp} 401(k)`,  i:"lock",     lim:23000, o:"spouse" }] : []),
        { k:"inv_ira1",   n:`${A} Roth IRA`,        i:"trending", lim:7000,  o:"self"   },
        ...(married ? [{ k:"inv_ira2",  n:`${sp} Roth IRA`, i:"trending", lim:7000,  o:"spouse" }] : []),
        { k:"inv_hsa",    n:"HSA",                  i:"health",   lim:4150,  o:null     },
        { k:"inv_brok",   n:"Brokerage",            i:"chart",    lim:null,  o:null     },
        { k:"inv_sav",    n:"Savings",              i:"coin",     lim:null,  o:null     },
      ],
    },
    UK: {
      earn: [
        { k:"earn_sal1",  n:`${A} Salary`,          i:"user",     lim:null, o:"self"   },
        ...(married ? [{ k:"earn_sal2", n:`${sp} Salary`,  i:"user",     lim:null, o:"spouse" }] : []),
        { k:"earn_other", n:"Other Income",         i:"plus",     lim:null, o:null     },
      ],
      exp: [
        { k:"exp_rent",   n:"Rent / Mortgage",      i:"home",     lim:null, o:null     },
        { k:"exp_groc",   n:"Groceries",            i:"cart",     lim:null, o:null     },
        { k:"exp_cc1",    n:`${A} Credit Card`,     i:"card",     lim:null, o:"self"   },
        ...(married ? [{ k:"exp_cc2", n:`${sp} Credit Card`, i:"card", lim:null, o:"spouse" }] : []),
        { k:"exp_util",   n:"Utilities",            i:"bolt",     lim:null, o:null     },
        { k:"exp_misc",   n:"Miscellaneous",        i:"package",  lim:null, o:null     },
      ],
      inv: [
        { k:"inv_isa1",   n:`${A} ISA`,             i:"trending", lim:20000, o:"self"   },
        ...(married ? [{ k:"inv_isa2", n:`${sp} ISA`,     i:"trending", lim:20000, o:"spouse" }] : []),
        { k:"inv_pension",n:"Pension",              i:"lock",     lim:null,  o:null     },
        { k:"inv_sav",    n:"Savings",              i:"coin",     lim:null,  o:null     },
      ],
    },
    Other: {
      earn: [
        { k:"earn_sal1",  n:`${A} Salary`,          i:"user",     lim:null, o:"self"   },
        ...(married ? [{ k:"earn_sal2", n:`${sp} Salary`,  i:"user",     lim:null, o:"spouse" }] : []),
        { k:"earn_other", n:"Other Income",         i:"plus",     lim:null, o:null     },
      ],
      exp: [
        { k:"exp_rent",   n:"Rent / Mortgage",      i:"home",     lim:null, o:null     },
        { k:"exp_groc",   n:"Groceries",            i:"cart",     lim:null, o:null     },
        { k:"exp_cc1",    n:`${A} Credit Card`,     i:"card",     lim:null, o:"self"   },
        ...(married ? [{ k:"exp_cc2", n:`${sp} Credit Card`, i:"card", lim:null, o:"spouse" }] : []),
        { k:"exp_util",   n:"Utilities",            i:"bolt",     lim:null, o:null     },
        { k:"exp_misc",   n:"Miscellaneous",        i:"package", lim:null, o:null     },
      ],
      inv: [
        { k:"inv_ret1",   n:`${A} Retirement`,      i:"lock",    lim:null, o:"self"   },
        ...(married ? [{ k:"inv_ret2", n:`${sp} Retirement`, i:"lock", lim:null, o:"spouse" }] : []),
        { k:"inv_sav",    n:"Savings",              i:"coin",    lim:null, o:null     },
        { k:"inv_stock",  n:"Stocks / Funds",       i:"chart",   lim:null, o:null     },
      ],
    },
  };
  return templates[country] || templates.Other;
}

// ─── INSIGHT EVALUATOR ────────────────────────────────────────────────────────
function evaluateInsights(data, cats, yr, mo) {
  const daysElapsed = new Date().getDate();

  // 1: No entries this month after the 5th
  if (daysElapsed >= 5) {
    const md = getMD(data, yr, mo);
    const total = [...Object.values(md.earn||{}), ...Object.values(md.exp||{}), ...Object.values(md.inv||{})]
      .reduce((a, v) => a + (parseFloat(v)||0), 0);
    if (total === 0) {
      return { type:"no_entries", msg:`No entries for ${MONTHS[mo]} yet. Tap Earn, Spend, or Invest to log your first transaction this month.` };
    }
  }

  // 2: Same income for 6+ consecutive months
  if (mo >= 5) {
    const incomes = [];
    for (let i = 0; i < 6; i++) incomes.push(secSum(data, yr, mo - i, "earn"));
    if (incomes.every(v => v > 0 && Math.abs(v - incomes[0]) < 0.01)) {
      return { type:"same_income", msg:`Income has been ${fS(incomes[0])} for 6 months straight. Consistent — or did you forget to update it?` };
    }
  }

  // 3: Credit card spending increasing 3 months in a row
  if (mo >= 2) {
    const ccKeys = (cats?.exp || [])
      .filter(c => c.k.toLowerCase().includes("cc") || c.n.toLowerCase().includes("credit"))
      .map(c => c.k);
    if (ccKeys.length) {
      const cc = [mo-2, mo-1, mo].map(m =>
        ccKeys.reduce((a, k) => a + (parseFloat(getMD(data, yr, m)?.exp?.[k] || 0)), 0)
      );
      if (cc[0] > 0 && cc[1] > cc[0] && cc[2] > cc[1]) {
        return { type:"cc_increase", msg:`Credit card spending has risen 3 months in a row: ${fS(cc[0])} → ${fS(cc[1])} → ${fS(cc[2])}. Worth a review?` };
      }
    }
  }

  // 4: No investments logged after the 15th + limits exist
  if (daysElapsed >= 15 && secSum(data, yr, mo, "inv") === 0) {
    if ((cats?.inv || []).some(c => c.lim)) {
      return { type:"no_invest", msg:`No investments logged for ${MONTHS[mo]} yet and you have contribution limits set. Stay on track!` };
    }
  }

  // 5: Spending spike vs trailing 3-month average (>30% over)
  if (mo >= 3) {
    const exNow = secSum(data, yr, mo, "exp");
    const avg3  = (secSum(data, yr, mo-1, "exp") + secSum(data, yr, mo-2, "exp") + secSum(data, yr, mo-3, "exp")) / 3;
    if (avg3 > 0 && exNow > avg3 * 1.3 && daysElapsed >= 20) {
      const pct = Math.round(((exNow - avg3) / avg3) * 100);
      return { type:"spend_spike", msg:`${MONTHS[mo]} spending is ${pct}% above your 3-month average (${fS(exNow)} vs ${fS(avg3)} typical).` };
    }
  }

  // 6: Savings rate dropped sharply this month (>10pp drop)
  if (mo >= 1) {
    const earnNow = secSum(data, yr, mo, "earn");
    const earnPrev = secSum(data, yr, mo-1, "earn");
    if (earnNow > 0 && earnPrev > 0) {
      const sNow  = (earnNow - secSum(data, yr, mo, "exp"))  / earnNow;
      const sPrev = (earnPrev - secSum(data, yr, mo-1, "exp")) / earnPrev;
      if (sPrev - sNow > 0.10 && daysElapsed >= 25) {
        return { type:"savings_drop", msg:`Savings rate dropped from ${Math.round(sPrev*100)}% last month to ${Math.round(sNow*100)}% this month.` };
      }
    }
  }

  // 7: Contribution room remaining — flag in last 2 months of fiscal year
  const fyr = rrspYearRange(yr, mo);
  const monthsLeft = (fyr.startMo + 12 - mo - 1) % 12 + 1; // months remaining incl this one
  if (monthsLeft <= 2) {
    for (const c of (cats?.inv || [])) {
      const eff = getEffectiveLim(c, yr, mo, {});
      if (!eff) continue;
      const used = rrspContributed(data, yr, mo, "inv", c.k) + parseFloat(getMD(data, yr, mo)?.inv?.[c.k] || 0);
      const remaining = eff - used;
      if (remaining > 0 && remaining / eff > 0.25) {
        return { type:"room_left", msg:`Heads up — **${c.n}** still has ${fS(remaining)} of contribution room with ${monthsLeft} month${monthsLeft===1?"":"s"} left.` };
      }
    }
  }

  // 8: A category jumped >50% vs last month (top single mover)
  if (mo >= 1) {
    let biggest = null;
    for (const c of (cats?.exp || [])) {
      const now  = parseFloat(getMD(data, yr, mo)?.exp?.[c.k] || 0);
      const prev = parseFloat(getMD(data, yr, mo-1)?.exp?.[c.k] || 0);
      if (prev > 50 && now > prev * 1.5) {
        const delta = now - prev;
        if (!biggest || delta > biggest.delta) biggest = { c, prev, now, delta };
      }
    }
    if (biggest && daysElapsed >= 15) {
      return { type:"cat_jump", msg:`**${biggest.c.n}** jumped from ${fS(biggest.prev)} to ${fS(biggest.now)} — ${fS(biggest.delta)} more than last month.` };
    }
  }

  return null;
}

// ─── INSIGHT POPUP ────────────────────────────────────────────────────────────
function InsightPopup({ insight, onDismiss }) {
  if (!insight) return null;
  const icons = { no_entries:"📝", same_income:"📊", cc_increase:"💳", no_invest:"📈", spend_spike:"⚠️", savings_drop:"📉", room_left:"🏦", cat_jump:"🚨" };
  return (
    <div
      style={{ position:"fixed", inset:0, zIndex:900, display:"flex", alignItems:"flex-end", justifyContent:"center", padding:"0 16px 36px", background:"rgba(0,0,0,.3)" }}
      onClick={onDismiss}
    >
      <div
        style={{ background:"var(--aa-bg2)", border:"1px solid var(--aa-border2)", borderRadius:20, padding:"20px 20px 24px", maxWidth:420, width:"100%", boxShadow:"0 8px 48px rgba(0,0,0,.5)" }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{ display:"flex", alignItems:"flex-start", gap:14 }}>
          <div style={{ fontSize:30, flexShrink:0 }}>{icons[insight.type] || "💡"}</div>
          <div style={{ flex:1 }}>
            <div style={{ fontWeight:700, fontSize:14, color:"var(--aa-text)", marginBottom:6 }}>Trend Insight</div>
            <div style={{ fontSize:13, color:"var(--aa-text2)", lineHeight:1.6 }}>{insight.msg}</div>
          </div>
        </div>
        <button
          onClick={onDismiss}
          style={{ marginTop:18, width:"100%", padding:"12px 0", borderRadius:12, border:"none", background:"var(--aa-odk-card)", color:"var(--aa-text2)", fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:"inherit" }}
        >
          Got it
        </button>
      </div>
    </div>
  );
}

// ─── UPDATE POPUP ─────────────────────────────────────────────────────────────
const UPDATE_SEEN_KEY = "aaFamUpdateSeen";
const WHATS_NEW = [
  "ZyncBot: floating AI assistant — tap the Z button from any screen",
  "ZyncBot: change vs add — 'change rent to 2360' replaces; 'add rent 360' accumulates; ambiguous entries ask you first",
  "ZyncBot: personalized to your name and spouse name set during onboarding",
  "ZyncBot: fuzzy matching — typos like 'hydro bil' or 'salry' still work",
  "ZyncBot: delete entries — 'clear rent' or 'undo car emi' zeroes out the value",
  "Month nav: tap ‹ › in section header to switch months inline without leaving the tab",
  "Yearly view: restored to bottom nav",
];

function UpdatePopup({ onDismiss }) {
  return (
    <div style={{ position:"fixed", inset:0, zIndex:910, display:"flex", alignItems:"flex-end", background:"rgba(0,0,0,.55)" }} onClick={onDismiss}>
      <div style={{ background:"var(--aa-bg2)", border:"1px solid var(--aa-border2)", borderRadius:"20px 20px 0 0", padding:"20px 22px 36px", width:"100%", boxShadow:"0 -8px 40px rgba(0,0,0,.4)" }} onClick={e => e.stopPropagation()}>
        <div style={{ width:34, height:4, background:"var(--aa-border2)", borderRadius:2, margin:"0 auto 16px" }} />
        <div style={{ fontSize:18, fontWeight:800, color:"var(--aa-text)", marginBottom:4 }}>What's New 🎉</div>
        <div style={{ fontSize:11, color:"var(--aa-text3)", marginBottom:14 }}>v{APP_VERSION}</div>
        <div style={{ display:"flex", flexDirection:"column", gap:8, marginBottom:20 }}>
          {WHATS_NEW.map((item, i) => (
            <div key={i} style={{ display:"flex", alignItems:"flex-start", gap:10 }}>
              <div style={{ width:5, height:5, borderRadius:"50%", background:"var(--aa-acc-earn)", marginTop:6, flexShrink:0 }} />
              <span style={{ fontSize:13, color:"var(--aa-text2)", lineHeight:1.55 }}>{item}</span>
            </div>
          ))}
        </div>
        <button onClick={onDismiss} style={{ width:"100%", padding:"13px 0", borderRadius:14, border:"none", background:"var(--aa-acc-earn)", color:"#000", fontSize:14, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>
          Got it
        </button>
      </div>
    </div>
  );
}

// ─── BRAND MARK (app icon, scaled-down) ──────────────────────────────────────
function BrandMark({ size = 72, style = {} }) {
  return (
    <div style={{ width:size, height:size, borderRadius:size*0.22, overflow:"hidden", boxShadow:"0 6px 20px rgba(0,0,0,.18)", ...style }}>
      <svg viewBox="0 0 1024 1024" width={size} height={size} xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="bm-bg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff"/>
            <stop offset="100%" stopColor="#f1f3f4"/>
          </linearGradient>
          <linearGradient id="bm-b1" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stopColor="#4285F4"/><stop offset="100%" stopColor="#1A73E8"/></linearGradient>
          <linearGradient id="bm-b2" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stopColor="#EA4335"/><stop offset="100%" stopColor="#C5221F"/></linearGradient>
          <linearGradient id="bm-b3" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stopColor="#FBBC04"/><stop offset="100%" stopColor="#F9A825"/></linearGradient>
          <linearGradient id="bm-b4" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stopColor="#34A853"/><stop offset="100%" stopColor="#1E8E3E"/></linearGradient>
        </defs>
        <rect width="1024" height="1024" fill="url(#bm-bg)"/>
        <rect x="186" y="520" width="118" height="240" rx="38" ry="38" fill="url(#bm-b1)"/>
        <rect x="336" y="420" width="118" height="340" rx="38" ry="38" fill="url(#bm-b2)"/>
        <rect x="486" y="320" width="118" height="440" rx="38" ry="38" fill="url(#bm-b3)"/>
        <rect x="636" y="220" width="118" height="540" rx="38" ry="38" fill="url(#bm-b4)"/>
        <circle cx="820" cy="250" r="120" fill="#ffffff"/>
        <text x="820" y="250" fontFamily="-apple-system, 'SF Pro Display', 'Helvetica Neue', Arial, sans-serif" fontSize="170" fontWeight="900" fill="#1E8E3E" textAnchor="middle" dominantBaseline="central">$</text>
      </svg>
    </div>
  );
}

// ─── LOGIN SCREEN ─────────────────────────────────────────────────────────────
const LAST_EMAIL_KEY = "aaFamLastUser";

function LoginScreen({ onLogin, onGuestLogin }) {
  const [err,     setErr]     = useState("");
  const [loading, setLoading] = useState(false);

  const [attempt, setAttempt] = useState(0);
  async function handleGoogle() {
    setErr("");
    setLoading(true);
    try {
      // On retry (attempt > 0) try a silent restore first — avoids re-launching the
      // system auth sheet that can produce the iPad black-screen on a second tap.
      const acct = await signInWithGoogle({ forcePrompt: attempt === 0 });
      setAttempt(0);
      await onLogin(acct);
    } catch (e) {
      console.error("Google sign-in failed:", e);
      const msg = e?.message || "Sign-in failed — please try again";
      const isTimeout = msg.includes("timed out");
      setErr(isTimeout
        ? "Sign-in timed out. Tap 'Try again' — the second attempt usually succeeds."
        : msg);
      setAttempt(a => a + 1);
      setLoading(false);
    }
  }

  return (
    <div style={{ display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", minHeight:"100vh", padding:"40px 32px", background:"var(--aa-bg)", position:"relative" }}>
      <div style={{ position:"absolute", top:-100, left:"50%", transform:"translateX(-50%)", width:360, height:360, background:"radial-gradient(circle,rgba(0,200,120,.06) 0%,transparent 70%)", pointerEvents:"none" }} />

      {/* Brand mark */}
      <BrandMark size={72} style={{ marginBottom:20 }} />
      <div style={{ fontSize:30, fontWeight:900, letterSpacing:"-1px", color:"var(--aa-text)", marginBottom:4 }}>ZyncFin</div>
      <div style={{ fontSize:12, color:"var(--aa-text3)", marginBottom:32, textAlign:"center", lineHeight:1.6 }}>
        Your private finance tracker
      </div>

      <button onClick={handleGoogle} disabled={loading}
        style={{ width:"100%", padding:"14px 0", borderRadius:14, border:"1px solid var(--aa-border2)", cursor: loading ? "default" : "pointer", fontSize:15, fontWeight:600, color:"#1f2937", background:"#fff", fontFamily:"'Inter',system-ui,sans-serif", opacity: loading ? .7 : 1, display:"flex", alignItems:"center", justifyContent:"center", gap:10 }}>
        <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3c-1.6 4.6-6 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 5.1 29.3 3 24 3 12.4 3 3 12.4 3 24s9.4 21 21 21 21-9.4 21-21c0-1.2-.1-2.3-.4-3.5z"/>
          <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 16.1 19 13 24 13c3 0 5.8 1.1 7.9 3l5.7-5.7C34 5.1 29.3 3 24 3 16 3 9.1 7.6 6.3 14.7z"/>
          <path fill="#4CAF50" d="M24 45c5.2 0 9.9-2 13.5-5.3l-6.2-5.2C29.3 35.9 26.8 37 24 37c-5.3 0-9.7-3.4-11.3-8l-6.5 5C9 41.4 16 45 24 45z"/>
          <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.1-4 5.5l6.2 5.2C41 36.3 45 30.8 45 24c0-1.2-.1-2.3-1.4-3.5z"/>
        </svg>
        {loading ? "Signing in…" : "Continue with Google"}
      </button>

      {err && <div style={{ color:"#e05068", fontSize:12, marginTop:14, textAlign:"center", fontWeight:500 }}>{err}</div>}

      {loading && (
        <button onClick={() => { setLoading(false); setErr(""); }}
          style={{ marginTop:14, background:"transparent", border:"none", color:"var(--aa-text3)", fontSize:12, textDecoration:"underline", cursor:"pointer", fontFamily:"inherit" }}>
          Cancel and try again
        </button>
      )}

      {/* Offline / no-account path */}
      <button onClick={onGuestLogin} disabled={loading}
        style={{ marginTop:20, background:"transparent", border:"1px solid var(--aa-border)", borderRadius:12, width:"100%", padding:"12px 0", fontSize:13, fontWeight:600, color:"var(--aa-text2)", cursor:"pointer", fontFamily:"inherit", opacity: loading ? .5 : 1 }}>
        Use offline (no account)
      </button>
      <div style={{ fontSize:11, color:"var(--aa-text4)", marginTop:10, textAlign:"center", lineHeight:1.6 }}>
        Data stays on this device only — no Drive sync.
      </div>

      <div style={{ fontSize:11, color:"var(--aa-text4)", marginTop:20, textAlign:"center", lineHeight:1.7 }}>
        Your finance data syncs privately to a hidden folder in your Google Drive.
      </div>
    </div>
  );
}

// ─── ONBOARDING SCREEN ────────────────────────────────────────────────────────
const COUNTRIES = ["Canada","India","USA","UK","Australia","Singapore","UAE","Other"];

function OnboardingScreen({ user, onComplete, onSkip }) {
  const [name,       setName]       = useState("");
  const [married,    setMarried]    = useState(false);
  const [spouseName, setSpouseName] = useState("");
  const [country,    setCountry]    = useState("Canada");

  // Single-page setup: collect name / married / partner / country, then build the full template
  // (all categories on — editable later in Settings) and finish.
  function handleStart() {
    const t = buildTemplate(name, married, spouseName, country);
    onComplete(name, { earn: t.earn, exp: t.exp, inv: t.inv }, country, married ? spouseName.trim() : "");
  }

  // Shared premium primitives — match the in-app hero language (accent gradients on dark).
  const BRAND = "linear-gradient(135deg, var(--acc-overview), var(--acc-budget))"; // purple→teal
  const primaryBtn = {
    flex: 2, padding: "15px 0", borderRadius: 16, border: "none", cursor: "pointer",
    fontSize: 15, fontWeight: 800, color: "#fff", fontFamily: "inherit", background: BRAND,
    boxShadow: "0 10px 26px color-mix(in srgb, var(--acc-overview) 42%, transparent)",
  };
  const ghostBtn = {
    flex: 1, padding: "15px 0", borderRadius: 16, border: "1px solid var(--bg-3)",
    background: "var(--bg-2)", color: "var(--tx-mut)", fontSize: 14, fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
  };
  const slateInput = {
    width: "100%", padding: "15px 16px", borderRadius: 14, border: "1px solid var(--bg-3)",
    background: "var(--bg-2)", color: "var(--tx)", fontSize: 15, fontFamily: "inherit", outline: "none", boxSizing: "border-box",
  };
  const fieldLabel = { fontSize: 12, fontWeight: 700, letterSpacing: ".4px", color: "var(--tx-mut)", textTransform: "uppercase", marginBottom: 8 };

  // Pill selector (Single / Married, country) — accent-filled when active.
  const pill = (active, onClick, label, accent = "var(--acc-overview)") => (
    <button key={label} onClick={onClick} style={{
      flex: 1, padding: "13px 0", borderRadius: 14, cursor: "pointer", fontFamily: "inherit",
      fontSize: 14, fontWeight: active ? 800 : 600,
      border: active ? "none" : "1px solid var(--bg-3)",
      background: active ? `linear-gradient(135deg, ${accent}, color-mix(in srgb, ${accent} 55%, var(--bg)))` : "var(--bg-2)",
      color: active ? "#fff" : "var(--tx-mut)",
      boxShadow: active ? `0 8px 20px color-mix(in srgb, ${accent} 36%, transparent)` : "none",
      transition: "all .15s",
    }}>{label}</button>
  );

  // Coloured gradient header band per step (the hero look). The top is a DEEP shade of the
  // accent (mixed heavily into near-black) rather than the raw bright accent — light accents
  // like purple washed out white text. With the deepened band, white stays crisp and legible.
  const Header = ({ accent, emoji, title, sub }) => (
    <div style={{
      background: `linear-gradient(180deg, color-mix(in srgb, ${accent} 68%, #07080f) 0%, color-mix(in srgb, ${accent} 38%, var(--bg)) 58%, var(--bg) 100%)`,
      padding: "26px 28px 22px", textAlign: "center",
    }}>
      <div style={{ fontSize: 44, marginBottom: 10, filter: "drop-shadow(0 4px 10px rgba(0,0,0,.45))" }}>{emoji}</div>
      {/* Title: white with a dark-grey shadow. Subtitle: purple (the overview/Pulse accent). */}
      <div style={{ fontSize: 25, fontWeight: 900, letterSpacing: "-.5px", color: "#ffffff", lineHeight: 1.2, textShadow: "0 2px 4px rgba(40,40,46,.85)" }}>{title}</div>
      {sub && <div style={{ fontSize: 13.5, fontWeight: 700, color: "var(--acc-overview)", marginTop: 8, lineHeight: 1.55, maxWidth: 320, marginLeft: "auto", marginRight: "auto" }}>{sub}</div>}
    </div>
  );

  return (
    <div style={{ display:"flex", flexDirection:"column", height:"100vh", background:"var(--bg)", paddingTop:"env(safe-area-inset-top)", paddingBottom:"env(safe-area-inset-bottom)", overflow:"hidden" }}>
      {/* Single-page setup — name, married/partner, country (privacy now lives in the carousel). */}
      <div style={{ flex:1, display:"flex", flexDirection:"column", overflowY:"auto" }}>
        <Header accent="var(--acc-overview)" emoji="👋" title="Welcome! Let's set up"
          sub="A couple of details so we can pre-fill the right categories for you." />
        <div style={{ padding:"24px 28px 0", display:"flex", flexDirection:"column", flex:1 }}>

          <div style={fieldLabel}>What should we call you?</div>
          <input type="text" placeholder="Your first name" value={name} onChange={e => setName(e.target.value)} autoComplete="given-name" style={{ ...slateInput, marginBottom:22 }} />

          <div style={fieldLabel}>Are you married / partnered?</div>
          <div style={{ display:"flex", gap:10, marginBottom: married ? 16 : 22 }}>
            {pill(!married, () => setMarried(false), "Single", "var(--acc-budget)")}
            {pill(married,  () => setMarried(true),  "Married / Partner", "var(--acc-budget)")}
          </div>

          {married && (
            <input type="text" placeholder="Partner's first name" value={spouseName} onChange={e => setSpouseName(e.target.value)} style={{ ...slateInput, marginBottom:22 }} />
          )}

          <div style={fieldLabel}>Country you're living in</div>
          <div style={{ display:"flex", flexWrap:"wrap", gap:8, marginBottom:24 }}>
            {COUNTRIES.map(c => {
              const on = country === c;
              return (
                <button key={c} onClick={() => setCountry(c)} style={{
                  padding:"10px 16px", borderRadius:12, cursor:"pointer", fontFamily:"inherit", fontSize:13, fontWeight: on?800:500,
                  border: on ? "none" : "1px solid var(--bg-3)",
                  background: on ? "linear-gradient(135deg, var(--acc-save), color-mix(in srgb, var(--acc-save) 55%, var(--bg)))" : "var(--bg-2)",
                  color: on ? "#241404" : "var(--tx-mut)",
                  boxShadow: on ? "0 6px 16px color-mix(in srgb, var(--acc-save) 38%, transparent)" : "none",
                }}>{c}</button>
              );
            })}
          </div>

          <div style={{ marginTop:"auto", display:"flex", gap:10, padding:"4px 0 24px" }}>
            <button onClick={onSkip} style={ghostBtn}>Skip</button>
            <button onClick={handleStart} style={primaryBtn}>Start tracking 🚀</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Memoized tab wrappers ────────────────────────────────────────────────────
// Custom comparators ignore callback identity — App's handler functions get a new
// reference every render but their behaviour (setState wrappers) is identical, so
// we only re-render when the actual data props change.
const sameByDataProps = (keys) => (prev, next) => keys.every(k => prev[k] === next[k]);
const HomeTab      = memo(_HomeTabImpl,      sameByDataProps(["data","cats","yr","mo","years","cadInr","portSum","showInr"]));
const SectionTab   = memo(_SectionTabImpl,   sameByDataProps(["sec","data","cats","yr","mo","cadInr","showInr","lims","spouseName"]));
const YearlyTab    = memo(_YearlyTabImpl,    sameByDataProps(["data","cats","yr","cadInr","showInr","lims"]));
const PortfolioTab = memo(_PortfolioTabImpl, sameByDataProps(["port","portSum","cadInr","showInr","livePrices","liveLoading","liveFetchTs","cfg"]));

// ─── HOME TAB ────────────────────────────────────────────────────────────────
function _HomeTabImpl({ data, cats, yr, mo, years, onSetYr, onSetMo, cadInr, portSum, showInr, onGoTab }) {
  const earn = secSum(data, yr, mo, "earn");
  const exp  = secSum(data, yr, mo, "exp");
  const inv  = secSum(data, yr, mo, "inv");
  const cash = earn - exp - inv;
  const ep = earn > 0 ? ((exp/earn)*100).toFixed(1) : "0.0";
  const ip = earn > 0 ? ((inv/earn)*100).toFixed(1) : "0.0";
  const sp = earn > 0 ? ((Math.max(cash,0)/earn)*100).toFixed(1) : "0.0";
  const prevMo = mo === 0 ? 11 : mo-1, prevYr = mo === 0 ? yr-1 : yr;
  const prevCash = secSum(data,prevYr,prevMo,"earn") - secSum(data,prevYr,prevMo,"exp") - secSum(data,prevYr,prevMo,"inv");
  const chg = prevCash ? ((cash-prevCash)/Math.abs(prevCash)*100).toFixed(1) : null;

  // 6-month trend
  const trendData = [];
  for (let i = 5; i >= 0; i--) {
    let tm = mo - i, ty = yr;
    if (tm < 0) { tm += 12; ty--; }
    trendData.push({
      name: MONTHS[tm],
      Income:   secSum(data, ty, tm, "earn"),
      Expense:  secSum(data, ty, tm, "exp"),
      Invested: secSum(data, ty, tm, "inv"),
    });
  }

  const { mv, profit, pct } = portSum;

  // Yearly totals
  const yEarn = yrSum(data, yr, "earn");
  const yExp  = yrSum(data, yr, "exp");
  const yInv  = yrSum(data, yr, "inv");
  const ySav  = yEarn - yExp - yInv;
  const yEp   = yEarn > 0 ? ((yExp/yEarn)*100).toFixed(1) : "0.0";
  const yIp   = yEarn > 0 ? ((yInv/yEarn)*100).toFixed(1) : "0.0";
  const ySp   = yEarn > 0 ? ((Math.max(ySav,0)/yEarn)*100).toFixed(1) : "0.0";

  return (
    <div>
      {/* Hero — Cash Balance */}
      <div style={{ background:"var(--aa-card)", border:"1px solid var(--aa-border)", borderRadius:18, padding:20, marginBottom:10 }}>
        <div style={{ display:"flex", alignItems:"center", gap:4, marginBottom:6, flexWrap:"wrap" }}>
          <span style={{ fontSize:12, color:"var(--aa-text3)", fontWeight:500 }}>Cash Balance of</span>
          <select value={mo} onChange={e=>onSetMo(parseInt(e.target.value))} onTouchStart={e=>e.stopPropagation()} style={{ background:"transparent", border:"1px solid var(--aa-border2)", borderRadius:6, color:"var(--aa-text3)", fontSize:12, fontWeight:500, letterSpacing:.5, textTransform:"uppercase", outline:"none", cursor:"pointer", fontFamily:"'Inter',system-ui,sans-serif", appearance:"none", WebkitAppearance:"none", MozAppearance:"none", padding:"3px 8px" }}>
            {MONTHS_FULL.map((m,i) => <option key={i} value={i} style={{ background:"var(--aa-bg2)", textTransform:"none" }}>{m.slice(0,3).toUpperCase()}</option>)}
          </select>
          <select value={yr} onChange={e=>onSetYr(parseInt(e.target.value))} onTouchStart={e=>e.stopPropagation()} style={{ background:"transparent", border:"1px solid var(--aa-border2)", borderRadius:6, color:"var(--aa-text3)", fontSize:12, fontWeight:500, letterSpacing:.5, outline:"none", cursor:"pointer", fontFamily:"'Inter',system-ui,sans-serif", appearance:"none", WebkitAppearance:"none", MozAppearance:"none", padding:"3px 8px" }}>
            {years.map(y => <option key={y} value={y} style={{ background:"var(--aa-bg2)" }}>{y}</option>)}
          </select>
        </div>
        <div style={{ fontSize:36, fontWeight:800, letterSpacing:"-1px", color: cash >= 0 ? "var(--aa-acc-earn)" : "var(--aa-acc-exp)", fontFamily:"'Inter',system-ui,sans-serif" }}>{fS(cash)}</div>
        {showInr && cadInr && <div style={{ fontSize:12, color:"var(--aa-text3)", fontFamily:"monospace", marginTop:2 }}>{fI(cash, cadInr)}</div>}
        {chg !== null && <div style={{ fontSize:12, fontWeight:600, color: parseFloat(chg)>=0?"var(--aa-acc-earn)":"var(--aa-acc-exp)", marginTop:4 }}>{parseFloat(chg)>=0?"↑":"↓"} {Math.abs(chg)}% vs {MONTHS[prevMo]}</div>}

        {/* Progress bar — flat, no gradient */}
        {earn > 0 && (
          <div style={{ margin:"16px 0 12px" }}>
            <div style={{ height:4, borderRadius:4, overflow:"hidden", display:"flex", gap:1, background:"var(--aa-bg2)" }}>
              <div style={{ flex:1, background:"var(--aa-acc-earn)", borderRadius:"4px 0 0 4px" }} />
              <div style={{ width:`${ep}%`, background:"var(--aa-acc-exp)", minWidth:exp>0?3:0 }} />
              <div style={{ width:`${ip}%`, background:"var(--aa-acc-inv)", borderRadius:"0 4px 4px 0", minWidth:inv>0?3:0 }} />
            </div>
          </div>
        )}

        <div style={{ display:"flex", gap:8 }}>
          {[["Income", earn, "var(--aa-acc-earn)", null], ["Expense", exp, "var(--aa-acc-exp)", ep+"%"], ["Invested", inv, "var(--aa-acc-inv)", ip+"%"]].map(([l,v,c,p]) => (
            <div key={l} style={{ flex:1, background:"var(--aa-bg2)", borderRadius:12, padding:"10px 11px", border:"1px solid var(--aa-border)" }}>
              <div style={{ fontSize:9, fontWeight:700, letterSpacing:.8, textTransform:"uppercase", color:"var(--aa-text3)", marginBottom:4 }}>{l}</div>
              <div style={{ fontSize:14, fontWeight:700, color:c, fontFamily:"'Inter',system-ui,sans-serif" }}>{fS(v)}</div>
              {p && <div style={{ fontSize:10, fontWeight:600, color:"var(--aa-text3)", marginTop:1 }}>{p}</div>}
              {showInr && cadInr && <div style={{ fontSize:9, color:"var(--aa-text4)", fontFamily:"monospace", marginTop:1 }}>{fI(v, cadInr)}</div>}
            </div>
          ))}
        </div>
      </div>

      {/* Portfolio card */}
      <div style={{ background:"var(--aa-card)", border:"1px solid var(--aa-border)", borderRadius:16, padding:16, marginBottom:10, display:"flex", justifyContent:"space-between", alignItems:"center" }}>
        <div>
          <div style={{ fontSize:10, fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", color:"var(--aa-text3)", marginBottom:4 }}>Portfolio</div>
          <div style={{ fontSize:22, fontWeight:800, color:"var(--aa-text)", fontFamily:"'Inter',system-ui,sans-serif" }}>{fS(mv)}</div>
          {showInr && cadInr && <div style={{ fontSize:10, color:"var(--aa-text3)", fontFamily:"monospace", marginTop:1 }}>{fI(mv, cadInr)}</div>}
        </div>
        <div onClick={() => onGoTab("port")} style={{ textAlign:"right", cursor:"pointer", padding:"4px 0 4px 12px" }}>
          <div style={{ fontSize:24, fontWeight:800, color: profit>=0?"var(--aa-acc-earn)":"var(--aa-acc-exp)", fontFamily:"'Inter',system-ui,sans-serif" }}>{profit>=0?"+":""}{pct.toFixed(1)}%</div>
          <div style={{ fontSize:12, fontWeight:600, color: profit>=0?"var(--aa-acc-earn)":"var(--aa-acc-exp)", marginTop:1 }}>{profit>=0?"+":""}{fS(profit)}</div>
          <div style={{ fontSize:10, color:"var(--aa-text3)", marginTop:3 }}>P&amp;L · tap for detail</div>
        </div>
      </div>

      {/* Yearly Summary */}
      <div style={{ background:"var(--aa-card)", border:"1px solid var(--aa-border)", borderRadius:18, padding:20, marginBottom:10 }}>
        <div style={{ fontSize:10, fontWeight:700, letterSpacing:1.4, textTransform:"uppercase", color:"var(--aa-text3)", marginBottom:6 }}>Year to Date · {yr}</div>
        <div style={{ fontSize:12, color:"var(--aa-text3)", marginBottom:2, fontWeight:500 }}>Net Savings</div>
        <div style={{ fontSize:36, fontWeight:800, letterSpacing:"-1px", color: ySav >= 0 ? "var(--aa-acc-earn)" : "var(--aa-acc-exp)", fontFamily:"'Inter',system-ui,sans-serif" }}>{fS(ySav)}</div>
        <div style={{ fontSize:12, color:"var(--aa-text3)", marginTop:2, fontWeight:500 }}>
          {ySav >= 0 ? "Saved" : "Deficit"} · {ySp}% of income
        </div>
        {showInr && cadInr && <div style={{ fontSize:11, color:"var(--aa-text4)", fontFamily:"monospace", marginTop:1 }}>{fI(ySav, cadInr)}</div>}

        {yEarn > 0 && (
          <div style={{ height:4, borderRadius:4, overflow:"hidden", display:"flex", gap:1, background:"var(--aa-bg2)", margin:"14px 0 12px" }}>
            <div style={{ flex:1, background:"var(--aa-acc-earn)", borderRadius:"4px 0 0 4px" }} />
            <div style={{ width:`${yEp}%`, background:"var(--aa-acc-exp)", minWidth: yExp>0?3:0 }} />
            <div style={{ width:`${yIp}%`, background:"var(--aa-acc-inv)", borderRadius:"0 4px 4px 0", minWidth: yInv>0?3:0 }} />
          </div>
        )}

        <div style={{ display:"flex", gap:8 }}>
          {[["Income", yEarn, "var(--aa-acc-earn)", null], ["Expense", yExp, "var(--aa-acc-exp)", yEp+"%"], ["Invest", yInv, "var(--aa-acc-inv)", yIp+"%"]].map(([l,v,c,p]) => (
            <div key={l} style={{ flex:1, background:"var(--aa-bg2)", borderRadius:12, padding:"10px 11px", border:"1px solid var(--aa-border)" }}>
              <div style={{ fontSize:9, fontWeight:700, letterSpacing:.8, textTransform:"uppercase", color:"var(--aa-text3)", marginBottom:4 }}>{l}</div>
              <div style={{ fontSize:14, fontWeight:700, color:c, fontFamily:"'Inter',system-ui,sans-serif" }}>{fS(v)}</div>
              {p && <div style={{ fontSize:10, fontWeight:600, color:"var(--aa-text3)", marginTop:1 }}>{p}</div>}
            </div>
          ))}
        </div>
      </div>

      {/* Smart Reminder Card — only on current month */}
      {yr === NOW.getFullYear() && mo === NOW.getMonth() && (() => {
        const rems = _getSmartReminders(data, cats, NOW.getFullYear(), NOW.getMonth());
        if (!rems.length) return null;
        return (
          <div style={{ background:"var(--aa-card)", border:"1px solid rgba(255,165,0,.30)", borderRadius:14, padding:"12px 14px", marginBottom:10 }}>
            <div style={{ fontSize:10, fontWeight:700, letterSpacing:1, textTransform:"uppercase", color:"#f59e0b", marginBottom:8 }}>📋 To Log This Month</div>
            {rems.slice(0, 5).map(r => (
              <div key={r.key} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"4px 0", borderBottom:"1px solid var(--aa-line)" }}>
                <div style={{ fontSize:13, color:"var(--aa-text2)", fontWeight:500 }}>{r.name}</div>
                <div style={{ fontSize:12, color:"var(--aa-text3)" }}>~{fS(r.avg)}</div>
              </div>
            ))}
            {rems.length > 5 && <div style={{ fontSize:11, color:"var(--aa-text4)", marginTop:6 }}>+{rems.length - 5} more — ask ZyncBot "what should I log?"</div>}
          </div>
        );
      })()}

      {/* Trend chart */}
      <SLabel>6-Month Trend</SLabel>
      <Card>
        <div style={{ display:"flex", gap:12, flexWrap:"wrap", marginBottom:12 }}>
          {[["Income","var(--aa-acc-earn)"],["Expenses","var(--aa-acc-exp)"],["Invested","var(--aa-acc-inv)"]].map(([l,c]) => (
            <div key={l} style={{ display:"flex", alignItems:"center", gap:5, fontSize:11, color:"var(--aa-text2)", fontWeight:500 }}>
              <div style={{ width:8, height:8, borderRadius:2, background:c, flexShrink:0 }} />{l}
            </div>
          ))}
        </div>
        <BarChartSVG data={trendData} height={170} fmtY={fS} fmtT={fC} series={[
          { key:"Income",   color:"var(--aa-acc-earn)" },
          { key:"Expense",  color:"var(--aa-acc-exp)"  },
          { key:"Invested", color:"var(--aa-acc-inv)"  },
        ]} />
      </Card>

    </div>
  );
}

// ─── SECTION TAB (Earn / Exp / Inv) ──────────────────────────────────────────
function _SectionTabImpl({ sec, data, cats, yr, mo, cadInr, showInr, onSetData, onAddCat, onRenameCat, onEditCat, onDeleteCat, onReorderCat, lims, onSetLim, toast, onSetYr, onSetMo, spouseName }) {
  const rn = (name) => resolveN(name, spouseName);
  const [open, setOpen] = useState(new Set());
  const [editMode, setEditMode] = useState(false);
  const [editFields, setEditFields] = useState({});   // { [k]: { n, i } }
  const [editingLim, setEditingLim] = useState(null);
  const [dismissedLimWarns, setDismissedLimWarns] = useState(new Set());

  function enterEditMode() {
    const fields = {};
    (cats[sec] || []).forEach(c => { fields[c.k] = { n: c.n, i: c.i }; });
    setEditFields(fields);
    setEditMode(true);
  }
  function exitEditMode() {
    (cats[sec] || []).forEach(c => {
      const f = editFields[c.k];
      if (!f) return;
      const nameChanged = f.n?.trim() && f.n.trim() !== c.n;
      const iconChanged = f.i?.trim() && f.i.trim() !== c.i;
      if (nameChanged || iconChanged) {
        onEditCat(sec, c.k, {
          n: f.n?.trim() || c.n,
          i: f.i?.trim() || c.i,
        });
      }
    });
    setEditMode(false);
    setEditFields({});
  }
  const total = secSum(data, yr, mo, sec);
  const earn  = secSum(data, yr, mo, "earn");
  const pct   = earn > 0 ? ((total/earn)*100).toFixed(1) : null;
  const acc   = ACC[sec];
  const secCats = cats[sec] || [];

  function togCat(k) {
    setOpen(prev => {
      const n = new Set(prev);
      n.has(k) ? n.delete(k) : n.add(k);
      return n;
    });
  }

  function handleSave(k, rawVal) {
    const r = calcExpr(rawVal);
    if (r.ok) {
      onSetData(sec, k, String(r.v));
      // Auto-collapse the row after a successful save — both tick-mark click and outside-tap (via input onBlur)
      // route through here, so this gives "tap outside → save and close" behaviour without an explicit close.
      setOpen(prev => {
        const n = new Set(prev);
        n.delete(k);
        return n;
      });
    }
  }

  const labels = { earn:"Earnings & Income", exp:"Expenses", inv:"Investments & Savings" };

  function prevMonth() {
    if (mo === 0) { onSetYr(yr - 1); onSetMo(11); }
    else onSetMo(mo - 1);
  }
  function nextMonth() {
    const now = new Date();
    if (yr > now.getFullYear() || (yr === now.getFullYear() && mo >= now.getMonth())) return;
    if (mo === 11) { onSetYr(yr + 1); onSetMo(0); }
    else onSetMo(mo + 1);
  }
  const isCurrentMonth = yr === new Date().getFullYear() && mo === new Date().getMonth();

  return (
    <div>
      {/* Section total */}
      <div style={{ background:"var(--aa-bg2)", border:"1px solid rgba(255,255,255,.08)", borderRadius:14, padding:"13px 15px", marginBottom:12 }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:6 }}>
          <div style={{ display:"flex", alignItems:"center", gap:4, fontSize:11, fontWeight:600, color:"var(--aa-text2)" }}>
            {labels[sec]} <span style={{ opacity:.4 }}>—</span>
            <button onClick={prevMonth} style={{ background:"none", border:"none", padding:"0 2px", cursor:"pointer", color:"var(--aa-text2)", fontSize:13, lineHeight:1, fontFamily:"inherit" }}>‹</button>
            <span style={{ fontWeight:700, color:"var(--aa-text)" }}>{MONTHS[mo]} {yr}</span>
            <button onClick={nextMonth} style={{ background:"none", border:"none", padding:"0 2px", cursor:"pointer", color: isCurrentMonth ? "var(--aa-text4)" : "var(--aa-text2)", fontSize:13, lineHeight:1, fontFamily:"inherit" }}>›</button>
          </div>
          <div>
            <div style={{ fontSize:15, fontWeight:800, fontFamily:"monospace", color:acc, textAlign:"right" }}>{fC(total)}</div>
            {showInr && cadInr && <div style={{ fontSize:10, fontFamily:"monospace", color:"var(--aa-text3)", textAlign:"right" }}>{fI(total, cadInr)}</div>}
          </div>
        </div>
        {pct !== null && (
          <div style={{ display:"flex", alignItems:"center", gap:8, marginTop:8 }}>
            <div style={{ flex:1, height:5, background:"var(--aa-input)", borderRadius:3, overflow:"hidden" }}>
              <div style={{ height:"100%", width:`${Math.min(parseFloat(pct),100)}%`, background:acc, borderRadius:3 }} />
            </div>
            <div style={{ fontSize:11, fontWeight:700, fontFamily:"monospace", color:acc, flexShrink:0 }}>{pct}% of income</div>
          </div>
        )}
      </div>

      <SLabel>
        {secCats.length} Categories
        <button onClick={() => editMode ? exitEditMode() : enterEditMode()} style={{ background:"none", border:"none", color: editMode ? "var(--aa-acc-earn)" : "var(--aa-text3)", cursor:"pointer", fontSize:10, fontWeight:700, padding:"0 2px", fontFamily:"inherit", letterSpacing:.5 }}>
          {editMode ? "✓ Done" : "✏️ Edit"}
        </button>
      </SLabel>

      {secCats.map((cat, catIdx) => {
        const stored = getMD(data, yr, mo)?.[sec]?.[cat.k] || "";
        const val    = parseFloat(stored) || 0;
        const isOpen = open.has(cat.k);

        // Rolling balance (only for categories with a limit)
        const effectiveLim = getEffectiveLim(cat, yr, mo, lims);
        const rrspContrib  = effectiveLim ? rrspContributed(data, yr, mo, sec, cat.k) : 0;
        const rrspBalance  = effectiveLim ? effectiveLim - rrspContrib : 0;
        const rrspTotal    = effectiveLim ? rrspContrib + val : 0;
        const rrspPct      = effectiveLim ? (rrspTotal / effectiveLim) * 100 : 0;
        const rrspStartYr  = effectiveLim ? rrspYearRange(yr, mo).startYr : null;
        const lTypeLabel   = limType(cat.k);
        const rrspLabel    = rrspStartYr ? `${lTypeLabel} ${rrspStartYr}–${String(rrspStartYr + 1).slice(-2)}` : "";
        const balColor     = effectiveLim ? (rrspBalance < effectiveLim * 0.15 ? "var(--aa-acc-exp)" : rrspBalance < effectiveLim * 0.4 ? "#e8a530" : "var(--aa-text3)") : "";

        return (
          <div key={cat.k} style={{ background:"var(--aa-card)", border:"1px solid rgba(255,255,255,.06)", borderRadius:12, marginBottom:7, overflow:"hidden" }}>
            <div style={{ display:"flex", alignItems:"center", padding:"10px 12px", gap:9, userSelect:"none" }}>
              {editMode ? (
                <input
                  value={editFields[cat.k]?.i ?? cat.i}
                  onClick={e => e.stopPropagation()}
                  onChange={e => setEditFields(prev => ({ ...prev, [cat.k]: { ...prev[cat.k], i: e.target.value } }))}
                  style={{ width:32, height:28, borderRadius:7, background:"var(--aa-input)", border:"1px solid var(--aa-acc-earn)", textAlign:"center", fontSize:16, outline:"none", flexShrink:0, fontFamily:"inherit" }}
                />
              ) : (
                <div onClick={() => togCat(cat.k)} style={{ width:28, height:28, borderRadius:7, background:IBG[sec], display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0, cursor:"pointer", color:ACC[sec] }}>
                  <CatIcon k={cat.k} i={cat.i} size={14} />
                </div>
              )}
              <div onClick={() => !editMode && togCat(cat.k)} style={{ flex:1, minWidth:0, cursor: editMode ? "default" : "pointer" }}>
                {editMode ? (
                  <input
                    value={editFields[cat.k]?.n ?? cat.n}
                    onClick={e => e.stopPropagation()}
                    onChange={e => setEditFields(prev => ({ ...prev, [cat.k]: { ...prev[cat.k], n: e.target.value } }))}
                    onKeyDown={e => e.key === "Enter" && exitEditMode()}
                    style={{ fontSize:12, fontWeight:600, background:"var(--aa-input)", border:"1px solid var(--aa-acc-earn)", borderRadius:6, color:"var(--aa-text)", padding:"2px 7px", outline:"none", width:"100%", fontFamily:"inherit" }}
                  />
                ) : (
                  <div style={{ fontSize:12, fontWeight:600, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis", maxWidth:150 }}>{rn(cat.n)}</div>
                )}
                {effectiveLim && !editMode && (
                  <div style={{ fontSize:9, color:balColor, fontFamily:"monospace" }}>
                    {rrspLabel} · Bal {fC(rrspBalance)}
                  </div>
                )}
              </div>
              {editMode ? (
                <div style={{ display:"flex", alignItems:"center", gap:4, flexShrink:0 }}>
                  <div style={{ display:"flex", flexDirection:"column", gap:2 }}>
                    <button onClick={() => onReorderCat(sec, cat.k, -1)} disabled={catIdx === 0}
                      style={{ background:"rgba(255,255,255,.07)", border:"1px solid rgba(255,255,255,.12)", borderRadius:5, padding:"2px 7px", color: catIdx === 0 ? "var(--aa-text4)" : "var(--aa-text2)", fontSize:9, fontWeight:700, cursor: catIdx === 0 ? "default" : "pointer", fontFamily:"inherit", lineHeight:1.2 }}>▲</button>
                    <button onClick={() => onReorderCat(sec, cat.k, 1)} disabled={catIdx === secCats.length - 1}
                      style={{ background:"rgba(255,255,255,.07)", border:"1px solid rgba(255,255,255,.12)", borderRadius:5, padding:"2px 7px", color: catIdx === secCats.length - 1 ? "var(--aa-text4)" : "var(--aa-text2)", fontSize:9, fontWeight:700, cursor: catIdx === secCats.length - 1 ? "default" : "pointer", fontFamily:"inherit", lineHeight:1.2 }}>▼</button>
                  </div>
                  <button onClick={() => { if (confirm(`Delete "${cat.n}"?`)) onDeleteCat(sec, cat.k); }}
                    style={{ background:"rgba(224,80,104,.12)", border:"1px solid rgba(224,80,104,.25)", borderRadius:7, padding:"5px 9px", color:"var(--aa-acc-exp)", fontSize:11, fontWeight:700, cursor:"pointer", fontFamily:"inherit", flexShrink:0 }}>
                    ✕
                  </button>
                </div>
              ) : (
                <>
                  <div onClick={() => togCat(cat.k)} style={{ textAlign:"right", flexShrink:0, cursor:"pointer" }}>
                    <div style={{ fontSize:13, fontWeight:700, fontFamily:"monospace", color: val > 0 ? acc : "var(--aa-text3)" }}>{val > 0 ? fC(val) : "—"}</div>
                    {val > 0 && showInr && cadInr && <div style={{ fontSize:9, fontFamily:"monospace", color:"var(--aa-text3)" }}>{fI(val, cadInr)}</div>}
                    {effectiveLim && rrspPct > 100 && !dismissedLimWarns.has(cat.k) && (
                      <div style={{ fontSize:9, fontWeight:700, color:"var(--aa-acc-exp)", fontFamily:"monospace", marginTop:1 }}>⚠ Over limit</div>
                    )}
                  </div>
                  <span onClick={() => togCat(cat.k)} style={{ fontSize:9, color:"var(--aa-text3)", transform: isOpen?"rotate(180deg)":"rotate(0deg)", transition:"transform .2s", marginLeft:3, cursor:"pointer" }}>▼</span>
                </>
              )}
            </div>

            {isOpen && (
              <div style={{ padding:"0 12px 13px" }}>
                {effectiveLim && (
                  <div style={{ marginBottom:8 }}>
                    <div style={{ display:"flex", justifyContent:"space-between", fontSize:9, color:"var(--aa-text3)", marginBottom:3, fontFamily:"monospace" }}>
                      <span>{rrspLabel} · Mar {rrspStartYr} – Feb {rrspStartYr + 1}</span>
                      <span style={{ color: rrspPct > 85 ? "var(--aa-acc-exp)" : "var(--aa-text3)" }}>{fC(rrspTotal)} / {fC(effectiveLim)}</span>
                    </div>
                    <div style={{ height:4, background:"var(--aa-bg2)", borderRadius:3, overflow:"hidden" }}>
                      <div style={{ height:"100%", width:`${Math.min(rrspPct,100)}%`, background: rrspPct > 100 ? "var(--aa-acc-exp)" : rrspPct > 85 ? "#e8a530" : "var(--aa-acc-inv)", borderRadius:3 }} />
                    </div>
                    {rrspPct > 100 && !dismissedLimWarns.has(cat.k) && (
                      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", background:"rgba(224,80,104,.13)", border:"1px solid rgba(224,80,104,.35)", borderRadius:8, padding:"6px 10px", marginTop:6 }}>
                        <div style={{ fontSize:11, color:"var(--aa-acc-exp)", fontWeight:600 }}>
                          ⚠️ Over limit by <strong>{fC(rrspTotal - effectiveLim)}</strong> — Annual cap: {fC(effectiveLim)}
                        </div>
                        <button
                          onClick={() => setDismissedLimWarns(prev => new Set([...prev, cat.k]))}
                          style={{ background:"none", border:"none", color:"var(--aa-acc-exp)", cursor:"pointer", fontSize:14, lineHeight:1, padding:"0 2px", marginLeft:8, opacity:.7 }}
                        >✕</button>
                      </div>
                    )}
                    {/* Annual limit editor */}
                    <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginTop:6 }}>
                      {editingLim === cat.k ? (
                        <>
                          <span style={{ fontSize:9, color:"var(--aa-text3)", fontFamily:"monospace", marginRight:6, flexShrink:0 }}>{lTypeLabel} {rrspStartYr}:</span>
                          <input
                            type="number"
                            defaultValue={effectiveLim}
                            autoFocus
                            onKeyDown={e => {
                              if (e.key === "Enter") {
                                const v = parseFloat(e.target.value);
                                if (v > 0) { onSetLim(cat.k, rrspStartYr, v); }
                                setEditingLim(null);
                              }
                              if (e.key === "Escape") setEditingLim(null);
                            }}
                            onBlur={e => {
                              const v = parseFloat(e.target.value);
                              if (v > 0) { onSetLim(cat.k, rrspStartYr, v); }
                              setEditingLim(null);
                            }}
                            style={{ flex:1, background:"var(--aa-border2)", border:"1px solid rgba(77,159,255,.4)", borderRadius:6, color:"var(--aa-text)", padding:"3px 8px", fontSize:11, fontFamily:"monospace", outline:"none", marginRight:4 }}
                          />
                          <button onClick={() => setEditingLim(null)} style={{ background:"none", border:"none", color:"var(--aa-text3)", cursor:"pointer", fontSize:12, padding:"0 2px", lineHeight:1 }}>✕</button>
                        </>
                      ) : (
                        <>
                          <span style={{ fontSize:9, color:"var(--aa-text4)", fontFamily:"monospace" }}>{lTypeLabel} {rrspStartYr} limit: {fC(effectiveLim)}</span>
                          <button onClick={() => setEditingLim(cat.k)} style={{ background:"none", border:"none", color:"var(--aa-text3)", cursor:"pointer", fontSize:11, padding:"0 2px", lineHeight:1 }} title="Edit annual limit">✏️</button>
                        </>
                      )}
                    </div>
                  </div>
                )}
                <CalcInput
                  value={stored}
                  onChange={v => handleSave(cat.k, v)}
                  accent={acc}
                />
              </div>
            )}
          </div>
        );
      })}

      <button onClick={() => onAddCat(sec)} style={{ display:"flex", alignItems:"center", gap:8, padding:"10px 12px", background:"transparent", border:"1px dashed var(--aa-border2)", borderRadius:12, cursor:"pointer", color:"var(--aa-text2)", fontSize:12, fontWeight:500, width:"100%", marginBottom:8, fontFamily:"inherit", transition:"all .2s" }}>
        ＋ Add custom category
      </button>
    </div>
  );
}

// ─── YEARLY TAB ──────────────────────────────────────────────────────────────
function _YearlyTabImpl({ data, cats, yr, cadInr, showInr, onSelectMonth, lims }) {
  const earns = MONTHS.map((_,m) => secSum(data,yr,m,"earn"));
  const exps  = MONTHS.map((_,m) => secSum(data,yr,m,"exp"));
  const invs  = MONTHS.map((_,m) => secSum(data,yr,m,"inv"));
  const yE = earns.reduce((a,v)=>a+v,0), yX = exps.reduce((a,v)=>a+v,0), yI = invs.reduce((a,v)=>a+v,0), yB = yE-yX-yI;
  const chartData = MONTHS.map((name,i) => ({ name, Income:earns[i], Expense:exps[i], Invested:invs[i] }));

  function exportCSV() {
    const header = ["Category","Section",...MONTHS_FULL,"Total"].join(",");
    const rows = [header];
    [["earn","Income"],["exp","Expense"],["inv","Investment"]].forEach(([sec, label]) => {
      cats[sec].forEach(cat => {
        const vals = MONTHS.map((_,m) => parseFloat(data?.[yr]?.[m]?.[sec]?.[cat.k]) || 0);
        const total = vals.reduce((a,v)=>a+v,0);
        rows.push([`"${cat.n}"`, label, ...vals.map(v => v.toFixed(2)), total.toFixed(2)].join(","));
      });
      const secTotals = MONTHS.map((_,m) => secSum(data,yr,m,sec));
      const secTotal = secTotals.reduce((a,v)=>a+v,0);
      rows.push([`"Total ${label}"`, label, ...secTotals.map(v => v.toFixed(2)), secTotal.toFixed(2)].join(","));
      rows.push(["","","","","","","","","","","","","","",""]);
    });
    const csv = rows.join("\n");
    const blob = new Blob([csv], { type:"text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `ZyncFin_${yr}.csv`; a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", paddingTop:12, paddingBottom:8 }}>
        <div style={{ fontSize:10, fontWeight:700, letterSpacing:1.4, textTransform:"uppercase", color:"var(--aa-text3)" }}>Annual Summary {yr}</div>
        <button onClick={exportCSV} style={{ fontSize:11, fontWeight:700, padding:"5px 11px", borderRadius:8, border:"1px solid var(--aa-border2)", background:"var(--aa-card)", color:"var(--aa-text2)", cursor:"pointer", fontFamily:"inherit", letterSpacing:.3 }}>
          ↓ Export CSV
        </button>
      </div>
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8, marginBottom:12 }}>
        {[["Income",yE,"var(--aa-acc-earn)"],["Expenses",yX,"var(--aa-acc-exp)"],["Investments",yI,"var(--aa-acc-inv)"],["Net Balance",yB,yB>=0?"var(--aa-acc-earn)":"var(--aa-acc-exp)"]].map(([l,v,c]) => (
          <Card key={l} style={{ padding:"12px 13px" }}>
            <div style={{ fontSize:9, fontWeight:700, letterSpacing:.8, textTransform:"uppercase", color:"var(--aa-text3)", marginBottom:4 }}>{l}</div>
            <div style={{ fontSize:15, fontWeight:800, color:c, fontFamily:"'Inter',system-ui,sans-serif" }}>{fC(v)}</div>
            {showInr && cadInr && <div style={{ fontSize:9, fontFamily:"monospace", color:"var(--aa-text3)", marginTop:2 }}>{fI(v,cadInr)}</div>}
          </Card>
        ))}
      </div>

      <Card>
        <div style={{ display:"flex", gap:12, flexWrap:"wrap", marginBottom:12 }}>
          {[["Income","var(--aa-acc-earn)"],["Expenses","var(--aa-acc-exp)"],["Invested","var(--aa-acc-inv)"]].map(([l,c]) => (
            <div key={l} style={{ display:"flex", alignItems:"center", gap:5, fontSize:11, color:"var(--aa-text2)", fontWeight:500 }}>
              <div style={{ width:8, height:8, borderRadius:2, background:c, flexShrink:0 }} />{l}
            </div>
          ))}
        </div>
        <BarChartSVG data={chartData} height={190} fmtY={fS} fmtT={fC} series={[
          { key:"Income",   color:"var(--aa-acc-earn)" },
          { key:"Expense",  color:"var(--aa-acc-exp)"  },
          { key:"Invested", color:"var(--aa-acc-inv)"  },
        ]} />
      </Card>

      <SLabel>Month by Month</SLabel>
      <div style={{ border:"1px solid rgba(255,255,255,.08)", borderRadius:12, overflow:"hidden", marginBottom:12 }}>
        {/* Header */}
        <div style={{ display:"grid", gridTemplateColumns:"40px repeat(4,1fr)", padding:"7px 11px", background:"var(--aa-bg2)", borderBottom:"1px solid rgba(255,255,255,.05)" }}>
          {["Mo","Income","Expense","Invest","Balance"].map((h,i) => (
            <div key={h} style={{ fontSize:9, fontWeight:700, letterSpacing:.7, textTransform:"uppercase", color:"var(--aa-text3)", textAlign: i===0?"left":"right" }}>{h}</div>
          ))}
        </div>
        {MONTHS.map((mo, m) => {
          const e=earns[m], x=exps[m], i=invs[m], b=e-x-i;
          const has = e||x||i;
          return (
            <div key={mo}>
              <div onClick={() => onSelectMonth(m)} style={{ display:"grid", gridTemplateColumns:"40px repeat(4,1fr)", padding:"7px 11px", borderBottom:"1px solid rgba(255,255,255,.03)", cursor:"pointer" }}
                onMouseOver={ev => ev.currentTarget.style.background="var(--aa-card2)"}
                onMouseOut={ev => ev.currentTarget.style.background="transparent"}
              >
                <div style={{ fontSize:11, fontWeight:700, color:"var(--aa-text2)" }}>{mo}</div>
                {[
                  [has?fS(e):"—", has?"var(--aa-acc-earn)":"var(--aa-text4)"],
                  [has?fS(x):"—", has?"var(--aa-acc-exp)":"var(--aa-text4)"],
                  [has?fS(i):"—", has?"var(--aa-acc-inv)":"var(--aa-text4)"],
                  [has?fS(b):"—", has?(b>=0?"var(--aa-acc-earn)":"var(--aa-acc-exp)"):"var(--aa-text4)"],
                ].map(([v,c],j) => (
                  <div key={j} style={{ fontSize:11, fontWeight: j===3?800:600, fontFamily:"monospace", textAlign:"right", color:c, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{v}</div>
                ))}
              </div>
              {showInr && cadInr && has && (
                <div style={{ display:"grid", gridTemplateColumns:"40px repeat(4,1fr)", padding:"1px 11px 4px", background:"rgba(255,255,255,.01)" }}>
                  <div />
                  {[e,x,i,b].map((v,j) => <div key={j} style={{ fontSize:8, fontFamily:"monospace", color:"var(--aa-text4)", textAlign:"right" }}>{v?fI(v,cadInr):""}</div>)}
                </div>
              )}
            </div>
          );
        })}
        {/* Total row */}
        <div style={{ display:"grid", gridTemplateColumns:"40px repeat(4,1fr)", padding:"9px 11px", background:"var(--aa-card2)", borderTop:"1px solid rgba(255,255,255,.08)" }}>
          <div style={{ fontSize:11, fontWeight:700, color:"var(--aa-text2)" }}>Total</div>
          {[
            [fS(yE),"var(--aa-acc-earn)"],
            [fS(yX),"var(--aa-acc-exp)"],
            [fS(yI),"var(--aa-acc-inv)"],
            [fS(yB),yB>=0?"var(--aa-acc-earn)":"var(--aa-acc-exp)"],
          ].map(([v,c],j) => (
            <div key={j} style={{ fontSize:11, fontWeight:800, fontFamily:"monospace", textAlign:"right", color:c, whiteSpace:"nowrap" }}>{v}</div>
          ))}
        </div>
      </div>
      <div style={{ fontSize:10, color:"var(--aa-text4)", textAlign:"center", marginBottom:12 }}>Tap any row to go to that month</div>

      {/* Contribution limit bars (RRSP/TFSA/FHSA) — Mar→Feb period */}
      {cats.inv.filter(c=>c.lim).map(cat => {
        // Show the period that starts in `yr` (Mar yr → Feb yr+1)
        const effLim = (lims?.[cat.k]?.[yr]) ?? cat.lim;
        let yt = 0;
        for (let m=2; m<12; m++) yt += parseFloat(data?.[yr]?.[m]?.inv?.[cat.k])||0;
        for (let m=0; m<2; m++)  yt += parseFloat(data?.[yr+1]?.[m]?.inv?.[cat.k])||0;
        const pU = Math.min((yt/effLim)*100,100); const warn = pU > 85;
        const endYr = String(yr+1).slice(-2);
        const lt = limType(cat.k);
        return (
          <div key={cat.k} style={{ background:"var(--aa-card)", border:"1px solid rgba(255,255,255,.06)", borderRadius:12, padding:"11px 13px", marginBottom:8 }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:3 }}>
              <div style={{ fontSize:12, fontWeight:600, display:"flex", alignItems:"center", gap:5 }}><CatIcon k={cat.k} i={cat.i} size={12} color="var(--aa-acc-inv)" />{cat.n}</div>
              <div style={{ fontSize:11, fontFamily:"monospace", color: warn?"var(--aa-acc-exp)":"var(--aa-text2)" }}>{fC(yt)} / {fC(effLim)}</div>
            </div>
            <div style={{ fontSize:9, color:"var(--aa-text3)", marginBottom:4, fontFamily:"monospace" }}>
              {lt} {yr}–{endYr} · Mar {yr} – Feb {yr+1}
            </div>
            <div style={{ height:5, background:"var(--aa-bg2)", borderRadius:3, overflow:"hidden" }}>
              <div style={{ height:"100%", width:`${pU}%`, background: warn?"var(--aa-acc-exp)":"var(--aa-acc-inv)", borderRadius:3 }} />
            </div>
            <div style={{ fontSize:9, color: warn?"var(--aa-acc-exp)":"var(--aa-text3)", marginTop:3 }}>Remaining: {fC(effLim-yt)}</div>
          </div>
        );
      })}
    </div>
  );
}

// ─── YAHOO FINANCE HELPERS ───────────────────────────────────────────────────
const MARKET_SUFFIX = {
  TSX:"TO", "TSX-V":"V", TSXV:"V",
  NYSE:"", NASDAQ:"", AMEX:"", NYSEARCA:"",
  NSE:"NS", BSE:"BO",
  LSE:"L",
  ASX:"AX",
  HKEX:"HK", HKSE:"HK",
  SGX:"SI",
  FRA:"F", XETRA:"DE",
};
const CUR_SUFFIX = { CAD:"TO", INR:"NS", GBP:"L", AUD:"AX", HKD:"HK" };

function getYahooSymbol(p) {
  if (!p?.ticker) return null;
  const ticker = p.ticker.toUpperCase().trim();
  const market = (p.market || "").toUpperCase().trim();
  const cur = (p.cur || "CAD").toUpperCase();
  const sfx = market && MARKET_SUFFIX[market] !== undefined
    ? MARKET_SUFFIX[market]
    : (CUR_SUFFIX[cur] || "");
  return sfx ? `${ticker}.${sfx}` : ticker;
}

async function fetchYahooPrice(symbol) {
  if (!symbol) return null;
  const proxyBase = "https://query1.finance.yahoo.com/v8/finance/chart/";
  try {
    const r = await fetch(
      `https://api.allorigins.win/raw?url=${encodeURIComponent(proxyBase + symbol + "?interval=1d&range=1d")}`,
      { signal: AbortSignal.timeout(8000) }
    );
    if (!r.ok) return null;
    const j = await r.json();
    const price = j?.chart?.result?.[0]?.meta?.regularMarketPrice;
    return typeof price === "number" ? price : null;
  } catch { return null; }
}

// ─── PORTFOLIO TAB ───────────────────────────────────────────────────────────
function _PortfolioTabImpl({ port, portSum, cadInr, showInr, onSetPort, livePrices, onFetchLive, liveLoading, liveFetchTs, cfg, onAddInvestmentContribution, registeredAccounts = [] }) {
  const baseCur = (cfg?.baseCur || "CAD").toUpperCase();
  const defMkt = CURRENCY_MARKET_DEFAULTS[baseCur]?.market || "TSE";
  const defEx  = CURRENCY_MARKET_DEFAULTS[baseCur]?.tickerEx || "SHOP";
  const defName= CURRENCY_MARKET_DEFAULTS[baseCur]?.nameEx || "Company Name";
  const [showAdd, setShowAdd] = useState(false);
  // form.acct now holds the exact investment-category KEY (e.g. "inv_tfsa1") or "" for none.
  const [form, setForm] = useState({ name:"", cur:baseCur, market:defMkt, ticker:"", pos:"", avg:"", price:"", acct:"" });
  const [acctMenuOpen, setAcctMenuOpen] = useState(false); // custom registered-account dropdown
  const [pressBtn, setPressBtn] = useState(null);          // active-press scale feedback ("add"|"cancel")
  const [detail, setDetail] = useState(null);
  const [editForm, setEditForm] = useState(null);
  // Label for the currently-selected registered account (or the placeholder).
  const acctLabel = registeredAccounts.find(a => a.key === form.acct)?.name || "None — taxable / non-registered";

  function closeDetail() { setDetail(null); setEditForm(null); }
  function startEdit(p) { setEditForm({ name:p.name, cur:p.cur, market:p.market||'', ticker:p.ticker||'', pos:String(p.pos), avg:String(p.avg), price:String(p.price) }); }
  function saveEdit() {
    const p = port[detail];
    if (!p || !editForm) return;
    const pos=parseFloat(editForm.pos)||0, avg=parseFloat(editForm.avg)||0, price=parseFloat(editForm.price)||0;
    if (!editForm.name || !pos) return;
    const cur=(editForm.cur||"CAD").toUpperCase();
    const ticker=(editForm.ticker||'').toUpperCase().trim();
    const market=(editForm.market||'').toUpperCase().trim();
    const mv2=pos*price, buy=pos*avg, pl=mv2-buy;
    const rate=cur==="INR"?(cadInr?1/cadInr:0.016):cur==="USD"?1.36:1;
    const updated=[...port]; updated[detail]={ name:editForm.name, cur, ticker, market, pos, avg, price, mvCAD:mv2*rate, buyCAD:buy*rate, profit:pl*rate, pct:buy>0?(pl/buy)*100:0 };
    onSetPort(updated);
    closeDetail();
  }

  const { mv, profit, pct } = portSum;
  const maxMV = port.length ? Math.max(...port.map(p=>p.mvCAD||0)) : 1;

  function addHolding() {
    const pos = parseFloat(form.pos)||0, avg = parseFloat(form.avg)||0, price = parseFloat(form.price)||0;
    if (!form.name || !pos) return;
    const cur = (form.cur||"CAD").toUpperCase();
    const ticker = (form.ticker||"").toUpperCase().trim();
    const market = (form.market||"").toUpperCase().trim();
    const mv2 = pos*price, buy = pos*avg, pl = mv2-buy;
    const rate = cur==="INR"?(cadInr?1/cadInr:0.016):cur==="USD"?1.36:1;
    const acct = form.acct || ""; // exact investment-category key (e.g. "inv_tfsa1") or ""
    const newPort = [...port, { name:form.name, cur, ticker, market, pos, avg, price, acct, mvCAD:mv2*rate, buyCAD:buy*rate, profit:pl*rate, pct:buy>0?(pl/buy)*100:0 }];
    onSetPort(newPort);
    // Registered-account buy → fold the cost basis (buy value in base currency) into this
    // month's matching contribution category (the exact owner-attributed track the user picked).
    // Only the BUY value is added; selling/removing the holding never reduces it.
    if (acct && buy > 0 && onAddInvestmentContribution) {
      onAddInvestmentContribution(acct, buy * rate);
    }
    setForm({ name:"", cur:baseCur, market:defMkt, ticker:"", pos:"", avg:"", price:"", acct:"" });
    setAcctMenuOpen(false);
    setShowAdd(false);
    // Pass the fresh port directly — React's state may not have flushed by the time the timer fires.
    if (ticker) setTimeout(() => onFetchLive && onFetchLive(newPort), 300);
  }

  if (!port.length && !showAdd) {
    return (
      <div style={{ textAlign:"center", padding:"40px 20px", color:"var(--aa-text2)" }}>
        <div style={{ fontSize:40, marginBottom:12 }}>📈</div>
        <div style={{ fontSize:15, fontWeight:700, marginBottom:8, color:"var(--aa-text)" }}>No portfolio data yet</div>
        <div style={{ fontSize:12, lineHeight:1.7, marginBottom:20, color:"var(--aa-text2)" }}>Add and track your holdings — all stored locally on your device.</div>
        <button onClick={() => setShowAdd(true)} style={{ background:"var(--aa-bg2)", border:"1px solid var(--aa-border2)", borderRadius:12, padding:"11px 20px", color:"var(--aa-acc-earn)", fontSize:13, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>+ Add Holding</button>
      </div>
    );
  }

  return (
    <div>
      {/* Summary — Aurora gradient panel (full-bleed feel, matches the tab hero) */}
      <div style={{ margin:"0 16px 12px", padding:"18px 20px", borderRadius:"var(--r-card)", color:"#fff",
        background:"linear-gradient(135deg, var(--acc-save), color-mix(in srgb, var(--acc-save) 50%, var(--bg)))",
        boxShadow:"0 10px 30px color-mix(in srgb, var(--acc-save) 28%, transparent)" }}>
        <div style={{ fontSize:10, fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", opacity:.85, marginBottom:6 }}>Total Portfolio</div>
        <div style={{ fontSize:30, fontWeight:900, letterSpacing:"-.5px" }}>{fC(mv)}</div>
        {showInr && cadInr && <div style={{ fontSize:11, opacity:.8, fontFamily:"monospace", marginTop:1 }}>{fI(mv,cadInr)}</div>}
        <div style={{ display:"flex", gap:12, marginTop:16 }}>
          {[["Total P&L", fC(profit)], ["Return", (profit>=0?"+":"")+pct.toFixed(2)+"%"]].map(([l,v]) => (
            <div key={l} style={{ flex:1, background:"rgba(255,255,255,.14)", borderRadius:14, padding:"10px 12px" }}>
              <div style={{ fontSize:10, fontWeight:700, textTransform:"uppercase", opacity:.85, marginBottom:3 }}>{l}</div>
              <div style={{ fontSize:18, fontWeight:900 }}>{profit>=0?"▲ ":"▼ "}{v}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:6, padding:"0 20px" }}>
        <div style={{ fontSize:9, fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", color:"var(--tx-mut)", paddingTop:6 }}>{port.length} Holdings</div>
        {port.some(p=>p.ticker) && (
          <div style={{ display:"flex", flexDirection:"column", alignItems:"flex-end", gap:2 }}>
            {liveFetchTs && <div style={{ fontSize:8, color:"var(--tx-dim)" }}>Updated {new Date(liveFetchTs).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}</div>}
            <button onClick={() => !liveLoading && onFetchLive && onFetchLive()} style={{ background:"var(--bg-2)", border:"1px solid var(--bg-3)", borderRadius:8, padding:"4px 10px", color: liveLoading?"var(--tx-mut)":"var(--acc-save)", fontSize:10, fontWeight:700, cursor: liveLoading?"not-allowed":"pointer", fontFamily:"inherit" }}>
              {liveLoading ? "Fetching…" : "↻ Refresh"}
            </button>
          </div>
        )}
      </div>
      <div style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", overflow:"hidden", margin:"0 16px 12px" }}>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 68px 58px", padding:"9px 14px", background:"var(--bg-2)", borderBottom:"1px solid var(--bg-3)" }}>
          {["Holding","Value CAD","P&L%"].map((h,i) => <div key={h} style={{ fontSize:9, fontWeight:700, letterSpacing:.8, textTransform:"uppercase", color:"var(--aa-text3)", textAlign:i===0?"left":"right" }}>{h}</div>)}
        </div>
        {port.map((p, idx) => {
          const mv2=p.mvCAD||0, pct2=p.pct||0;
          const bw = maxMV > 0 ? (mv2/maxMV*100) : 0;
          return (
            <div key={idx} onClick={() => setDetail(idx)}
              style={{ padding:"10px 12px", borderBottom:"1px solid rgba(255,255,255,.04)", cursor:"pointer" }}
              onMouseOver={e=>e.currentTarget.style.background="var(--aa-card2)"}
              onMouseOut={e=>e.currentTarget.style.background="transparent"}
            >
              <div style={{ display:"grid", gridTemplateColumns:"1fr 68px 58px", alignItems:"center", gap:4 }}>
                <div>
                  <div style={{ display:"flex", alignItems:"center", gap:5 }}>
                    <div style={{ fontSize:12, fontWeight:600, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{p.name}</div>
                    {p.ticker && livePrices[getYahooSymbol(p)] && <div style={{ fontSize:8, fontWeight:800, color:"var(--aa-acc-earn)", background:"rgba(0,200,120,.10)", borderRadius:4, padding:"1px 4px", letterSpacing:.5, flexShrink:0 }}>LIVE</div>}
                  </div>
                  <div style={{ fontSize:10, color:"var(--aa-text3)", marginTop:1 }}>{p.ticker ? `${p.ticker}${p.market?" ("+p.market+")":""} · ${p.pos} units` : `${p.cur} · ${p.pos} units`}</div>
                </div>
                <div style={{ textAlign:"right" }}>
                  <div style={{ fontSize:12, fontWeight:700, fontFamily:"monospace" }}>{(() => {
                    const sym=getYahooSymbol(p); const lp=sym?livePrices[sym]:null;
                    const cur2=(p.cur||"CAD").toUpperCase(); const rate=cur2==="INR"?(cadInr?1/cadInr:0.016):cur2==="USD"?1.36:1;
                    if (lp) return fS(p.pos*lp*rate);
                    if (mv2) return fS(mv2);
                    return liveLoading ? "…" : "—";
                  })()}</div>
                  {showInr && cadInr && mv2 > 0 && <div style={{ fontSize:9, fontFamily:"monospace", color:"var(--aa-text3)" }}>{fI(mv2,cadInr)}</div>}
                </div>
                <div style={{ textAlign:"right", fontSize:12, fontWeight:800, fontFamily:"monospace", color: pct2>=0?"var(--aa-acc-earn)":"var(--aa-acc-exp)" }}>{(() => {
                  const sym=getYahooSymbol(p); const lp=sym?livePrices[sym]:null;
                  if (!p.pos || !p.avg) return "—";
                  if (lp) { const ep2=(lp-p.avg)/p.avg*100; return (ep2>=0?"+":"")+ep2.toFixed(1)+"%"; }
                  if (pct2) return (pct2>=0?"+":"")+pct2.toFixed(1)+"%";
                  return liveLoading ? "…" : "—";
                })()}</div>
              </div>
              <div style={{ marginTop:6, height:3, background:"var(--aa-input)", borderRadius:2, overflow:"hidden" }}>
                <div style={{ height:"100%", width:`${bw}%`, background: pct2>=0?"var(--aa-acc-earn)":"var(--aa-acc-exp)", borderRadius:2 }} />
              </div>
            </div>
          );
        })}
      </div>

      <button onClick={() => {
          if (!showAdd) setForm({ name:"", cur:baseCur, market:defMkt, ticker:"", pos:"", avg:"", price:"", acct:"" });
          setShowAdd(!showAdd);
        }} style={{ display:"flex", alignItems:"center", gap:8, padding:"10px 12px", background:"transparent", border:"1px dashed var(--aa-border2)", borderRadius:12, cursor:"pointer", color:"var(--aa-text2)", fontSize:12, fontWeight:500, width:"100%", marginBottom:12, fontFamily:"inherit" }}>
        ＋ Add holding manually
      </button>

      {/* Add form — liquid-glass slide-up sheet (Task 2). Slate fields, custom registered-account
          dropdown driven by the live investment categories, CalcInput numeric entry, gradient CTA. */}
      {showAdd && (() => {
        const slateField = { width:"100%", padding:"14px 16px", background:"#1E293B", border:"1px solid rgba(255,255,255,0.08)", borderRadius:12, color:"#F1F5F9", fontFamily:"inherit", fontSize:14, outline:"none", boxSizing:"border-box" };
        const slateLabel = { display:"block", fontSize:11, fontWeight:700, letterSpacing:".5px", color:"#94A3B8", textTransform:"uppercase", margin:"0 0 6px 2px" };
        const textFields = [
          ["name", "Name", `e.g. ${defName}`],
          ["cur", "Currency", baseCur],
          ["market", "Exchange (optional)", `e.g. ${defMkt}`],
          ["ticker", "Ticker (for live price)", `e.g. ${defEx}`],
        ];
        const numFields = [
          ["pos", "Units / Shares"],
          ["avg", "Avg cost / share"],
          ["price", "Current price (req. if no ticker)"],
        ];
        return (
          <div onClick={() => { setAcctMenuOpen(false); setShowAdd(false); }}
            style={{ position:"fixed", inset:0, zIndex:60, background:"rgba(0,0,0,.6)", display:"flex", alignItems:"flex-end", justifyContent:"center" }}>
            <div onClick={e => e.stopPropagation()} style={{
              width:"100%", maxWidth:560,
              background:"var(--bg, #0B0E14)",
              backdropFilter:"blur(24px)", WebkitBackdropFilter:"blur(24px)",
              borderRadius:"22px 22px 0 0",
              border:"1px solid rgba(255,255,255,0.08)", borderBottom:"none",
              boxShadow:"0 -8px 40px rgba(0,0,0,.55)",
              padding:"18px 18px calc(24px + env(safe-area-inset-bottom,0px))",
              maxHeight:"92vh", overflowY:"auto",
            }}>
              <div style={{ width:36, height:4, borderRadius:2, background:"rgba(255,255,255,.2)", margin:"0 auto 16px" }} />
              <div style={{ fontSize:18, fontWeight:800, color:"#F1F5F9", marginBottom:18 }}>Add Holding</div>

              {textFields.map(([k, label, ph]) => (
                <div key={k} style={{ marginBottom:14 }}>
                  <label style={slateLabel}>{label}</label>
                  <input value={form[k]} placeholder={ph} autoCapitalize={k==="ticker"||k==="cur"||k==="market" ? "characters" : "words"} autoCorrect="off"
                    onChange={e => setForm(f => ({ ...f, [k]: e.target.value }))} style={slateField} />
                </div>
              ))}

              {numFields.map(([k, label]) => (
                <div key={k} style={{ marginBottom:14 }}>
                  <label style={slateLabel}>{label}</label>
                  <CalcInput value={form[k]} accent="var(--aa-acc-earn)" onChange={v => setForm(f => ({ ...f, [k]: v }))} />
                </div>
              ))}

              {/* Registered-account custom dropdown — options mirror the live owner-attributed
                  contribution categories (e.g. "Sri TFSA", "Saru RRSP"). Picking one folds this
                  holding's buy value into that exact category for the current month. */}
              {registeredAccounts.length > 0 && (
                <div style={{ marginBottom:16, position:"relative" }}>
                  <label style={slateLabel}>Registered account (optional)</label>
                  <div onClick={() => setAcctMenuOpen(o => !o)}
                    style={{ ...slateField, display:"flex", alignItems:"center", justifyContent:"space-between", cursor:"pointer" }}>
                    <span style={{ color: form.acct ? "#F1F5F9" : "#64748B" }}>{acctLabel}</span>
                    <span style={{ color:"#94A3B8", fontSize:12, transform: acctMenuOpen ? "rotate(180deg)" : "none", transition:"transform .18s" }}>▾</span>
                  </div>
                  {acctMenuOpen && (
                    <div style={{ position:"absolute", left:0, right:0, top:"100%", marginTop:6, zIndex:5,
                      background:"#0F172A", border:"1px solid rgba(255,255,255,0.1)", borderRadius:12,
                      boxShadow:"0 12px 32px rgba(0,0,0,.5)", overflow:"hidden" }}>
                      {[{ key:"", name:"None — taxable / non-registered" }, ...registeredAccounts].map(opt => (
                        <div key={opt.key || "none"} onClick={() => { setForm(f => ({ ...f, acct: opt.key })); setAcctMenuOpen(false); }}
                          style={{ padding:"13px 16px", fontSize:14, fontWeight: form.acct === opt.key ? 700 : 500,
                            color: form.acct === opt.key ? "var(--aa-acc-earn)" : "#E2E8F0",
                            background: form.acct === opt.key ? "rgba(0,200,120,.08)" : "transparent",
                            borderBottom:"1px solid rgba(255,255,255,.05)", cursor:"pointer" }}>
                          {opt.name}
                        </div>
                      ))}
                    </div>
                  )}
                  {form.acct && (
                    <div style={{ fontSize:11, color:"#64748B", marginTop:8, lineHeight:1.5 }}>
                      ℹ️ The buy value is added to <b style={{ color:"#94A3B8" }}>{acctLabel}</b> for this month. Selling won't reduce it.
                    </div>
                  )}
                </div>
              )}

              <div style={{ display:"flex", gap:10, marginTop:6 }}>
                <button
                  onClick={() => { setAcctMenuOpen(false); setShowAdd(false); }}
                  onPointerDown={() => setPressBtn("cancel")} onPointerUp={() => setPressBtn(null)} onPointerLeave={() => setPressBtn(null)}
                  style={{ flex:"0 0 38%", padding:"14px 0", borderRadius:12, cursor:"pointer", fontSize:14, fontWeight:700, fontFamily:"inherit",
                    color:"#CBD5E1", background:"rgba(255,255,255,0.04)", border:"1px solid rgba(255,255,255,0.1)",
                    transform: pressBtn==="cancel" ? "scale(0.98)" : "none", transition:"transform .1s" }}>
                  Cancel
                </button>
                <button
                  onClick={addHolding}
                  onPointerDown={() => setPressBtn("add")} onPointerUp={() => setPressBtn(null)} onPointerLeave={() => setPressBtn(null)}
                  style={{ flex:1, padding:"14px 0", borderRadius:12, border:"none", cursor:"pointer", fontSize:14, fontWeight:800, fontFamily:"inherit",
                    color:"#fff", background:"linear-gradient(135deg, #10B981, #059669)", boxShadow:"0 6px 18px rgba(16,185,129,.3)",
                    transform: pressBtn==="add" ? "scale(0.98)" : "none", transition:"transform .1s" }}>
                  Add Holding
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Detail modal */}
      {detail !== null && port[detail] && (() => {
        const p = port[detail];
        return (
          <div onClick={closeDetail} style={{ position:"fixed", inset:0, background:"rgba(0,0,0,.78)", zIndex:60, display:"flex", alignItems:"flex-end", justifyContent:"center" }}>
            <div onClick={e=>e.stopPropagation()} style={{ background:"var(--aa-bg3)", borderRadius:"20px 20px 0 0", padding:"18px 20px", paddingBottom:"calc(32px + env(safe-area-inset-bottom, 0px))", width:"100%", border:"1px solid rgba(255,255,255,.08)", borderBottom:"none", maxHeight:"85vh", overflowY:"auto" }}>
              <div style={{ width:34, height:4, background:"var(--aa-border2)", borderRadius:2, margin:"0 auto 14px" }} />
              {editForm ? (
                <>
                  <div style={{ fontSize:13, fontWeight:700, color:"var(--aa-text)", marginBottom:12 }}>Edit Holding</div>
                  {[["name","Name","text"],["cur","Currency (CAD/USD/INR)","text"],["market","Exchange (TSE/NYSE/NSE)","text"],["ticker","Ticker symbol","text"],["pos","Units / Shares","number"],["avg","Avg buy price","number"],["price","Current price","number"]].map(([k,ph,type]) => (
                    <input key={k} type={type} placeholder={ph} value={editForm[k]} onChange={e=>setEditForm(f=>({...f,[k]:e.target.value}))}
                      style={{ width:"100%", padding:"9px 12px", background:"var(--aa-input)", border:"1px solid var(--aa-border2)", borderRadius:9, color:"var(--aa-text)", fontFamily:"inherit", fontSize:13, outline:"none", marginBottom:8, boxSizing:"border-box" }} />
                  ))}
                  <div style={{ display:"flex", gap:8, marginTop:4 }}>
                    <button onClick={saveEdit} style={{ flex:1, padding:12, borderRadius:10, border:"none", cursor:"pointer", fontSize:13, fontWeight:700, color:"#000", background:"var(--aa-acc-earn)", fontFamily:"inherit" }}>Save</button>
                    <button onClick={() => setEditForm(null)} style={{ flex:1, padding:12, borderRadius:10, border:"1px solid var(--aa-border2)", cursor:"pointer", fontSize:13, fontWeight:700, color:"var(--aa-text2)", background:"var(--aa-card2)", fontFamily:"inherit" }}>Cancel</button>
                  </div>
                </>
              ) : (
                <>
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:3 }}>
                    <div>
                      <div style={{ fontSize:16, fontWeight:800 }}>{p.name}</div>
                      <div style={{ fontSize:12, color:"var(--aa-text2)", marginTop:2 }}>{p.cur}{p.ticker?` · ${p.ticker}${p.market?" ("+p.market+")":""}`:""} · {p.pos} units @ avg {p.avg}</div>
                    </div>
                    <button onClick={() => startEdit(p)} style={{ background:"var(--aa-input)", border:"1px solid var(--aa-border2)", borderRadius:8, padding:"5px 10px", color:"var(--aa-text)", fontSize:12, cursor:"pointer", fontFamily:"inherit", flexShrink:0 }}>✏️ Edit</button>
                  </div>
                  <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8, margin:"14px 0" }}>
                    {(() => {
                        const sym=getYahooSymbol(p); const lp=sym?livePrices[sym]:null;
                        const cur=(p.cur||"CAD").toUpperCase(); const rate=cur==="INR"?(cadInr?1/cadInr:0.016):cur==="USD"?1.36:1;
                        const effMV=lp?p.pos*lp*rate:(p.mvCAD||0); const buy=p.buyCAD||0; const effPl=effMV-buy;
                        const effPct=buy>0?effPl/buy*100:(p.pct||0);
                        const priceRow=lp?["Live Price",lp.toFixed(2)+" "+cur,"var(--aa-acc-earn)"]:p.ticker&&!p.price?["Market Price",liveLoading?"Fetching…":"Not fetched — tap Refresh","var(--aa-text3)"]:["Buy Price",(p.price||0).toFixed(2)+" "+cur,"var(--aa-acc-inv)"];
                        const noData = !lp && !p.price;
                        return [priceRow,["Market Value",noData?"—":fC(effMV),"var(--aa-acc-inv)"],["P&L",noData?"—":fC(effPl),(effPl||0)>=0?"var(--aa-acc-earn)":"var(--aa-acc-exp)"],["Return",noData?"—":(effPct>=0?"+":"")+effPct.toFixed(2)+"%",effPct>=0?"var(--aa-acc-earn)":"var(--aa-acc-exp)"]].map(([l,v,c]) => (
                      <div key={l} style={{ background:"var(--aa-bg2)", borderRadius:8, padding:"10px 12px" }}>
                        <div style={{ fontSize:9, fontWeight:700, textTransform:"uppercase", color:"var(--aa-text3)", marginBottom:2 }}>{l}</div>
                        <div style={{ fontSize:14, fontWeight:800, fontFamily:"monospace", color:c }}>{v}</div>
                      </div>
                    )); })()}
                  </div>
                  <button onClick={closeDetail} style={{ width:"100%", padding:13, borderRadius:12, border:"1px solid var(--aa-border2)", cursor:"pointer", fontSize:14, fontWeight:700, color:"var(--aa-text2)", background:"var(--aa-card2)", fontFamily:"inherit" }}>Close</button>
                  <button onClick={() => { const np=[...port]; np.splice(detail,1); onSetPort(np); closeDetail(); }}
                    style={{ width:"100%", padding:12, borderRadius:12, border:"1px solid rgba(224,80,104,.22)", cursor:"pointer", fontSize:13, fontWeight:700, color:"var(--aa-acc-exp)", background:"rgba(224,80,104,.08)", fontFamily:"inherit", marginTop:8 }}>
                    Remove Holding
                  </button>
                </>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
}

// ─── SETTINGS TAB ────────────────────────────────────────────────────────────
function SettingRow({ label, sub, right }) {
  return (
    <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"11px 0", borderBottom:"1px solid rgba(255,255,255,.05)" }}>
      <div><div style={{ fontSize:13, fontWeight:600 }}>{label}</div>{sub && <div style={{ fontSize:11, color:"var(--aa-text3)", marginTop:1 }}>{sub}</div>}</div>
      {right}
    </div>
  );
}

function Dot({ color }) {
  return <div style={{ width:8, height:8, borderRadius:"50%", background:color, flexShrink:0 }} />;
}

// Month + year picker for the custom CSV export range. Offers a 5-year window around the
// data's current year so users can scope historical exports.
function PeriodSelect({ label, val, onChange, MONTHS, baseYear }) {
  const years = [];
  for (let y = baseYear - 4; y <= baseYear + 1; y++) years.push(y);
  const selStyle = { padding:"8px 10px", borderRadius:9, border:"1px solid var(--aa-border2)", background:"var(--aa-bg2, transparent)", color:"var(--aa-text)", fontSize:13, fontWeight:600, fontFamily:"inherit" };
  return (
    <div style={{ display:"flex", alignItems:"center", gap:8 }}>
      <span style={{ fontSize:12, fontWeight:700, color:"var(--aa-text3)", width:38 }}>{label}</span>
      <select value={val.m} onChange={e => onChange({ ...val, m: Number(e.target.value) })} style={{ ...selStyle, flex:1 }}>
        {MONTHS.map((mn, i) => <option key={i} value={i}>{mn}</option>)}
      </select>
      <select value={val.y} onChange={e => onChange({ ...val, y: Number(e.target.value) })} style={{ ...selStyle, width:90 }}>
        {years.map(y => <option key={y} value={y}>{y}</option>)}
      </select>
    </div>
  );
}

function Toggle({ on, onClick }) {
  return (
    <button onClick={() => { hapticSelection(); onClick(); }} style={{ width:42, height:24, background: on?"var(--aa-acc-earn)":"var(--aa-border2)", borderRadius:12, position:"relative", cursor:"pointer", border:"none", transition:"background .3s", flexShrink:0 }}>
      <div style={{ position:"absolute", width:18, height:18, borderRadius:"50%", background:"#fff", top:3, left: on?21:3, transition:"left .3s", boxShadow:"0 1px 4px rgba(0,0,0,.3)" }} />
    </button>
  );
}

const COUNTRY_CURRENCIES = { Canada:"CAD", India:"INR", USA:"USD", UK:"GBP", Australia:"AUD", Singapore:"SGD", UAE:"AED", Other:null };
const CURRENCY_MARKET_DEFAULTS = {
  CAD: { market:"TSE", tickerEx:"SHOP", nameEx:"Shopify" },
  INR: { market:"NSE", tickerEx:"RELIANCE", nameEx:"Reliance Industries" },
  USD: { market:"NYSE", tickerEx:"AAPL", nameEx:"Apple" },
  GBP: { market:"LON", tickerEx:"HSBA", nameEx:"HSBC" },
  AUD: { market:"ASX", tickerEx:"CBA", nameEx:"CommBank" },
  SGD: { market:"SGX", tickerEx:"D05", nameEx:"DBS" },
  AED: { market:"DFM", tickerEx:"EMAAR", nameEx:"Emaar Properties" },
};

function FamilySharingCard({ user, googleToken, onReloadUserData, showToast, onSwitchWorkspace, onRefreshAvailable, onAskPassphrase, onReconnectGoogle }) {
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole]   = useState("editor");
  const [busy, setBusy]               = useState(false);
  const [members, setMembers]         = useState([]);
  const [familyFileId, setFamilyFileId] = useState(null);
  const [incoming, setIncoming]       = useState([]);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState("");

  async function refresh() {
    if (!googleToken) { setLoading(false); return; }
    setLoading(true);
    setError("");
    try {
      const [owned, inbound] = await Promise.all([
        listOwnedFamilyMembers(googleToken),
        listIncomingFamilyShares(googleToken),
      ]);
      setFamilyFileId(owned.fileId);
      setMembers(owned.members);
      setIncoming(inbound);
    } catch (e) {
      console.warn("Family list failed:", e);
      setError("Couldn't reach Drive. Try again.");
    }
    setLoading(false);
  }
  useEffect(() => { refresh(); }, [googleToken]); // eslint-disable-line

  async function handleInvite() {
    const em = inviteEmail.trim().toLowerCase();
    if (!em || !em.includes("@")) { setError("Enter a valid email"); return; }
    if (em === user) { setError("That's your own email"); return; }
    setBusy(true); setError("");
    try {
      const snap = gatherSnapshot(user);
      // If we already have a fileId and a saved passphrase, just push encrypted.
      let pass = familyFileId ? getSavedPassphrase(familyFileId) : null;
      // First-time setup: ask for a passphrase before creating the file.
      // The passphrase will be saved keyed by the new fileId once we know it.
      if (!pass) {
        const newPass = await onAskPassphrase?.({ ownerEmail: user, reason: "setup", fileId: null });
        if (!newPass) { setBusy(false); return; }
        pass = newPass;
      }
      const out = await inviteFamilyMember(googleToken, snap, em, inviteRole, pass);
      // Save passphrase keyed by the (now known) fileId
      if (out?.fileId) savePassphrase(out.fileId, pass);
      setInviteEmail("");
      showToast(`Invited ${em} ✓ — share the passphrase with them out-of-band`);
      await refresh();
      onRefreshAvailable?.();
    } catch (e) {
      console.error("Invite failed:", e);
      setError(e?.message?.includes("403") ? "Drive denied the request — re-sign in to grant sharing permission." : "Invite failed. Try again.");
    }
    setBusy(false);
  }

  async function handleRemove(memberId, email) {
    if (!confirm(`Stop sharing with ${email}?`)) return;
    setBusy(true);
    try {
      await removeFamilyMember(googleToken, familyFileId, memberId);
      showToast(`Removed ${email}`);
      await refresh();
    } catch (e) {
      console.error("Remove failed:", e);
      showToast("Couldn't remove member");
    }
    setBusy(false);
  }

  async function handleApplyIncoming(share) {
    setBusy(true);
    try {
      await onSwitchWorkspace?.({ kind: "family", ownerEmail: share.ownerEmail, fileId: share.fileId });
      showToast(`Switched to ${share.ownerEmail}'s family workspace ✓`);
    } catch (e) {
      console.error("Switch failed:", e);
      showToast("Couldn't open shared workspace");
    }
    setBusy(false);
  }

  const ipt = { flex:1, padding:"9px 11px", background:"var(--aa-input)", border:"1px solid var(--aa-border2)", borderRadius:10, color:"var(--aa-text)", fontFamily:"inherit", fontSize:13, outline:"none" };

  if (!googleToken) {
    return (
      <Card style={{ padding:"14px", marginBottom:8 }}>
        <div style={{ fontSize:12, color:"var(--aa-text3)", lineHeight:1.5, marginBottom:10 }}>
          Drive sync is paused. Reconnect your Google account to manage family workspaces.
        </div>
        <button onClick={onReconnectGoogle}
          style={{ width:"100%", padding:"10px 0", borderRadius:10, border:"none", cursor:"pointer", fontSize:13, fontWeight:700, color:"#000", background:"linear-gradient(135deg,#00c878,#00b06a)", fontFamily:"inherit" }}>
          Reconnect Google Drive
        </button>
      </Card>
    );
  }

  return (
    <Card style={{ padding:"14px", marginBottom:8 }}>
      <div style={{ fontSize:12, color:"var(--aa-text3)", marginBottom:10, lineHeight:1.5 }}>
        Share your finance data with your spouse or a family member via Google Drive. Editors can update, viewers can only read.
      </div>

      {/* Invite form */}
      <div style={{ display:"flex", gap:6, marginBottom:8 }}>
        <input type="email" inputMode="email" placeholder="spouse@example.com"
          value={inviteEmail} autoCapitalize="none" autoCorrect="off"
          onChange={e => { setInviteEmail(e.target.value); setError(""); }}
          style={ipt} />
        <select value={inviteRole} onChange={e => setInviteRole(e.target.value)} style={{ ..._selStyle, flex:"0 0 88px" }}>
          <option value="editor">Editor</option>
          <option value="viewer">Viewer</option>
        </select>
      </div>
      <button onClick={handleInvite} disabled={busy}
        style={{ width:"100%", padding:"10px 0", borderRadius:10, border:"none", cursor: busy ? "default" : "pointer", fontSize:13, fontWeight:700, color:"#000", background:"linear-gradient(135deg,#00c878,#00b06a)", fontFamily:"inherit", opacity: busy ? .7 : 1, marginBottom:8 }}>
        {busy ? "Working…" : "Invite via Google Drive"}
      </button>

      {error && <div style={{ color:"#e05068", fontSize:11, marginBottom:8 }}>{error}</div>}

      {/* Members of your workspace */}
      {loading ? (
        <div style={{ fontSize:11, color:"var(--aa-text3)" }}>Loading…</div>
      ) : (
        <>
          {members.length > 0 && (
            <div style={{ marginTop:8 }}>
              <div style={{ fontSize:11, fontWeight:700, color:"var(--aa-text3)", marginBottom:6, letterSpacing:".5px", textTransform:"uppercase" }}>People with access</div>
              {members.map(m => (
                <div key={m.id} style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"7px 0", borderBottom:"1px solid rgba(255,255,255,.04)" }}>
                  <div>
                    <div style={{ fontSize:13, color:"var(--aa-text)" }}>{m.email}</div>
                    <div style={{ fontSize:10, color:"var(--aa-text3)", marginTop:1, textTransform:"capitalize" }}>{m.role === "writer" ? "Editor" : "Viewer"}</div>
                  </div>
                  <button onClick={() => handleRemove(m.id, m.email)} disabled={busy}
                    style={{ background:"transparent", border:"1px solid rgba(224,80,104,.3)", borderRadius:8, padding:"4px 10px", color:"#e05068", fontSize:11, fontWeight:600, cursor: busy ? "default" : "pointer", fontFamily:"inherit" }}>
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Workspaces shared WITH you */}
          {incoming.length > 0 && (
            <div style={{ marginTop:14 }}>
              <div style={{ fontSize:11, fontWeight:700, color:"var(--aa-text3)", marginBottom:6, letterSpacing:".5px", textTransform:"uppercase" }}>Shared with you</div>
              {incoming.map(s => (
                <div key={s.fileId} style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"7px 0", borderBottom:"1px solid rgba(255,255,255,.04)" }}>
                  <div>
                    <div style={{ fontSize:13, color:"var(--aa-text)" }}>{s.ownerName || s.ownerEmail}</div>
                    <div style={{ fontSize:10, color:"var(--aa-text3)", marginTop:1 }}>{s.canEdit ? "Editor" : "Viewer"} · updated {s.modifiedTime ? new Date(s.modifiedTime).toLocaleDateString() : "—"}</div>
                  </div>
                  <button onClick={() => handleApplyIncoming(s)} disabled={busy}
                    style={{ background:"rgba(59,139,240,.12)", border:"1px solid rgba(59,139,240,.3)", borderRadius:8, padding:"4px 10px", color:"var(--aa-acc-inv)", fontSize:11, fontWeight:700, cursor: busy ? "default" : "pointer", fontFamily:"inherit" }}>
                    Apply
                  </button>
                </div>
              ))}
            </div>
          )}

          {members.length === 0 && incoming.length === 0 && !error && (
            <div style={{ fontSize:11, color:"var(--aa-text3)", marginTop:6 }}>Not sharing with anyone yet.</div>
          )}
        </>
      )}
    </Card>
  );
}

// Header title for each focused settings sheet (keyed by the Hub tile).
const SETTINGS_TITLES = { categories:"Categories", family:"Family Sharing", currency:"Currency", backup:"Backup", personal:"Personal Info", security:"Security" };
// Which SettingsTab sub-sections each focus reveals.
const SETTINGS_FOCUS_MAP = {
  personal:   ["account","personal"],
  currency:   ["currency"],
  backup:     ["data"],
  family:     ["family"],
  categories: ["categories"],
  security:   ["security"],
  theme:      ["theme"],
};

function SettingsTab({ focus, cats, onAddCat, onRenameCat, onDeleteCat, cfg, cadInr, showInr, onToggleInr, onSaveCfg, onLogout, onClear, onExport, onExportCSV, MONTHS, MONTHS_FULL, yr, mo, onImport, user, theme, onToggleTheme, onFetchFX, showToast, googleToken, onReloadUserData, onSwitchWorkspace, onRefreshAvailableFamilies, onAskPassphrase, bioEmail, onEnableBio, onDisableBio, onReconnectGoogle }) {
  // When opened from a specific tile, render only that section; otherwise show all.
  const allowed = focus ? (SETTINGS_FOCUS_MAP[focus] || []) : null;
  const show = (k) => !allowed || allowed.includes(k);
  const importInputRef = useRef(null);
  const [editCfg,        setEditCfg]        = useState(false);
  const [editPersonal,   setEditPersonal]   = useState(false);
  const [pDob,           setPDob]           = useState(cfg?.dob || "");
  const [pSpouse,        setPSpouse]        = useState(cfg?.spouseName || "");
  const [pMarried,       setPMarried]       = useState(!!(cfg?.spouseName));
  const [countryMenuOpen, setCountryMenuOpen] = useState(false); // custom country dropdown (Task 4)
  const [pressKey,        setPressKey]        = useState(null);   // active-press scale feedback
  const [familyEdit, setFamilyEdit] = useState(false);
  const [familyName, setFamilyName] = useState(cfg?.familyName || "");
  const [nameEdit, setNameEdit] = useState(false);
  const [csvRange, setCsvRange] = useState("month"); // "month" | "year" | "all" | "custom"
  const [csvFrom, setCsvFrom] = useState({ y: yr, m: 0 });   // custom-range start (inclusive)
  const [csvTo, setCsvTo]     = useState({ y: yr, m: mo });  // custom-range end (inclusive)
  const defaultName = user;
  const [displayName, setDisplayName] = useState(cfg?.displayName || defaultName);
  const base = cfg?.baseCur || "CAD";
  const conv = cfg?.convCur || "INR";
  const shownName = cfg?.displayName || defaultName;

  // Currency settings state
  const [selectedCountry, setSelectedCountry] = useState(() => {
    const cur = cfg?.baseCur || "CAD";
    return Object.keys(COUNTRY_CURRENCIES).find(c => COUNTRY_CURRENCIES[c] === cur) || "Canada";
  });
  const [otherCur, setOtherCur] = useState(cfg?.baseCur || "USD");
  const [convInput, setConvInput] = useState(cfg?.convCur || "INR");

  function applyCountry(country) {
    setSelectedCountry(country);
    const newBase = COUNTRY_CURRENCIES[country] || otherCur || "USD";
    if (COUNTRY_CURRENCIES[country]) {
      const updated = { ...cfg, baseCur: newBase };
      onSaveCfg(updated);
      setTimeout(() => onFetchFX(true), 100);
    }
  }

  function applyConvCur() {
    const c = convInput.trim().toUpperCase() || "INR";
    setConvInput(c);
    onSaveCfg({ ...cfg, convCur: c });
    setTimeout(() => onFetchFX(true), 100);
  }

  function applyOtherBase() {
    const c = otherCur.trim().toUpperCase() || "USD";
    setOtherCur(c);
    onSaveCfg({ ...cfg, baseCur: c });
    setTimeout(() => onFetchFX(true), 100);
  }

  function InlineEdit({ label, value, setValue, onSave, onCancel, placeholder, hint }) {
    return (
      <Card style={{ marginBottom:8 }}>
        <div style={{ fontSize:11, fontWeight:700, color:"var(--aa-text3)", letterSpacing:.5, marginBottom:6 }}>{label}</div>
        {nameEdit && label === "DISPLAY NAME" || familyEdit && label === "FAMILY NAME" ? (
          <div style={{ display:"flex", gap:8 }}>
            <input value={value} onChange={e => setValue(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") onSave(); }}
              placeholder={placeholder}
              style={{ flex:1, padding:"9px 12px", background:"var(--aa-input)", border:"1px solid var(--aa-border2)", borderRadius:9, color:"var(--aa-text)", fontFamily:"inherit", fontSize:13, outline:"none" }}
              autoFocus
            />
            <button onClick={onSave} style={{ padding:"9px 14px", borderRadius:9, border:"none", cursor:"pointer", fontSize:12, fontWeight:700, color:"#000", background:"var(--aa-acc-earn)", fontFamily:"inherit" }}>Save</button>
            <button onClick={onCancel} style={{ padding:"9px 12px", borderRadius:9, border:"1px solid var(--aa-border2)", cursor:"pointer", fontSize:12, color:"var(--aa-text3)", background:"transparent", fontFamily:"inherit" }}>✕</button>
          </div>
        ) : (
          <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between" }}>
            <span style={{ fontSize:14, fontWeight:600 }}>{value}</span>
            <button onClick={() => label === "DISPLAY NAME" ? setNameEdit(true) : setFamilyEdit(true)}
              style={{ padding:"6px 12px", borderRadius:8, border:"1px solid var(--aa-border2)", cursor:"pointer", fontSize:11, fontWeight:600, color:"var(--aa-text2)", background:"transparent", fontFamily:"inherit" }}>Edit</button>
          </div>
        )}
        {hint && <div style={{ fontSize:10, color:"var(--aa-text4)", marginTop:5 }}>{hint}</div>}
      </Card>
    );
  }

  return (
    <div>
      {show("categories") && (
        <CategoryManager cats={cats} onAddCat={onAddCat} onRenameCat={onRenameCat} onDeleteCat={onDeleteCat} />
      )}

      {show("account") && (<>
      <SLabel>Account</SLabel>
      <Card style={{ marginBottom:8 }}>
        <div style={{ display:"flex", alignItems:"center", gap:12 }}>
          <div style={{ width:46, height:46, borderRadius:"50%", background:"linear-gradient(135deg, var(--acc-overview), var(--acc-budget))", display:"flex", alignItems:"center", justifyContent:"center", fontSize:18, fontWeight:800, color:"#fff", flexShrink:0 }}>
            {shownName.slice(0,2).toUpperCase()}
          </div>
          <div style={{ flex:1, minWidth:0 }}>
            {nameEdit ? (
              <div style={{ display:"flex", gap:6 }}>
                <input value={displayName} onChange={e => setDisplayName(e.target.value)}
                  onKeyDown={e => { if (e.key === "Enter") { onSaveCfg({ ...cfg, displayName: displayName.trim() || defaultName }); setNameEdit(false); } }}
                  placeholder={defaultName}
                  style={{ flex:1, padding:"6px 10px", background:"var(--aa-input)", border:"1px solid var(--aa-border2)", borderRadius:8, color:"var(--aa-text)", fontFamily:"inherit", fontSize:13, fontWeight:600, outline:"none" }}
                  autoFocus
                />
                <button onClick={() => { onSaveCfg({ ...cfg, displayName: displayName.trim() || defaultName }); setNameEdit(false); }}
                  style={{ padding:"6px 12px", borderRadius:8, border:"none", cursor:"pointer", fontSize:12, fontWeight:700, color:"#000", background:"var(--aa-acc-earn)", fontFamily:"inherit" }}>Save</button>
                <button onClick={() => { setDisplayName(cfg?.displayName || defaultName); setNameEdit(false); }}
                  style={{ padding:"6px 10px", borderRadius:8, border:"1px solid var(--aa-border2)", cursor:"pointer", fontSize:12, color:"var(--aa-text3)", background:"transparent", fontFamily:"inherit" }}>✕</button>
              </div>
            ) : (
              <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                <span style={{ fontSize:14, fontWeight:700 }}>{shownName}</span>
                <button onClick={() => setNameEdit(true)}
                  style={{ background:"none", border:"none", cursor:"pointer", fontSize:13, padding:0, lineHeight:1, color:"var(--aa-text3)" }}>✏️</button>
              </div>
            )}
            <div style={{ fontSize:11, color:"var(--aa-text3)", marginTop:2 }}>{user}</div>
          </div>
        </div>
      </Card>
      </>)}

      {show("personal") && (<>
      <SLabel>Personal Info</SLabel>
      <Card style={{ marginBottom:8 }}>
        {!editPersonal ? (
          <div>
            {[
              ["Name", cfg?.displayName || user],
              ["Date of Birth", cfg?.dob || "Not set"],
              ["Username / Email", user],
              ["Status", (cfg?.spouseName) ? "Married" : "Single"],
              ...(cfg?.spouseName ? [["Spouse Name", cfg.spouseName]] : []),
            ].map(([label, val]) => (
              <div key={label} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"6px 0", borderBottom:"1px solid var(--aa-line)" }}>
                <div style={{ fontSize:12, color:"var(--aa-text3)", fontWeight:500 }}>{label}</div>
                <div style={{ fontSize:13, fontWeight:600, color:"var(--aa-text)" }}>{val}</div>
              </div>
            ))}
            <button onClick={() => { setPDob(cfg?.dob||""); setPSpouse(cfg?.spouseName||""); setPMarried(!!(cfg?.spouseName)); setEditPersonal(true); }}
              style={{ marginTop:10, width:"100%", padding:"9px 0", borderRadius:10, border:"1px solid var(--aa-border2)", background:"transparent", color:"var(--aa-text2)", fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:"inherit" }}>
              Edit
            </button>
          </div>
        ) : (
          <div>
            <div style={{ fontSize:13, fontWeight:800, color:"#F1F5F9", marginBottom:16 }}>Edit personal info</div>

            <label style={{ display:"block", fontSize:11, fontWeight:700, letterSpacing:".5px", color:"#94A3B8", textTransform:"uppercase", margin:"0 0 6px 2px" }}>Date of birth</label>
            <input type="date" value={pDob} onChange={e => setPDob(e.target.value)}
              style={{ width:"100%", minWidth:0, maxWidth:"100%", padding:"14px 16px", borderRadius:12, border:"1px solid rgba(255,255,255,0.08)", background:"#1E293B", color:"#F1F5F9", fontFamily:"inherit", fontSize:14, outline:"none", marginBottom:16, boxSizing:"border-box", appearance:"none", WebkitAppearance:"none", display:"block" }} />

            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:10, padding:"14px 16px", marginBottom:16, borderRadius:12, border:"1px solid rgba(255,255,255,0.08)", background:"#1E293B" }}>
              <div style={{ fontSize:14, fontWeight:600, color:"#F1F5F9" }}>Married / partnered</div>
              <Toggle on={pMarried} onClick={() => { setPMarried(m => !m); if(pMarried) setPSpouse(""); }} />
            </div>

            {pMarried && (
              <>
                <label style={{ display:"block", fontSize:11, fontWeight:700, letterSpacing:".5px", color:"#94A3B8", textTransform:"uppercase", margin:"0 0 6px 2px" }}>Spouse name</label>
                <input value={pSpouse} onChange={e => setPSpouse(e.target.value)} placeholder="Spouse name"
                  style={{ width:"100%", padding:"14px 16px", borderRadius:12, border:"1px solid rgba(255,255,255,0.08)", background:"#1E293B", color:"#F1F5F9", fontFamily:"inherit", fontSize:14, outline:"none", marginBottom:16, boxSizing:"border-box" }} />
              </>
            )}

            <div style={{ display:"flex", gap:10 }}>
              <button
                onClick={() => setEditPersonal(false)}
                onPointerDown={() => setPressKey("pcancel")} onPointerUp={() => setPressKey(null)} onPointerLeave={() => setPressKey(null)}
                style={{ flex:"0 0 38%", padding:"14px 0", borderRadius:12, border:"1px solid rgba(255,255,255,0.1)", background:"rgba(255,255,255,0.04)", color:"#CBD5E1", fontSize:14, fontWeight:700, cursor:"pointer", fontFamily:"inherit", transform: pressKey==="pcancel" ? "scale(0.98)" : "none", transition:"transform .1s" }}>Cancel</button>
              <button
                onClick={() => { onSaveCfg({ ...cfg, dob: pDob, spouseName: pMarried ? pSpouse.trim() : "" }); setEditPersonal(false); showToast("Saved ✓"); }}
                onPointerDown={() => setPressKey("psave")} onPointerUp={() => setPressKey(null)} onPointerLeave={() => setPressKey(null)}
                style={{ flex:1, padding:"14px 0", borderRadius:12, border:"none", background:"linear-gradient(135deg, #10B981, #059669)", boxShadow:"0 6px 18px rgba(16,185,129,.3)", color:"#fff", fontSize:14, fontWeight:800, cursor:"pointer", fontFamily:"inherit", transform: pressKey==="psave" ? "scale(0.98)" : "none", transition:"transform .1s" }}>Save</button>
            </div>
          </div>
        )}
      </Card>
      </>)}

      {show("currency") && (<>
      <SLabel>Currency</SLabel>
      {/* Base currency — country selector */}
      <Card style={{ marginBottom:8 }}>
        <label style={{ display:"block", fontSize:11, fontWeight:700, letterSpacing:".5px", color:"#94A3B8", textTransform:"uppercase", margin:"0 0 6px 2px" }}>Your country</label>
        {/* Custom slide-open select (Task 4) — replaces the native system picker. */}
        <div style={{ position:"relative", marginBottom:12 }}>
          <div onClick={() => setCountryMenuOpen(o => !o)}
            style={{ width:"100%", padding:"14px 16px", background:"#1E293B", border:"1px solid rgba(255,255,255,0.08)", borderRadius:12, color:"#F1F5F9", fontFamily:"inherit", fontSize:14, fontWeight:600, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"space-between", boxSizing:"border-box" }}>
            <span>{selectedCountry}{COUNTRY_CURRENCIES[selectedCountry] ? ` — ${COUNTRY_CURRENCIES[selectedCountry]}` : ""}</span>
            <span style={{ color:"#94A3B8", fontSize:12, transform: countryMenuOpen ? "rotate(180deg)" : "none", transition:"transform .18s" }}>▾</span>
          </div>
          {countryMenuOpen && (
            <div style={{ position:"absolute", left:0, right:0, top:"100%", marginTop:6, zIndex:6, maxHeight:280, overflowY:"auto",
              background:"#0F172A", border:"1px solid rgba(255,255,255,0.1)", borderRadius:12, boxShadow:"0 12px 32px rgba(0,0,0,.5)" }}>
              {Object.keys(COUNTRY_CURRENCIES).map(c => (
                <div key={c} onClick={() => { applyCountry(c); setCountryMenuOpen(false); }}
                  style={{ padding:"13px 16px", fontSize:14, fontWeight: c === selectedCountry ? 700 : 500,
                    color: c === selectedCountry ? "var(--aa-acc-earn)" : "#E2E8F0",
                    background: c === selectedCountry ? "rgba(0,200,120,.08)" : "transparent",
                    borderBottom:"1px solid rgba(255,255,255,.05)", cursor:"pointer" }}>
                  {c}{COUNTRY_CURRENCIES[c] ? ` — ${COUNTRY_CURRENCIES[c]}` : ""}
                </div>
              ))}
            </div>
          )}
        </div>
        {selectedCountry === "Other" && (
          <div style={{ display:"flex", gap:8, alignItems:"center", marginTop:4 }}>
            <input value={otherCur} onChange={e => setOtherCur(e.target.value.toUpperCase())} maxLength={4} placeholder="USD"
              style={{ width:70, padding:"6px 10px", background:"var(--aa-input)", border:"1px solid var(--aa-border2)", borderRadius:8, color:"var(--aa-text)", fontFamily:"monospace", fontSize:14, fontWeight:700, outline:"none", textAlign:"center", letterSpacing:1 }}
            />
            <button onClick={applyOtherBase}
              style={{ padding:"7px 12px", borderRadius:8, border:"none", cursor:"pointer", fontSize:12, fontWeight:700, color:"#000", background:"var(--aa-acc-earn)", fontFamily:"inherit" }}>
              Apply
            </button>
          </div>
        )}
      </Card>

      {/* Show conversion toggle */}
      <Card style={{ padding:"4px 16px", marginBottom:8 }}>
        <div style={{ display:"flex", alignItems:"center", gap:10, padding:"11px 0" }}>
          <div style={{ flex:1 }}>
            <div style={{ fontSize:13, fontWeight:600 }}>Show currency conversion</div>
            <div style={{ fontSize:11, color:"var(--aa-text3)", marginTop:1 }}>
              {showInr && cadInr && cadInr !== 1 ? `1 ${base} = ${cadInr.toFixed(2)} ${conv}` : "See amounts in a second currency"}
            </div>
          </div>
          {showInr && (
            <input value={convInput} onChange={e => setConvInput(e.target.value.toUpperCase())} maxLength={4} placeholder="INR"
              onBlur={applyConvCur}
              onKeyDown={e => e.key === "Enter" && applyConvCur()}
              style={{ width:54, padding:"6px 8px", background:"var(--aa-input)", border:"1px solid var(--aa-border2)", borderRadius:8, color:"var(--aa-acc-inv)", fontFamily:"monospace", fontSize:13, fontWeight:700, outline:"none", textAlign:"center", letterSpacing:1, flexShrink:0 }}
            />
          )}
          <Toggle on={showInr} onClick={onToggleInr} />
        </div>
      </Card>
      </>)}

      {show("theme") && (<>
      <SLabel>Display</SLabel>
      <Card style={{ padding:"4px 14px" }}>
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"11px 0" }}>
          <div>
            <div style={{ fontSize:13, fontWeight:600 }}>Theme</div>
            <div style={{ fontSize:11, color:"var(--aa-text3)", marginTop:1 }}>{theme === 'system' ? 'Follows device setting' : theme === 'dark' ? 'Always dark' : 'Always light'}</div>
          </div>
          <div style={{ display:"flex", gap:4 }}>
            {[['system','Auto'],['light','Light'],['dark','Dark']].map(([t,label]) => (
              <button key={t} onClick={() => onToggleTheme(t)}
                style={{ padding:"6px 11px", borderRadius:8, border:`1px solid ${theme===t ? "var(--aa-acc-inv)" : "var(--aa-border2)"}`, background: theme===t ? "rgba(59,139,240,.12)" : "transparent", color: theme===t ? "var(--aa-acc-inv)" : "var(--aa-text3)", fontSize:11, fontWeight:700, cursor:"pointer", fontFamily:"inherit", transition:"all .15s" }}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </Card>
      </>)}

      {show("data") && (<>
      <SLabel>Data</SLabel>
      <Card style={{ padding:"4px 14px", marginBottom:8 }}>
        <SettingRow label="Export backup" sub="Download a JSON snapshot of all your data" right={
          <button onClick={onExport} style={{ background:"transparent", border:"1px solid var(--aa-border2)", borderRadius:8, padding:"6px 14px", color:"var(--aa-text2)", fontSize:12, fontWeight:600, cursor:"pointer", fontFamily:"inherit" }}>Export</button>
        } />
        {onExportCSV && (
          <div style={{ padding:"10px 0", borderTop:"1px solid var(--aa-border2)" }}>
            <div style={{ fontSize:13, fontWeight:600, color:"var(--aa-text)", marginBottom:2 }}>Export to CSV</div>
            <div style={{ fontSize:11, color:"var(--aa-text3)", marginBottom:10 }}>Spreadsheet-ready ledger for the chosen period</div>
            <div style={{ display:"flex", gap:6, marginBottom:10, flexWrap:"wrap" }}>
              {[["month", MONTHS ? `${MONTHS[mo]} ${yr}` : "This month"], ["year", `${yr}`], ["all", "All time"], ["custom", "Custom"]].map(([val, lbl]) => {
                const active = csvRange === val;
                return (
                  <button key={val} onClick={() => setCsvRange(val)} style={{
                    flex:"1 1 40%", padding:"8px 0", borderRadius:9,
                    border:`1px solid ${active ? "var(--acc-tools)" : "var(--aa-border2)"}`,
                    background: active ? "color-mix(in srgb, var(--acc-tools) 16%, transparent)" : "transparent",
                    color: active ? "var(--aa-text)" : "var(--aa-text3)",
                    fontSize:12, fontWeight:700, cursor:"pointer", fontFamily:"inherit",
                  }}>{lbl}</button>
                );
              })}
            </div>

            {csvRange === "custom" && MONTHS && (
              <div style={{ display:"flex", flexDirection:"column", gap:8, marginBottom:10 }}>
                <PeriodSelect label="From" val={csvFrom} onChange={setCsvFrom} MONTHS={MONTHS} baseYear={yr} />
                <PeriodSelect label="To"   val={csvTo}   onChange={setCsvTo}   MONTHS={MONTHS} baseYear={yr} />
              </div>
            )}

            <button onClick={() => {
              if (csvRange === "custom") {
                const fromAbs = csvFrom.y * 12 + csvFrom.m, toAbs = csvTo.y * 12 + csvTo.m;
                const lo = Math.min(fromAbs, toAbs), hi = Math.max(fromAbs, toAbs);
                onExportCSV({ fromY: Math.floor(lo / 12), fromM: lo % 12, toY: Math.floor(hi / 12), toM: hi % 12 });
              } else onExportCSV(csvRange);
            }} style={{
              width:"100%", padding:"10px 0", borderRadius:10, border:"none",
              background:"var(--acc-tools)", color:"#fff", fontSize:13, fontWeight:800,
              cursor:"pointer", fontFamily:"inherit",
            }}>⬇ Export CSV</button>
          </div>
        )}
        <SettingRow label="Restore from backup" sub="Replace local data with a previously-exported file" right={
          <>
            <input ref={importInputRef} type="file" accept="application/json,.json"
              onChange={e => { const f = e.target.files?.[0]; if (f) onImport(f); e.target.value=""; }}
              style={{ display:"none" }} />
            <button onClick={() => importInputRef.current?.click()}
              style={{ background:"transparent", border:"1px solid var(--aa-border2)", borderRadius:8, padding:"6px 14px", color:"var(--aa-text2)", fontSize:12, fontWeight:600, cursor:"pointer", fontFamily:"inherit" }}>
              Restore
            </button>
          </>
        } />
        <SettingRow label="Clear all local data" sub="Cannot be undone" right={
          <button onClick={onClear} style={{ background:"rgba(224,80,104,.08)", border:"1px solid rgba(224,80,104,.22)", borderRadius:8, padding:"6px 12px", color:"var(--aa-acc-exp)", fontSize:12, fontWeight:600, cursor:"pointer", fontFamily:"inherit" }}>Clear</button>
        } />
      </Card>
      </>)}

      {show("security") && (<>
      <SLabel>Security</SLabel>
      <Card style={{ padding:"4px 14px", marginBottom:8 }}>
        <SettingRow
          label="Face ID / Touch ID quick unlock"
          sub={bioEmail === user ? "Enabled — skips Google sign-in next launch" : "Unlock with Face ID instead of signing in to Google each time"}
          right={
            <Toggle on={bioEmail === user} onClick={() => bioEmail === user ? onDisableBio?.() : onEnableBio?.()} />
          }
        />
      </Card>
      </>)}

      {show("family") && (<>
      <SLabel>Family Sharing</SLabel>
      <FamilySharingCard user={user} googleToken={googleToken} onReloadUserData={onReloadUserData} showToast={showToast} onSwitchWorkspace={onSwitchWorkspace} onRefreshAvailable={onRefreshAvailableFamilies} onAskPassphrase={onAskPassphrase} onReconnectGoogle={onReconnectGoogle} />
      </>)}

      {show("account") && (<>
      <SLabel>Account</SLabel>
      <Card style={{ padding:"4px 14px", marginBottom:8 }}>
        <SettingRow label="Sign Out" sub={`Signed in as ${user}`} right={
          <button onClick={onLogout} style={{ background:"rgba(224,80,104,.08)", border:"1px solid rgba(224,80,104,.22)", borderRadius:8, padding:"6px 14px", color:"#e05068", fontSize:12, fontWeight:600, cursor:"pointer", fontFamily:"inherit" }}>Sign out</button>
        } />
      </Card>
      </>)}

      {!allowed && (
        <div style={{ textAlign:"center", padding:"20px 0 8px", color:"var(--aa-text4)", fontSize:11 }}>
          ZyncFin · v{APP_VERSION}
        </div>
      )}
    </div>
  );
}

// ─── CATEGORY MANAGER (Categories tile in Hub) ───────────────────────────────
function CategoryManager({ cats, onAddCat, onRenameCat, onDeleteCat }) {
  const [editKey, setEditKey] = useState(null);
  const [draft, setDraft] = useState("");
  const SECTIONS = [["earn","Income"],["exp","Expenses"],["inv","Investments"]];

  function startEdit(c) { setEditKey(c.k); setDraft(c.n); }
  function commit(sec) {
    if (draft.trim()) onRenameCat(sec, editKey, draft.trim());
    setEditKey(null); setDraft("");
  }

  return (
    <div>
      {SECTIONS.map(([sec, label]) => {
        const list = cats?.[sec] || [];
        return (
          <div key={sec} style={{ marginBottom:14 }}>
            <SLabel>{label}</SLabel>
            <Card style={{ padding:"4px 14px" }}>
              {list.map(c => (
                <div key={c.k} style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 0", borderBottom:"1px solid var(--aa-line)" }}>
                  {editKey === c.k ? (
                    <>
                      <input value={draft} onChange={e => setDraft(e.target.value)} autoFocus
                        onKeyDown={e => { if (e.key === "Enter") commit(sec); }}
                        style={{ flex:1, padding:"7px 10px", background:"var(--aa-input)", border:"1px solid var(--aa-border2)", borderRadius:8, color:"var(--aa-text)", fontFamily:"inherit", fontSize:13, outline:"none" }} />
                      <button onClick={() => commit(sec)} style={{ padding:"7px 12px", borderRadius:8, border:"none", cursor:"pointer", fontSize:12, fontWeight:700, color:"#fff", background:"var(--aa-acc-earn)", fontFamily:"inherit" }}>Save</button>
                      <button onClick={() => { setEditKey(null); setDraft(""); }} style={{ padding:"7px 10px", borderRadius:8, border:"1px solid var(--aa-border2)", cursor:"pointer", fontSize:12, color:"var(--aa-text3)", background:"transparent", fontFamily:"inherit" }}>✕</button>
                    </>
                  ) : (
                    <>
                      <span style={{ flex:1, fontSize:14, fontWeight:600, color:"var(--aa-text)" }}>{c.n}</span>
                      <button onClick={() => startEdit(c)} style={{ background:"none", border:"none", cursor:"pointer", fontSize:14, padding:"2px 4px", lineHeight:1, color:"var(--aa-text3)" }} aria-label="Rename">✏️</button>
                      <button onClick={() => { if (confirm(`Remove "${c.n}"? Its saved amounts stay but the row is hidden.`)) onDeleteCat(sec, c.k); }} style={{ background:"none", border:"none", cursor:"pointer", fontSize:15, padding:"2px 4px", lineHeight:1, color:"var(--aa-acc-exp)" }} aria-label="Delete">🗑️</button>
                    </>
                  )}
                </div>
              ))}
              <button onClick={() => onAddCat(sec)} style={{ width:"100%", padding:"11px 0", marginTop:4, borderRadius:10, border:"1px dashed var(--aa-border2)", background:"transparent", color:"var(--aa-text2)", fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:"inherit" }}>
                ＋ Add to {label}
              </button>
            </Card>
          </div>
        );
      })}
    </div>
  );
}

// ─── ADD CATEGORY MODAL ───────────────────────────────────────────────────────
const _selStyle = { flex:1, padding:"9px 10px", background:"var(--aa-input)", border:"1px solid var(--aa-border2)", borderRadius:11, color:"var(--aa-text)", fontFamily:"inherit", fontSize:13, outline:"none", appearance:"none", WebkitAppearance:"none" };

// Icon choices for the picker — the app's canonical named-icon set (rendered via catEmoji).
const ICON_CHOICES = Object.entries(CAT_EMOJI); // [ [code, emoji], ... ]

function AddCatModal({ sec, onAdd, onClose, cats, cfg }) {
  const [form, setForm]       = useState({ icon:"coin", name:"", lim:"" });
  const [customIcon, setCustomIcon] = useState(""); // raw text for the custom-emoji field
  const [hasLim, setHasLim]   = useState(false);
  const [hasPeriod, setHasPeriod] = useState(false);
  const [picked, setPicked]   = useState({});
  const nameRef = useRef(null);

  // Focus the name field as soon as the sheet mounts so the keyboard appears promptly.
  useEffect(() => {
    const t = requestAnimationFrame(() => nameRef.current?.focus());
    return () => cancelAnimationFrame(t);
  }, []);

  // Categories from the country template that the user hasn't already added
  const templateCats = useMemo(() => {
    const country  = cfg?.country || "Canada";
    const married  = !!cfg?.spouseName;
    const name     = cfg?.displayName || "Me";
    const sp       = cfg?.spouseName || "";
    const tpl      = buildTemplate(name, married, sp, country);
    const existing = new Set((cats?.[sec] || []).map(c => c.k));
    return (tpl[sec] || []).filter(c => !existing.has(c.k));
  }, [cats, cfg, sec]);

  function addPicked() {
    templateCats.forEach(c => {
      if (picked[c.k]) onAdd(sec, c);
    });
    onClose();
  }

  const curYr = NOW.getFullYear();
  const [startMo, setStartMo] = useState(NOW.getMonth());
  const [startYr, setStartYr] = useState(curYr);

  // End = exactly 12 months after start → same month last day - 1 month
  const endMo  = (startMo + 11) % 12;
  const endYr  = startMo === 0 ? startYr : startYr + 1;

  const labels = { earn:"Earnings", exp:"Expenses", inv:"Investments" };
  const yearOpts = [curYr - 1, curYr, curYr + 1, curYr + 2];

  function handleAdd() {
    if (!form.name.trim()) return;
    const lim    = sec === "inv" && hasLim ? (parseFloat(form.lim) || null) : null;
    const period = sec === "inv" && hasPeriod ? { startMo, startYr, endMo, endYr } : null;
    // A typed custom emoji wins over the grid selection; otherwise use the named icon code.
    const icon = customIcon.trim() || form.icon || "coin";
    onAdd(sec, { k:"c_"+Date.now(), n:form.name.trim(), i:icon, lim, period });
  }

  function Checkbox({ checked, onToggle, label }) {
    return (
      <button onClick={onToggle} style={{ display:"flex", alignItems:"center", gap:8, background:"none", border:"none", cursor:"pointer", padding:"4px 0", fontFamily:"inherit" }}>
        <div style={{ width:18, height:18, borderRadius:5, border:`2px solid ${checked ? "var(--aa-acc-inv)" : "var(--aa-border2)"}`, background: checked ? "var(--aa-acc-inv)" : "transparent", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0, transition:"all .15s" }}>
          {checked && <span style={{ color:"#000", fontSize:11, fontWeight:800, lineHeight:1 }}>✓</span>}
        </div>
        <span style={{ fontSize:13, fontWeight:600, color: checked ? "#fff" : "rgba(255,255,255,.7)" }}>{label}</span>
      </button>
    );
  }

  const accent = ACC[sec];
  const anyPicked = Object.values(picked).some(Boolean);

  return (
    <div onClick={onClose} className="zf-backdrop" style={{ position:"fixed", inset:0, background:"rgba(0,0,0,.6)", zIndex:400, display:"flex", alignItems:"flex-end" }}>
      <div
        onClick={e=>e.stopPropagation()}
        className="zf-sheet"
        style={{
          width:"100%", background:"rgba(13,15,28,.97)",
          backdropFilter:"blur(24px)", WebkitBackdropFilter:"blur(24px)",
          borderRadius:"24px 24px 0 0", border:"1px solid rgba(255,255,255,.08)", borderBottom:"none",
          padding:"12px 18px calc(24px + env(safe-area-inset-bottom,0px))",
          boxShadow:"0 -8px 40px rgba(0,0,0,.55)", maxHeight:"92vh", overflowY:"auto",
        }}
      >
        <div style={{ display:"flex", justifyContent:"center", padding:"0 0 8px" }}>
          <div style={{ width:36, height:4, borderRadius:2, background:"rgba(255,255,255,.2)" }} />
        </div>

        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:14 }}>
          <div>
            <div style={{ fontSize:11, fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", color: accent, marginBottom:2 }}>New · {labels[sec]}</div>
            <div style={{ fontSize:18, fontWeight:800, color:"#fff" }}>Add category</div>
          </div>
          <button onClick={onClose} style={{ background:"rgba(255,255,255,.08)", border:"none", borderRadius:20, width:34, height:34, cursor:"pointer", color:"rgba(255,255,255,.6)", fontSize:16, display:"flex", alignItems:"center", justifyContent:"center" }}>✕</button>
        </div>

        {templateCats.length > 0 && (
          <div style={{ border:"1px solid rgba(255,255,255,.08)", borderRadius:14, padding:"12px 14px 8px", marginBottom:14, background:"rgba(255,255,255,.03)" }}>
            <div style={{ fontSize:10, fontWeight:700, color:"rgba(255,255,255,.45)", marginBottom:8, letterSpacing:".5px", textTransform:"uppercase" }}>
              From {cfg?.country || "Canada"} template
            </div>
            <div style={{ maxHeight:160, overflowY:"auto" }}>
              {templateCats.map(c => (
                <Checkbox key={c.k} checked={!!picked[c.k]} onToggle={() => setPicked(p => ({ ...p, [c.k]: !p[c.k] }))} label={c.n} />
              ))}
            </div>
            <button onClick={addPicked} disabled={!anyPicked}
              style={{ width:"100%", padding:"10px 0", borderRadius:11, border:"none", cursor: anyPicked ? "pointer" : "default", fontSize:13, fontWeight:800, color:"#fff", background: accent, fontFamily:"inherit", marginTop:8, opacity: anyPicked ? 1 : .45 }}>
              Add selected from template
            </button>
          </div>
        )}

        <div style={{ fontSize:10, fontWeight:700, color:"rgba(255,255,255,.45)", marginBottom:8, letterSpacing:".5px", textTransform:"uppercase" }}>Or create custom</div>

        {/* Name */}
        <input
          ref={nameRef}
          placeholder="Category name"
          value={form.name}
          onChange={e=>setForm(f=>({...f, name:e.target.value}))}
          onKeyDown={e => { if (e.key === "Enter" && form.name.trim()) handleAdd(); }}
          style={{ width:"100%", padding:"11px 13px", background:"rgba(255,255,255,.06)", border:"1px solid rgba(255,255,255,.12)", borderRadius:12, color:"#fff", fontFamily:"inherit", fontSize:14, fontWeight:600, outline:"none", marginBottom:12, boxSizing:"border-box" }}
        />

        {/* Icon picker — pick from the app's existing icon set */}
        <div style={{ fontSize:10, fontWeight:700, color:"rgba(255,255,255,.45)", marginBottom:8, letterSpacing:".5px", textTransform:"uppercase" }}>Icon</div>
        <div style={{ display:"grid", gridTemplateColumns:"repeat(7, 1fr)", gap:8, marginBottom:10 }}>
          {ICON_CHOICES.map(([code, emoji]) => {
            const on = !customIcon.trim() && form.icon === code;
            return (
              <button
                key={code}
                onClick={() => { setCustomIcon(""); setForm(f => ({ ...f, icon: code })); }}
                aria-label={code}
                style={{
                  aspectRatio:"1", borderRadius:12, cursor:"pointer", fontSize:20, fontFamily:"inherit",
                  border: on ? `2px solid ${accent}` : "1px solid rgba(255,255,255,.12)",
                  background: on ? `color-mix(in srgb, ${accent} 24%, rgba(255,255,255,.04))` : "rgba(255,255,255,.04)",
                  display:"flex", alignItems:"center", justifyContent:"center",
                  transform: on ? "scale(1.06)" : "scale(1)", transition:"all .12s",
                }}
              >{emoji}</button>
            );
          })}
        </div>

        {/* Custom emoji escape hatch — `customIcon` holds the raw typed value so editing is
            never blocked; when non-empty it overrides the grid selection on save. */}
        <input
          placeholder="…or type a custom emoji"
          value={customIcon}
          onChange={e => setCustomIcon(e.target.value)}
          style={{ width:"100%", padding:"9px 13px", background:"rgba(255,255,255,.04)", border:`1px solid ${customIcon ? ACC[sec] : "rgba(255,255,255,.10)"}`, borderRadius:12, color:"#fff", fontFamily:"inherit", fontSize:18, textAlign:"center", outline:"none", marginBottom:12, boxSizing:"border-box" }}
        />

        {/* Invest-only options */}
        {sec === "inv" && (
          <>
            {/* Yearly limit */}
            <div style={{ marginBottom:9 }}>
              <Checkbox checked={hasLim} onToggle={() => { setHasLim(v => !v); setForm(f => ({ ...f, lim:"" })); }} label="Set yearly contribution limit" />
              {hasLim && (
                <div style={{ marginTop:8 }}>
                  <div style={{ display:"flex", alignItems:"center", background:"rgba(255,255,255,.06)", border:"1px solid rgba(255,255,255,.12)", borderRadius:11, overflow:"hidden" }}>
                    <span style={{ padding:"10px 10px 10px 14px", fontSize:14, fontWeight:700, color:"rgba(255,255,255,.7)" }}>$</span>
                    <input
                      type="number" inputMode="numeric" min="0" placeholder="e.g. 7000"
                      value={form.lim} onChange={e => setForm(f => ({ ...f, lim:e.target.value }))}
                      style={{ flex:1, padding:"10px 12px 10px 0", background:"transparent", border:"none", color:"#fff", fontFamily:"monospace", fontSize:14, fontWeight:700, outline:"none" }}
                    />
                  </div>
                  <div style={{ fontSize:10, color:"rgba(255,255,255,.5)", marginTop:5, lineHeight:1.5 }}>
                    Shows a progress bar &amp; remaining balance — like TFSA, FHSA, RRSP
                  </div>
                </div>
              )}
            </div>

            {/* Contribution year period */}
            <div style={{ marginBottom:9 }}>
              <Checkbox checked={hasPeriod} onToggle={() => setHasPeriod(v => !v)} label="Set contribution year period" />
              {hasPeriod && (() => {
                const darkSel = { flex:1, padding:"9px 10px", background:"rgba(255,255,255,.06)", border:"1px solid rgba(255,255,255,.12)", borderRadius:11, color:"#fff", fontFamily:"inherit", fontSize:13, outline:"none", appearance:"none", WebkitAppearance:"none" };
                return (
                <div style={{ marginTop:8 }}>
                  <div style={{ fontSize:11, fontWeight:600, color:"rgba(255,255,255,.5)", marginBottom:6 }}>Start period</div>
                  <div style={{ display:"flex", gap:8, marginBottom:8 }}>
                    <select value={startMo} onChange={e => setStartMo(Number(e.target.value))} style={darkSel}>
                      {MONTHS.map((m, i) => <option key={i} value={i}>{m}</option>)}
                    </select>
                    <select value={startYr} onChange={e => setStartYr(Number(e.target.value))} style={darkSel}>
                      {yearOpts.map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                  </div>
                  <div style={{ display:"flex", alignItems:"center", gap:6, padding:"8px 12px", background:"rgba(255,255,255,.04)", border:"1px solid rgba(255,255,255,.10)", borderRadius:9 }}>
                    <span style={{ fontSize:11, color:"rgba(255,255,255,.5)" }}>Period:</span>
                    <span style={{ fontSize:12, fontWeight:700, fontFamily:"monospace", color: accent }}>
                      {MONTHS[startMo]} {startYr} → {MONTHS[endMo]} {endYr}
                    </span>
                  </div>
                </div>
                );
              })()}
            </div>
          </>
        )}

        <button onClick={handleAdd} disabled={!form.name.trim()}
          style={{ width:"100%", padding:14, borderRadius:16, border:"none", cursor: form.name.trim() ? "pointer" : "default", fontSize:15, fontWeight:800, color:"#fff", background:`linear-gradient(135deg, ${accent}, color-mix(in srgb, ${accent} 70%, #000))`, fontFamily:"inherit", marginTop:6, opacity: form.name.trim() ? 1 : .5, boxShadow:`0 6px 20px ${accent}44` }}>
          Add Category
        </button>
        <button onClick={onClose} style={{ width:"100%", padding:12, borderRadius:14, border:"1px solid rgba(255,255,255,.12)", cursor:"pointer", fontSize:13, fontWeight:700, color:"rgba(255,255,255,.65)", background:"rgba(255,255,255,.05)", fontFamily:"inherit", marginTop:8 }}>Cancel</button>
      </div>
    </div>
  );
}

// ─── SESSION HELPERS ─────────────────────────────────────────────────────────
// Stored in Capacitor Preferences (native Keychain/Keystore) instead of localStorage
const getSession = async () => {
  try { const { value } = await Preferences.get({ key: SESSION_KEY }); return value ? JSON.parse(value) : null; } catch { return null; }
};
const saveSession = async (patch) => {
  try {
    const { value } = await Preferences.get({ key: SESSION_KEY });
    const s = value ? JSON.parse(value) : {};
    await Preferences.set({ key: SESSION_KEY, value: JSON.stringify({ ...s, ...patch }) });
  } catch {}
};
const clearSession = async () => { try { await Preferences.remove({ key: SESSION_KEY }); } catch {} };


export function ZyncBotIcon({ size = 24, color = "#fff" }) {
  // Bot face: rounded square head, antenna, two eyes, and a big "$" as the mouth.
  // Strokes use the passed color (white by default) so it reads on the gradient orb.
  return (
    <svg width={size} height={size * 28 / 24} viewBox="0 0 24 28" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* Antenna */}
      <line x1="12" y1="2" x2="12" y2="5" stroke={color} strokeWidth="2" strokeLinecap="round" />
      <circle cx="12" cy="2" r="1.4" fill={color} />
      {/* Head */}
      <rect x="3" y="5" width="18" height="20" rx="5" ry="5" stroke={color} strokeWidth="2" fill="none" />
      {/* Eyes */}
      <circle cx="8.5"  cy="11" r="1.4" fill={color} />
      <circle cx="15.5" cy="11" r="1.4" fill={color} />
      {/* $ mouth */}
      <text x="12" y="20.5" textAnchor="middle" fontSize="9" fontWeight="900" fontFamily="-apple-system, 'SF Pro Display', 'Helvetica Neue', Arial, sans-serif" fill={color}>$</text>
    </svg>
  );
}

function BioUnlockScreen({ email, onUnlock, onFallback }) {
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const triedRef = useRef(false);

  async function tryUnlock() {
    if (busy) return;
    setErr("");
    setBusy(true);
    try { await onUnlock(); }
    catch { setErr("Face ID failed. Try again, or sign in with Google."); }
    finally { setBusy(false); }
  }

  // Auto-prompt on mount (iOS shows Face ID immediately)
  useEffect(() => {
    if (triedRef.current) return;
    triedRef.current = true;
    tryUnlock();
  }, []); // eslint-disable-line

  return (
    <div style={{ display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", minHeight:"100vh", padding:"40px 32px", background:"var(--aa-bg)" }}>
      <BrandMark size={72} style={{ marginBottom:20 }} />
      <div style={{ fontSize:24, fontWeight:800, color:"var(--aa-text)", marginBottom:6 }}>Welcome back</div>
      <div style={{ fontSize:13, color:"var(--aa-text3)", marginBottom:28, textAlign:"center" }}>{email}</div>

      <button onClick={tryUnlock} disabled={busy}
        style={{ width:"100%", maxWidth:320, padding:"14px 0", borderRadius:14, border:"none", cursor: busy ? "default" : "pointer", fontSize:15, fontWeight:700, color:"#000", background:"linear-gradient(135deg,#00c878,#00b06a)", marginBottom:12, opacity: busy ? .7 : 1 }}>
        {busy ? "Unlocking…" : "Unlock with Face ID"}
      </button>

      <button onClick={onFallback}
        style={{ width:"100%", maxWidth:320, padding:"12px 0", borderRadius:14, border:"1px solid var(--aa-border2)", cursor:"pointer", fontSize:13, fontWeight:600, color:"var(--aa-text2)", background:"transparent" }}>
        Sign in with Google instead
      </button>

      {err && <div style={{ color:"#e05068", fontSize:12, marginTop:14, textAlign:"center", maxWidth:320 }}>{err}</div>}
    </div>
  );
}

// ─── FACE ID ENROLLMENT PROMPT ────────────────────────────────────────────────
function BioEnrollModal({ onConfirm }) {
  return (
    <div style={{ position:"fixed", inset:0, background:"rgba(0,0,0,.6)", display:"flex", alignItems:"center", justifyContent:"center", padding:24, zIndex:400 }}>
      <div style={{ background:"var(--aa-bg)", border:"1px solid var(--aa-border2)", borderRadius:18, padding:24, maxWidth:340, width:"100%", fontFamily:"'Inter',system-ui,sans-serif" }}>
        <div style={{ fontSize:18, fontWeight:800, color:"var(--aa-text)", marginBottom:8 }}>Use Face ID next time?</div>
        <div style={{ fontSize:13, color:"var(--aa-text3)", lineHeight:1.55, marginBottom:20 }}>
          Skip signing in with Google every time. You can disable this later in Settings.
        </div>
        <button onClick={() => onConfirm(true)} style={{ width:"100%", padding:"13px 0", borderRadius:12, border:"none", cursor:"pointer", fontSize:14, fontWeight:700, color:"#000", background:"linear-gradient(135deg,#00c878,#00b06a)", marginBottom:10, fontFamily:"inherit" }}>
          Enable Face ID
        </button>
        <button onClick={() => onConfirm(false)} style={{ width:"100%", padding:"13px 0", borderRadius:12, border:"1px solid var(--aa-border2)", cursor:"pointer", fontSize:14, fontWeight:600, color:"var(--aa-text)", background:"transparent", fontFamily:"inherit" }}>
          Not now
        </button>
      </div>
    </div>
  );
}

// ─── FAMILY PASSPHRASE PROMPT ─────────────────────────────────────────────────
function PassphrasePromptModal({ prompt }) {
  const [pass, setPass] = useState("");
  const [confirm, setConfirm] = useState("");
  const [err, setErr] = useState("");
  if (!prompt) return null;
  const isSetup = prompt.reason === "setup";

  function submit() {
    if (!pass || pass.length < 8) { setErr("At least 8 characters"); return; }
    if (isSetup && pass !== confirm) { setErr("Passphrases don't match"); return; }
    prompt.onSubmit(pass);
  }

  return (
    <div style={{ position:"fixed", inset:0, background:"rgba(0,0,0,.7)", display:"flex", alignItems:"center", justifyContent:"center", padding:24, zIndex:500 }}>
      <div style={{ background:"var(--aa-bg)", border:"1px solid var(--aa-border2)", borderRadius:18, padding:24, maxWidth:380, width:"100%", fontFamily:"'Inter',system-ui,sans-serif" }}>
        <div style={{ fontSize:18, fontWeight:800, color:"var(--aa-text)", marginBottom:8 }}>
          {isSetup ? "Set a family passphrase" : "Unlock family workspace"}
        </div>
        <div style={{ fontSize:12, color:"var(--aa-text3)", lineHeight:1.5, marginBottom:18 }}>
          {isSetup
            ? "Pick a passphrase your family will share. The Drive file is encrypted with it — only people with the passphrase can read the data. Share it with your spouse out-of-band (text, in-person)."
            : `Enter the passphrase for ${prompt.ownerEmail}'s family workspace. Ask the owner if you don't have it.`}
        </div>
        <input type="password" placeholder="Passphrase" value={pass}
          onChange={e => { setPass(e.target.value); setErr(""); }}
          onKeyDown={e => { if (e.key === "Enter" && !isSetup) submit(); }}
          autoCapitalize="none" autoCorrect="off" autoComplete="off"
          style={{ width:"100%", padding:"13px 14px", borderRadius:12, border:"1px solid var(--aa-border2)", background:"var(--aa-input)", color:"var(--aa-text)", fontSize:15, fontFamily:"inherit", outline:"none", boxSizing:"border-box", marginBottom:10 }}
        />
        {isSetup && (
          <input type="password" placeholder="Confirm passphrase" value={confirm}
            onChange={e => { setConfirm(e.target.value); setErr(""); }}
            onKeyDown={e => { if (e.key === "Enter") submit(); }}
            autoCapitalize="none" autoCorrect="off" autoComplete="off"
            style={{ width:"100%", padding:"13px 14px", borderRadius:12, border:"1px solid var(--aa-border2)", background:"var(--aa-input)", color:"var(--aa-text)", fontSize:15, fontFamily:"inherit", outline:"none", boxSizing:"border-box", marginBottom:10 }}
          />
        )}
        {err && <div style={{ color:"#e05068", fontSize:12, marginBottom:10 }}>{err}</div>}
        <button onClick={submit}
          style={{ width:"100%", padding:"13px 0", borderRadius:12, border:"none", cursor:"pointer", fontSize:14, fontWeight:700, color:"#000", background:"linear-gradient(135deg,#00c878,#00b06a)", marginBottom:8, fontFamily:"inherit" }}>
          {isSetup ? "Set passphrase" : "Unlock"}
        </button>
        <button onClick={prompt.onCancel}
          style={{ width:"100%", padding:"11px 0", borderRadius:12, border:"1px solid var(--aa-border2)", cursor:"pointer", fontSize:13, fontWeight:600, color:"var(--aa-text2)", background:"transparent", fontFamily:"inherit" }}>
          Cancel
        </button>
      </div>
    </div>
  );
}

// ─── FAMILY MODE BANNER ───────────────────────────────────────────────────────
function FamilyBanner({ user, remote, pendingCount = 0, onBecomeEditor, onReleaseEditor, onRefresh }) {
  const editor = remote?.lock?.editor || null;
  const heartbeatAt = remote?.lock?.heartbeatAt || remote?.lock?.acquiredAt || null;
  const isMe = editor && editor.toLowerCase() === (user || "").toLowerCase();
  const stale = editor && heartbeatAt && (Date.now() - heartbeatAt) > 30 * 60 * 1000;
  const hasEditor = !!editor && !stale;
  const lastSync = remote?.lastModifiedAt ? new Date(remote.lastModifiedAt).toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' }) : "—";

  let banner, button, color;
  if (isMe) {
    color = "rgba(0,200,120,.10)";
    banner = "✍️  You're editing — auto-saves every 10s";
    button = <button onClick={onReleaseEditor} style={btnStyle("#e05068")}>Release</button>;
  } else if (hasEditor) {
    color = "rgba(251,188,4,.10)";
    banner = `👀 Viewer · ${editor} is editing — your changes are kept locally and sync when you take over`;
    button = <button onClick={onBecomeEditor} style={btnStyle("#1A73E8")}>{pendingCount > 0 ? "Apply & take over" : "Take over"}</button>;
  } else if (editor && stale) {
    color = "rgba(251,188,4,.10)";
    banner = `👀 Viewer · ${editor}'s lock is stale (no activity)`;
    button = <button onClick={onBecomeEditor} style={btnStyle("#1A73E8")}>Become editor</button>;
  } else {
    color = "rgba(59,139,240,.08)";
    banner = "👀 Viewer · No one is editing right now";
    button = <button onClick={onBecomeEditor} style={btnStyle("#1A73E8")}>Become editor</button>;
  }

  return (
    <div style={{ background: color, borderBottom:"1px solid var(--aa-border)", padding:"8px 14px", display:"flex", alignItems:"center", gap:8, fontSize:11, color:"var(--aa-text2)", flexShrink:0 }}>
      <div style={{ flex:1, lineHeight:1.4 }}>
        {banner}
        <div style={{ fontSize:9, color:"var(--aa-text3)", marginTop:1 }}>
          Last sync {lastSync} · <span onClick={onRefresh} style={{ color:"var(--aa-acc-inv)", cursor:"pointer", textDecoration:"underline" }}>refresh</span>
          {pendingCount > 0 && <span style={{ marginLeft:6, color:"#FBBC04", fontWeight:700 }}>· {pendingCount} pending</span>}
        </div>
      </div>
      {button}
    </div>
  );
}
function btnStyle(color) {
  return { background:"transparent", border:`1px solid ${color}`, borderRadius:8, padding:"5px 10px", color, fontSize:11, fontWeight:700, cursor:"pointer", fontFamily:"inherit", flexShrink:0 };
}

// ─── SYNC CONFLICT MODAL ──────────────────────────────────────────────────────
function SyncConflictModal({ conflict, onResolve }) {
  const fmt = (ts) => ts ? new Date(ts).toLocaleString() : "unknown time";
  return (
    <div style={{ position:"fixed", inset:0, background:"rgba(0,0,0,.6)", display:"flex", alignItems:"center", justifyContent:"center", padding:24, zIndex:300 }}>
      <div style={{ background:"var(--aa-bg)", border:"1px solid var(--aa-border2)", borderRadius:18, padding:24, maxWidth:380, width:"100%", fontFamily:"'Inter',system-ui,sans-serif" }}>
        <div style={{ fontSize:18, fontWeight:800, color:"var(--aa-text)", marginBottom:8 }}>Choose which data to use</div>
        <div style={{ fontSize:13, color:"var(--aa-text3)", lineHeight:1.55, marginBottom:18 }}>
          Your Google Drive backup and the data on this device don't match.
        </div>
        <div style={{ display:"grid", gap:10, marginBottom:18 }}>
          <div style={{ padding:12, border:"1px solid var(--aa-border2)", borderRadius:12 }}>
            <div style={{ fontSize:12, color:"var(--aa-text3)", fontWeight:600 }}>This device</div>
            <div style={{ fontSize:13, color:"var(--aa-text)", marginTop:2 }}>Last synced: {fmt(conflict.localTs)}</div>
          </div>
          <div style={{ padding:12, border:"1px solid var(--aa-border2)", borderRadius:12 }}>
            <div style={{ fontSize:12, color:"var(--aa-text3)", fontWeight:600 }}>Google Drive backup</div>
            <div style={{ fontSize:13, color:"var(--aa-text)", marginTop:2 }}>Last updated: {fmt(conflict.remoteTs)}</div>
          </div>
        </div>
        <button onClick={() => onResolve("remote")} style={{ width:"100%", padding:"13px 0", borderRadius:12, border:"none", cursor:"pointer", fontSize:14, fontWeight:700, color:"#000", background:"linear-gradient(135deg,#00c878,#00b06a)", marginBottom:10, fontFamily:"inherit" }}>
          Use Drive backup
        </button>
        <button onClick={() => onResolve("local")} style={{ width:"100%", padding:"13px 0", borderRadius:12, border:"1px solid var(--aa-border2)", cursor:"pointer", fontSize:14, fontWeight:600, color:"var(--aa-text)", background:"transparent", fontFamily:"inherit" }}>
          Keep this device's data
        </button>
        <div style={{ fontSize:11, color:"var(--aa-text4)", marginTop:14, textAlign:"center", lineHeight:1.6 }}>
          Whichever you pick will overwrite the other.
        </div>
      </div>
    </div>
  );
}

// ─── ROOT APP ─────────────────────────────────────────────────────────────────
export default function App() {
  const [screen, setScreen] = useState("loading");
  const [user, setUser] = useState("");
  const [tab,    setTab]    = useState("overview");
  const [yr,     setYr]     = useState(NOW.getFullYear());
  const [mo,     setMo]     = useState(NOW.getMonth());
  const [data,   setData]   = useState({});
  const [plan,   setPlan]   = useState({}); // planned amounts per yr/mo/sec/k (Budget tab — Plan lens)
  const [cats,   setCats]   = useState({ earn:[...DCATS.earn], exp:[...DCATS.exp], inv:[...DCATS.inv] });
  const [port,   setPort]   = useState([]);
  const [livePrices, setLivePrices] = useState({});
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveFetchTs, setLiveFetchTs] = useState(null);
  const isFetchingRef = useRef(false);
  const [lims,   setLims]   = useState({});
  const [cfg,    setCfg]    = useState(DEFAULT_CFG);
  const [cadInr, setCadInr] = useState(() => {
    const c = ls.get(FXK);
    const today = new Date().toISOString().slice(0, 10);
    return c?.date === today ? c.rate : null;
  });
  const [fxDate, setFxDate] = useState(() => { const c = ls.get(FXK); return c?.date || null; });
  const [showInr,setShowInr]= useState(true);
  const [toastMsg,setToast] = useState("");
  const [addCatSec, setAddCatSec] = useState(null);
  const [theme, setTheme] = useState(() => ls.get(THEME_K) || 'light');
  // Per-section accent overrides (P5). Persisted globally per-device, not per-user.
  const [accentVars, setAccentVars] = useState(() => ls.get("aaFamAccentVars") || {});
  function setAccentVar(key, color) {
    setAccentVars(prev => {
      const next = { ...prev, [key]: color };
      ls.set("aaFamAccentVars", next);
      return next;
    });
  }
  const [insight, setInsight] = useState(null);
  const [showUpdate, setShowUpdate] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  // Floating ZyncBot fab — draggable, position persisted per-device.
  const [fabPos, setFabPos] = useState(() => ls.get("aaFamFabPos") || null); // {x,y} in px from top-left, or null = default corner
  const fabDrag = useRef({ active: false, moved: false, dx: 0, dy: 0 });
  const [settingsOpen, setSettingsOpen] = useState(false); // Settings sheet, opened from Tools
  const [settingsFocus, setSettingsFocus] = useState(null); // which section the sheet shows (null = all)
  const settingsSwipeRef = useRef(null); // tracks horizontal swipe-to-go-back on the settings overlay
  // Local-first, per-user stores for the debt tracker (Vault) and impulse buffer (Flow).
  const [liabilities, setLiabilities] = useState([]);
  const [impulseItems, setImpulseItems] = useState([]);
  const saveLiabilities = (next) => { setLiabilities(next); if (user) ls.set(`aaFamLiab_${user}`, next); };

  // Handles a user entering more than the scheduled EMI on a liability row in the Flow tab.
  // Persists the extra principal payment to localStorage history and updates the loan's
  // extraPayments array so future amortizations factor it in (lower balance, shorter term).
  // `delta` is the difference vs the scheduled EMI: positive = extra prepayment (shortens the
  // loan), negative = an under-payment / correction (raises the outstanding balance).
  function handlePrepayLiability(loanId, delta, engineLoan, period) {
    // 1. Append to the per-loan persistent payment history
    recordLiabilityPayment(loanId, engineLoan, { period, extraAmount: delta });

    // 2. Update in-memory + localStorage extraPayments so the amortization engine
    //    sees the adjustment on its next run (idempotent — replaces same-period entry)
    const next = liabilities.map(l => {
      if (l.id !== loanId) return l;
      const filtered = (l.extraPayments || []).filter(ep => ep.period !== period);
      return { ...l, extraPayments: [...filtered, { period, amount: delta }] };
    });
    saveLiabilities(next);
    showToast(delta >= 0
      ? `Prepayment of ${fC(delta)} recorded ✓`
      : `Adjusted payment — ${fC(Math.abs(delta))} below EMI recorded ✓`);
  }
  const saveImpulse = (next) => { setImpulseItems(next); if (user) ls.set(`aaFamImpulse_${user}`, next); };
  useEffect(() => {
    if (!user) return;
    setLiabilities(ls.get(`aaFamLiab_${user}`) || []);
    setImpulseItems(ls.get(`aaFamImpulse_${user}`) || []);
  }, [user]);

  // Bank-app-style notification refresh: on every app entry, (re)schedule EMI reminders,
  // recurring-bill nudges, and the throttled weekly insight. iOS delivers the pre-scheduled
  // local notifications even while the app is closed. Native-only; no-ops on web. Guests skip.
  useEffect(() => {
    if (screen !== "app" || !user || user === GUEST_EMAIL) return;
    if (!Capacitor.isNativePlatform()) return;
    let cancelled = false;
    (async () => {
      try {
        const { refreshAllNotifications } = await import("./utils/notificationEngine.js");
        if (cancelled) return;
        await refreshAllNotifications({
          liabilities: ls.get(`aaFamLiab_${user}`) || [],
          data, cats, lims,
          nowYr: NOW.getFullYear(), nowMo: NOW.getMonth(),
          getMD, secSum, rrspContributed, rrspYearRange, getEffectiveLim, fC,
        });
      } catch { /* notifications are best-effort */ }
    })();
    return () => { cancelled = true; };
  }, [screen, user]); // eslint-disable-line
  const [chatMessages, setChatMessages] = useState([]);
  // Track the visible viewport so the chat modal shrinks when the iOS keyboard appears.
  // Without this, the panel stays full-height and the input gets hidden behind the keyboard.
  const [viewportH, setViewportH] = useState(typeof window !== "undefined" ? window.innerHeight : 800);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const onResize = () => setViewportH(vv.height);
    vv.addEventListener("resize", onResize);
    vv.addEventListener("scroll", onResize);
    setViewportH(vv.height);
    return () => { vv.removeEventListener("resize", onResize); vv.removeEventListener("scroll", onResize); };
  }, []);
  // Google access token for Drive sync. Kept in memory only — refreshed on every login.
  const [googleToken, setGoogleToken] = useState(null);
  // When local + Drive snapshots disagree on sign-in, we pause here for the user to choose.
  // { email, accessToken, remote, localTs, remoteTs }
  const [conflict, setConflict] = useState(null);
  // True while the sign-out final-sync gate is running — blocks re-render and shows "Saving…" toast
  const [logoutSyncing, setLogoutSyncing] = useState(false);
  // Guard so the first auto-upload doesn't fire from the snapshot we just pulled
  const skipNextUploadRef = useRef(false);
  // Email of the user who's enrolled in Face ID quick-unlock on this device (null if not enrolled)
  const [bioEmail, setBioEmail] = useState(null);
  // Show a "would you like to enable Face ID?" prompt after a successful Google login on a fresh device
  const [showBioEnroll, setShowBioEnroll] = useState(false);
  // Active workspace: { kind: "solo" } or { kind: "family", ownerEmail, fileId }.
  // When in family mode, all per-user storage reads/writes route through `_fam_<ownerEmail>` keys
  // and sync hits the shared Drive file instead of appData.
  const [workspace, setWorkspace] = useState({ kind: "solo" });
  // Latest pulled snapshot for the family workspace, used to render lock/editor state in the banner.
  const [familyRemote, setFamilyRemote] = useState(null);
  // Last "clean" remote snapshot the viewer pulled (no overlay applied). Used as the diff base
  // to compute pending viewer edits that should survive subsequent pulls.
  const [familyBase, setFamilyBase] = useState(null);
  // List of family workspaces this user can access — { ownerEmail, fileId, role }
  const [availableFamilies, setAvailableFamilies] = useState([]);
  // Top-bar workspace dropdown
  const [wsMenuOpen, setWsMenuOpen] = useState(false);
  // Passphrase prompt — { fileId, ownerEmail, reason: "unlock"|"setup", onSubmit, onCancel }
  const [passphrasePrompt, setPassphrasePrompt] = useState(null);

  function currentPassphrase() {
    return workspace.kind === "family" ? getSavedPassphrase(workspace.fileId) : null;
  }

  // How many local viewer edits are pending since the last clean pull from the editor.
  // 0 when in solo mode, when no base exists, or when the user holds the editor lock.
  const familyPendingCount = useMemo(() => {
    if (workspace.kind !== "family" || !familyBase || isLockHeldBy(familyRemote, user)) return 0;
    const current = gatherSnapshot(user, workspace);
    return countPending(diffPayload(current.payload, familyBase.payload));
  }, [workspace, familyBase, familyRemote, user, data, cats, port, lims, cfg]);

  // persist — all keyed per user + workspace so each workspace lives in its own slot
  useEffect(() => { if (user) ls.set(SK_USER(user, workspace), data); }, [data, user, workspace]);
  useEffect(() => { if (user) ls.set(CATK_USER(user, workspace), cats); }, [cats, user, workspace]);
  useEffect(() => { if (user) ls.set(PK_USER(user, workspace), port); }, [port, user, workspace]);
  useEffect(() => { if (user) ls.set(LIMK_USER(user, workspace), lims); }, [lims, user, workspace]);
  useEffect(() => { if (user) ls.set(CK_USER(user, workspace), cfg); }, [cfg, user, workspace]);
  useEffect(() => { if (user) ls.set(PLANK_USER(user, workspace), plan); }, [plan, user, workspace]);

  // Debounced auto-upload to Drive whenever user data changes.
  // Solo: always uploads to user's private appData snapshot (4s debounce).
  // Family: only uploads if user holds the editor lock; longer debounce so we batch edits (10s).
  useEffect(() => {
    if (!user || !googleToken || screen !== "app") return;
    if (skipNextUploadRef.current) { skipNextUploadRef.current = false; return; }
    const isFamily = workspace.kind === "family";
    const holdsLock = isFamily && isLockHeldBy(familyRemote, user);
    if (isFamily && !holdsLock) return; // viewers don't push
    const delay = isFamily ? 10000 : 30000; // family editor pushes faster for collaboration; solo saves Drive quota
    const t = setTimeout(async () => {
      try {
        if (isFamily) {
          const snap = gatherSnapshot(user, workspace);
          const pass = getSavedPassphrase(workspace.fileId);
          const merged = await pushFamilyFile(googleToken, workspace.fileId, snap, { email: user, passphrase: pass });
          setFamilyRemote(merged);
        } else {
          const snap = gatherSnapshot(user);
          await uploadSnapshot(googleToken, snap);
          ls.set(`aaFamLastSync_${user}`, snap.lastModifiedAt);
        }
      } catch (e) {
        console.warn("Drive upload failed:", e);
        if (e?.code === "LOCK_HELD") showToast(`Editor changed — ${e.heldBy} is now editing`);
      }
    }, delay);
    return () => clearTimeout(t);
  }, [data, cats, port, lims, cfg, plan, user, googleToken, screen, workspace, familyRemote]);

  // On-demand Drive flush — invoked by the ZyncBot "sync now" agentic command. Mirrors the
  // auto-upload effect but runs immediately and returns a status string for the bot to report.
  // Guest / not-signed-in → returns a friendly message instead of throwing.
  async function triggerSync() {
    if (user === GUEST_EMAIL || !googleToken) {
      return { ok: false, reason: "offline", message: "You're in offline/guest mode — there's no Google Drive linked. Your data is saved locally on this device." };
    }
    const isFamily = workspace.kind === "family";
    const holdsLock = isFamily && isLockHeldBy(familyRemote, user);
    if (isFamily && !holdsLock) {
      return { ok: false, reason: "viewer", message: "You're a viewer in this family workspace, so you can't push changes — only the active editor can sync." };
    }
    try {
      if (isFamily) {
        const snap = gatherSnapshot(user, workspace);
        const pass = getSavedPassphrase(workspace.fileId);
        const merged = await pushFamilyFile(googleToken, workspace.fileId, snap, { email: user, passphrase: pass });
        setFamilyRemote(merged);
      } else {
        const snap = gatherSnapshot(user);
        await uploadSnapshot(googleToken, snap);
        ls.set(`aaFamLastSync_${user}`, snap.lastModifiedAt);
      }
      return { ok: true, message: "Synced to Google Drive ✓" };
    } catch (e) {
      const msg = e?.code === "LOCK_HELD" ? `Editor changed — ${e.heldBy} is now editing.` : "Sync failed — check your connection and try again.";
      return { ok: false, reason: "error", message: msg };
    }
  }

  // iOS keyboard config: hide the "Done" accessory toolbar that takes a row above the keyboard,
  // and make the WebView resize when the keyboard opens so input stays visible.
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    Keyboard.setAccessoryBarVisible({ isVisible: false }).catch(() => {});
    Keyboard.setResizeMode({ mode: KeyboardResize.Native }).catch(() => {});
  }, []);

  // Boot routing:
  //   1) Face ID enrolled → "biolock" screen (Face ID prompt).
  //   2) Last email known but Face ID not enrolled → enter the app directly with local data,
  //      then try to silently refresh the Google token in the background so Drive sync resumes.
  //   3) No prior user → fresh "login" screen.
  useEffect(() => {
    async function boot() {
      if (Capacitor.isNativePlatform()) {
        SplashScreen.hide({ fadeOutDuration: 300 }).catch(() => {});
      }
      try {
        const { value: enrolledEmail } = await Preferences.get({ key: "aaFamBioEmail" });
        if (enrolledEmail) {
          setBioEmail(enrolledEmail);
          setUser(enrolledEmail);
          loadUserData(enrolledEmail);
          // Only re-prompt Face ID after a real idle gap — a reload/quick re-open within
          // the grace window goes straight to the app instead of challenging every refresh.
          const sess = await getSession();
          const recentlyUnlocked = sess?.lastActive && (Date.now() - sess.lastActive) < BIO_UNLOCK_GRACE_MS;
          if (recentlyUnlocked) {
            const onboarded = ls.get(`aaFamOnb_${enrolledEmail}`);
            setScreen(onboarded ? "app" : "onboard");
            if (onboarded && ls.get(UPDATE_SEEN_KEY) !== APP_VERSION) setShowUpdate(true);
            refreshGoogleAccessToken().then(token => { if (token) setGoogleToken(token); }).catch(() => {});
          } else {
            setScreen("biolock");
          }
          return;
        }
        const { value: lastEmail } = await Preferences.get({ key: LAST_EMAIL_KEY });
        if (lastEmail) {
          // Guest has no Google account and no sensitive cloud data — allow direct re-entry.
          if (lastEmail === GUEST_EMAIL) {
            setUser(lastEmail);
            loadUserData(lastEmail);
            const onboarded = ls.get(`aaFamOnb_${lastEmail}`);
            setScreen(onboarded ? "app" : "onboard");
            return;
          }
          // Real account, no Face ID enrolled: only skip the login screen inside the short
          // grace window (covers a reload / quick re-open). Past that, REQUIRE Google
          // sign-in — never open straight into the app unauthenticated. (Previously this
          // fell through to the app with no auth, which was the reported security hole.)
          const sess = await getSession();
          const recentlyActive = sess?.lastActive && (Date.now() - sess.lastActive) < BIO_UNLOCK_GRACE_MS;
          if (recentlyActive) {
            setUser(lastEmail);
            loadUserData(lastEmail);
            const onboarded = ls.get(`aaFamOnb_${lastEmail}`);
            setScreen(onboarded ? "app" : "onboard");
            refreshGoogleAccessToken().then(token => {
              if (token) setGoogleToken(token);
              else showToast("Drive sync paused — sign in again to reconnect");
            }).catch(() => {});
          } else {
            // Idle gap with no biometric → must re-authenticate via Google.
            setScreen("login");
          }
          return;
        }
      } catch {}
      // True cold boot — no biometric, no last account. First-ever launch shows the
      // onboarding carousel once; afterwards it goes straight to the login screen.
      setScreen(ls.get("aaFamWelcomeSeen") ? "login" : "welcome");
    }
    boot();
  }, []);

  // Keep the session's lastActive timestamp fresh while the app is open, so the
  // Face ID grace window tracks real usage instead of only the last login.
  useEffect(() => {
    if (screen !== "app" || !user) return;
    const beat = () => saveSession({ user, lastActive: Date.now() });
    beat();
    const id = setInterval(beat, 60 * 1000);
    const onVis = () => { if (document.visibilityState === "visible") beat(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", onVis); };
  }, [screen, user]);

  // Inactivity + foreground re-lock via sessionManager.
  // Activated only after the user is fully inside the app shell (not on login / biolock).
  // When the manager fires, we route back to "biolock" if Face ID is enrolled, otherwise
  // the full login screen — the user must re-authenticate before data is visible again.
  useEffect(() => {
    if (screen !== "app" || !user) return;
    initSessionManager({
      onLock: (reason) => {
        console.info("[session] locking — reason:", reason);
        saveSession({ user, lastActive: 0 }); // expire grace so biolock challenges on resume
        if (bioEmail) setScreen("biolock");
        else setScreen("login");
      },
    });
    return () => destroySessionManager();
  }, [screen, user, bioEmail]); // eslint-disable-line

  // Inject CSS variables for current theme + per-section accent overrides.
  useEffect(() => {
    function applyTheme(t) {
      const resolved = t === 'system'
        ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
        : t;
      let el = document.getElementById('aa-theme');
      if (!el) { el = document.createElement('style'); el.id = 'aa-theme'; document.head.appendChild(el); }
      // User-picked accent overrides become a second :root block that wins over the base tokens.
      const overrides = Object.entries(accentVars || {}).map(([k, v]) => `--acc-${k}:${v};`).join("");
      const overrideBlock = overrides ? `:root{${overrides}}` : "";
      el.textContent = THEME_CSS[resolved] + overrideBlock + "\n.aa-pwd-mask{-webkit-text-security:disc!important;text-security:disc!important;}";
      if (Capacitor.isNativePlatform()) {
        StatusBar.setStyle({ style: resolved === 'dark' ? Style.Dark : Style.Light }).catch(() => {});
        StatusBar.setBackgroundColor({ color: resolved === 'dark' ? '#000000' : '#ffffff' }).catch(() => {});
      }
    }
    applyTheme(theme);
    ls.set(THEME_K, theme);
    if (theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => applyTheme('system');
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [theme, accentVars]);

  // Keep currency globals in sync with cfg (runs before every render result is used)
  _baseCur = cfg?.baseCur || "CAD";
  _convCur = cfg?.convCur || "INR";



  // FX — fetch once per day, cache in localStorage
  useEffect(() => { fetchFX(); }, []); // eslint-disable-line

  // Daily trend insights — deliver as ZyncBot message once per calendar day
  useEffect(() => {
    if (screen !== "app") return;
    const today = new Date().toISOString().slice(0, 10);
    const seenKey = `aaFamIns_${today}`;
    if (ls.get(seenKey)) return;
    const found = evaluateInsights(data, cats, yr, mo);
    if (found) {
      const icons = { no_entries:"📝", same_income:"📊", cc_increase:"💳", no_invest:"📈", spend_spike:"⚠️", savings_drop:"📉", room_left:"🏦", cat_jump:"🚨" };
      const icon  = icons[found.type] || "💡";
      setChatMessages(prev => [
        ...(prev || []),
        { role:"ai", isInsight:true, text:`${icon} **Trend Insight**\n\n${found.msg}`, ts: Date.now() },
      ]);
      ls.set(seenKey, true);
    }
  }, [screen]); // eslint-disable-line

  async function fetchFX(force = false) {
    const base = (_baseCur || "CAD").toUpperCase();
    const conv = (_convCur || "INR").toUpperCase();
    if (base === conv) { setCadInr(1); return; }

    const cacheKey = `${FXK}_${base}_${conv}`;
    if (!force) {
      const c = ls.get(cacheKey);
      const today = new Date().toISOString().slice(0, 10);
      if (c?.date === today && c?.rate) { setCadInr(c.rate); return; }
    }
    const timeout = (ms) => new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms));
    let rate = null;
    // Source 1: frankfurter.app
    try {
      const r = await Promise.race([
        fetch(`https://api.frankfurter.app/latest?from=${base}&to=${conv}`),
        timeout(5000),
      ]);
      const j = await r.json();
      if (j.rates?.[conv]) rate = j.rates[conv];
    } catch { /* try next */ }
    // Source 2: fawazahmed0 currency API
    if (!rate) {
      try {
        const r = await Promise.race([
          fetch(`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/${base.toLowerCase()}.min.json`),
          timeout(5000),
        ]);
        const j = await r.json();
        if (j[base.toLowerCase()]?.[conv.toLowerCase()]) rate = j[base.toLowerCase()][conv.toLowerCase()];
      } catch { /* both failed */ }
    }
    if (rate) {
      const today = new Date().toISOString().slice(0, 10);
      ls.set(cacheKey, { rate, date: today });
      setCadInr(rate);
      setFxDate(today);
      if (force) showToast(`1 ${base} = ${rate.toFixed(2)} ${conv} ✓`);
    } else {
      const c = ls.get(cacheKey) || ls.get(FXK); // fallback to old cache key
      if (c?.rate) { setCadInr(c.rate); setFxDate(c.date || null); }
      if (force) showToast(`Rate unavailable — using ${c?.rate?.toFixed(2) || "—"}`);
    }
  }

  function showToast(msg) { setToast(msg); setTimeout(() => setToast(""), 2400); }

  function loadUserData(email, ws = workspace) {
    // cfg
    const savedCfg = ls.get(CK_USER(email, ws)) || ls.get(CK);
    setCfg(savedCfg ? { ...DEFAULT_CFG, ...savedCfg } : DEFAULT_CFG);
    ls.set(CK_USER(email, ws), savedCfg || DEFAULT_CFG);

    // data
    setData(ls.get(SK_USER(email, ws)) || {});
    setPlan(ls.get(PLANK_USER(email, ws)) || {});

    // cats — apply lim overrides from DCATS so limits never get stuck;
    // also backfill the `o` (owner) field for older categories that pre-date it
    const savedCats = ls.get(CATK_USER(email, ws));
    if (savedCats) {
      const limMap = Object.fromEntries([...DCATS.earn,...DCATS.exp,...DCATS.inv].map(c => [c.k, c.lim]));
      const inferOwner = (c) => {
        if (c.o !== undefined) return c.o;
        // Paired keys (sal1/sal2, cc1/cc2, tfsa1/tfsa2, rrsp1/rrsp2, ppf1/ppf2, ...)
        if (/[12]$/.test(c.k)) return c.k.endsWith("2") ? "spouse" : "self";
        return null;
      };
      const fix = arr => arr.map(c => ({ ...c, lim: limMap[c.k] !== undefined ? limMap[c.k] : c.lim, o: inferOwner(c) }));
      setCats({ earn: fix(savedCats.earn || DCATS.earn), exp: fix(savedCats.exp || DCATS.exp), inv: fix(savedCats.inv || DCATS.inv) });
    } else {
      setCats({ earn:[...DCATS.earn], exp:[...DCATS.exp], inv:[...DCATS.inv] });
    }

    // portfolio, limits, live prices
    setPort(ls.get(PK_USER(email, ws)) || []);
    setLims(ls.get(LIMK_USER(email, ws)) || {});
    const px = ls.get(LIVE_PX_KEY);
    setLivePrices(px || {});
    setLiveFetchTs(px?._ts || null);
  }

  function finishLogin(email) {
    setUser(email);
    setTab("overview");
    saveSession({ user: email, lastActive: Date.now() });
    Preferences.set({ key: LAST_EMAIL_KEY, value: email });
    loadUserData(email);
    if (email !== GUEST_EMAIL) maybeOfferBioEnroll(email);
    const onboarded = ls.get(`aaFamOnb_${email}`);
    if (!onboarded) { setScreen("onboard"); return; }
    if (ls.get(UPDATE_SEEN_KEY) !== APP_VERSION) setShowUpdate(true);
    setScreen("app");
  }

  function handleGuestLogin() {
    finishLogin(GUEST_EMAIL);
  }

  // Welcome-carousel actions (Task 3). Both mark the carousel as seen so it never shows again.
  async function handleWelcomeSignIn() {
    const acct = await signInWithGoogle({ forcePrompt: true }); // throws → carousel shows the error
    ls.set("aaFamWelcomeSeen", true);
    await handleLogin(acct);
  }
  function handleWelcomeOffline() {
    ls.set("aaFamWelcomeSeen", true);
    handleGuestLogin();
  }

  // After a successful Google sign-in, offer Face ID quick-unlock once per device per email.
  async function maybeOfferBioEnroll(email) {
    try {
      if (bioEmail === email) return; // already enrolled
      const { value: asked } = await Preferences.get({ key: `aaFamBioAsked_${email}` });
      if (asked === "true") return;
      const info = await BiometricAuth.checkBiometry();
      if (!info?.isAvailable) return;
      setShowBioEnroll(true);
    } catch { /* biometric not available — silently skip */ }
  }

  async function confirmBioEnroll(enable) {
    setShowBioEnroll(false);
    await Preferences.set({ key: `aaFamBioAsked_${user}`, value: "true" });
    if (!enable) return;
    try {
      // Prompt once now so iOS records the user's consent for Face ID use.
      await BiometricAuth.authenticate({
        reason: "Enable Face ID for ZyncFin",
        cancelTitle: "Cancel",
        allowDeviceCredential: true,
        iosFallbackTitle: "Use Passcode",
      });
      await Preferences.set({ key: "aaFamBioEmail", value: user });
      setBioEmail(user);
      showToast("Face ID quick unlock enabled ✓");
    } catch {
      showToast("Face ID setup cancelled");
    }
  }

  async function handleBioUnlock() {
    if (!bioEmail) return;
    try {
      await BiometricAuth.authenticate({
        reason: "Unlock ZyncFin",
        cancelTitle: "Cancel",
        allowDeviceCredential: true,
        iosFallbackTitle: "Use Passcode",
      });
    } catch (e) {
      console.warn("Face ID failed:", e);
      throw e;
    }
    // Try to silently refresh the Google access token for Drive sync.
    // If it fails (revoked, expired, etc.) the user can still use the app — Drive sync just won't fire.
    const token = await refreshGoogleAccessToken();
    if (token) setGoogleToken(token);
    saveSession({ user: bioEmail, lastActive: Date.now() });
    const onboarded = ls.get(`aaFamOnb_${bioEmail}`);
    setScreen(onboarded ? "app" : "onboard");
    if (onboarded && ls.get(UPDATE_SEEN_KEY) !== APP_VERSION) setShowUpdate(true);
    if (!token) showToast("Drive sync paused — sign in again from Settings to reconnect");
  }

  function handleBioFallbackToGoogle() {
    setScreen("login");
  }

  // Re-acquire a Google access token without going through the full login flow.
  // Used when the silent boot refresh failed and the user wants Drive features back.
  async function reconnectGoogle() {
    try {
      const acct = await signInWithGoogle();
      if (acct?.email && acct.email.toLowerCase() === (user || "").toLowerCase()) {
        setGoogleToken(acct.accessToken);
        refreshAvailableFamilies();
        showToast("Google reconnected ✓");
      } else if (acct?.email) {
        showToast(`Signed in as ${acct.email} — switch accounts to use this profile`);
      }
    } catch (e) {
      console.warn("Reconnect failed:", e);
      showToast("Couldn't reconnect — try again");
    }
  }

  async function disableBioUnlock() {
    await Preferences.remove({ key: "aaFamBioEmail" });
    setBioEmail(null);
    showToast("Face ID quick unlock disabled");
  }

  async function enableBioUnlock() {
    try {
      const info = await BiometricAuth.checkBiometry();
      if (!info?.isAvailable) {
        showToast("Face ID / Touch ID not set up on this device");
        return;
      }
      await BiometricAuth.authenticate({
        reason: "Enable Face ID for ZyncFin",
        cancelTitle: "Cancel",
        allowDeviceCredential: true,
        iosFallbackTitle: "Use Passcode",
      });
      await Preferences.set({ key: "aaFamBioEmail", value: user });
      setBioEmail(user);
      showToast("Face ID quick unlock enabled ✓");
    } catch {
      showToast("Face ID setup cancelled");
    }
  }

  async function handleLogin({ email, accessToken }) {
    setGoogleToken(accessToken);
    let remote = null;
    try { remote = await downloadSnapshot(accessToken); }
    catch (e) { console.warn("Drive download failed:", e); showToast("Couldn't reach Drive — using local data"); }

    const localExists = hasLocalData(email);
    if (remote && localExists) {
      const localFp = snapshotFingerprint(gatherSnapshot(email));
      const remoteFp = snapshotFingerprint(remote);
      if (localFp !== remoteFp) {
        setConflict({
          email, accessToken, remote,
          localTs: Number(ls.get(`aaFamLastSync_${email}`)) || null,
          remoteTs: remote.lastModifiedAt || null,
        });
        return;
      }
    }
    if (remote && !localExists) {
      applySnapshot(email, remote);
      skipNextUploadRef.current = true;
      ls.set(`aaFamLastSync_${email}`, remote.lastModifiedAt || Date.now());
    }
    finishLogin(email);
  }

  function resolveConflict(choice) {
    if (!conflict) return;
    const { email, remote } = conflict;
    if (choice === "remote") {
      applySnapshot(email, remote);
      skipNextUploadRef.current = true;
      ls.set(`aaFamLastSync_${email}`, remote.lastModifiedAt || Date.now());
    }
    // "local" → keep what's on disk; the auto-upload effect will push it shortly
    setConflict(null);
    finishLogin(email);
  }

  function handleOnboardComplete(name, template, country, spouseName) {
    const baseCur = COUNTRY_CURRENCIES[country] || "CAD";
    const newCfg = { ...(cfg || {}), displayName: name.trim() || cfg?.displayName, baseCur, country, spouseName: spouseName || "" };
    const newCats = { earn: template.earn, exp: template.exp, inv: template.inv };
    // Write to localStorage synchronously so a refresh during the state-flush window doesn't lose data.
    ls.set(CK_USER(user, workspace), newCfg);
    ls.set(CATK_USER(user, workspace), newCats);
    ls.set(`aaFamOnb_${user}`, true);
    setCfg(newCfg);
    setCats(newCats);
    Preferences.set({ key: LAST_EMAIL_KEY, value: user });
    setScreen("app");
  }

  // Export everything for the current user as a single JSON blob.
  // We only export user-scoped data — never password hashes or device-only state.
  async function handleExportData() {
    const payload = {
      app: "ZyncFin",
      version: APP_VERSION,
      exportedAt: new Date().toISOString(),
      user,
      cfg, data, cats, port, lims,
    };
    try {
      const how = await exportTextFile(
        `zyncfin-${user.replace(/[^a-z0-9._-]/gi,"_")}-${new Date().toISOString().slice(0,10)}.json`,
        JSON.stringify(payload, null, 2),
        "application/json",
      );
      showToast(how === "shared" ? "Backup ready to save ✓" : "Backup downloaded ✓");
    } catch (e) {
      if (e?.message !== "Share canceled") showToast("Export failed");
    }
  }

  // CSV export with period selection. `range` is "month" | "year" | "all" or an explicit
  // bounded period { fromY, fromM, toY, toM } (inclusive). Rows: Year, Month, Section,
  // Category, Amount (base currency). Uses the native share sheet on iOS.
  async function handleExportCSV(range = "all") {
    const catName = (sec, k) => (cats?.[sec] || []).find(c => c.k === k)?.n || k;
    const secLabel = { earn: "Income", exp: "Expense", inv: "Investment" };
    const rows = [["Year", "Month", "Section", "Category", "Amount"]];

    // Resolve range → an inclusive [fromIdx, toIdx] in absolute (year*12+month) space.
    const isCustom = range && typeof range === "object";
    const lo = isCustom ? range.fromY * 12 + range.fromM
             : range === "month" ? yr * 12 + mo
             : range === "year"  ? yr * 12 + 0
             : -Infinity;
    const hi = isCustom ? range.toY * 12 + range.toM
             : range === "month" ? yr * 12 + mo
             : range === "year"  ? yr * 12 + 11
             : Infinity;

    for (const y of Object.keys(data || {}).sort()) {
      for (const m of Object.keys(data[y] || {}).sort((a, b) => a - b)) {
        const abs = Number(y) * 12 + Number(m);
        if (abs < lo || abs > hi) continue;
        const md = data[y][m]; if (!md) continue;
        for (const sec of ["earn", "exp", "inv"]) {
          for (const [k, v] of Object.entries(md[sec] || {})) {
            const amt = parseFloat(v) || 0;
            if (!amt) continue;
            rows.push([y, MONTHS_FULL[Number(m)] || m, secLabel[sec], catName(sec, k), amt]);
          }
        }
      }
    }

    if (rows.length === 1) { showToast("No data for that period"); return; }

    // RFC-4180 quoting: wrap fields containing comma/quote/newline and double inner quotes.
    const esc = (s) => { const str = String(s); return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str; };
    const csv = rows.map(r => r.map(esc).join(",")).join("\r\n");
    const tag = isCustom ? `${MONTHS[range.fromM]}${range.fromY}-${MONTHS[range.toM]}${range.toY}`
              : range === "month" ? `${MONTHS[mo]}-${yr}`
              : range === "year"  ? String(yr) : "all";
    try {
      const how = await exportTextFile(`zyncfin-${tag}-${new Date().toISOString().slice(0, 10)}.csv`, csv, "text/csv");
      showToast(how === "shared" ? "CSV ready to save ✓" : "CSV downloaded ✓");
    } catch (e) {
      if (e?.message !== "Share canceled") showToast("Export failed");
    }
  }

  function handleImportData(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const j = JSON.parse(String(reader.result));
        if (j.app !== "ZyncFin" || !j.cfg || !j.data || !j.cats) throw new Error("not a ZyncFin backup");
        if (!confirm("Import will replace your current data on this device. Continue?")) return;
        if (j.cfg)  setCfg({ ...DEFAULT_CFG, ...j.cfg });
        if (j.data) setData(j.data);
        if (j.cats) setCats({ earn: j.cats.earn || [], exp: j.cats.exp || [], inv: j.cats.inv || [] });
        if (j.port) setPort(j.port);
        if (j.lims) setLims(j.lims);
        showToast("Backup restored ✓");
      } catch (e) {
        showToast("Invalid backup file");
      }
    };
    reader.onerror = () => showToast("Couldn't read file");
    reader.readAsText(file);
  }

  // ─── FAMILY WORKSPACE HELPERS ────────────────────────────────────────────────
  // Pull the latest family file. Returns the parsed snapshot or null on failure.
  // For viewers, computes the diff (pending viewer edits) between their current local state and
  // the last clean base, applies the new remote, then re-overlays the pending edits on top.
  async function pullFamily(ws) {
    if (!googleToken || ws?.kind !== "family") return null;
    try {
      const pass = getSavedPassphrase(ws.fileId);
      const snap = await downloadFamilyFile(googleToken, ws.fileId, pass);
      if (snap) {
        setFamilyRemote(snap);
        if (!isLockHeldBy(snap, user)) {
          // Viewer: preserve any local edits made since the last pull
          const current = gatherSnapshot(user, ws);
          const pending = familyBase ? diffPayload(current.payload, familyBase.payload) : null;
          const overlayed = pending
            ? { ...snap, payload: applyPending(snap.payload, pending) }
            : snap;
          skipNextUploadRef.current = true;
          applySnapshot(user, overlayed, ws);
          loadUserData(user, ws);
          setFamilyBase(snap); // base = the pristine remote, no overlay
        } else {
          // Editor: their pushes are the source of truth, so no base needed
          setFamilyBase(null);
        }
      }
      return snap;
    } catch (e) {
      if (e?.code === "NEED_PASSPHRASE" || e?.code === "BAD_PASSPHRASE") {
        console.warn("Passphrase required to decrypt family file");
        return null; // Caller (switchWorkspace) handles the prompt
      }
      console.warn("Family pull failed:", e);
      return null;
    }
  }

  async function switchWorkspace(newWs) {
    // Release lock on the workspace we're leaving (if held)
    if (workspace.kind === "family" && googleToken && isLockHeldBy(familyRemote, user)) {
      const oldPass = getSavedPassphrase(workspace.fileId);
      try { await releaseFamilyLock(googleToken, workspace.fileId, user, oldPass); } catch {}
    }
    // If entering an encrypted family workspace and we don't have the passphrase, prompt first
    if (newWs.kind === "family" && googleToken && !getSavedPassphrase(newWs.fileId)) {
      const peek = await peekFamilyFile(googleToken, newWs.fileId);
      if (peek.encrypted) {
        const pass = await askPassphrase({ fileId: newWs.fileId, ownerEmail: newWs.ownerEmail, reason: "unlock" });
        if (!pass) return; // user cancelled
      }
    }
    setFamilyRemote(null);
    setFamilyBase(null);
    setWorkspace(newWs);
    skipNextUploadRef.current = true;
    if (newWs.kind === "family") {
      const remote = await pullFamily(newWs);
      if (!remote) loadUserData(user, newWs);
    } else {
      loadUserData(user, newWs);
    }
    Preferences.set({ key: `aaFamActiveWs_${user}`, value: JSON.stringify(newWs) });
  }

  // Promise-based passphrase prompt. Resolves the passphrase string, or null if cancelled.
  // If `fileId` is provided, the passphrase is auto-saved keyed by that fileId on submit.
  function askPassphrase({ fileId, ownerEmail, reason }) {
    return new Promise(resolve => {
      setPassphrasePrompt({
        fileId, ownerEmail, reason,
        onSubmit: (pass) => { if (fileId) savePassphrase(fileId, pass); setPassphrasePrompt(null); resolve(pass); },
        onCancel: () => { setPassphrasePrompt(null); resolve(null); },
      });
    });
  }

  async function becomeEditor() {
    if (workspace.kind !== "family" || !googleToken) return;
    try {
      const pass = getSavedPassphrase(workspace.fileId);
      const latest = await downloadFamilyFile(googleToken, workspace.fileId, pass);
      if (latest?.lock?.editor && !isLockHeldBy(latest, user) && !isLockStale(latest)) {
        showToast(`${latest.lock.editor} is currently editing`);
        setFamilyRemote(latest);
        return;
      }
      // Carry any pending viewer edits forward when becoming editor
      const current = gatherSnapshot(user, workspace);
      const pending = familyBase ? diffPayload(current.payload, familyBase.payload) : null;
      const overlayed = latest && pending
        ? { ...latest, payload: applyPending(latest.payload, pending) }
        : (latest || current);
      applySnapshot(user, overlayed, workspace);
      loadUserData(user, workspace);
      const snap = gatherSnapshot(user, workspace);
      const merged = await pushFamilyFile(googleToken, workspace.fileId, snap, { email: user, acquireIfFree: true, passphrase: pass });
      setFamilyRemote(merged);
      setFamilyBase(null); // pending now baked in
      showToast(pending ? "You're now the editor · pending edits applied ✓" : "You're now the editor ✓");
    } catch (e) {
      console.warn("Acquire failed:", e);
      showToast(e?.code === "LOCK_HELD" ? `${e.heldBy} is editing` : "Couldn't acquire editor role");
    }
  }

  async function releaseEditor() {
    if (workspace.kind !== "family" || !googleToken) return;
    try {
      const pass = getSavedPassphrase(workspace.fileId);
      const cleared = await releaseFamilyLock(googleToken, workspace.fileId, user, pass);
      setFamilyRemote(cleared);
      showToast("Released editor role");
    } catch (e) {
      console.warn("Release failed:", e);
    }
  }

  // Throttled — Drive list calls are expensive and the family roster rarely changes.
  // 5-minute cache: skip the API hit if we listed within this window.
  const lastFamiliesRefreshRef = useRef(0);
  const FAMILIES_REFRESH_TTL_MS = 5 * 60 * 1000;
  async function refreshAvailableFamilies({ force = false } = {}) {
    if (!googleToken) { setAvailableFamilies([]); return; }
    if (!force && (Date.now() - lastFamiliesRefreshRef.current) < FAMILIES_REFRESH_TTL_MS) return;
    try {
      const [owned, inbound] = await Promise.all([
        listOwnedFamilyMembers(googleToken),
        listIncomingFamilyShares(googleToken),
      ]);
      const out = [];
      if (owned.fileId) out.push({ ownerEmail: user, fileId: owned.fileId, role: "writer", isOwner: true });
      inbound.forEach(s => out.push({ ownerEmail: s.ownerEmail, fileId: s.fileId, role: s.canEdit ? "writer" : "reader" }));
      setAvailableFamilies(out);
      lastFamiliesRefreshRef.current = Date.now();
    } catch (e) {
      console.warn("List families failed:", e);
    }
  }
  useEffect(() => { if (googleToken && screen === "app") refreshAvailableFamilies(); }, [googleToken, screen]); // eslint-disable-line

  // Restore previously-active workspace after login (e.g. user reopened the app while in family mode)
  useEffect(() => {
    if (!user || screen !== "app") return;
    Preferences.get({ key: `aaFamActiveWs_${user}` }).then(({ value }) => {
      if (!value) return;
      try {
        const saved = JSON.parse(value);
        if (saved?.kind === "family" && saved.fileId && saved.ownerEmail && workspace.kind === "solo") {
          switchWorkspace(saved);
        }
      } catch {}
    });
  }, [user, screen]); // eslint-disable-line

  // TASK 1 — Auto-join an incoming family share on first login.
  // A freshly-invited member (e.g. the spouse) opens the app, logs in, and has NEVER manually
  // switched workspaces — so there's no saved active workspace and they'd otherwise boot into a
  // blank solo database. Here, once the Drive family roster is listed (via the existing correct
  // sharedWithMe query in refreshAvailableFamilies → listIncomingFamilyShares), we detect a single
  // unambiguous incoming share that they do NOT own and auto-switch to it. switchWorkspace handles
  // the encrypted-file passphrase prompt and the lock-aware merge pull, so we never blow away local
  // edits or try to read ciphertext without the key. Fires at most once per session.
  const autoJoinAttemptedRef = useRef(false);
  useEffect(() => {
    if (autoJoinAttemptedRef.current) return;
    if (!user || user === GUEST_EMAIL || screen !== "app") return;
    // Already in (or moving to) a family workspace — nothing to auto-join.
    if (workspace.kind !== "solo") { autoJoinAttemptedRef.current = true; return; }
    // Wait until the roster has actually been listed before deciding.
    if (!availableFamilies.length) return;
    // If the user OWNS a family file, they're the master account — their solo data is the source
    // of truth; don't pull someone else's. Only auto-join when there's exactly ONE inbound share.
    const ownsFamily = availableFamilies.some(f => f.isOwner);
    const inbound = availableFamilies.filter(f => !f.isOwner && f.fileId && f.ownerEmail);
    if (ownsFamily || inbound.length !== 1) { autoJoinAttemptedRef.current = true; return; }
    // If a previously-active family workspace was saved, the restore effect above owns that path.
    Preferences.get({ key: `aaFamActiveWs_${user}` }).then(({ value }) => {
      if (autoJoinAttemptedRef.current) return;
      let saved = null;
      try { saved = value ? JSON.parse(value) : null; } catch {}
      autoJoinAttemptedRef.current = true;
      if (saved?.kind === "family") return; // restore effect handles it
      const share = inbound[0];
      showToast(`Joining ${share.ownerEmail}'s family workspace…`);
      switchWorkspace({ kind: "family", ownerEmail: share.ownerEmail, fileId: share.fileId });
    });
  }, [availableFamilies, screen, user, workspace.kind]); // eslint-disable-line

  // Poll family file every 5 minutes while we're in family mode and the app is foreground
  useEffect(() => {
    if (workspace.kind !== "family" || !googleToken || screen !== "app") return;
    // Pull immediately on enter (already done by switchWorkspace, but covers tab-back / reload cases)
    pullFamily(workspace);
    const interval = setInterval(() => { pullFamily(workspace); }, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [workspace, googleToken, screen]); // eslint-disable-line

  async function handleLogout() {
    // ── GATE 0: Final Drive sync before any credential wipe ──────────────────
    // For Google-authenticated users with a live token, flush the current in-memory
    // state to Drive before destroying the session. This prevents data loss when the
    // user signs out mid-session without waiting for the debounced auto-upload.
    // Guests (no token) and failed syncs are non-blocking — we continue regardless.
    if (user !== GUEST_EMAIL && googleToken) {
      setLogoutSyncing(true);
      showToast("Saving your data…");
      try {
        const snap = gatherSnapshot(user, workspace.kind === "family" ? workspace : undefined);
        if (workspace.kind === "family" && isLockHeldBy(familyRemote, user)) {
          const pass = getSavedPassphrase(workspace.fileId);
          await pushFamilyFile(googleToken, workspace.fileId, snap, { email: user, passphrase: pass });
        } else if (workspace.kind !== "family") {
          await uploadSnapshot(googleToken, snap);
        }
      } catch (e) {
        console.warn("[logout] final Drive sync failed (non-fatal):", e?.message || e);
      }
      setLogoutSyncing(false);
    }

    // ── GATE 1: Best-effort family lock release ───────────────────────────────
    if (workspace.kind === "family" && googleToken && isLockHeldBy(familyRemote, user)) {
      const pass = getSavedPassphrase(workspace.fileId);
      releaseFamilyLock(googleToken, workspace.fileId, user, pass).catch(() => {});
    }

    // ── GATE 2: Destroy session tracker ──────────────────────────────────────
    // Must fire before clearing state so no stale onLock callback fires after logout.
    destroySessionManager();

    // ── GATE 3: Wipe OAuth credentials ───────────────────────────────────────
    await signOutGoogle();

    // ── GATE 4: Clear persisted session + last-user keys ─────────────────────
    // Without this, the boot sequence finds LAST_EMAIL_KEY and re-enters the app
    // directly, bypassing the login screen entirely (was the bypass vector).
    clearSession();
    await Promise.allSettled([
      Preferences.remove({ key: LAST_EMAIL_KEY }),
      Preferences.remove({ key: "aaFamBioEmail" }),
      Preferences.remove({ key: `aaFamBioAsked_${user}` }),
    ]);

    setGoogleToken(null);
    setConflict(null);
    setWorkspace({ kind: "solo" });
    setFamilyRemote(null);
    setBioEmail(null);
    setShowBioEnroll(false);
    // Reset all in-memory state so the next user starts clean
    setUser("");
    setTab("overview");
    setData({});
    setCats({ earn:[...DCATS.earn], exp:[...DCATS.exp], inv:[...DCATS.inv] });
    setPort([]);
    setLims({});
    setCfg(DEFAULT_CFG);
    setLivePrices({});
    setLiveFetchTs(null);
    setScreen("login");
  }

  function toCAD(amount, cur, cadInr) {
    const c = (cur||"CAD").toUpperCase();
    if (c === "INR") return cadInr ? amount / cadInr : amount * 0.016;
    if (c === "USD") return amount * 1.36;
    return amount;
  }

  const portSum = useMemo(() => {
    let mv=0, buy=0;
    port.forEach(p => {
      const sym = getYahooSymbol(p);
      const liveP = sym ? (livePrices[sym] || null) : null;
      const effPrice = liveP || p.price;
      const effMV = p.pos * effPrice;
      const cur = (p.cur||"CAD").toUpperCase();
      mv += toCAD(effMV, cur, cadInr);
      buy += (p.buyCAD||0);
    });
    return { mv, profit:mv-buy, pct: buy>0?((mv-buy)/buy)*100:0 };
  }, [port, livePrices, cadInr]);

  // Fetch live stock prices for holdings that have a ticker symbol
  async function fetchLivePrices(portOverride) {
    if (isFetchingRef.current) return; // prevent double-call
    const tickered = (portOverride || port).filter(p => p.ticker);
    if (!tickered.length) return;
    isFetchingRef.current = true;
    setLiveLoading(true);
    const results = {}, failed = [];
    await Promise.allSettled(tickered.map(async p => {
      const sym = getYahooSymbol(p);
      if (!sym) return;
      const price = await fetchYahooPrice(sym);
      if (price) results[sym] = price;
      else failed.push(p.ticker);
    }));
    isFetchingRef.current = false;
    setLiveLoading(false);
    const ts = Date.now();
    if (Object.keys(results).length) {
      const updated = { ...livePrices, ...results, _ts: ts };
      setLivePrices(updated);
      setLiveFetchTs(ts);
      ls.set(LIVE_PX_KEY, updated);
      const names = Object.keys(results).join(", ");
      showToast(`Prices updated: ${names} ✓`);
    }
    if (failed.length) showToast(`No price for: ${failed.map(t=>{const p2=tickered.find(x=>x.ticker===t); return getYahooSymbol(p2)||t;}).join(", ")} — verify symbol`);
  }

  // Fetch prices when portfolio tab is opened, but only if stale
  useEffect(() => {
    if (tab !== "port" || !port.some(p => p.ticker)) return;
    const now = new Date();
    const day = now.getDay();
    const isWeekend = day === 0 || day === 6;
    if (isWeekend) {
      // On weekends: fetch only if we haven't fetched today
      const lastDate = liveFetchTs ? new Date(liveFetchTs).toDateString() : null;
      if (lastDate !== now.toDateString()) fetchLivePrices();
    } else {
      // On weekdays: fetch if data is more than 1 hour old
      if (!liveFetchTs || (now - liveFetchTs) > 60 * 60 * 1000) fetchLivePrices();
    }
  }, [tab]); // eslint-disable-line

  // Schedule live price fetches: weekdays 09:35/13:00/16:00, weekends 09:35 only
  useEffect(() => {
    const hasTickers = port.some(p => p.ticker);
    if (!hasTickers) return;
    function scheduleNext() {
      const now = new Date();
      const day = now.getDay();
      const isWeekend = day === 0 || day === 6;
      const hours = isWeekend ? LIVE_FETCH_HOURS_WEEKEND : LIVE_FETCH_HOURS_WEEKDAY;
      const nowMin = now.getHours()*60 + now.getMinutes();
      const targets = hours.map(h => Math.round(h * 60));
      let best = null;
      for (const tMin of targets) {
        const diff = (tMin - nowMin) * 60000 - now.getSeconds()*1000;
        if (diff > 0 && (best === null || diff < best)) best = diff;
      }
      if (best === null) best = (24*60 - nowMin)*60000; // wrap to tomorrow
      return setTimeout(() => { fetchLivePrices(); timer = scheduleNext(); }, best);
    }
    let timer = scheduleNext();
    return () => clearTimeout(timer);
  }, [port.length]); // re-run when holdings count changes

  function handleSetPlan(sec, k, v) {
    setPlan(prev => {
      const d = JSON.parse(JSON.stringify(prev || {}));
      if (!d[yr]) d[yr] = {};
      if (!d[yr][mo]) d[yr][mo] = { earn:{}, exp:{}, inv:{} };
      d[yr][mo][sec][k] = v;
      return d;
    });
  }

  function handleSetData(sec, k, v) {
    setData(prev => {
      const d = JSON.parse(JSON.stringify(prev));
      if (!d[yr]) d[yr] = {};
      if (!d[yr][mo]) d[yr][mo] = { earn:{}, exp:{}, inv:{} };
      d[yr][mo][sec][k] = v;
      return d;
    });
    showToast("Saved ✓");
  }

  function handleSetDataFor(targetYr, targetMo, sec, k, v) {
    setData(prev => setMD(prev, targetYr, targetMo, sec, k, v));
    showToast("Saved ✓");
  }

  function handleSetPort(newPort) {
    setPort(newPort);
    ls.set(PK, newPort);
  }

  // When a holding is tagged with a registered account on add, fold its BUY value (cost basis,
  // in base currency) into that EXACT investment category's contribution for the CURRENT month —
  // so an owner-attributed registered buy (e.g. "Sri TFSA") counts toward that month's total and
  // its contribution-room tracking. `catKey` is the precise category key chosen in the dropdown.
  // Only buys add; selling/removing a holding never reduces it (the contribution already happened
  // in the month it was made). Returns the category name hit, or null.
  function handleAddInvestmentContribution(catKey, amountCAD) {
    if (!catKey || !(amountCAD > 0)) return null;
    const match = (cats.inv || []).find(c => c.k === catKey);
    if (!match) return null;
    const existing = parseFloat(getMD(data, yr, mo)?.inv?.[catKey] || 0) || 0;
    const next = Math.round((existing + amountCAD) * 100) / 100;
    setData(prev => {
      const d = JSON.parse(JSON.stringify(prev));
      if (!d[yr]) d[yr] = {};
      if (!d[yr][mo]) d[yr][mo] = { earn:{}, exp:{}, inv:{} };
      d[yr][mo].inv[catKey] = next;
      return d;
    });
    return match.n;
  }

  // Owner-attributed registered-account options for the portfolio add sheet, derived live from
  // the investment categories (TFSA / RRSP / FHSA tracks, married-aware). Each is { key, name }
  // e.g. { key:"inv_tfsa1", name:"Sri TFSA" } — the dropdown mirrors exactly what's configured.
  const registeredAccounts = useMemo(
    () => (cats.inv || []).filter(c => /tfsa|rrsp|fhsa/i.test(c.k)).map(c => ({ key: c.k, name: c.n })),
    [cats.inv]
  );

  function handleAddCat(sec, cat) {
    setCats(prev => ({ ...prev, [sec]: [...prev[sec], cat] }));
    setAddCatSec(null);
    showToast("Category added ✓");
  }

  function handleRenameCat(sec, k, newName) {
    if (!newName?.trim()) return;
    setCats(prev => ({ ...prev, [sec]: prev[sec].map(c => c.k === k ? { ...c, n: newName.trim() } : c) }));
    showToast("Renamed ✓");
  }

  function handleEditCat(sec, k, patch) {
    setCats(prev => ({ ...prev, [sec]: prev[sec].map(c => c.k === k ? { ...c, ...patch } : c) }));
  }

  function handleDeleteCat(sec, k) {
    setCats(prev => ({ ...prev, [sec]: prev[sec].filter(c => c.k !== k) }));
    showToast("Category removed ✓");
  }

  function handleReorderCat(sec, k, dir) {
    setCats(prev => {
      const arr = [...(prev[sec] || [])];
      const idx = arr.findIndex(c => c.k === k);
      const to = idx + dir;
      if (to < 0 || to >= arr.length) return prev;
      [arr[idx], arr[to]] = [arr[to], arr[idx]];
      return { ...prev, [sec]: arr };
    });
  }

  function handleSetLim(k, startYr, val) {
    setLims(prev => ({ ...prev, [k]: { ...(prev[k] || {}), [startYr]: val } }));
    showToast("Limit updated ✓");
  }

  const years = useMemo(() => Array.from({ length:6 }, (_,i) => NOW.getFullYear()-3+i), []);

  // ── Liability augmentation (M5) ──────────────────────────────────────────────
  // Lifted to App level so OverviewTab, BudgetTab, and annual totals all see
  // the same liability-inclusive numbers. User data is never mutated — EMI keys
  // use the "liab_<id>" prefix which cannot collide with user-created keys.
  const liabCatList_     = useMemo(() => liabilityCategories(liabilities), [liabilities]);
  const liabExpMap_      = useMemo(() => liabilityExpensesForMonth(liabilities, yr, mo), [liabilities, yr, mo]);
  const liabBaselineMap_ = useMemo(() => liabilityScheduledForMonth(liabilities, yr, mo), [liabilities, yr, mo]);
  const augCats_ = useMemo(() =>
    liabCatList_.length ? { ...cats, exp: [...(cats.exp || []), ...liabCatList_] } : cats,
    [liabCatList_, cats]
  );
  const augData_ = useMemo(() => {
    if (!liabCatList_.length) return data;
    const d = { ...data };
    if (!d[yr]) d[yr] = {};
    const mo0 = { ...(d[yr][mo] || { earn:{}, exp:{}, inv:{} }) };
    mo0.exp = { ...mo0.exp, ...liabExpMap_ };
    d[yr] = { ...d[yr], [mo]: mo0 };
    return d;
  }, [data, liabCatList_, liabExpMap_, yr, mo]);

  // ZyncFin 2.0 — four-tab IA. Old tabs map: home→overview, earn/exp/inv→budget,
  // port + savings rate→save, settings→tools. Legacy "home" keys still work because
  // setTab("home") is treated as overview below.
  const navItems = [["overview","Pulse"],["budget","Flow"],["save","Vault"],["tools","Hub"]];
  const tabItems = navItems;
  const swipeTabs = ["overview","budget","save","tools"];
  const [swipeStart, setSwipeStart] = useState(null);
  const [ptrDist, setPtrDist] = useState(0);
  const ptrRef = useRef({ startY: 0, atTop: false });

  function onTouchStart(e) {
    recordActivity(); // reset inactivity timer on any user touch
    const scrollTop = e.currentTarget.scrollTop;
    setSwipeStart({ x: e.touches[0].clientX, y: e.touches[0].clientY, scrollTop });
    ptrRef.current = { startY: e.touches[0].clientY, atTop: scrollTop === 0 };
  }
  function onTouchMove(e) {
    if (!ptrRef.current.atTop) return;
    const dy = e.touches[0].clientY - ptrRef.current.startY;
    if (dy > 0) setPtrDist(Math.min(dy * 0.5, 68));
    else setPtrDist(0);
  }
  function onTouchEnd(e) {
    if (!swipeStart) return;
    const dx = e.changedTouches[0].clientX - swipeStart.x;
    const dy = e.changedTouches[0].clientY - swipeStart.y;
    const savedScrollTop = swipeStart.scrollTop;
    setSwipeStart(null);
    // Pull-to-refresh: downward swipe from the top
    if (ptrDist >= 52 && savedScrollTop === 0) {
      setPtrDist(0);
      showToast("Refreshing…");
      setTimeout(() => window.location.reload(), 350);
      return;
    }
    setPtrDist(0);
    // Horizontal tab swipe
    if (Math.abs(dx) < 60 || Math.abs(dy) > Math.abs(dx) * 0.8) return;
    const idx = swipeTabs.indexOf(tab);
    if (idx === -1) return;
    if (dx < 0 && idx < swipeTabs.length - 1) setTab(swipeTabs[idx + 1]);
    if (dx > 0 && idx > 0) setTab(swipeTabs[idx - 1]);
  }

  if (screen === "loading") return <div style={{ display:"flex", alignItems:"center", justifyContent:"center", height:"100vh", background:"#07080f" }} />;
  if (conflict) return <SyncConflictModal conflict={conflict} onResolve={resolveConflict} />;
  if (screen === "biolock") return <BioUnlockScreen email={bioEmail} onUnlock={handleBioUnlock} onFallback={handleBioFallbackToGoogle} />;
  if (screen === "welcome") return <OnboardingCarousel onSignIn={handleWelcomeSignIn} onOffline={handleWelcomeOffline} />;
  if (screen === "login")  return <LoginScreen onLogin={handleLogin} onGuestLogin={handleGuestLogin} />;
  if (screen === "onboard") return <OnboardingScreen user={user} onComplete={handleOnboardComplete} onSkip={() => { ls.set(`aaFamOnb_${user}`, true); setScreen("app"); }} />;

  return (
    <div style={S.app}>
      {/* NAVBAR — clean single-line header: [logo] ZyncFin · <Name> Finances (+ workspace switcher) */}
      <div style={{ display:"flex", alignItems:"center", gap:10, paddingLeft:16, paddingRight:16, paddingBottom:10, paddingTop:"calc(10px + env(safe-area-inset-top, 0px))", borderBottom:"1px solid var(--bg-3)", flexShrink:0, background:"var(--bg)" }}>
        {/* Premium app glyph */}
        <div onClick={() => setTab("overview")} style={{ width:30, height:30, borderRadius:9, flexShrink:0, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", background:"linear-gradient(135deg, var(--acc-overview), var(--acc-budget))", boxShadow:"0 4px 12px color-mix(in srgb, var(--acc-overview) 40%, transparent)", color:"#fff", fontWeight:900, fontSize:16, letterSpacing:"-1px" }}>Z</div>

        {/* Single-line title + workspace switcher */}
        <div onClick={() => availableFamilies.length > 0 && setWsMenuOpen(o => !o)}
          style={{ display:"flex", alignItems:"baseline", gap:7, minWidth:0, cursor: availableFamilies.length > 0 ? "pointer" : "default", userSelect:"none" }}>
          <span style={{ fontSize:17, fontWeight:800, letterSpacing:"-.3px", color:"var(--tx)", fontFamily:"'Inter',system-ui,sans-serif", flexShrink:0 }}>ZyncFin</span>
          <span style={{ fontSize:13, fontWeight:600, color:"var(--tx-mut)", whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>
            · {workspace.kind === "family"
                ? `${workspace.ownerEmail === user ? "Family" : workspace.ownerEmail} `
                : `${(cfg?.displayName || user.split("@")[0])} `}Finances
            {availableFamilies.length > 0 && <span style={{ marginLeft:4, color:"var(--tx-dim)" }}>▾</span>}
          </span>
          {bioEmail === user && (
            <span title="Face ID quick unlock enabled" style={{ fontSize:11, flexShrink:0 }} aria-label="Face ID enabled">🛡️</span>
          )}
        </div>
      </div>

      {/* WORKSPACE DROPDOWN MENU */}
      {wsMenuOpen && (
        <>
          <div onClick={() => setWsMenuOpen(false)} style={{ position:"fixed", inset:0, zIndex:90 }} />
          <div style={{ position:"absolute", top:"calc(54px + env(safe-area-inset-top, 0px))", left:"50%", transform:"translateX(-50%)", background:"var(--aa-bg)", border:"1px solid var(--aa-border2)", borderRadius:12, minWidth:240, padding:"6px", zIndex:91, boxShadow:"0 8px 24px rgba(0,0,0,.25)" }}>
            <div onClick={async () => { setWsMenuOpen(false); if (workspace.kind !== "solo") await switchWorkspace({ kind: "solo" }); }}
              style={{ padding:"10px 12px", borderRadius:8, cursor:"pointer", fontSize:13, fontWeight: workspace.kind === "solo" ? 700 : 500, color:"var(--aa-text)", background: workspace.kind === "solo" ? "rgba(0,200,120,.08)" : "transparent" }}>
              👤 My data
            </div>
            {availableFamilies.map(f => {
              const active = workspace.kind === "family" && workspace.fileId === f.fileId;
              const label = f.isOwner ? "Yours" : f.ownerEmail;
              return (
                <div key={f.fileId} onClick={async () => { setWsMenuOpen(false); if (!active) await switchWorkspace({ kind: "family", ownerEmail: f.ownerEmail, fileId: f.fileId }); }}
                  style={{ padding:"10px 12px", borderRadius:8, cursor:"pointer", fontSize:13, fontWeight: active ? 700 : 500, color:"var(--aa-text)", background: active ? "rgba(0,200,120,.08)" : "transparent" }}>
                  👨‍👩‍👧 Family · {label}
                  <div style={{ fontSize:10, color:"var(--aa-text3)", marginTop:2 }}>{f.role === "writer" ? "Can edit" : "View only"}</div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* FAMILY MODE BANNER */}
      {workspace.kind === "family" && (
        <FamilyBanner
          user={user}
          remote={familyRemote}
          pendingCount={familyPendingCount}
          onBecomeEditor={becomeEditor}
          onReleaseEditor={releaseEditor}
          onRefresh={() => pullFamily(workspace)}
        />
      )}

      {/* PULL-TO-REFRESH INDICATOR */}
      {ptrDist > 0 && (
        <div style={{ height: ptrDist, display:"flex", alignItems:"center", justifyContent:"center", overflow:"hidden", transition:"height .1s", flexShrink:0, background:"var(--aa-bg)" }}>
          <div style={{ fontSize:18, opacity: ptrDist >= 52 ? 1 : ptrDist / 52, transform:`rotate(${(ptrDist/68)*360}deg)`, transition:"opacity .1s" }}>↻</div>
          <span style={{ fontSize:10, color:"var(--aa-text3)", marginLeft:6, fontWeight:600 }}>{ptrDist >= 52 ? "Release to refresh" : "Pull to refresh"}</span>
        </div>
      )}

      {/* CONTENT */}
      <div style={S.content} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
        {/* key={tab} remounts on switch so each tab fades in (cross-fade feel) */}
        <div key={tab} className="zf-fade">
        {tab === "overview" && (
          <OverviewTab
            user={user} cfg={cfg} yr={yr} mo={mo}
            data={augData_} plan={plan} port={port} portSum={portSum} cadInr={cadInr}
            fC={fC} fS={fS} fI={fI} MONTHS={MONTHS} MONTHS_FULL={MONTHS_FULL}
            secSum={secSum} BarChartSVG={BarChartSVG}
            onOpenChat={() => setChatOpen(true)}
            onGoTab={setTab}
            liabilities={liabilities}
            impulseItems={impulseItems} onSetImpulse={saveImpulse}
            showInr={showInr} onToggleInr={() => setShowInr(v => !v)} fxDate={fxDate}
          />
        )}
        {tab === "budget" && (
            <BudgetTab2
              yr={yr} mo={mo} cats={augCats_} data={augData_} plan={plan} lims={lims}
              onSetData={handleSetData}
              onSetPlan={handleSetPlan}
              onAddCat={setAddCatSec}
              onRenameCat={handleRenameCat}
              onSetYr={setYr} onSetMo={setMo}
              fC={fC} fS={fS} fI={fI}
              showInr={showInr} cadInr={cadInr}
              MONTHS={MONTHS} MONTHS_FULL={MONTHS_FULL}
              getMD={getMD} secSum={secSum}
              CalcInput={CalcInput}
              impulseItems={impulseItems} onSetImpulse={saveImpulse}
              liabilities={liabilities}
              liabBaselineMap={liabBaselineMap_}
              onPrepayLiability={handlePrepayLiability}
              onSetLiabilities={saveLiabilities}
            />
        )}
        {tab === "save" && (
          <SaveTab
            portSum={portSum} fC={fC} fS={fS} fI={fI}
            showInr={showInr} cadInr={cadInr}
            yr={yr} mo={mo} data={data} cats={cats} lims={lims}
            getEffectiveLim={getEffectiveLim} MONTHS={MONTHS} MONTHS_FULL={MONTHS_FULL} getMD={getMD}
            onSetData={handleSetData} onSetLim={handleSetLim} onRenameCat={handleRenameCat}
            onAddCat={setAddCatSec} CalcInput={CalcInput}
            PortfolioTab={PortfolioTab}
            portfolioProps={{ port, portSum, cadInr, showInr, onSetPort: handleSetPort, livePrices, onFetchLive: fetchLivePrices, liveLoading, liveFetchTs, cfg, onAddInvestmentContribution: handleAddInvestmentContribution, registeredAccounts }}
          />
        )}
        {tab === "tools" && (
          <ToolsTab
            user={user} cfg={cfg} theme={theme} bioEmail={bioEmail}
            accentVars={accentVars}
            appVersion={APP_VERSION}
            onSetAccent={setAccentVar}
            onCycleTheme={() => {
              const order = ["system","light","dark"];
              const next = order[(order.indexOf(theme) + 1) % order.length];
              setTheme(next);
              showToast(`Theme: ${next === "system" ? "Auto" : next === "dark" ? "Dark" : "Light"}`);
            }}
            onToggleBio={() => bioEmail === user ? disableBioUnlock() : enableBioUnlock()}
            onOpenSettings={(key) => { setSettingsFocus(key || null); setSettingsOpen(true); }}
          />
        )}
        </div>
      </div>

      {/* BOTTOM NAV */}
      <div style={S.bnav}>
        {navItems.map(([t,lb]) => (
          <NavBtn key={t} active={tab===t} id={t} label={lb} onClick={() => setTab(t)} />
        ))}
      </div>

      {/* ZYNCBOT FAB — clean Dollar Symbol on a rich gold gradient */}
      {!chatOpen && (
        <div
          onPointerDown={e => {
            e.currentTarget.setPointerCapture(e.pointerId);
            const r = e.currentTarget.getBoundingClientRect();
            fabDrag.current = { active: true, moved: false, dx: e.clientX - r.left, dy: e.clientY - r.top };
          }}
          onPointerMove={e => {
            const d = fabDrag.current;
            if (!d.active) return;
            const SZ = 54, M = 8;
            let nx = e.clientX - d.dx, ny = e.clientY - d.dy;
            // Mark as a drag once the finger has clearly moved (so a tap still opens chat).
            if (Math.abs(e.movementX) + Math.abs(e.movementY) > 0) d.moved = true;
            nx = Math.max(M, Math.min(window.innerWidth  - SZ - M, nx));
            ny = Math.max(M, Math.min(window.innerHeight - SZ - M, ny));
            setFabPos({ x: nx, y: ny });
          }}
          onPointerUp={() => {
            const d = fabDrag.current;
            fabDrag.current = { active: false, moved: false, dx: 0, dy: 0 };
            if (!d.moved) { tapMedium(); setChatOpen(true); return; }
            // Persist the final resting position.
            setFabPos(p => { if (p) ls.set("aaFamFabPos", p); return p; });
          }}
          style={{
            position:"fixed",
            ...(fabPos
              ? { left: fabPos.x, top: fabPos.y }
              : { right:16, bottom:"calc(68px + env(safe-area-inset-bottom, 0px))" }),
            width:54, height:54, borderRadius:"50%",
            background:"linear-gradient(145deg, #ffe08a 0%, #f6c343 45%, #d99815 100%)",
            display:"flex", alignItems:"center", justifyContent:"center",
            cursor:"grab", zIndex:100, touchAction:"none",
            boxShadow:"0 6px 22px rgba(217,152,21,.5), inset 0 1px 2px rgba(255,255,255,.5)", userSelect:"none",
          }}
        >
          <span style={{ fontSize:28, fontWeight:900, color:"#3a2a05", lineHeight:1, fontFamily:"-apple-system, 'SF Pro Display', system-ui, sans-serif", textShadow:"0 1px 1px rgba(255,255,255,.35)", pointerEvents:"none" }}>$</span>
        </div>
      )}

      {/* ZYNCBOT CHAT MODAL */}
      {chatOpen && (
        <div style={{ position:"fixed", inset:0, zIndex:200, display:"flex", flexDirection:"column", height: viewportH }}>
          <div onClick={() => setChatOpen(false)} style={{ flex:1, background:"rgba(0,0,0,.45)" }} />
          {/*
            Panel height is capped to 82% of the *visible* viewport (which excludes the iOS keyboard).
            When the keyboard opens, viewportH drops and the panel shrinks — header + recent messages
            stay visible above the input. Without this it would stay at 82vh and slide off-screen.
          */}
          <div style={{ height: Math.round(viewportH * 0.82), background:"var(--aa-bg)", borderRadius:"22px 22px 0 0", overflow:"hidden", display:"flex", flexDirection:"column", boxShadow:"0 -8px 40px rgba(0,0,0,.35)" }}>
            <Suspense fallback={<div style={{ flex:1, display:"flex", alignItems:"center", justifyContent:"center", color:"var(--aa-text3)", fontSize:13 }}>Loading ZyncBot…</div>}>
              <ChatTab
                data={data} cats={cats} yr={yr} mo={mo}
                onSetData={handleSetData}
                onSetDataFor={handleSetDataFor}
                cfg={cfg} user={user} lims={lims} onSetLim={handleSetLim}
                onSetYr={setYr} onSetMo={setMo}
                messages={chatMessages}
                onSetMessages={setChatMessages}
                onClose={() => setChatOpen(false)}
                port={port} onSetPort={handleSetPort} cadInr={cadInr}
                onAddCat={handleAddCat} onDeleteCat={handleDeleteCat}
                onSetTheme={t => { setTheme(t); ls.set(THEME_K, t); showToast(`Theme: ${t === "system" ? "Auto" : t === "dark" ? "Dark" : "Light"}`); }}
                liabilities={liabilities} onSetLiabilities={saveLiabilities}
                bioEnabled={bioEmail === user}
                onEnableBio={enableBioUnlock} onDisableBio={disableBioUnlock}
                triggerSync={triggerSync}
                isGuest={user === GUEST_EMAIL}
              />
            </Suspense>
          </div>
        </div>
      )}

      {/* ADD CAT MODAL */}
      {addCatSec && <AddCatModal sec={addCatSec} onAdd={handleAddCat} onClose={() => setAddCatSec(null)} cats={cats} cfg={cfg} />}

      {/* Daily insights delivered via ZyncBot chat */}

      {/* UPDATE POPUP */}
      {showUpdate && <UpdatePopup onDismiss={() => { ls.set(UPDATE_SEEN_KEY, APP_VERSION); setShowUpdate(false); }} />}

      {/* TOAST */}
      <Toast msg={toastMsg} />

      {/* FACE ID ENROLL PROMPT — after first successful Google sign-in */}
      {showBioEnroll && <BioEnrollModal onConfirm={confirmBioEnroll} />}

      {/* FAMILY PASSPHRASE PROMPT — for encrypted family files */}
      <PassphrasePromptModal prompt={passphrasePrompt} />

      {/* SETTINGS SHEET — opened from Hub tiles (focused to one section, or all) */}
      {settingsOpen && (
        <div
          style={{ position:"fixed", inset:0, zIndex:300, background:"var(--bg)", display:"flex", flexDirection:"column" }}
          onTouchStart={e => { settingsSwipeRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
          onTouchEnd={e => {
            const s = settingsSwipeRef.current; settingsSwipeRef.current = null;
            if (!s) return;
            const dx = e.changedTouches[0].clientX - s.x;
            const dy = Math.abs(e.changedTouches[0].clientY - s.y);
            // Horizontal swipe (either direction) that's clearly not a vertical scroll → go back to Hub.
            if (Math.abs(dx) > 80 && dy < 60) setSettingsOpen(false);
          }}
        >
          <div style={{ display:"flex", alignItems:"center", gap:12, padding:"calc(12px + env(safe-area-inset-top,0px)) 16px 12px", borderBottom:"1px solid var(--bg-3)", flexShrink:0 }}>
            <button onClick={() => setSettingsOpen(false)} style={{ width:36, height:36, borderRadius:"50%", border:"1px solid var(--aa-border2)", background:"transparent", color:"var(--aa-text)", fontSize:20, cursor:"pointer", lineHeight:1 }}>‹</button>
            <div style={{ fontSize:18, fontWeight:800, color:"var(--aa-text)" }}>{SETTINGS_TITLES[settingsFocus] || "Settings"}</div>
          </div>
          <div style={{ flex:1, overflowY:"auto", padding:"14px 16px calc(24px + env(safe-area-inset-bottom,0px))" }}>
            <SettingsTab
              focus={settingsFocus}
              cats={cats}
              onAddCat={setAddCatSec}
              onRenameCat={handleRenameCat}
              onDeleteCat={handleDeleteCat}
              cfg={cfg} cadInr={cadInr} showInr={showInr}
              onToggleInr={() => setShowInr(v => !v)}
              onSaveCfg={f => { setCfg(f); showToast("Config saved ✓"); }}
              onLogout={() => { if (confirm("Sign out?")) { setSettingsOpen(false); handleLogout(); } }}
              onClear={() => { if (confirm("Delete ALL local data?")) { setData({}); setCats({ earn:[...DCATS.earn], exp:[...DCATS.exp], inv:[...DCATS.inv] }); setPort([]); setLims({}); showToast("Data cleared"); } }}
              onExport={handleExportData}
              onExportCSV={handleExportCSV}
              MONTHS={MONTHS} MONTHS_FULL={MONTHS_FULL} yr={yr} mo={mo}
              onImport={handleImportData}
              user={user} theme={theme}
              onToggleTheme={t => setTheme(t)}
              onFetchFX={fetchFX}
              showToast={showToast}
              googleToken={googleToken}
              onReloadUserData={() => loadUserData(user)}
              onSwitchWorkspace={switchWorkspace}
              onRefreshAvailableFamilies={refreshAvailableFamilies}
              onAskPassphrase={askPassphrase}
              bioEmail={bioEmail}
              onEnableBio={enableBioUnlock}
              onDisableBio={disableBioUnlock}
              onReconnectGoogle={reconnectGoogle}
            />
          </div>
        </div>
      )}
    </div>
  );
}
