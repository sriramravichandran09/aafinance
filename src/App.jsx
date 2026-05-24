import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from "recharts";
import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";
import { StatusBar, Style } from "@capacitor/status-bar";
import { SplashScreen } from "@capacitor/splash-screen";
import { BiometricAuth, BiometryType } from "@aparajita/capacitor-biometric-auth";
import { signInWithGoogle, signOutGoogle, refreshGoogleAccessToken } from "./auth/googleAuth";
import { downloadSnapshot, uploadSnapshot } from "./sync/driveSync";
import { gatherSnapshot, applySnapshot, hasLocalData, snapshotFingerprint } from "./sync/dataSnapshot";
import { inviteFamilyMember, listIncomingFamilyShares, downloadFamilyFile, listOwnedFamilyMembers, removeFamilyMember, pushFamilyFile, releaseFamilyLock, isLockHeldBy, isLockStale, LOCK_STALE_MS } from "./sync/familyShare";
import { diffPayload, applyPending, countPending } from "./sync/mergeSnapshot";

// ─── CONSTANTS ───────────────────────────────────────────────────────────────
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const MONTHS_FULL = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const NOW = new Date();
const CK = "aaFamCfg6", FXK = "aaFamFx6", THEME_K = "aaFamTheme";
// Workspace-aware per-user keys. Solo: `aaFam6_<email>`. Family: same + `_fam_<owner>`.
// Each workspace's data lives in its own localStorage slot so switching doesn't clobber.
function wsSuffix(ws) { return ws && ws.kind === "family" && ws.ownerEmail ? `_fam_${ws.ownerEmail}` : ""; }
const SK_USER   = (email, ws) => `aaFam6_${email}${wsSuffix(ws)}`;
const CATK_USER = (email, ws) => `aaFamCats6_${email}${wsSuffix(ws)}`;
const PK_USER   = (email, ws) => `aaFamPort6_${email}${wsSuffix(ws)}`;
const LIMK_USER = (email, ws) => `aaFamLims6_${email}${wsSuffix(ws)}`;
const CK_USER   = (email, ws) => `aaFamCfg6_${email}${wsSuffix(ws)}`;
const APP_VERSION = "2026.05.24.2109";

const THEME_CSS = {
  dark: `:root{
    --aa-bg:#000000;--aa-bg2:#141414;--aa-bg3:#0a0a0a;
    --aa-card:#141414;--aa-card2:#111111;
    --aa-border:rgba(255,255,255,.10);--aa-border2:rgba(255,255,255,.16);--aa-line:rgba(255,255,255,.08);
    --aa-text:#ffffff;--aa-text2:rgba(255,255,255,.82);--aa-text3:rgba(255,255,255,.55);--aa-text4:rgba(255,255,255,.32);
    --aa-input:rgba(255,255,255,.08);--aa-input-border:rgba(255,255,255,.14);
    --aa-hero:#141414;--aa-yr:#141414;--aa-port:#141414;
    --aa-sheet-row:rgba(255,255,255,.05);
    --aa-acc-earn:#00c878;--aa-acc-exp:#e05068;--aa-acc-inv:#3b8bf0;
    --aa-odk2:#ffffff;--aa-odk3:rgba(255,255,255,.78);--aa-odk4:rgba(255,255,255,.50);
    --aa-odk-card:rgba(255,255,255,.07);--aa-odk-border:rgba(255,255,255,.10);}`,
  light: `:root{
    --aa-bg:#ffffff;--aa-bg2:#f5f5f7;--aa-bg3:#fafafa;
    --aa-card:#f5f5f7;--aa-card2:#f0f0f2;
    --aa-border:rgba(0,0,0,.10);--aa-border2:rgba(0,0,0,.16);--aa-line:rgba(0,0,0,.07);
    --aa-text:#000000;--aa-text2:rgba(0,0,0,.70);--aa-text3:rgba(0,0,0,.48);--aa-text4:rgba(0,0,0,.28);
    --aa-input:rgba(0,0,0,.06);--aa-input-border:rgba(0,0,0,.12);
    --aa-hero:#f5f5f7;--aa-yr:#f5f5f7;--aa-port:#f5f5f7;
    --aa-sheet-row:rgba(0,0,0,.04);
    --aa-acc-earn:#007a47;--aa-acc-exp:#c42d40;--aa-acc-inv:#1a5cc8;
    --aa-odk2:#000000;--aa-odk3:rgba(0,0,0,.68);--aa-odk4:rgba(0,0,0,.44);
    --aa-odk-card:rgba(0,0,0,.05);--aa-odk-border:rgba(0,0,0,.10);}`
};
const SESSION_KEY    = "aaFamSess";
const BIO_CRED_KEY   = "aaFamBioCred";
const LIVE_PX_KEY    = "aaFamLivePx";
const INACTIVITY_MS  = 20 * 60 * 1000; // 20 minutes
const PWD_KEY_USER   = (email) => `aaFamPwd_${email}`;
const REMEMBER_ME_KEY = (email) => `aaFamRememberMe_${email}`;
const DEFAULT_PWD    = "welcome@234";

async function hashPwd(pwd) {
  if (!pwd) return "";
  try {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(pwd));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
  } catch { return btoa(unescape(encodeURIComponent(pwd))); }
}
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
  inv_fhsa1:"key",      inv_sav:"coin",       inv_ppf1:"file",      inv_ppf2:"file",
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
const ls = {
  get: (k) => { try { return JSON.parse(localStorage.getItem(k)) || null; } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del: (k) => { try { localStorage.removeItem(k); } catch {} },
};

const fC = (n) => { try { return new Intl.NumberFormat(curLocale(_baseCur), { style:"currency", currency:_baseCur||"CAD", maximumFractionDigits:0 }).format(n||0); } catch { return String(n||0); } };
const fI = (n, rate) => { if (!rate) return ""; try { return new Intl.NumberFormat(curLocale(_convCur), { style:"currency", currency:_convCur||"INR", maximumFractionDigits:0 }).format((n||0)*rate); } catch { return ""; } };
const fS = (n) => {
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

function getMD(data, y, m) {
  return data?.[y]?.[m] || { earn:{}, exp:{}, inv:{} };
}
function setMD(data, y, m, sec, k, v) {
  const d = JSON.parse(JSON.stringify(data));
  if (!d[y]) d[y] = {};
  if (!d[y][m]) d[y][m] = { earn:{}, exp:{}, inv:{} };
  d[y][m][sec][k] = v;
  return d;
}
function secSum(data, y, m, sec) {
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
function rrspYearRange(yr, mo) {
  const startMo = fyStartMonth();
  const startYr = mo < startMo ? yr - 1 : yr;
  return { startYr, endYr: startYr + 1, startMo };
}

// Sum contributions for sec/k from the start of the fiscal period
// UP TO (not including) the current month — tells you what's left to contribute this month
function rrspContributed(data, yr, mo, sec, k) {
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
function getEffectiveLim(cat, yr, mo, lims) {
  const { startYr } = rrspYearRange(yr, mo);
  const stored = lims?.[cat.k]?.[startYr];
  if (stored != null) return stored;
  if (cat.lim == null) return null;
  return cat.lim;
}

// ─── STYLES ──────────────────────────────────────────────────────────────────
const S = {
  app: { display:"flex", flexDirection:"column", height:"100vh", background:"var(--aa-bg)", color:"var(--aa-text)", fontFamily:"'Inter',system-ui,-apple-system,sans-serif", overflow:"hidden", position:"relative" },
  // topbar
  topbar: { display:"flex", alignItems:"center", justifyContent:"space-between", padding:"12px 18px 10px", borderBottom:"1px solid var(--aa-border)", flexShrink:0, background:"var(--aa-bg)" },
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
  content: { flex:1, overflowY:"auto", overflowX:"hidden", padding:"14px 18px", paddingBottom:"calc(24px + env(safe-area-inset-bottom, 0px))", background:"var(--aa-bg)" },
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
    <button onClick={onClick} style={{
      flex:1, display:"flex", flexDirection:"column", alignItems:"center", gap:3,
      padding:"6px 0 4px", border:"none", background:"transparent",
      cursor:"pointer", fontFamily:"'Inter',system-ui,sans-serif",
    }}>
      <NavIcon id={id} active={active} />
      <span style={{ fontSize:9, fontWeight: active ? 700 : 400, color: active ? "var(--aa-text)" : "var(--aa-text3)", letterSpacing:.6, textTransform:"uppercase" }}>{label}</span>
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

function Card({ children, style={} }) {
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
    <div style={{ position:"absolute", bottom:72, left:"50%", transform:"translateX(-50%)", background:"var(--aa-bg2)", border:"1px solid var(--aa-border2)", borderRadius:10, padding:"8px 16px", fontSize:12, fontWeight:600, whiteSpace:"nowrap", zIndex:100, pointerEvents:"none", color:"var(--aa-text)" }}>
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
  "ZyncBot: fuzzy matching — typos like 'hydro bil' or 'saru salry' still work",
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

function LoginScreen({ onLogin }) {
  const [err,     setErr]     = useState("");
  const [loading, setLoading] = useState(false);

  async function handleGoogle() {
    setErr("");
    setLoading(true);
    try {
      const acct = await signInWithGoogle();
      await onLogin(acct);
    } catch (e) {
      console.error("Google sign-in failed:", e);
      setErr(e?.message || "Sign-in failed — please try again");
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

      <div style={{ fontSize:11, color:"var(--aa-text4)", marginTop:24, textAlign:"center", lineHeight:1.7 }}>
        Your finance data syncs privately to a hidden folder in your Google Drive.
      </div>
    </div>
  );
}

// ─── ONBOARDING SCREEN ────────────────────────────────────────────────────────
const COUNTRIES = ["Canada","India","USA","UK","Australia","Singapore","UAE","Other"];

function OnboardingScreen({ user, onComplete, onSkip }) {
  const [step,       setStep]       = useState(0);
  const [name,       setName]       = useState("");
  const [married,    setMarried]    = useState(false);
  const [spouseName, setSpouseName] = useState("");
  const [country,    setCountry]    = useState("Canada");
  const [template,   setTemplate]   = useState(null);
  const [selected,   setSelected]   = useState({});

  function goToTemplate() {
    const t = buildTemplate(name, married, spouseName, country);
    setTemplate(t);
    const sel = {};
    ["earn","exp","inv"].forEach(sec => t[sec].forEach(c => { sel[c.k] = true; }));
    setSelected(sel);
    setStep(2);
  }

  function toggleItem(k) {
    setSelected(s => ({ ...s, [k]: !s[k] }));
  }

  function handleStart() {
    const filtered = {
      earn: template.earn.filter(c => selected[c.k]),
      exp:  template.exp.filter(c => selected[c.k]),
      inv:  template.inv.filter(c => selected[c.k]),
    };
    onComplete(name, filtered, country, married ? spouseName.trim() : "");
  }

  const iBtn = (active, onClick, label) => (
    <button onClick={onClick} style={{
      flex:1, padding:"12px 0", borderRadius:12, border:`2px solid ${active?"var(--aa-acc-earn)":"var(--aa-border)"}`,
      background: active ? "rgba(0,200,120,.10)" : "var(--aa-card)",
      color: active ? "var(--aa-acc-earn)" : "var(--aa-text2)",
      fontSize:14, fontWeight:600, cursor:"pointer", fontFamily:"inherit", transition:"all .15s"
    }}>{label}</button>
  );

  return (
    <div style={{ display:"flex", flexDirection:"column", height:"100vh", background:"var(--aa-bg)", paddingTop:"env(safe-area-inset-top)", paddingBottom:"env(safe-area-inset-bottom)", overflow:"hidden" }}>
      {/* progress dots */}
      <div style={{ display:"flex", justifyContent:"center", gap:6, padding:"20px 0 4px" }}>
        {[0,1,2].map(i => (
          <div key={i} style={{ width: i===step?20:6, height:6, borderRadius:3, background: i<=step?"var(--aa-acc-earn)":"var(--aa-border)", transition:"all .3s" }} />
        ))}
      </div>

      {/* ── STEP 0: Privacy + Name ── */}
      {step === 0 && (
        <div style={{ flex:1, display:"flex", flexDirection:"column", padding:"24px 28px", overflowY:"auto" }}>
          <div style={{ fontSize:32, marginBottom:10 }}>🔒</div>
          <div style={{ fontSize:22, fontWeight:800, color:"var(--aa-text)", marginBottom:8 }}>Your data, your device</div>
          <div style={{ fontSize:14, color:"var(--aa-text2)", lineHeight:1.65, marginBottom:20 }}>
            ZyncFin stores everything locally on your phone. Your financial data is <strong style={{color:"var(--aa-text)"}}>never sent to any server</strong> and is not shared with anyone — not even us.
          </div>
          <div style={{ background:"var(--aa-card)", borderRadius:14, padding:"14px 16px", marginBottom:24, border:"1px solid var(--aa-border)" }}>
            {[["📱","Stored on your device only"],["🚫","No cloud sync — 100% local"],["👤","No account registration"],["🔐","Locked by your device PIN / Face ID"]].map(([ico,txt]) => (
              <div key={txt} style={{ display:"flex", alignItems:"center", gap:10, marginBottom:10, lastChild:{marginBottom:0} }}>
                <span style={{ fontSize:16 }}>{ico}</span>
                <span style={{ fontSize:13, color:"var(--aa-text2)" }}>{txt}</span>
              </div>
            ))}
          </div>
          <div style={{ fontSize:13, color:"var(--aa-text3)", marginBottom:6 }}>What should we call you?</div>
          <input
            type="text"
            placeholder="Your first name"
            value={name}
            onChange={e => setName(e.target.value)}
            autoComplete="given-name"
            style={{ width:"100%", padding:"14px 16px", borderRadius:14, border:"1px solid var(--aa-border2)", background:"var(--aa-input)", color:"var(--aa-text)", fontSize:15, fontFamily:"inherit", outline:"none", marginBottom:8, boxSizing:"border-box" }}
          />
          <div style={{ marginTop:"auto", display:"flex", gap:10, paddingTop:20 }}>
            <button onClick={onSkip} style={{ flex:1, padding:"13px 0", borderRadius:14, border:"1px solid var(--aa-border)", background:"transparent", color:"var(--aa-text3)", fontSize:14, cursor:"pointer", fontFamily:"inherit" }}>Skip setup</button>
            <button onClick={() => setStep(1)} style={{ flex:2, padding:"13px 0", borderRadius:14, border:"none", background:"var(--aa-acc-earn)", color:"#000", fontSize:14, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>
              Continue →
            </button>
          </div>
        </div>
      )}

      {/* ── STEP 1: Profile ── */}
      {step === 1 && (
        <div style={{ flex:1, display:"flex", flexDirection:"column", padding:"24px 28px", overflowY:"auto" }}>
          <div style={{ fontSize:22, fontWeight:800, color:"var(--aa-text)", marginBottom:6 }}>
            {name ? `Hi ${name}! Tell us a bit more` : "Tell us a bit more"}
          </div>
          <div style={{ fontSize:13, color:"var(--aa-text2)", marginBottom:24 }}>We'll pre-fill relevant categories for you.</div>

          <div style={{ fontSize:13, color:"var(--aa-text3)", marginBottom:8 }}>Are you married / in a partnership?</div>
          <div style={{ display:"flex", gap:10, marginBottom:18 }}>
            {iBtn(!married, () => setMarried(false), "Single")}
            {iBtn(married,  () => setMarried(true),  "Married / Partner")}
          </div>

          {married && (
            <>
              <div style={{ fontSize:13, color:"var(--aa-text3)", marginBottom:6 }}>Partner's first name</div>
              <input
                type="text"
                placeholder="Partner's name"
                value={spouseName}
                onChange={e => setSpouseName(e.target.value)}
                style={{ width:"100%", padding:"13px 16px", borderRadius:14, border:"1px solid var(--aa-border2)", background:"var(--aa-input)", color:"var(--aa-text)", fontSize:15, fontFamily:"inherit", outline:"none", marginBottom:18, boxSizing:"border-box" }}
              />
            </>
          )}

          <div style={{ fontSize:13, color:"var(--aa-text3)", marginBottom:8 }}>Country you're living in</div>
          <div style={{ display:"flex", flexWrap:"wrap", gap:8, marginBottom:24 }}>
            {COUNTRIES.map(c => (
              <button key={c} onClick={() => setCountry(c)} style={{
                padding:"8px 16px", borderRadius:10, border:`1.5px solid ${country===c?"var(--aa-acc-inv)":"var(--aa-border)"}`,
                background: country===c ? "rgba(59,139,240,.10)" : "var(--aa-card)",
                color: country===c ? "var(--aa-acc-inv)" : "var(--aa-text2)",
                fontSize:13, fontWeight: country===c ? 700 : 400, cursor:"pointer", fontFamily:"inherit"
              }}>{c}</button>
            ))}
          </div>

          <div style={{ marginTop:"auto", display:"flex", gap:10, paddingTop:20 }}>
            <button onClick={() => setStep(0)} style={{ flex:1, padding:"13px 0", borderRadius:14, border:"1px solid var(--aa-border)", background:"transparent", color:"var(--aa-text3)", fontSize:14, cursor:"pointer", fontFamily:"inherit" }}>← Back</button>
            <button onClick={goToTemplate} style={{ flex:2, padding:"13px 0", borderRadius:14, border:"none", background:"var(--aa-acc-earn)", color:"#000", fontSize:14, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>
              See my template →
            </button>
          </div>
        </div>
      )}

      {/* ── STEP 2: Template Preview (selectable) ── */}
      {step === 2 && template && (
        <div style={{ flex:1, display:"flex", flexDirection:"column", padding:"24px 28px", overflowY:"auto" }}>
          <div style={{ fontSize:22, fontWeight:800, color:"var(--aa-text)", marginBottom:4 }}>Pick your categories</div>
          <div style={{ fontSize:13, color:"var(--aa-text2)", marginBottom:20 }}>Based on {country} · {married?"Married":"Single"}. Tap to deselect what you don't need.</div>

          {[["💰 Earn", template.earn, "var(--aa-acc-earn)"], ["🛒 Spend", template.exp, "var(--aa-acc-exp)"], ["📈 Invest", template.inv, "var(--aa-acc-inv)"]].map(([label, items, color]) => (
            <div key={label} style={{ marginBottom:16 }}>
              <div style={{ fontSize:12, fontWeight:700, color, marginBottom:6, textTransform:"uppercase", letterSpacing:.5 }}>{label}</div>
              <div style={{ background:"var(--aa-card)", borderRadius:12, padding:"6px 0", border:"1px solid var(--aa-border)" }}>
                {items.map((c, i) => {
                  const on = !!selected[c.k];
                  return (
                    <div key={c.k} onClick={() => toggleItem(c.k)} style={{ display:"flex", alignItems:"center", gap:10, padding:"9px 14px", borderBottom: i < items.length-1 ? "1px solid var(--aa-line)" : "none", cursor:"pointer", opacity: on ? 1 : 0.38, transition:"opacity .15s" }}>
                      <div style={{ width:18, height:18, borderRadius:5, border:`2px solid ${on ? color : "var(--aa-border2)"}`, background: on ? color : "transparent", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0, transition:"all .15s" }}>
                        {on && <span style={{ fontSize:10, color:"#000", fontWeight:900 }}>✓</span>}
                      </div>
                      <span style={{ display:"inline-flex", alignItems:"center", color:"var(--aa-text3)" }}><CatIcon k={c.k} i={c.i} size={15} /></span>
                      <span style={{ fontSize:13, color:"var(--aa-text)", fontWeight: on?600:400 }}>{c.n}</span>
                      {c.lim && <span style={{ marginLeft:"auto", fontSize:11, color:"var(--aa-text3)" }}>{fS(c.lim)} limit</span>}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          <div style={{ display:"flex", gap:10, paddingTop:8, paddingBottom:8 }}>
            <button onClick={() => setStep(1)} style={{ flex:1, padding:"13px 0", borderRadius:14, border:"1px solid var(--aa-border)", background:"transparent", color:"var(--aa-text3)", fontSize:14, cursor:"pointer", fontFamily:"inherit" }}>← Back</button>
            <button onClick={handleStart} style={{ flex:2, padding:"13px 0", borderRadius:14, border:"none", background:"var(--aa-acc-earn)", color:"#000", fontSize:14, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>
              Start tracking 🚀
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── SET PASSWORD SCREEN ─────────────────────────────────────────────────────
// Shown to first-time users after they sign in with the default password.
// They cannot reach the app until they pick their own.
function SetPasswordScreen({ user, displayName, onDone }) {
  const [pwd1,    setPwd1]    = useState("");
  const [pwd2,    setPwd2]    = useState("");
  const [show,    setShow]    = useState(false);
  const [err,     setErr]     = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSave() {
    setErr("");
    if (pwd1.length < 6) { setErr("Use at least 6 characters."); return; }
    if (pwd1 === DEFAULT_PWD) { setErr("Pick something different from the default."); return; }
    if (pwd1 !== pwd2) { setErr("Passwords don't match."); return; }
    setLoading(true);
    try {
      const hash = await hashPwd(pwd1);
      await Preferences.set({ key: PWD_KEY_USER(user), value: hash });
      onDone();
    } catch {
      setErr("Couldn't save password — please retry.");
      setLoading(false);
    }
  }

  const iStyle = (hasErr) => ({
    width:"100%", padding:"15px 18px", borderRadius:14,
    border:`1px solid ${hasErr ? "#e05068" : "var(--aa-border2)"}`,
    background:"var(--aa-input)", color:"var(--aa-text)", fontSize:16,
    fontFamily:"'Inter',system-ui,sans-serif", outline:"none",
    marginBottom:10, boxSizing:"border-box", fontWeight:500,
    WebkitAppearance:"none", appearance:"none",
  });

  return (
    <div style={{ display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", minHeight:"100vh", padding:"40px 32px", background:"var(--aa-bg)" }}>
      <div style={{ fontSize:34, marginBottom:12 }}>🔐</div>
      <div style={{ fontSize:22, fontWeight:800, color:"var(--aa-text)", marginBottom:6, textAlign:"center" }}>
        Set your password
      </div>
      <div style={{ fontSize:13, color:"var(--aa-text2)", marginBottom:24, textAlign:"center", lineHeight:1.6, maxWidth:320 }}>
        {displayName ? `${displayName}, p` : "P"}ick something only you know. We never see it — it stays on this device.
      </div>

      <input type={show?"text":"password"} placeholder="New password" value={pwd1}
        onChange={e => { setPwd1(e.target.value); setErr(""); }}
        autoCapitalize="none" autoCorrect="off" autoComplete="new-password"
        style={iStyle(!!err)} />

      <input type={show?"text":"password"} placeholder="Confirm password" value={pwd2}
        onChange={e => { setPwd2(e.target.value); setErr(""); }}
        onKeyDown={e => { if (e.key === "Enter") handleSave(); }}
        autoCapitalize="none" autoCorrect="off" autoComplete="new-password"
        style={iStyle(!!err)} />

      <div onClick={() => setShow(v => !v)} style={{ alignSelf:"flex-start", fontSize:12, color:"var(--aa-text3)", cursor:"pointer", marginBottom:14 }}>
        {show ? "🙈 Hide" : "👁 Show"} password
      </div>

      {err && <div style={{ color:"#e05068", fontSize:12, marginBottom:8, alignSelf:"flex-start", fontWeight:500 }}>{err}</div>}

      <button onClick={handleSave} disabled={loading}
        style={{ width:"100%", padding:"15px 0", borderRadius:14, border:"none", cursor: loading ? "default" : "pointer", fontSize:15, fontWeight:700, color:"#000", background:"linear-gradient(135deg,#00c878,#00b06a)", fontFamily:"'Inter',system-ui,sans-serif", opacity: loading ? .7 : 1 }}>
        {loading ? "Saving…" : "Save & continue →"}
      </button>
    </div>
  );
}

// ─── LOCK SCREEN ─────────────────────────────────────────────────────────────
function LockScreen({ user, displayName, onUnlock, onLogout }) {
  const name     = displayName || user;
  const initials = name.slice(0, 2).toUpperCase();
  const isGreen  = user.charCodeAt(0) % 2 === 0;
  const avatarGrad = isGreen ? "linear-gradient(135deg,#00c878,#00a864)" : "linear-gradient(135deg,#3b8bf0,#2563eb)";
  const glowColor  = isGreen ? "rgba(0,200,120,.22)" : "rgba(59,139,240,.22)";
  const btnColor   = isGreen ? "linear-gradient(135deg,#00c878,#00a864)" : "linear-gradient(135deg,#3b8bf0,#2563eb)";
  const [hasBio,       setHasBio]       = useState(false);
  const [bioErr,       setBioErr]       = useState("");
  const [showPwdInput, setShowPwdInput] = useState(false);
  const [pwd,          setPwd]          = useState("");
  const [pwdErr,       setPwdErr]       = useState("");
  const [pwdLoading,   setPwdLoading]   = useState(false);
  const [showPwdChar,  setShowPwdChar]  = useState(false);

  useEffect(() => {
    Preferences.get({ key: BIO_CRED_KEY }).then(({ value }) => setHasBio(!!value));
  }, []);

  async function handleBioUnlock() {
    setBioErr("");
    try {
      await authenticateBiometric();
      onUnlock();
    } catch { setBioErr("Biometric failed — use password instead"); }
  }

  async function handlePwdUnlock() {
    const p = pwd.trim();
    if (!p) { setPwdErr("Enter password"); return; }
    setPwdLoading(true);
    try {
      const { value: storedHash } = await Preferences.get({ key: PWD_KEY_USER(user) });
      const inputHash   = await hashPwd(p);
      const defaultHash = await hashPwd(DEFAULT_PWD);
      if (storedHash ? (inputHash === storedHash) : (inputHash === defaultHash)) {
        onUnlock();
      } else {
        setPwdErr("Incorrect password");
      }
    } catch { setPwdErr("Error — try again"); }
    setPwdLoading(false);
  }

  const iStyle = { width:"100%", padding:"14px 16px", borderRadius:12, border:"1px solid var(--aa-border2)", background:"var(--aa-input)", color:"var(--aa-text)", fontSize:15, fontFamily:"'Inter',system-ui,sans-serif", outline:"none", boxSizing:"border-box", marginBottom:8 };

  return (
    <div style={{ display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", height:"100vh", background:"var(--aa-bg)", padding:"40px 32px", position:"relative", overflow:"hidden" }}>
      <div style={{ position:"absolute", top:-80, left:"50%", transform:"translateX(-50%)", width:320, height:320, background:"radial-gradient(circle,rgba(0,200,120,.05) 0%,transparent 65%)", pointerEvents:"none" }} />

      <div style={{ width:80, height:80, borderRadius:"50%", background:avatarGrad, display:"flex", alignItems:"center", justifyContent:"center", fontSize:30, fontWeight:800, color:"#000", marginBottom:16, boxShadow:`0 4px 32px ${glowColor}` }}>
        {initials}
      </div>
      <div style={{ fontSize:24, fontWeight:800, letterSpacing:"-.6px", marginBottom:4 }}>{name}</div>
      <div style={{ fontSize:12, color:"var(--aa-text3)", marginBottom:36, letterSpacing:.2 }}>ZyncFin · Locked</div>

      {!showPwdInput ? (
        <>
          {hasBio && (
            <button onClick={handleBioUnlock}
              style={{ width:"100%", padding:"16px 0", borderRadius:14, border:"none", cursor:"pointer", fontSize:15, fontWeight:700, color:"#000", background:btnColor, display:"flex", alignItems:"center", justifyContent:"center", gap:8, marginBottom:10 }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <path d="M12 1a3 3 0 0 0-3 3v1H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3V4a3 3 0 0 0-3-3z"/>
                <circle cx="12" cy="13" r="2" fill="#000" stroke="none"/>
              </svg>
              {Capacitor.getPlatform() === "ios" ? "Unlock with Face ID" : Capacitor.getPlatform() === "android" ? "Unlock with Fingerprint" : "Unlock with Biometrics"}
            </button>
          )}
          <button onClick={() => setShowPwdInput(true)}
            style={{ width:"100%", padding:"16px 0", borderRadius:14, border:"1px solid var(--aa-border2)", cursor:"pointer", fontSize:15, fontWeight:600, color:"var(--aa-text2)", background:"transparent", display:"flex", alignItems:"center", justifyContent:"center", gap:8 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
            Use Password
          </button>
          {bioErr && <div style={{ marginTop:10, fontSize:12, color:"var(--aa-acc-exp)", textAlign:"center" }}>{bioErr}</div>}
        </>
      ) : (
        <div style={{ width:"100%" }}>
          <div>
            <input type="text" placeholder="Password" value={pwd}
              onChange={e => { setPwd(e.target.value); setPwdErr(""); }}
              onKeyDown={e => e.key === "Enter" && handlePwdUnlock()}
              autoCapitalize="none" autoCorrect="off" autoComplete="off"
              style={{ ...iStyle }} />
          </div>
          {pwdErr && <div style={{ color:"#e05068", fontSize:12, marginBottom:8, fontWeight:500 }}>{pwdErr}</div>}
          <button onClick={handlePwdUnlock} disabled={pwdLoading}
            style={{ width:"100%", padding:"15px 0", borderRadius:14, border:"none", cursor: pwdLoading ? "default" : "pointer", fontSize:15, fontWeight:700, color:"#000", background:btnColor, marginBottom:10, opacity: pwdLoading ? .7 : 1 }}>
            {pwdLoading ? "Checking…" : "Unlock"}
          </button>
          <button onClick={() => { setShowPwdInput(false); setPwd(""); setPwdErr(""); }}
            style={{ width:"100%", padding:"13px 0", borderRadius:14, border:"1px solid var(--aa-border2)", cursor:"pointer", fontSize:14, fontWeight:500, color:"var(--aa-text3)", background:"transparent" }}>
            ← Back
          </button>
        </div>
      )}

      <button onClick={onLogout} style={{ marginTop:28, background:"none", border:"none", color:"var(--aa-text4)", fontSize:12, cursor:"pointer", fontFamily:"'Inter',system-ui,sans-serif" }}>
        Switch user
      </button>
    </div>
  );
}

// ─── HOME TAB ────────────────────────────────────────────────────────────────
function HomeTab({ data, cats, yr, mo, years, onSetYr, onSetMo, cadInr, portSum, showInr, onGoTab }) {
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
        <ResponsiveContainer width="100%" height={170}>
          <BarChart data={trendData} barSize={13} barCategoryGap="22%">
            <XAxis dataKey="name" tick={{ fill:"var(--aa-text3)", fontSize:10, fontFamily:"Inter,system-ui,sans-serif" }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill:"var(--aa-text3)", fontSize:9, fontFamily:"Inter,system-ui,sans-serif" }} axisLine={false} tickLine={false} tickFormatter={v => fS(v)} width={44} />
            <Tooltip contentStyle={{ background:"var(--aa-bg2)", border:"1px solid var(--aa-border2)", borderRadius:10, fontSize:12, fontFamily:"Inter,system-ui,sans-serif" }} formatter={v => fC(v)} cursor={{ fill:"rgba(255,255,255,.04)" }} />
            <Bar dataKey="Income"   fill="var(--aa-acc-earn)" radius={[4,4,0,0]} />
            <Bar dataKey="Expense"  fill="var(--aa-acc-exp)"  radius={[4,4,0,0]} />
            <Bar dataKey="Invested" fill="var(--aa-acc-inv)"  radius={[4,4,0,0]} />
          </BarChart>
        </ResponsiveContainer>
      </Card>

    </div>
  );
}

// ─── SECTION TAB (Earn / Exp / Inv) ──────────────────────────────────────────
function SectionTab({ sec, data, cats, yr, mo, cadInr, showInr, onSetData, onAddCat, onRenameCat, onEditCat, onDeleteCat, onReorderCat, lims, onSetLim, toast, onSetYr, onSetMo, spouseName }) {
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
function YearlyTab({ data, cats, yr, cadInr, showInr, onSelectMonth, lims }) {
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
        <ResponsiveContainer width="100%" height={190}>
          <BarChart data={chartData} barSize={11} barCategoryGap="18%">
            <XAxis dataKey="name" tick={{ fill:"var(--aa-text3)", fontSize:9, fontFamily:"Inter,system-ui,sans-serif" }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill:"var(--aa-text3)", fontSize:9, fontFamily:"Inter,system-ui,sans-serif" }} axisLine={false} tickLine={false} tickFormatter={v => fS(v)} width={46} />
            <Tooltip contentStyle={{ background:"var(--aa-bg2)", border:"1px solid var(--aa-border2)", borderRadius:10, fontSize:12, fontFamily:"Inter,system-ui,sans-serif" }} formatter={v => fC(v)} cursor={{ fill:"rgba(255,255,255,.04)" }} />
            <Bar dataKey="Income"   fill="var(--aa-acc-earn)" radius={[4,4,0,0]} />
            <Bar dataKey="Expense"  fill="var(--aa-acc-exp)"  radius={[4,4,0,0]} />
            <Bar dataKey="Invested" fill="var(--aa-acc-inv)"  radius={[4,4,0,0]} />
          </BarChart>
        </ResponsiveContainer>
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
function PortfolioTab({ port, portSum, cadInr, showInr, onSetPort, livePrices, onFetchLive, liveLoading, liveFetchTs, cfg }) {
  const baseCur = (cfg?.baseCur || "CAD").toUpperCase();
  const defMkt = CURRENCY_MARKET_DEFAULTS[baseCur]?.market || "TSE";
  const defEx  = CURRENCY_MARKET_DEFAULTS[baseCur]?.tickerEx || "SHOP";
  const defName= CURRENCY_MARKET_DEFAULTS[baseCur]?.nameEx || "Company Name";
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name:"", cur:baseCur, market:defMkt, ticker:"", pos:"", avg:"", price:"" });
  const [detail, setDetail] = useState(null);
  const [editForm, setEditForm] = useState(null);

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
    const newPort = [...port, { name:form.name, cur, ticker, market, pos, avg, price, mvCAD:mv2*rate, buyCAD:buy*rate, profit:pl*rate, pct:buy>0?(pl/buy)*100:0 }];
    onSetPort(newPort);
    setForm({ name:"", cur:baseCur, market:defMkt, ticker:"", pos:"", avg:"", price:"" });
    setShowAdd(false);
    if (ticker) setTimeout(() => onFetchLive && onFetchLive(), 500);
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
      {/* Summary */}
      <div style={{ background:"var(--aa-card)", border:"1px solid var(--aa-border)", borderRadius:18, padding:18, marginBottom:12 }}>
        <div style={{ fontSize:10, fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", color:"var(--aa-text3)", marginBottom:6 }}>Total Portfolio</div>
        <div style={{ fontSize:28, fontWeight:800, color:"var(--aa-text)", fontFamily:"'Inter',system-ui,sans-serif" }}>{fC(mv)}</div>
        {showInr && cadInr && <div style={{ fontSize:11, color:"var(--aa-text3)", fontFamily:"monospace", marginTop:1 }}>{fI(mv,cadInr)}</div>}
        <div style={{ display:"flex", gap:20, marginTop:14 }}>
          {[["Total P&L", fC(profit), profit>=0?"var(--aa-acc-earn)":"var(--aa-acc-exp)"], ["Return", (profit>=0?"+":"")+pct.toFixed(2)+"%", profit>=0?"var(--aa-acc-earn)":"var(--aa-acc-exp)"]].map(([l,v,c]) => (
            <div key={l}>
              <div style={{ fontSize:10, fontWeight:700, textTransform:"uppercase", color:"var(--aa-text3)", marginBottom:3 }}>{l}</div>
              <div style={{ fontSize:18, fontWeight:800, color:c, fontFamily:"'Inter',system-ui,sans-serif" }}>{v}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:4 }}>
        <div style={{ fontSize:9, fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", color:"var(--aa-text3)", paddingTop:10 }}>{port.length} Holdings</div>
        {port.some(p=>p.ticker) && (
          <div style={{ display:"flex", flexDirection:"column", alignItems:"flex-end", gap:2 }}>
            {liveFetchTs && <div style={{ fontSize:8, color:"var(--aa-text4)" }}>Updated {new Date(liveFetchTs).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}</div>}
            <button onClick={() => !liveLoading && onFetchLive && onFetchLive()} style={{ background:"var(--aa-bg2)", border:"1px solid var(--aa-border2)", borderRadius:8, padding:"4px 10px", color: liveLoading?"var(--aa-text3)":"var(--aa-acc-earn)", fontSize:10, fontWeight:700, cursor: liveLoading?"not-allowed":"pointer", fontFamily:"inherit" }}>
              {liveLoading ? "Fetching…" : "↻ Refresh"}
            </button>
          </div>
        )}
      </div>
      <div style={{ background:"var(--aa-card)", border:"1px solid rgba(255,255,255,.06)", borderRadius:12, overflow:"hidden", marginBottom:12 }}>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 68px 58px", padding:"7px 12px", background:"var(--aa-bg2)", borderBottom:"1px solid rgba(255,255,255,.05)" }}>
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

      <button onClick={() => setShowAdd(!showAdd)} style={{ display:"flex", alignItems:"center", gap:8, padding:"10px 12px", background:"transparent", border:"1px dashed var(--aa-border2)", borderRadius:12, cursor:"pointer", color:"var(--aa-text2)", fontSize:12, fontWeight:500, width:"100%", marginBottom:12, fontFamily:"inherit" }}>
        ＋ Add holding manually
      </button>

      {/* Add form */}
      {showAdd && (
        <Card style={{ border:"1px solid var(--aa-border2)" }}>
          <div style={{ fontSize:13, fontWeight:700, marginBottom:12, color:"var(--aa-text)" }}>Add Holding</div>
          {[["name",`Name (e.g. ${defName})`,"text"],["cur",`Currency (${baseCur})`,"text"],["market",`Exchange (e.g. ${defMkt}) — optional`,"text"],["ticker",`Ticker (e.g. ${defEx}) — for live price`,"text"],["pos","Units / Shares","number"],["avg","Avg buy price","number"],["price","Current / buy price (required if no ticker)","number"]].map(([k,ph,type]) => (
            <input key={k} type={type} placeholder={ph} value={form[k]} onChange={e=>setForm(f=>({...f,[k]:e.target.value}))}
              style={{ width:"100%", padding:"9px 12px", background:"var(--aa-input)", border:"1px solid var(--aa-border2)", borderRadius:9, color:"var(--aa-text)", fontFamily:"inherit", fontSize:13, outline:"none", marginBottom:8 }}
            />
          ))}
          <div style={{ display:"flex", gap:8 }}>
            <button onClick={addHolding} style={{ flex:1, padding:11, borderRadius:10, border:"none", cursor:"pointer", fontSize:13, fontWeight:700, color:"#000", background:"var(--aa-acc-earn)", fontFamily:"inherit" }}>Add</button>
            <button onClick={() => setShowAdd(false)} style={{ flex:1, padding:11, borderRadius:10, border:"1px solid var(--aa-border2)", cursor:"pointer", fontSize:13, fontWeight:700, color:"var(--aa-text2)", background:"var(--aa-card2)", fontFamily:"inherit" }}>Cancel</button>
          </div>
        </Card>
      )}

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

function Toggle({ on, onClick }) {
  return (
    <button onClick={onClick} style={{ width:42, height:24, background: on?"var(--aa-acc-earn)":"var(--aa-border2)", borderRadius:12, position:"relative", cursor:"pointer", border:"none", transition:"background .3s", flexShrink:0 }}>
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

function FamilySharingCard({ user, googleToken, onReloadUserData, showToast, onSwitchWorkspace, onRefreshAvailable }) {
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
      await inviteFamilyMember(googleToken, snap, em, inviteRole);
      setInviteEmail("");
      showToast(`Invited ${em} ✓`);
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
        <div style={{ fontSize:12, color:"var(--aa-text3)" }}>Sign in with Google to use family sharing.</div>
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

function SettingsTab({ cfg, cadInr, showInr, onToggleInr, onSaveCfg, onLogout, onClear, onExport, onImport, user, theme, onToggleTheme, onFetchFX, showToast, googleToken, onReloadUserData, onSwitchWorkspace, onRefreshAvailableFamilies }) {
  const importInputRef = useRef(null);
  const [editCfg,        setEditCfg]        = useState(false);
  const [bioEnabled,     setBioEnabled]     = useState(false);
  const [bioAvail,       setBioAvail]       = useState(false);
  const [showChangePwd,  setShowChangePwd]  = useState(false);
  const [curPwd,         setCurPwd]         = useState("");
  const [newPwd,         setNewPwd]         = useState("");
  const [cnfPwd,         setCnfPwd]         = useState("");
  const [pwdChangeErr,   setPwdChangeErr]   = useState("");
  const [editPersonal,   setEditPersonal]   = useState(false);
  const [pDob,           setPDob]           = useState(cfg?.dob || "");
  const [pSpouse,        setPSpouse]        = useState(cfg?.spouseName || "");
  const [pMarried,       setPMarried]       = useState(!!(cfg?.spouseName));

  useEffect(() => {
    checkBiometryAvailable().then(ok => setBioAvail(ok));
    Preferences.get({ key: BIO_CRED_KEY }).then(({ value }) => setBioEnabled(!!value));
  }, []);

  async function handleChangePwd() {
    if (!curPwd) { setPwdChangeErr("Enter your current password"); return; }
    if (newPwd.length < 6) { setPwdChangeErr("New password must be at least 6 characters"); return; }
    if (newPwd !== cnfPwd) { setPwdChangeErr("Passwords don't match"); return; }
    try {
      const { value: storedHash } = await Preferences.get({ key: PWD_KEY_USER(user) });
      const inputHash   = await hashPwd(curPwd);
      const defaultHash = await hashPwd(DEFAULT_PWD);
      if (storedHash ? (inputHash !== storedHash) : (inputHash !== defaultHash)) {
        setPwdChangeErr("Current password is incorrect"); return;
      }
      await Preferences.set({ key: PWD_KEY_USER(user), value: await hashPwd(newPwd) });
      setShowChangePwd(false);
      setCurPwd(""); setNewPwd(""); setCnfPwd(""); setPwdChangeErr("");
      showToast("Password updated ✓");
    } catch { setPwdChangeErr("Error — try again"); }
  }
  const [familyEdit, setFamilyEdit] = useState(false);
  const [familyName, setFamilyName] = useState(cfg?.familyName || "");
  const [nameEdit, setNameEdit] = useState(false);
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
      <SLabel>Account</SLabel>
      <Card style={{ marginBottom:8 }}>
        <div style={{ display:"flex", alignItems:"center", gap:12 }}>
          <div style={{ width:46, height:46, borderRadius:"50%", background:"linear-gradient(135deg,#00c878,#3b8bf0)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:18, fontWeight:800, color:"#000", flexShrink:0 }}>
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
            <div style={{ fontSize:11, fontWeight:700, color:"var(--aa-text3)", marginBottom:10 }}>EDIT PERSONAL INFO</div>
            <div style={{ fontSize:11, color:"var(--aa-text4)", marginBottom:4 }}>DATE OF BIRTH</div>
            <input type="date" value={pDob} onChange={e => setPDob(e.target.value)}
              style={{ width:"100%", padding:"9px 12px", borderRadius:9, border:"1px solid var(--aa-border2)", background:"var(--aa-input)", color:"var(--aa-text)", fontFamily:"inherit", fontSize:13, outline:"none", marginBottom:10, boxSizing:"border-box" }} />
            <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:10 }}>
              <div style={{ fontSize:12, color:"var(--aa-text2)", fontWeight:500 }}>Married</div>
              <Toggle on={pMarried} onClick={() => { setPMarried(m => !m); if(pMarried) setPSpouse(""); }} />
            </div>
            {pMarried && (
              <>
                <div style={{ fontSize:11, color:"var(--aa-text4)", marginBottom:4 }}>SPOUSE NAME</div>
                <input value={pSpouse} onChange={e => setPSpouse(e.target.value)} placeholder="Spouse name"
                  style={{ width:"100%", padding:"9px 12px", borderRadius:9, border:"1px solid var(--aa-border2)", background:"var(--aa-input)", color:"var(--aa-text)", fontFamily:"inherit", fontSize:13, outline:"none", marginBottom:10, boxSizing:"border-box" }} />
              </>
            )}
            <div style={{ display:"flex", gap:8 }}>
              <button onClick={() => { onSaveCfg({ ...cfg, dob: pDob, spouseName: pMarried ? pSpouse.trim() : "" }); setEditPersonal(false); showToast("Saved ✓"); }}
                style={{ flex:1, padding:"9px 0", borderRadius:10, border:"none", background:"var(--aa-acc-earn)", color:"#000", fontSize:13, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>Save</button>
              <button onClick={() => setEditPersonal(false)}
                style={{ padding:"9px 14px", borderRadius:10, border:"1px solid var(--aa-border2)", background:"transparent", color:"var(--aa-text3)", fontSize:13, cursor:"pointer", fontFamily:"inherit" }}>Cancel</button>
            </div>
          </div>
        )}
      </Card>

      <SLabel>Currency</SLabel>
      {/* Base currency — country selector */}
      <Card style={{ marginBottom:8 }}>
        <div style={{ fontSize:11, fontWeight:700, color:"var(--aa-text3)", letterSpacing:.5, marginBottom:8 }}>YOUR COUNTRY</div>
        <select value={selectedCountry} onChange={e => applyCountry(e.target.value)}
          style={{ width:"100%", padding:"10px 12px", background:"var(--aa-input)", border:"1px solid var(--aa-border2)", borderRadius:10, color:"var(--aa-text)", fontFamily:"inherit", fontSize:13, fontWeight:600, outline:"none", marginBottom:12, appearance:"none", WebkitAppearance:"none", cursor:"pointer" }}>
          {Object.keys(COUNTRY_CURRENCIES).map(c => (
            <option key={c} value={c} style={{ background:"var(--aa-bg2)" }}>
              {c}{COUNTRY_CURRENCIES[c] ? ` — ${COUNTRY_CURRENCIES[c]}` : ""}
            </option>
          ))}
        </select>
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

      <SLabel>Security</SLabel>
      <Card style={{ padding:"4px 14px", marginBottom:8 }}>
        {bioAvail ? (
          <SettingRow
            label="Biometric unlock"
            sub={bioEnabled ? "Face ID / Touch ID enabled — active on lock screen" : "Unlock with Face ID or fingerprint"}
            right={
              <Toggle on={bioEnabled} onClick={async () => {
                if (bioEnabled) {
                  await Preferences.remove({ key: BIO_CRED_KEY });
                  setBioEnabled(false);
                  showToast("Biometric unlock disabled");
                } else {
                  try {
                    await registerBiometric(user);
                    setBioEnabled(true);
                    showToast("Biometric unlock enabled ✓");
                  } catch(e) {
                    showToast(e?.message?.includes("cancel") ? "Cancelled" : "Setup failed — ensure Face ID / Touch ID is configured on this device");
                  }
                }
              }} />
            }
          />
        ) : (
          <SettingRow
            label="Biometric unlock"
            sub={Capacitor.isNativePlatform()
              ? "Not available on this device"
              : "Not available — requires Touch ID / Face ID or Windows Hello on HTTPS"}
            right={null}
          />
        )}
        <SettingRow
          label="Change Password"
          sub="Update your ZyncFin login password"
          right={
            <button onClick={() => { setShowChangePwd(true); setPwdChangeErr(""); setCurPwd(""); setNewPwd(""); setCnfPwd(""); }}
              style={{ padding:"6px 14px", borderRadius:8, border:"1px solid var(--aa-border2)", background:"transparent", color:"var(--aa-text2)", fontSize:12, fontWeight:600, cursor:"pointer", fontFamily:"inherit" }}>
              Change
            </button>
          }
        />
      </Card>

      {/* Change Password Sheet */}
      {showChangePwd && (
        <div style={{ position:"fixed", inset:0, background:"rgba(0,0,0,.72)", zIndex:300, display:"flex", alignItems:"flex-end" }} onClick={() => setShowChangePwd(false)}>
          <div onClick={e => e.stopPropagation()} style={{ background:"var(--aa-bg2)", width:"100%", borderRadius:"22px 22px 0 0", padding:"24px 24px", paddingBottom:"calc(32px + env(safe-area-inset-bottom, 0px))", border:"1px solid var(--aa-border)" }}>
            <div style={{ fontSize:17, fontWeight:800, marginBottom:4 }}>Change Password</div>
            <div style={{ fontSize:12, color:"var(--aa-text3)", marginBottom:20 }}>New password must be at least 6 characters</div>
            {[
              [curPwd, setCurPwd, "Current password"],
              [newPwd, setNewPwd, "New password"],
              [cnfPwd, setCnfPwd, "Confirm new password"],
            ].map(([val, setter, ph]) => (
              <input key={ph} type="password" placeholder={ph} value={val}
                onChange={e => { setter(e.target.value); setPwdChangeErr(""); }}
                autoCapitalize="none" autoCorrect="off" autoComplete="off"
                style={{ width:"100%", padding:"13px 16px", borderRadius:12, border:"1px solid var(--aa-border2)", background:"var(--aa-input)", color:"var(--aa-text)", fontSize:16, fontFamily:"inherit", outline:"none", marginBottom:10, boxSizing:"border-box" }}
              />
            ))}
            {pwdChangeErr && <div style={{ color:"#e05068", fontSize:12, marginBottom:10, fontWeight:500 }}>{pwdChangeErr}</div>}
            <button onClick={handleChangePwd}
              style={{ width:"100%", padding:"14px 0", borderRadius:14, border:"none", cursor:"pointer", fontSize:15, fontWeight:700, color:"#000", background:"linear-gradient(135deg,#00c878,#00b06a)" }}>
              Save Password
            </button>
          </div>
        </div>
      )}

      <SLabel>Auto-lock</SLabel>
      <Card style={{ padding:"4px 14px", marginBottom:8 }}>
        <div style={{ padding:"11px 0" }}>
          <div style={{ fontSize:13, fontWeight:600, marginBottom:2 }}>Lock app after inactivity</div>
          <div style={{ fontSize:11, color:"var(--aa-text3)", marginBottom:10 }}>
            Re-auth required if the app sits idle this long.
          </div>
          <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
            {[[5,"5 min"],[15,"15 min"],[30,"30 min"],[60,"1 hour"],[0,"Never"]].map(([m,label]) => {
              const cur = cfg?.inactivityMin ?? 20;
              const on = cur === m;
              return (
                <button key={m} onClick={() => onSaveCfg({ ...cfg, inactivityMin: m })}
                  style={{ padding:"7px 12px", borderRadius:9, border:`1.5px solid ${on?"var(--aa-acc-inv)":"var(--aa-border2)"}`, background: on?"rgba(59,139,240,.10)":"transparent", color: on?"var(--aa-acc-inv)":"var(--aa-text2)", fontSize:12, fontWeight:on?700:500, cursor:"pointer", fontFamily:"inherit" }}>
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      <SLabel>Data</SLabel>
      <Card style={{ padding:"4px 14px", marginBottom:8 }}>
        <SettingRow label="Export backup" sub="Download a JSON snapshot of all your data" right={
          <button onClick={onExport} style={{ background:"transparent", border:"1px solid var(--aa-border2)", borderRadius:8, padding:"6px 14px", color:"var(--aa-text2)", fontSize:12, fontWeight:600, cursor:"pointer", fontFamily:"inherit" }}>Export</button>
        } />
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

      <SLabel>Family Sharing</SLabel>
      <FamilySharingCard user={user} googleToken={googleToken} onReloadUserData={onReloadUserData} showToast={showToast} onSwitchWorkspace={onSwitchWorkspace} onRefreshAvailable={onRefreshAvailableFamilies} />

      <SLabel>Account</SLabel>
      <Card style={{ padding:"4px 14px", marginBottom:8 }}>
        <SettingRow label="Sign Out" sub={`Signed in as ${user}`} right={
          <button onClick={onLogout} style={{ background:"rgba(224,80,104,.08)", border:"1px solid rgba(224,80,104,.22)", borderRadius:8, padding:"6px 14px", color:"#e05068", fontSize:12, fontWeight:600, cursor:"pointer", fontFamily:"inherit" }}>Sign out</button>
        } />
      </Card>

      <div style={{ textAlign:"center", padding:"20px 0 8px", color:"var(--aa-text4)", fontSize:11 }}>
        ZyncFin · v{APP_VERSION}
      </div>
    </div>
  );
}

// ─── ADD CATEGORY MODAL ───────────────────────────────────────────────────────
const _selStyle = { flex:1, padding:"9px 10px", background:"var(--aa-input)", border:"1px solid var(--aa-border2)", borderRadius:11, color:"var(--aa-text)", fontFamily:"inherit", fontSize:13, outline:"none", appearance:"none", WebkitAppearance:"none" };

function AddCatModal({ sec, onAdd, onClose }) {
  const [form, setForm]       = useState({ icon:"", name:"", lim:"" });
  const [hasLim, setHasLim]   = useState(false);
  const [hasPeriod, setHasPeriod] = useState(false);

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
    onAdd(sec, { k:"c_"+Date.now(), n:form.name.trim(), i:form.icon.trim()||"📌", lim, period });
  }

  function Checkbox({ checked, onToggle, label }) {
    return (
      <button onClick={onToggle} style={{ display:"flex", alignItems:"center", gap:8, background:"none", border:"none", cursor:"pointer", padding:"4px 0", fontFamily:"inherit" }}>
        <div style={{ width:18, height:18, borderRadius:5, border:`2px solid ${checked ? "var(--aa-acc-inv)" : "var(--aa-border2)"}`, background: checked ? "var(--aa-acc-inv)" : "transparent", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0, transition:"all .15s" }}>
          {checked && <span style={{ color:"#000", fontSize:11, fontWeight:800, lineHeight:1 }}>✓</span>}
        </div>
        <span style={{ fontSize:13, fontWeight:600, color: checked ? "var(--aa-text)" : "var(--aa-text2)" }}>{label}</span>
      </button>
    );
  }

  return (
    <div onClick={onClose} style={{ position:"absolute", inset:0, background:"rgba(0,0,0,.78)", zIndex:60, display:"flex", alignItems:"flex-end" }}>
      <div onClick={e=>e.stopPropagation()} style={{ background:"var(--aa-bg3)", borderRadius:"20px 20px 0 0", padding:"18px 20px 32px", width:"100%", border:"1px solid rgba(255,255,255,.08)", borderBottom:"none" }}>
        <div style={{ width:34, height:4, background:"var(--aa-border2)", borderRadius:2, margin:"0 auto 14px" }} />
        <div style={{ fontSize:16, fontWeight:800, marginBottom:4 }}>Add to {labels[sec]}</div>
        <div style={{ fontSize:12, color:"var(--aa-text2)", marginBottom:16, lineHeight:1.6 }}>New category saves locally and syncs to your Sheet automatically.</div>

        {[["icon","Emoji icon (e.g. 🏦)"],["name","Category name"]].map(([k,ph]) => (
          <input key={k} placeholder={ph} value={form[k]} onChange={e=>setForm(f=>({...f,[k]:e.target.value}))}
            style={{ width:"100%", padding:"10px 12px", background:"var(--aa-input)", border:"1px solid var(--aa-border2)", borderRadius:11, color:"var(--aa-text)", fontFamily:"inherit", fontSize:13, outline:"none", marginBottom:9, boxSizing:"border-box" }}
          />
        ))}

        {/* Invest-only options */}
        {sec === "inv" && (
          <>
            {/* Yearly limit */}
            <div style={{ marginBottom:9 }}>
              <Checkbox checked={hasLim} onToggle={() => { setHasLim(v => !v); setForm(f => ({ ...f, lim:"" })); }} label="Set yearly contribution limit" />
              {hasLim && (
                <div style={{ marginTop:8 }}>
                  <div style={{ display:"flex", alignItems:"center", background:"var(--aa-input)", border:"1px solid var(--aa-border2)", borderRadius:11, overflow:"hidden" }}>
                    <span style={{ padding:"10px 10px 10px 14px", fontSize:14, fontWeight:700, color:"var(--aa-text2)" }}>$</span>
                    <input
                      type="number" inputMode="numeric" min="0" placeholder="e.g. 7000"
                      value={form.lim} onChange={e => setForm(f => ({ ...f, lim:e.target.value }))}
                      style={{ flex:1, padding:"10px 12px 10px 0", background:"transparent", border:"none", color:"var(--aa-text)", fontFamily:"monospace", fontSize:14, fontWeight:700, outline:"none" }}
                    />
                  </div>
                  <div style={{ fontSize:10, color:"var(--aa-text3)", marginTop:5, lineHeight:1.5 }}>
                    Shows a progress bar &amp; remaining balance — like TFSA, FHSA, RRSP
                  </div>
                </div>
              )}
            </div>

            {/* Contribution year period */}
            <div style={{ marginBottom:9 }}>
              <Checkbox checked={hasPeriod} onToggle={() => setHasPeriod(v => !v)} label="Set contribution year period" />
              {hasPeriod && (
                <div style={{ marginTop:8 }}>
                  <div style={{ fontSize:11, fontWeight:600, color:"var(--aa-text3)", marginBottom:6 }}>Start period</div>
                  <div style={{ display:"flex", gap:8, marginBottom:8 }}>
                    <select value={startMo} onChange={e => setStartMo(Number(e.target.value))} style={_selStyle}>
                      {MONTHS.map((m, i) => <option key={i} value={i}>{m}</option>)}
                    </select>
                    <select value={startYr} onChange={e => setStartYr(Number(e.target.value))} style={_selStyle}>
                      {yearOpts.map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                  </div>
                  <div style={{ display:"flex", alignItems:"center", gap:6, padding:"8px 12px", background:"var(--aa-odk-card)", border:"1px solid var(--aa-odk-border)", borderRadius:9 }}>
                    <span style={{ fontSize:11, color:"var(--aa-text3)" }}>Period:</span>
                    <span style={{ fontSize:12, fontWeight:700, fontFamily:"monospace", color:"var(--aa-acc-inv)" }}>
                      {MONTHS[startMo]} {startYr} → {MONTHS[endMo]} {endYr}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        <button onClick={handleAdd}
          style={{ width:"100%", padding:13, borderRadius:12, border:"none", cursor:"pointer", fontSize:14, fontWeight:700, color:"#000", background:"var(--aa-acc-earn)", fontFamily:"inherit", marginTop:4 }}>
          Add Category
        </button>
        <button onClick={onClose} style={{ width:"100%", padding:12, borderRadius:12, border:"1px solid var(--aa-border2)", cursor:"pointer", fontSize:13, fontWeight:700, color:"var(--aa-text2)", background:"var(--aa-card2)", fontFamily:"inherit", marginTop:8 }}>Cancel</button>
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

async function checkBiometryAvailable() {
  try {
    const info = await BiometricAuth.checkBiometry();
    return info.isAvailable;
  } catch { return false; }
}

async function registerBiometric(userId) {
  // Native biometric: just verify the user can authenticate, then store the userId as enabled
  await BiometricAuth.authenticate({
    reason: "Confirm your identity to enable biometric login",
    cancelTitle: "Cancel",
    allowDeviceCredential: false,
  });
  await Preferences.set({ key: BIO_CRED_KEY, value: JSON.stringify({ userId }) });
}

async function authenticateBiometric() {
  const { value } = await Preferences.get({ key: BIO_CRED_KEY });
  const stored = value ? JSON.parse(value) : null;
  if (!stored?.userId) throw new Error("No biometric registered");
  await BiometricAuth.authenticate({
    reason: "Unlock ZyncFin",
    cancelTitle: "Cancel",
    allowDeviceCredential: false,
  });
  return stored.userId;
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
function _normalizeIntent(lower) {
  return lower.split(/\s+/).map(w => {
    if (w.length < 4) return w;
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
  const DELETE_ONLY_RE = /\b(clear|undo|reset|delete|zero)\b/;
  const hasSubtractVerb = SUBTRACT_RE.test(lower);
  const hasAmount = /\d/.test(lower);

  // Pure delete (no amount, uses clear/undo/reset/delete/zero or remove-without-amount)
  const isDelete = (DELETE_ONLY_RE.test(lower) || (hasSubtractVerb && !hasAmount)) &&
    !/\b(add|log|record|set|update|put)\b/.test(lower);

  const hasAction = /\b(add|set|record|log|enter|update|change|put|save|track|spent|pay|paid|invest|deposited|received|got|transferred|contributed|bought|charged|deducted|maxed|deposit|replace|correct|fix|edit)\b/.test(lower);
  const hasAssign = /\b(is|was|=)\b/.test(lower);
  const hasPlus   = /\+\s*\d/.test(lower);

  if (isDelete) {
    const hint = lower
      .replace(/\b(clear|undo|reset|delete|remove|zero|reduce|subtract|deduct|decrease|withdraw|take|cut|lower|out|made|a|mistake|wrong|amount|that|the|entry|for|my|our)\b/g," ")
      .replace(/\s+/g," ").trim();
    return { amount: 0, categoryHint: hint, isDelete: true };
  }

  // Subtract intent: "reduce 1000 from rent", "minus 500 saru credit card", "remove 1000 from X"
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
  if (!amount || amount <= 0 || amount > 1_000_000_000) return null;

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

function resolveN(name, spouseName) {
  if (!spouseName) return name;
  return name.replace(/\bSpouse\b/g, spouseName);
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

function _getSmartReminders(data, cats, nowYr, nowMo) {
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

function ZyncBotIcon({ size = 24 }) {
  // Z shape: top bar → diagonal → smile arc at bottom; two eye dots
  return (
    <svg width={size} height={size * 26 / 24} viewBox="0 0 24 26" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M3 5 H21 L3 19 Q12 26.5 21 19"
        stroke="#000" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"
      />
      <circle cx="7"  cy="8.2" r="1.35" fill="#000" />
      <circle cx="17" cy="8.2" r="1.35" fill="#000" />
    </svg>
  );
}

function ChatTab({ data, cats, yr, mo, onSetData, onSetDataFor, cfg, user, lims, onSetLim, onSetYr, onSetMo, messages, onSetMessages, onClose, port, onSetPort, cadInr, onAddCat, onDeleteCat }) {
  const displayName  = cfg?.displayName  || (user || "").split("@")[0] || "friend";
  const spouseName   = cfg?.spouseName   || "";
  const [input, setInput] = useState("");
  const [pendingSlot, setPendingSlot] = useState(null);
  const [chipPage, setChipPage] = useState(0);
  const bottomRef = useRef(null);
  const inputRef  = useRef(null);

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

  // Shuffle chip pool once per session using login timestamp as seed
  const shuffledChips = useRef(null);
  if (!shuffledChips.current) {
    const seed = Date.now() & 0xffffff;
    const chipPool = [
      "How am I doing?", "Show expenses", "Income summary", "Spending trend",
      "Add portfolio", "Add category", "Delete category", "What does this app do?",
      "Show investments", "6 month overview", "Yearly summary",
      ...acctChips,
      "Tell me a joke", "Motivate me", "Net worth", "Show savings",
      "How to use this app?", "What can you do?",
      "Quarterly breakdown", "Q1 summary", "Budget health",
      "Who earns more?", "Compare our income", "Daily spending",
      "Investment allocation", "Where is my money invested?",
      "Tax estimate", "How much money do I have?",
      "Can I afford 500?", "Savings goal progress",
      "Rolling 3-month average", "Total debt", "Debt to income ratio",
      "Compare last 2 months", "Monthly average expenses",
      "What should I log?", "Reminders", "Compare March vs April",
    ];
    shuffledChips.current = _shuffleSeeded(chipPool, seed);
  }
  const CHIPS_PER_PAGE = 3;

  // Tracks the user's most recent data write so "undo" can revert it.
  const lastWriteRef = useRef(null);

  // Wraps a data write so we capture the previous value first — used by every
  // bot action that mutates entries.
  function _commitWrite(yr2, mo2, sec, k, newVal, label) {
    const prev = String(getMD(data, yr2, mo2)?.[sec]?.[k] ?? "");
    lastWriteRef.current = { yr: yr2, mo: mo2, sec, k, prev, label };
    onSetDataFor(yr2, mo2, sec, k, newVal);
  }

  useEffect(() => {
    const greetedKey = `aaFamGreeted_${user}`;
    const alreadyGreeted = ls.get(greetedKey);
    const longText = `Hey ${displayName}! 👋 I'm **ZyncBot**, your ZyncFin assistant.\n\nI can:\n• **Add entries** — "${salEx}" or "${expName} 2300"\n• **Change values** — "change ${expName} to 2360" or "set ${invEx}"\n• **Query** — "how much is ${_eName(expCat2) || expName}?" or "${invName} balance"\n• **Analyze** — "how am I doing?" or "show expenses"\n• **Trends** — "spending trend" or "6 month overview"\n• **Delete** — "clear ${expName}" or "undo ${invName}"\n• **Limits** — ${invCat ? `"${invName} room"` : `"show investments"`}\n• **Undo** — say "undo" to revert your last entry\n• **Just chat** — say hi or ask for a joke 😄`;
    const shortText = `Hey ${displayName} 👋 — what can I help with? Try "${expName} 2300", "how am I doing?", or "undo".`;
    const greeting = { role:"ai", isGreeting:true, text: alreadyGreeted ? shortText : longText, ts: Date.now() };
    onSetMessages(prev => {
      const existing = prev || [];
      if (existing.some(m => m.isGreeting)) return existing; // already greeted in this session
      return [greeting, ...existing];
    });
    if (!alreadyGreeted) ls.set(greetedKey, true);
  }, []);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  function processAndSend(text) {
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

    // ── Greeting
    if (/^(hi|hello|hey|yo|sup|howdy|hiya|morning|evening|afternoon|noon|night|wake\s+up|greetings|namaste|bonjour|hola|ciao|ola|salut|konnichiwa|shalom)\b/.test(lower) ||
        /^good\s+(morning|afternoon|evening|night|noon|day)\b/.test(lower) ||
        /^(gn|g\.n\.|good\s*night)\b/.test(lower))
      return { text: _pickRandom(CHAT_GREETINGS) };

    // ── Date / time queries
    if (/\b(what.*day|today.*date|date.*today|what.*date|what.*today|what day|current date|today is|day today|what time|current time)\b/.test(lower) ||
        /^(date|time|today|day)$/.test(lower)) {
      const days = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
      const d = NOW;
      const dayName = days[d.getDay()];
      const dateStr = `${dayName}, ${MONTHS_FULL[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
      return { text: `📅 Today is **${dateStr}**` };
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
      const _rangeRe = new RegExp(`\\b(${_allMPat2})\\b\\s*(?:to|through|thru|-|till|until)\\s*\\b(${_allMPat2})\\b`,"i");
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
              .replace(/\b(add|log|record|set|put|in|to|for|this|year|month)\b/g, " ")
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
    if (/\b(what.*log|should i log|what.*add.*today|reminders?|remind me|to.*do.*list|pending.*entries?|missing.*entries?|what.*missing|not.*logged|haven.*logged)\b/.test(lower) &&
        !/\b(add|set|record)\b/.test(lower)) {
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
    if (/\b(how.*doing|status|report|summary|overview|snapshot|how.*financ|wealth|net worth|balance\s*check|money\s*check|savings?\s*rate|saving\s*rate|financial\s*health|financial\s*status|financial\s*summary|overall|big\s*picture)\b/.test(lower) &&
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
    if ((/\b(who earns more|who makes more|whose salary is higher|whose income is more|whose salary|whose income)\b/.test(lower) ||
         (/\b(salary|income|earn)\b/.test(lower) && /\bvs\b/.test(lower) && /\b(spouse|wife|husband|partner|my|our)\b/.test(lower)) ||
         (/\b(compare|comparison)\b/.test(lower) && /\b(salary|income|earnings?)\b/.test(lower) && /\b(spouse|wife|husband|partner|both|our)\b/.test(lower)) ||
         (/\b(compare|comparison)\b/.test(lower) && /\b(our|both)\b/.test(lower) && /\b(income|salary|earn)\b/.test(lower))) &&
        !/\b(add|log|record|set)\b/.test(lower)) {
      if (!spouseName) return { text: `I don't have a spouse configured. Add one in **Settings → Personal Info**.` };
      const pmd = getMD(data, tYr, tMo);
      let myEarn = 0, spEarn = 0, sharedEarn = 0;
      (cats.earn || []).forEach(c => {
        const v = parseFloat(pmd?.earn?.[c.k] || 0);
        if (_isSpouseCat(c)) spEarn += v;
        else if (myEx && c.k.toLowerCase().startsWith(myEx)) myEarn += v;
        else sharedEarn += v;
      });
      const pTotal = myEarn + spEarn + sharedEarn;
      const myPct  = pTotal > 0 ? Math.round((myEarn / pTotal) * 100) : 0;
      const spPct  = pTotal > 0 ? Math.round((spEarn / pTotal) * 100) : 0;
      const leader = myEarn >= spEarn ? displayName : spouseName;
      let msg = `💰 **Income Comparison — ${moLabel}**\n\n`;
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
      // Detect person name from query words — match against first word of known category keys
      const catKeyPrefixes = [...new Set([...(cats.earn||[]),...(cats.exp||[]),...(cats.inv||[])].map(c => c.k.split("_")[0]).filter(p => p.length > 1))];
      const personMatch = catKeyPrefixes.find(p => lower.includes(p)) || null;
      const allSecs = [...(cats.earn||[]), ...(cats.exp||[]), ...(cats.inv||[])];
      const matches = allSecs.filter(c =>
        c.k.includes(accountType) && (!personMatch || c.k.startsWith(personMatch))
      );
      if (matches.length) {
        const personLabel = personMatch ? ` — ${personMatch.charAt(0).toUpperCase() + personMatch.slice(1)}` : "";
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
      return { text: `I couldn't find a ${accountType.toUpperCase()} account${person ? " for " + person : ""}. Check your categories in Settings.` };
    }

    // ── Account balance shorthand: "TFSA", "TFSA balance", "show TFSA", "saru RRSP", "saru TFSA this year"
    if (/\b(rrsp|tfsa|fhsa|ppf|lic|nps|epf|401k|pension|resp|529|ssy|isa|sipp|ulip|elss|roth|hsa)\b/.test(lower) &&
        !/\b(add|log|record|set|invest|pay|reduce|change|update)\b/.test(lower) && !/\d/.test(lower)) {
      const accountType = lower.includes("rrsp") ? "rrsp" : lower.includes("fhsa") ? "fhsa" : lower.includes("ppf") ? "ppf" : lower.includes("lic") ? "lic" : lower.includes("nps") ? "nps" : lower.includes("epf") ? "epf" : lower.includes("401k") ? "401k" : lower.includes("pension") ? "pension" : lower.includes("resp") ? "resp" : lower.includes("529") ? "529" : lower.includes("ssy") ? "ssy" : lower.includes("sipp") ? "sipp" : lower.includes("isa") ? "isa" : lower.includes("ulip") ? "ulip" : lower.includes("elss") ? "elss" : lower.includes("roth") ? "roth" : lower.includes("hsa") ? "hsa" : "tfsa";
      const allSecs = [...(cats.earn||[]), ...(cats.exp||[]), ...(cats.inv||[])];
      // Person detection: fuzzy word match to handle typos like "sary" → "saru"
      const catKeyPrefixes = [...new Set(allSecs.map(c => c.k.split("_")[0]).filter(p => p.length > 2))];
      const personMatch = catKeyPrefixes.find(p =>
        lower.split(/\s+/).some(w => w.length >= 3 && _fuzzyScore(w, p) >= 0.80)
      ) || null;
      const matches = allSecs.filter(c => c.k.toLowerCase().includes(accountType) && (!personMatch || c.k.toLowerCase().startsWith(personMatch)));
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
      return { text: `I couldn't find a **${accountType.toUpperCase()}** account${personMatch ? ` for ${personMatch}` : ""}. Check your categories in **Settings → Categories**.` };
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

    // ── Set limit: "set saru tfsa limit 7000"
    if (/\b(set|update|change)\b/.test(lower) && /\b(limit|cap|max|ceiling)\b/.test(lower) && /\d/.test(lower)) {
      const amt = _parseAmt(lower) || 0;
      if (amt > 0) {
        const accountType = lower.includes("rrsp") ? "rrsp" : lower.includes("fhsa") ? "fhsa" : lower.includes("tfsa") ? "tfsa" : null;
        const allSecs = [...(cats.earn||[]), ...(cats.exp||[]), ...(cats.inv||[])];
        const catKeyPrefixes = [...new Set(allSecs.map(c => c.k.split("_")[0]).filter(p => p.length > 2))];
        // Fuzzy person matching to handle typos like "sary" → "saru"
        const personMatch = catKeyPrefixes.find(p =>
          lower.split(/\s+/).some(w => w.length >= 3 && _fuzzyScore(w, p) >= 0.80)
        ) || null;
        const candidates = accountType
          ? allSecs.filter(c => c.k.includes(accountType) && (!personMatch || c.k.startsWith(personMatch)))
          : null;
        const hint = lower.replace(/\b(set|update|change|limit|cap|max|ceiling|to|for|at)\b/g," ").replace(/\d[\d,.]*/g," ").replace(/\s+/g," ").trim();
        const catMatch = candidates?.[0] || _findCategoryForChat(hint, cats);
        if (catMatch && onSetLim) {
          const { startYr: sYr } = rrspYearRange(tYr, tMo);
          onSetLim(catMatch.k, sYr, amt);
          return { text: `✅ Set **${catMatch.n}** limit to **${fC(amt)}** for ${sYr}–${String(sYr+1).slice(-2)}.` };
        }
        return { text: `I couldn't find that account to set the limit. Try "set sri TFSA limit 7000" or "set saru FHSA limit 8000".` };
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

    // ── Parse entry / delete intent (substitute spouse references → spouse name first)
    const intentLower = spouseEx
      ? lower.replace(/\b(my\s+)?(wife|husband|better\s+half|spouse)\b/gi, spouseEx).replace(/\bmy\s+partner\b/gi, spouseEx)
      : lower;
    const entry = _parseEntryIntent(intentLower);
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
          // User named the spouse — must route to a spouse-owned cat
          const spouseHit = topMatches.find(_isSpouseCat);
          if (spouseHit) {
            catMatch = spouseHit;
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
        return { text: `I couldn't find that category to clear. Try "clear rent" or "undo sri salary".` };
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

    return { text: _pickRandom(_chatFallbacks(cats, spouseEx)) };
  }

  function handleSendText(text) {
    if (!text.trim()) return;
    setInput("");
    if (/^(clear|clear chat|clear messages|clear history)$/i.test(text.trim())) {
      onSetMessages([]);
      return;
    }
    const result = processAndSend(text.trim());
    onSetMessages(prev => [
      ...(prev || []),
      { role: "user", text: text.trim(), ts: Date.now() },
      { role: "ai",   text: result.text,  ts: Date.now() + 1 },
    ]);
    if (result.action) result.action();
  }

  const contextChips =
    pendingSlot?.type === "port_ticker"       ? ["AAPL", "RELIANCE", "Exit"] :
    pendingSlot?.type === "port_shares"       ? ["10 shares at 50", "25 shares at 200", "Exit"] :
    pendingSlot?.type === "port_market"       ? (() => {
      const uc = (cfg?.baseCur || "CAD").toUpperCase();
      const all = [["CAD","Canada"],["INR","India"],["USD","US"],["GBP","UK"]];
      const others = all.filter(([c]) => c !== uc).slice(0, 2).map(([,name]) => name);
      return ["Yes", ...others];
    })() :
    pendingSlot?.type === "cat_name"          ? ["Side Hustle", "Gym", "Exit"] :
    pendingSlot?.type === "cat_sec"           ? ["Earn", "Spend", "Invest"] :
    pendingSlot?.type === "disambig"          ? ["Mine", "Spouse", "Cancel"] :
    pendingSlot?.type === "cat_delete_confirm"? ["Yes, delete", "No, keep it"] :
    pendingSlot                               ? ["Replace it", "Add to it", "Cancel"] :
    null;
  const defaultStart = chipPage * CHIPS_PER_PAGE;
  const defaultChips = shuffledChips.current.slice(defaultStart, defaultStart + CHIPS_PER_PAGE);
  const hasMoreChips = !pendingSlot && (defaultStart + CHIPS_PER_PAGE) < shuffledChips.current.length;
  const CHIPS = contextChips || defaultChips;

  function renderText(text) {
    return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
      /^\*\*[^*]+\*\*$/.test(part) ? <strong key={i}>{part.slice(2, -2)}</strong> : part
    );
  }

  const msgs = messages || [];

  return (
    <div style={{ display:"flex", flexDirection:"column", height:"100%" }}>
      {/* Header */}
      <div style={{ padding:"12px 16px 10px", borderBottom:"1px solid var(--aa-border)", flexShrink:0, display:"flex", alignItems:"center", gap:10 }}>
        <div style={{ width:36, height:36, borderRadius:"50%", background:"linear-gradient(135deg,#00c878,#3b8bf0)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
          <ZyncBotIcon size={22} />
        </div>
        <div>
          <div style={{ fontSize:13, fontWeight:700, color:"var(--aa-text)" }}>ZyncBot</div>
          <div style={{ fontSize:10, color:"var(--aa-text3)" }}>Finance assistant</div>
        </div>
        <div style={{ marginLeft:"auto", fontSize:10, color:"var(--aa-text3)" }}>{MONTHS_FULL[mo]} {yr}</div>
        {onClose && (
          <button onClick={onClose} style={{ marginLeft:8, background:"none", border:"none", fontSize:20, color:"var(--aa-text3)", cursor:"pointer", padding:"0 4px", lineHeight:1, fontFamily:"inherit" }}>✕</button>
        )}
      </div>

      {/* Messages */}
      <div style={{ flex:1, overflowY:"auto", padding:"12px 14px 8px", display:"flex", flexDirection:"column", gap:8 }}>
        {msgs.map((m, i) => (
          <div key={i} style={{ display:"flex", justifyContent: m.role==="user" ? "flex-end" : "flex-start", alignItems:"flex-end", gap:7 }}>
            {m.role === "ai" && (
              <div style={{ width:26, height:26, borderRadius:"50%", background:"linear-gradient(135deg,#00c878,#3b8bf0)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0, marginBottom:2 }}>
                <ZyncBotIcon size={16} />
              </div>
            )}
            <div style={{
              maxWidth:"78%", padding:"9px 13px",
              borderRadius: m.role==="user" ? "16px 16px 3px 16px" : "3px 16px 16px 16px",
              background:   m.role==="user" ? "var(--aa-acc-earn)" : "var(--aa-card)",
              color:        m.role==="user" ? "#000" : "var(--aa-text)",
              fontSize:13, lineHeight:1.65, whiteSpace:"pre-wrap",
              border: m.role==="ai" ? "1px solid var(--aa-border)" : "none",
              wordBreak:"break-word",
            }}>
              {renderText(m.text)}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Quick chips */}
      <div style={{ display:"flex", gap:6, padding:"6px 14px", overflowX:"auto", scrollbarWidth:"none", flexShrink:0 }}>
        {CHIPS.map(chip => (
          <button key={chip} onClick={() => handleSendText(chip)} style={{ whiteSpace:"nowrap", padding:"5px 11px", borderRadius:20, border:"1px solid var(--aa-border)", background:"var(--aa-card)", color:"var(--aa-text2)", fontSize:11, cursor:"pointer", fontFamily:"inherit", flexShrink:0 }}>
            {chip}
          </button>
        ))}
        {hasMoreChips && (
          <button onClick={() => setChipPage(p => p + 1)} style={{ whiteSpace:"nowrap", padding:"5px 11px", borderRadius:20, border:"1px solid var(--aa-border2)", background:"none", color:"var(--aa-text4)", fontSize:11, cursor:"pointer", fontFamily:"inherit", flexShrink:0 }}>
            More ›
          </button>
        )}
        {!contextChips && chipPage > 0 && (
          <button onClick={() => setChipPage(0)} style={{ whiteSpace:"nowrap", padding:"5px 11px", borderRadius:20, border:"1px solid var(--aa-border2)", background:"none", color:"var(--aa-text4)", fontSize:11, cursor:"pointer", fontFamily:"inherit", flexShrink:0 }}>
            ‹
          </button>
        )}
      </div>

      {/* Input row */}
      <div style={{ display:"flex", gap:8, padding:"8px 14px", paddingBottom:"calc(12px + env(safe-area-inset-bottom, 0px))", borderTop:"1px solid var(--aa-border)", flexShrink:0, alignItems:"center" }}>
        <input
          ref={inputRef}
          type="text"
          placeholder="Ask anything or add an entry…"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter" && input.trim()) handleSendText(input); }}
          autoComplete="off" autoCapitalize="none" autoCorrect="off"
          style={{ flex:1, padding:"10px 14px", borderRadius:22, border:"1px solid var(--aa-border2)", background:"var(--aa-input)", color:"var(--aa-text)", fontSize:13, fontFamily:"inherit", outline:"none" }}
        />
        <button
          onClick={() => { if (input.trim()) handleSendText(input); }}
          style={{ width:38, height:38, borderRadius:"50%", border:"none", cursor: input.trim() ? "pointer" : "default", display:"flex", alignItems:"center", justifyContent:"center", fontSize:16, flexShrink:0, transition:"background .15s", background: input.trim() ? "var(--aa-acc-earn)" : "var(--aa-border)" }}>
          ↑
        </button>
      </div>
    </div>
  );
}

// ─── FACE ID UNLOCK SCREEN ────────────────────────────────────────────────────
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
  const [tab,    setTab]    = useState("home");
  const [yr,     setYr]     = useState(NOW.getFullYear());
  const [mo,     setMo]     = useState(NOW.getMonth());
  const [data,   setData]   = useState({});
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
  const [showInr,setShowInr]= useState(true);
  const [toastMsg,setToast] = useState("");
  const [addCatSec, setAddCatSec] = useState(null);
  const [theme, setTheme] = useState(() => ls.get(THEME_K) || 'light');
  const [insight, setInsight] = useState(null);
  const [showUpdate, setShowUpdate] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  // Google access token for Drive sync. Kept in memory only — refreshed on every login.
  const [googleToken, setGoogleToken] = useState(null);
  // When local + Drive snapshots disagree on sign-in, we pause here for the user to choose.
  // { email, accessToken, remote, localTs, remoteTs }
  const [conflict, setConflict] = useState(null);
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

  // Debounced auto-upload to Drive whenever user data changes.
  // Solo: always uploads to user's private appData snapshot (4s debounce).
  // Family: only uploads if user holds the editor lock; longer debounce so we batch edits (10s).
  useEffect(() => {
    if (!user || !googleToken || screen !== "app") return;
    if (skipNextUploadRef.current) { skipNextUploadRef.current = false; return; }
    const isFamily = workspace.kind === "family";
    const holdsLock = isFamily && isLockHeldBy(familyRemote, user);
    if (isFamily && !holdsLock) return; // viewers don't push
    const delay = isFamily ? 10000 : 4000;
    const t = setTimeout(async () => {
      try {
        if (isFamily) {
          const snap = gatherSnapshot(user, workspace);
          const merged = await pushFamilyFile(googleToken, workspace.fileId, snap, { email: user });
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
  }, [data, cats, port, lims, cfg, user, googleToken, screen, workspace, familyRemote]);

  // Boot: hide splash, then route to Face ID unlock if enrolled, else Google login.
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
          setScreen("biolock");
          return;
        }
      } catch {}
      setScreen("login");
    }
    boot();
  }, []);

  // Inject CSS variables for current theme (resolves 'system' via matchMedia)
  // Also syncs the native status bar style on iOS/Android
  useEffect(() => {
    function applyTheme(t) {
      const resolved = t === 'system'
        ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
        : t;
      let el = document.getElementById('aa-theme');
      if (!el) { el = document.createElement('style'); el.id = 'aa-theme'; document.head.appendChild(el); }
      el.textContent = THEME_CSS[resolved] + "\n.aa-pwd-mask{-webkit-text-security:disc!important;text-security:disc!important;}";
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
  }, [theme]);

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
      if (force) showToast(`1 ${base} = ${rate.toFixed(2)} ${conv} ✓`);
    } else {
      const c = ls.get(cacheKey) || ls.get(FXK); // fallback to old cache key
      if (c?.rate) setCadInr(c.rate);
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
    setTab("home");
    saveSession({ user: email, lastActive: Date.now() });
    Preferences.set({ key: LAST_EMAIL_KEY, value: email });
    loadUserData(email);
    maybeOfferBioEnroll(email);
    const onboarded = ls.get(`aaFamOnb_${email}`);
    if (!onboarded) { setScreen("onboard"); return; }
    if (ls.get(UPDATE_SEEN_KEY) !== APP_VERSION) setShowUpdate(true);
    setScreen("app");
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

  async function disableBioUnlock() {
    await Preferences.remove({ key: "aaFamBioEmail" });
    setBioEmail(null);
    showToast("Face ID quick unlock disabled");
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
    setCfg(prev => ({ ...prev, displayName: name.trim() || prev?.displayName, baseCur, country, spouseName: spouseName || "" }));
    setCats({ earn: template.earn, exp: template.exp, inv: template.inv });
    ls.set(`aaFamOnb_${user}`, true);
    Preferences.set({ key: LAST_EMAIL_KEY, value: user });
    setScreen("app");
  }

  // Export everything for the current user as a single JSON blob.
  // We only export user-scoped data — never password hashes or device-only state.
  function handleExportData() {
    const payload = {
      app: "ZyncFin",
      version: APP_VERSION,
      exportedAt: new Date().toISOString(),
      user,
      cfg, data, cats, port, lims,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type:"application/json" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href = url;
    a.download = `zyncfin-${user.replace(/[^a-z0-9._-]/gi,"_")}-${new Date().toISOString().slice(0,10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Backup downloaded ✓");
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
      const snap = await downloadFamilyFile(googleToken, ws.fileId);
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
      console.warn("Family pull failed:", e);
      return null;
    }
  }

  async function switchWorkspace(newWs) {
    // Release lock on the workspace we're leaving (if held)
    if (workspace.kind === "family" && googleToken && isLockHeldBy(familyRemote, user)) {
      try { await releaseFamilyLock(googleToken, workspace.fileId, user); } catch {}
    }
    setFamilyRemote(null);
    setFamilyBase(null);
    setWorkspace(newWs);
    skipNextUploadRef.current = true;
    if (newWs.kind === "family") {
      const remote = await pullFamily(newWs);
      // After workspace switch: load whatever pullFamily put into storage (or local-only if no remote)
      if (!remote) loadUserData(user, newWs);
    } else {
      loadUserData(user, newWs);
    }
    Preferences.set({ key: `aaFamActiveWs_${user}`, value: JSON.stringify(newWs) });
  }

  async function becomeEditor() {
    if (workspace.kind !== "family" || !googleToken) return;
    try {
      const latest = await downloadFamilyFile(googleToken, workspace.fileId);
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
      const merged = await pushFamilyFile(googleToken, workspace.fileId, snap, { email: user, acquireIfFree: true });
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
      const cleared = await releaseFamilyLock(googleToken, workspace.fileId, user);
      setFamilyRemote(cleared);
      showToast("Released editor role");
    } catch (e) {
      console.warn("Release failed:", e);
    }
  }

  async function refreshAvailableFamilies() {
    if (!googleToken) { setAvailableFamilies([]); return; }
    try {
      const [owned, inbound] = await Promise.all([
        listOwnedFamilyMembers(googleToken),
        listIncomingFamilyShares(googleToken),
      ]);
      const out = [];
      if (owned.fileId) out.push({ ownerEmail: user, fileId: owned.fileId, role: "writer", isOwner: true });
      inbound.forEach(s => out.push({ ownerEmail: s.ownerEmail, fileId: s.fileId, role: s.canEdit ? "writer" : "reader" }));
      setAvailableFamilies(out);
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

  // Poll family file every 5 minutes while we're in family mode and the app is foreground
  useEffect(() => {
    if (workspace.kind !== "family" || !googleToken || screen !== "app") return;
    // Pull immediately on enter (already done by switchWorkspace, but covers tab-back / reload cases)
    pullFamily(workspace);
    const interval = setInterval(() => { pullFamily(workspace); }, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [workspace, googleToken, screen]); // eslint-disable-line

  function handleLogout() {
    // Best-effort lock release before sign-out
    if (workspace.kind === "family" && googleToken && isLockHeldBy(familyRemote, user)) {
      releaseFamilyLock(googleToken, workspace.fileId, user).catch(() => {});
    }
    signOutGoogle();
    clearSession();
    setGoogleToken(null);
    setConflict(null);
    setWorkspace({ kind: "solo" });
    setFamilyRemote(null);
    Preferences.remove({ key: "aaFamBioEmail" });
    setBioEmail(null);
    setShowBioEnroll(false);
    // Reset all in-memory state so the next user starts clean
    setUser("");
    setTab("home");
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

  const portSum = useCallback(() => {
    let mv=0, buy=0;
    port.forEach(p => {
      const sym = getYahooSymbol(p);
      const liveP = sym ? (livePrices[sym] || null) : null;
      const effPrice = liveP || p.price;
      const effMV = p.pos * effPrice;
      const cur = (p.cur||"CAD").toUpperCase();
      if (p.ticker) {
        mv += toCAD(effMV, cur, cadInr);
      } else {
        // non-ticker manual entries: always convert using current rate
        mv += toCAD(effMV, cur, cadInr);
      }
      buy += (p.buyCAD||0);
    });
    return { mv, profit:mv-buy, pct: buy>0?((mv-buy)/buy)*100:0 };
  }, [port, livePrices, cadInr])();

  // Fetch live stock prices for holdings that have a ticker symbol
  async function fetchLivePrices() {
    if (isFetchingRef.current) return; // prevent double-call
    const tickered = port.filter(p => p.ticker);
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

  const years = Array.from({ length:6 }, (_,i) => NOW.getFullYear()-3+i);
  const navItems = [["home","Home"],["earn","Earn"],["exp","Spend"],["inv","Invest"],["port","Portfolio"],["yr","Yearly"]];
  const tabItems = [["home","🏠 Home"],["earn","💰 Income"],["exp","🛒 Expenses"],["inv","📈 Invest"],["port","📊 Portfolio"],["yr","📅 Yearly"],["settings","⚙️"]];
  const swipeTabs = ["home","earn","exp","inv","port"];
  const [swipeStart, setSwipeStart] = useState(null);
  const [ptrDist, setPtrDist] = useState(0);
  const ptrRef = useRef({ startY: 0, atTop: false });

  function onTouchStart(e) {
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
  if (screen === "login")  return <LoginScreen onLogin={handleLogin} />;
  if (screen === "onboard") return <OnboardingScreen user={user} onComplete={handleOnboardComplete} onSkip={() => { ls.set(`aaFamOnb_${user}`, true); setScreen("app"); }} />;

  return (
    <div style={S.app}>
      {/* NAVBAR — single bar: [ZyncFin center] [FX|User] */}
      <div style={{ position:"relative", display:"flex", alignItems:"center", paddingLeft:14, paddingRight:14, paddingBottom:9, paddingTop:"calc(9px + env(safe-area-inset-top, 0px))", borderBottom:"1px solid var(--aa-border)", flexShrink:0, background:"var(--aa-bg)" }}>

        {/* Left: FX chip */}
        <div style={{ display:"flex", alignItems:"center" }}>
          {showInr && (
            <div style={{ ...S.fxChip, opacity: cadInr ? 1 : .5 }} onClick={() => fetchFX(true)}>
              {cadInr && cadInr !== 1 ? `${_convCur} ${cadInr.toFixed(2)}` : `${_convCur} …`}
            </div>
          )}
        </div>

        {/* Center: ZyncFin brand — absolutely centered. Subtitle = workspace switcher */}
        <div style={{ position:"absolute", left:"50%", transform:"translateX(-50%)", textAlign:"center", userSelect:"none" }}>
          <div onClick={() => setTab("home")} style={{ fontSize:20, fontWeight:900, letterSpacing:"2px", fontFamily:"'Inter',system-ui,sans-serif", color:"var(--aa-text)", textTransform:"uppercase", cursor:"pointer" }}>ZyncFin</div>
          <div onClick={() => availableFamilies.length > 0 && setWsMenuOpen(o => !o)}
            style={{ fontSize:9, color:"var(--aa-text3)", letterSpacing:.5, marginTop:-1, cursor: availableFamilies.length > 0 ? "pointer" : "default" }}>
            {workspace.kind === "family"
              ? `Family · ${workspace.ownerEmail === user ? "yours" : workspace.ownerEmail}`
              : `${(cfg?.displayName||user.split("@")[0])}'s Finances`}
            {availableFamilies.length > 0 && <span style={{ marginLeft:4 }}>▾</span>}
          </div>
        </div>

        {/* Right: settings */}
        <div style={{ marginLeft:"auto", display:"flex", alignItems:"center" }}>
          <div onClick={() => setTab("settings")} style={{ width:36, height:36, borderRadius:"50%", display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", fontSize:26, color:"var(--aa-text3)" }}>⚙️</div>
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
        {tab === "home"     && <><TipCard sec="home" /><HomeTab data={data} cats={cats} yr={yr} mo={mo} years={years} onSetYr={setYr} onSetMo={setMo} cadInr={cadInr} portSum={portSum} showInr={showInr} onGoTab={setTab} /></>}
        {(tab==="earn"||tab==="exp"||tab==="inv") && (
          <><TipCard sec={tab} /><SectionTab sec={tab} data={data} cats={cats} yr={yr} mo={mo} cadInr={cadInr} showInr={showInr}
            onSetData={handleSetData}
            onAddCat={setAddCatSec}
            onRenameCat={handleRenameCat}
            onEditCat={handleEditCat}
            onDeleteCat={handleDeleteCat}
            onReorderCat={handleReorderCat}
            lims={lims}
            onSetLim={handleSetLim}
            toast={showToast}
            onSetYr={setYr}
            onSetMo={setMo}
            spouseName={cfg?.spouseName}
          /></>
        )}
        {tab === "yr"       && <><TipCard sec="yr" /><YearlyTab data={data} cats={cats} yr={yr} cadInr={cadInr} showInr={showInr} lims={lims} onSelectMonth={m => { setMo(m); setTab("home"); }} /></>}
        {tab === "port"     && <><TipCard sec="port" /><PortfolioTab port={port} portSum={portSum} cadInr={cadInr} showInr={showInr} onSetPort={handleSetPort} livePrices={livePrices} onFetchLive={fetchLivePrices} liveLoading={liveLoading} liveFetchTs={liveFetchTs} cfg={cfg} /></>}
        {tab === "settings" && <SettingsTab cfg={cfg} cadInr={cadInr} showInr={showInr}
          onToggleInr={() => setShowInr(v => !v)}
          onSaveCfg={f => { setCfg(f); showToast("Config saved ✓"); }}
          onLogout={() => { if (confirm("Sign out?")) handleLogout(); }}
          onClear={() => { if (confirm("Delete ALL local data?")) { setData({}); setCats({ earn:[...DCATS.earn], exp:[...DCATS.exp], inv:[...DCATS.inv] }); setPort([]); setLims({}); showToast("Data cleared"); } }}
          onExport={handleExportData}
          onImport={handleImportData}
          user={user}
          theme={theme}
          onToggleTheme={t => setTheme(t)}
          onFetchFX={fetchFX}
          showToast={showToast}
          googleToken={googleToken}
          onReloadUserData={() => loadUserData(user)}
          onSwitchWorkspace={switchWorkspace}
          onRefreshAvailableFamilies={refreshAvailableFamilies}
        />}
      </div>

      {/* BOTTOM NAV */}
      <div style={S.bnav}>
        {navItems.map(([t,lb]) => (
          <NavBtn key={t} active={tab===t} id={t} label={lb} onClick={() => setTab(t)} />
        ))}
      </div>

      {/* ZYNCBOT FAB */}
      {!chatOpen && (
        <div
          onClick={() => setChatOpen(true)}
          style={{ position:"fixed", right:16, bottom:"calc(68px + env(safe-area-inset-bottom, 0px))", width:52, height:52, borderRadius:"50%", background:"linear-gradient(135deg,#00c878,#3b8bf0)", display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", zIndex:100, boxShadow:"0 4px 20px rgba(0,200,120,.4)", userSelect:"none" }}
        >
          <ZyncBotIcon size={30} />
        </div>
      )}

      {/* ZYNCBOT CHAT MODAL */}
      {chatOpen && (
        <div style={{ position:"fixed", inset:0, zIndex:200, display:"flex", flexDirection:"column" }}>
          <div onClick={() => setChatOpen(false)} style={{ flex:1, background:"rgba(0,0,0,.45)" }} />
          <div style={{ height:"82vh", background:"var(--aa-bg)", borderRadius:"22px 22px 0 0", overflow:"hidden", display:"flex", flexDirection:"column", boxShadow:"0 -8px 40px rgba(0,0,0,.35)" }}>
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
            />
          </div>
        </div>
      )}

      {/* ADD CAT MODAL */}
      {addCatSec && <AddCatModal sec={addCatSec} onAdd={handleAddCat} onClose={() => setAddCatSec(null)} />}

      {/* Daily insights delivered via ZyncBot chat */}

      {/* UPDATE POPUP */}
      {showUpdate && <UpdatePopup onDismiss={() => { ls.set(UPDATE_SEEN_KEY, APP_VERSION); setShowUpdate(false); }} />}

      {/* TOAST */}
      <Toast msg={toastMsg} />

      {/* FACE ID ENROLL PROMPT — after first successful Google sign-in */}
      {showBioEnroll && <BioEnrollModal onConfirm={confirmBioEnroll} />}
    </div>
  );
}
