import { useState, useEffect, useCallback, useRef } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from "recharts";

// ─── CONSTANTS ───────────────────────────────────────────────────────────────
const ALLOWED = ["sriramravi19@gmail.com", "swaroopa3090@gmail.com"];
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const MONTHS_FULL = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const NOW = new Date();
const SK = "aaFam6", CK = "aaFamCfg6", CATK = "aaFamCats6", PK = "aaFamPort6", LIMK = "aaFamLims6", FXK = "aaFamFx6", THEME_K = "aaFamTheme";
const APP_VERSION = "2026.04.18.1814";

const THEME_CSS = {
  dark: `:root{
    --aa-bg:#07080f;--aa-bg2:#101320;--aa-bg3:#0d0f1c;
    --aa-card:rgba(255,255,255,.09);--aa-card2:rgba(255,255,255,.07);
    --aa-border:rgba(255,255,255,.12);--aa-border2:rgba(255,255,255,.18);--aa-line:rgba(255,255,255,.08);
    --aa-text:#e8eaf6;--aa-text2:rgba(232,234,246,.72);--aa-text3:rgba(232,234,246,.52);--aa-text4:rgba(232,234,246,.34);
    --aa-input:rgba(255,255,255,.08);--aa-input-border:rgba(255,255,255,.14);
    --aa-hero:linear-gradient(135deg,#102040,#142c1e,#101830);
    --aa-yr:linear-gradient(135deg,#121830,#161c36,#10152a);
    --aa-port:linear-gradient(135deg,#121e38,#0f2040);
    --aa-sheet-row:rgba(255,255,255,.06);
    --aa-acc-earn:#00e5a0;--aa-acc-exp:#e05568;--aa-acc-inv:#4d9fff;
    --aa-odk2:rgba(232,234,246,.88);--aa-odk3:rgba(232,234,246,.62);--aa-odk4:rgba(232,234,246,.42);
    --aa-odk-card:rgba(255,255,255,.1);--aa-odk-border:rgba(255,255,255,.12);}`,
  light: `:root{
    --aa-bg:#f0f2f8;--aa-bg2:#e4e8f4;--aa-bg3:#eaecf5;
    --aa-card:rgba(255,255,255,.95);--aa-card2:rgba(255,255,255,.8);
    --aa-border:rgba(0,0,0,.1);--aa-border2:rgba(0,0,0,.16);--aa-line:rgba(0,0,0,.07);
    --aa-text:#0d1020;--aa-text2:rgba(13,16,32,.68);--aa-text3:rgba(13,16,32,.52);--aa-text4:rgba(13,16,32,.36);
    --aa-input:rgba(0,0,0,.06);--aa-input-border:rgba(0,0,0,.13);
    --aa-hero:linear-gradient(135deg,#1a3a68,#165c34,#1a2860);
    --aa-yr:linear-gradient(135deg,#1e327a,#223582,#1a2468);
    --aa-port:linear-gradient(135deg,#162e72,#102460);
    --aa-sheet-row:rgba(0,0,0,.04);
    --aa-acc-earn:#008a52;--aa-acc-exp:#c42d40;--aa-acc-inv:#1a5cc8;
    --aa-odk2:rgba(255,255,255,.96);--aa-odk3:rgba(255,255,255,.80);--aa-odk4:rgba(255,255,255,.60);
    --aa-odk-card:rgba(255,255,255,.2);--aa-odk-border:rgba(255,255,255,.26);}`
};
const SESSION_KEY   = "aaFamSess";
const BIO_CRED_KEY  = "aaFamBioCred";
const INACTIVITY_MS = 20 * 60 * 1000; // 20 minutes

const DEFAULT_CFG = {
  sid: "10mJ16tVKsCQX8vJYO7UDtmsGNmAfzSmJ4M5WtuyrG00",
  ak:  "AIzaSyCI1ldtdo6l1AnmhBbsCVJGtg8LcEq6Q0E",
  sa:  JSON.stringify({
    type: "service_account",
    project_id: "aa-finance-493416",
    private_key_id: "6ac1ff0747cac9d80e6ad8865314d9811f51af52",
    private_key: "-----BEGIN PRIVATE KEY-----\nMIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQCpAqLoACOYjhG3\n7xBmXdQe476Kde/vdifPT9W4upwgDM+HjRioGZEdsGFY9NTPnwX/JweuqXa538nB\no8s/sVLEqY40jrRN9xF2b2hIdkxYk+UxJ0pJYffVE/IUOdrsQ0wCgYErCqobrlbR\nj4oQKiHrxGZWB/Jrr4F0IqsS8w77+mgQ35qCHd3C/rVqsx19DP3TC64veYiaFmAE\nwVKMLVRs+KAICfJV+BgJg5WUbdzB6cEBA8MeyleNeb26X3aTKyrRY+KkkjlAUMs3\nFx2Lo3AkRIiSDjTfYgpuv/vhTHscZCS0gZJr3RsK8HFTbhuqvtmdMscUjZXw8H0V\nn/jgXafZAgMBAAECggEANNeMrKHifz+oHYyi4YajnDbTq8HdD08vejt5VIUP7Ftl\nBXohg+lefFxZy3DdGr8bJmADIGJ+qvXjxGXcVeEwwilLO3aEvD2r2Y5SmhlWnHk9\nNwWUTeZSEO5oCVffcXBHEx9/jcALWJVFMsdAwPYTXf4tiud4LaAVhwSR3V5eSHzL\ndYdlTXhSwTTqhq8Jjzs1PesrhtynS1WP1siMyAvwUVO520NXM3PUrD0rCxhbigjY\nsQ6eW2ewTDCM1j8EfcoRMK4LTPzJ6jTXEthJ14kMl9gGTItKeXMEojVh/Vs/neP4\n0MWda0B8vwD2SIgfCdjYitbJRX4D/7Fij5ZyZmkE4wKBgQDd8990SFKyoLA0Ud8v\nnd3AZonovgw9Chk6RqbUtTMsJNf8YjVxltcTbuFhz2SOm+tfbcv/IjrGC8YVnXfr\nrgBXc16nnfaSU8w0EI02U+Pr/UEhzEsSyXRQgkgYz69sAvNkN+Ht+ysRqBvjhsHN\nQ5tcwTm3C4uYidfF+rbeXDuYJwKBgQDC77T1bwb6kJXiLvc4diKSX1ouA5mIdNX4\nuugRDPJeicF8WWxM8DDghYvg/w7OmK4YMFu/id55s52XuU6uMsB0mBGpdNAZ89YD\nkVEhRX4PiEMPj2OU966FJ3gXNTRs6xTz4Exh9QwqXO5DG0vkbr+otzmiaBr9WaLa\nj/G30yS//wKBgQDG14nUKkr0PuM9LC/v/9U/Xl2kxkY+lQJ+4/boTyF2JdfeArnw\ndnterJJ8RwnGfUdD6iC9BJR1Au1GRhm+addigThGoEzbUPl7l2x7RHLH485rEhQb\n06FB00X1/HIjKQ2WNj5RLxipq9q4XuzXEP9p/K3RICXC1ZMaif80fJrjNwKBgGmE\nvax5HAr3xto3WAUNFWusB7GOq0YNEGHiMopAOtXntX9tHE2NWre+MlhpWAeG5/4Z\n9x/4LiAslOqzGR78Q+cZBb53h8n0jm1B9OuQpUsdFEfQ8zOI2sQi+EN/vlAS9DWK\nvW3s6lfoE+TpWqxdMovOGnmJ5sorAhdTAaHivirbAoGBALWorKeeFCcrVcYScf0M\n79/N57/QX5Sek8dvmiJcq416Lnx3FdOrbjN4ZzAoDPaQIPg38pm+egvINg9Ts8t5\n3cP6dXiRZ2deVnajDgPz+GD8+TNubnYmHSMhV2NClk9SQW7gyMiJtaekfc4MWRL2\ntjlVwf/CSvFHHuRSUq6tvkCP\n-----END PRIVATE KEY-----\n",
    client_email: "sheet-267@aa-finance-493416.iam.gserviceaccount.com",
    client_id: "107715656771237444778",
    token_uri: "https://oauth2.googleapis.com/token",
  }),
};

const DCATS = {
  earn: [
    { k:"saru_sal", n:"Saru Salary",           i:"👩‍💼", lim:null },
    { k:"sri_sal",  n:"Sri Salary",             i:"💼",  lim:null },
    { k:"emp_c",    n:"Emp Contribution",        i:"🏢",  lim:null },
    { k:"other_i",  n:"Other Income",            i:"➕",  lim:null },
    { k:"cra",      n:"Canada CRA Amt",          i:"🏛️", lim:null },
  ],
  exp: [
    { k:"rent",     n:"Rent",                   i:"🏠",  lim:null },
    { k:"hydro",    n:"Hydro Bill",              i:"⚡",  lim:null },
    { k:"daycare",  n:"Day Care",               i:"🧒",  lim:null },
    { k:"sri_cc",   n:"Sri – Credit Card",      i:"💳",  lim:null },
    { k:"saru_cc",  n:"Saru – Credit Card",     i:"💳",  lim:null },
    { k:"debit",    n:"Debit Card",             i:"💸",  lim:null },
    { k:"car_emi",  n:"Car EMI",                i:"🚗",  lim:null },
    { k:"car_xemi", n:"Car Extra EMI",          i:"🚘",  lim:null },
    { k:"car_ins",  n:"Car Insurance",          i:"🛡️", lim:null },
    { k:"misc",     n:"Miscellaneous",          i:"📦",  lim:null },
    { k:"loan",     n:"Loan",                   i:"🏦",  lim:null },
  ],
  inv: [
    { k:"sri_tfsa",   n:"Sri TFSA",                    i:"📈", lim:7000  },
    { k:"saru_tfsa",  n:"Saru TFSA",                   i:"📈", lim:7000  },
    { k:"sri_fhsa",   n:"Sri FHSA",                    i:"🏡", lim:8000  },
    { k:"saru_fhsa",  n:"Saru FHSA",                   i:"🏡", lim:8000  },
    { k:"sri_rrsp",   n:"Sri RRSP",                    i:"🔐", lim:37000 },
    { k:"saru_rrsp",  n:"Saru RRSP",                   i:"🔐", lim:27000 },
    { k:"sri_eps",    n:"Sri Emp Profit Sharing",       i:"📊", lim:null  },
    { k:"saru_eps",   n:"Saru Emp Profit Sharing",      i:"📊", lim:null  },
    { k:"sri_ind",    n:"Sri Indian Stocks",            i:"🇮🇳",lim:null  },
    { k:"saru_ind",   n:"Saru Indian Stocks",           i:"🇮🇳",lim:null  },
    { k:"sri_sav",    n:"Sri Savings Act",              i:"💰", lim:null  },
    { k:"saru_sav",   n:"Saru Savings Act",             i:"💰", lim:null  },
    { k:"saru_ca",    n:"Saru Canada Stocks",           i:"🍁", lim:null  },
    { k:"captain",    n:"Captain Chitti Investment",    i:"⚓", lim:null  },
    { k:"gold",       n:"Gold",                         i:"🥇", lim:null  },
    { k:"sri_pen",    n:"Sri Pension",                  i:"🔒", lim:null  },
    { k:"saru_pen",   n:"Saru Pension",                 i:"🔒", lim:null  },
    { k:"saru_ppf",   n:"Saru PPF – Year:2034",         i:"📋", lim:null  },
    { k:"sri_ppf",    n:"Sri PPF – Year:2034",          i:"📋", lim:null  },
    { k:"sri_lic",    n:"Sri LIC – Year:2048",          i:"🛡️",lim:null  },
    { k:"aarin_lic",  n:"Aarin LIC – Year:2048",        i:"👦", lim:null  },
    { k:"sri_ins",    n:"Sri Insurance",                i:"🔐", lim:null  },
    { k:"saru_ins",   n:"Saru Insurance",               i:"🔐", lim:null  },
    { k:"blr_plot",   n:"BLR Plot",                     i:"🏗️",lim:null  },
  ],
};

const ACC = { earn:"var(--aa-acc-earn)", exp:"var(--aa-acc-exp)", inv:"var(--aa-acc-inv)" };
const IBG = { earn:"rgba(0,229,160,.15)", exp:"rgba(255,95,114,.15)", inv:"rgba(77,159,255,.15)" };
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
const fS = (n) => { const a=Math.abs(n||0), sym=curSymbol(_baseCur); if(a>=100000) return (n<0?"-":"")+sym+(a/1000).toFixed(0)+"k"; if(a>=1000) return (n<0?"-":"")+sym+(a/1000).toFixed(1)+"k"; return fC(n); };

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

// RRSP contribution period: March of startYr → February of startYr+1
// Jan/Feb belong to the PREVIOUS year's RRSP period
function rrspYearRange(yr, mo) {
  const startYr = mo <= 1 ? yr - 1 : yr;
  return { startYr, endYr: startYr + 1 };
}

// Sum contributions for sec/k from March of the RRSP period start
// UP TO (not including) the current month — tells you what's left to contribute this month
function rrspContributed(data, yr, mo, sec, k) {
  const { startYr } = rrspYearRange(yr, mo);
  let total = 0;
  let curYr = startYr, curMo = 2; // start at March (index 2)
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
  if (cat.lim == null) return null;
  const { startYr } = rrspYearRange(yr, mo);
  return lims?.[cat.k]?.[startYr] ?? cat.lim;
}

// ─── SEED DEMO DATA ───────────────────────────────────────────────────────────
function seedDemo() {
  const y = NOW.getFullYear(), m = NOW.getMonth();
  const d = {};
  d[y] = {};
  d[y][m] = {
    earn: { saru_sal:"6200", sri_sal:"8500", emp_c:"800", cra:"500" },
    exp:  { rent:"2200", hydro:"180", daycare:"900", sri_cc:"1540", saru_cc:"850", car_emi:"650", car_ins:"180", misc:"320" },
    inv:  { sri_tfsa:"500", saru_tfsa:"500", sri_rrsp:"1000", saru_rrsp:"800", sri_fhsa:"200", gold:"300" },
  };
  // add a couple previous months for trend chart
  const pm = m === 0 ? 11 : m-1, py = m === 0 ? y-1 : y;
  if (!d[py]) d[py] = {};
  d[py][pm] = {
    earn: { saru_sal:"6200", sri_sal:"8500", emp_c:"800" },
    exp:  { rent:"2200", hydro:"210", daycare:"900", sri_cc:"1800", car_emi:"650" },
    inv:  { sri_tfsa:"500", saru_tfsa:"500", sri_rrsp:"1000" },
  };
  return d;
}

// ─── STYLES ──────────────────────────────────────────────────────────────────
const S = {
  app: { display:"flex", flexDirection:"column", height:"100vh", background:"var(--aa-bg)", color:"var(--aa-text)", fontFamily:"system-ui,-apple-system,sans-serif", overflow:"hidden", position:"relative" },
  // topbar
  topbar: { display:"flex", alignItems:"center", justifyContent:"space-between", padding:"10px 14px 8px", borderBottom:"1px solid var(--aa-border)", flexShrink:0, background:"var(--aa-bg)" },
  brand: { display:"flex", alignItems:"center", gap:7 },
  brandIco: { width:28, height:28, borderRadius:7, background:"rgba(0,229,160,.1)", border:"1px solid rgba(0,229,160,.18)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:14, flexShrink:0 },
  brandName: { fontSize:14, fontWeight:800, letterSpacing:"-.4px" },
  topRight: { display:"flex", alignItems:"center", gap:7 },
  fxChip: { padding:"4px 8px", background:"rgba(255,184,77,.1)", border:"1px solid rgba(255,184,77,.22)", borderRadius:7, fontSize:10, fontWeight:700, color:"#ffb84d", fontFamily:"monospace", cursor:"pointer" },
  uChip: { display:"flex", alignItems:"center", gap:4, padding:"4px 8px 4px 4px", background:"var(--aa-card)", border:"1px solid var(--aa-border2)", borderRadius:16, cursor:"pointer", fontSize:11, fontWeight:600, color:"var(--aa-text2)" },
  uAv: { width:20, height:20, borderRadius:"50%", background:"linear-gradient(135deg,#00e5a0,#4d9fff)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:8, fontWeight:700, color:"#000", flexShrink:0 },
  // timebar
  timebar: { display:"flex", alignItems:"center", gap:6, padding:"6px 14px", borderBottom:"1px solid var(--aa-border)", flexShrink:0, background:"var(--aa-bg)" },
  yrSel: { display:"flex", alignItems:"center", gap:4, padding:"5px 9px", background:"var(--aa-bg2)", border:"1px solid var(--aa-border2)", borderRadius:7, fontSize:12, fontWeight:700, flexShrink:0, color:"var(--aa-text)" },
  // content
  content: { flex:1, overflowY:"auto", overflowX:"hidden", padding:"12px 14px 14px", background:"var(--aa-bg)" },
  // bnav
  bnav: { display:"flex", background:"var(--aa-bg)", borderTop:"1px solid var(--aa-border)", padding:"6px 4px", paddingBottom:"calc(10px + env(safe-area-inset-bottom, 0px))", flexShrink:0 },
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

function NavBtn({ active, icon, label, onClick }) {
  return (
    <button onClick={onClick} style={{
      flex:1, display:"flex", flexDirection:"column", alignItems:"center", gap:2,
      padding:"5px 4px", borderRadius:8, border:"none", background:"transparent",
      cursor:"pointer", fontFamily:"inherit",
    }}>
      <span style={{ fontSize:18, color: active ? "#00e5a0" : "var(--aa-text3)" }}>{icon}</span>
      <span style={{ fontSize:9, fontWeight:600, color: active ? "#00e5a0" : "var(--aa-text3)", textTransform:"uppercase", letterSpacing:.3 }}>{label}</span>
    </button>
  );
}

function TabBtn({ active, onClick, children }) {
  return (
    <button onClick={onClick} style={{
      padding:"8px 13px", fontSize:11, fontWeight:600,
      color: active ? "var(--aa-text)" : "var(--aa-text2)",
      cursor:"pointer", borderBottom: active ? "2px solid #00e5a0" : "2px solid transparent",
      borderTop:"none", borderLeft:"none", borderRight:"none",
      background:"none", whiteSpace:"nowrap", flexShrink:0,
      fontFamily:"inherit", transition:"all .15s",
    }}>{children}</button>
  );
}

function Card({ children, style={} }) {
  return (
    <div style={{ background:"var(--aa-card)", border:"1px solid rgba(255,255,255,.06)", borderRadius:14, padding:"12px 14px", marginBottom:10, ...style }}>
      {children}
    </div>
  );
}

function SLabel({ children }) {
  return <div style={{ fontSize:9, fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", color:"var(--aa-text3)", paddingBottom:6, paddingTop:10, display:"flex", alignItems:"center", gap:8 }}>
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

// ─── LOGIN SCREEN ─────────────────────────────────────────────────────────────
function LoginScreen({ onLogin }) {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const familyName = ls.get(CK)?.familyName || "Sri & Saru Family";

  function attempt(email) {
    if (pw !== "aar@1234") { setErr("Incorrect password"); return; }
    setErr("");
    onLogin(email);
  }

  return (
    <div style={{ display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", height:"100vh", padding:"32px 28px", background:"var(--aa-bg)", gap:0, position:"relative", overflow:"hidden" }}>
      <div style={{ position:"absolute", top:-80, left:"50%", transform:"translateX(-50%)", width:280, height:280, background:"radial-gradient(circle,rgba(0,229,160,.07) 0%,transparent 70%)", pointerEvents:"none" }} />
      <div style={{ fontSize:52, marginBottom:14 }}>💰</div>
      <div style={{ fontSize:36, fontWeight:800, letterSpacing:-1, background:"linear-gradient(135deg,#00e5a0,#4d9fff)", WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent" }}>
        FINIO
      </div>
      <div style={{ fontSize:13, color:"var(--aa-text2)", margin:"8px 0 32px", textAlign:"center", lineHeight:1.7 }}>
        {familyName} · Private Dashboard<br />Access restricted to authorised members
      </div>
      {/* Hidden username field so iOS Keychain pairs the password with an account */}
      <input type="text" name="username" autoComplete="username" defaultValue="aa-finance"
        style={{ position:"absolute", opacity:0, pointerEvents:"none", width:1, height:1 }} />
      <input
        type="password"
        name="password"
        autoComplete="current-password"
        placeholder="App password"
        value={pw}
        onChange={e => { setPw(e.target.value); setErr(""); }}
        onKeyDown={e => { if (e.key === "Enter") attempt("sriramravi19@gmail.com"); }}
        style={{ width:"100%", padding:"14px 16px", borderRadius:14, border:`1px solid ${err?"#ff5f72":"var(--aa-border2)"}`, background:"var(--aa-input)", color:"var(--aa-text)", fontSize:15, fontFamily:"inherit", outline:"none", marginBottom:8, boxSizing:"border-box" }}
      />
      {err && <div style={{ color:"#ff5f72", fontSize:12, marginBottom:10, alignSelf:"flex-start" }}>{err}</div>}
      <div style={{ display:"flex", gap:10, width:"100%", marginTop: err ? 0 : 8 }}>
        <button
          onClick={() => attempt("sriramravi19@gmail.com")}
          style={{ flex:1, padding:"14px 0", borderRadius:14, border:"none", cursor:"pointer", fontSize:15, fontWeight:700, color:"#000", background:"linear-gradient(135deg,#00e5a0,#00c87a)", fontFamily:"inherit" }}
        >
          Sri
        </button>
        <button
          onClick={() => attempt("swaroopa3090@gmail.com")}
          style={{ flex:1, padding:"14px 0", borderRadius:14, border:"none", cursor:"pointer", fontSize:15, fontWeight:700, color:"#000", background:"linear-gradient(135deg,#4d9fff,#3b82f6)", fontFamily:"inherit" }}
        >
          Saru
        </button>
      </div>
      <button
        onClick={() => onLogin("sriramravi19@gmail.com", true)}
        style={{ marginTop:18, padding:"11px 24px", background:"var(--aa-card2)", border:"1px solid rgba(255,255,255,.08)", borderRadius:12, fontSize:12, color:"var(--aa-text2)", textAlign:"center", cursor:"pointer", width:"100%", fontFamily:"inherit" }}
      >
        ▶ Demo Mode — explore without sign-in
      </button>
    </div>
  );
}

// ─── LOCK SCREEN ─────────────────────────────────────────────────────────────
// Primary flow: tap "Unlock" → focuses password field from a user-gesture click
// → iOS Keychain detects user interaction → Face ID / Touch ID fires automatically.
// Programmatic autoFocus on mount does NOT trigger Face ID (iOS security policy).
// True on iPhone/iPad Safari and installed PWAs; false on desktop browsers
const IS_IOS = /iphone|ipad|ipod/i.test(navigator.userAgent);

function LockScreen({ user, displayName, onUnlock, onLogout }) {
  const [pw, setPw]   = useState("");
  const [err, setErr] = useState("");
  const inputRef      = useRef(null);

  const isSriEmail = user === "sriramravi19@gmail.com";
  const name       = displayName || (isSriEmail ? "Sri" : user === "swaroopa3090@gmail.com" ? "Saru" : "Demo");
  const initials   = name.slice(0, 2).toUpperCase();
  const avatarGrad = isSriEmail ? "linear-gradient(135deg,#00e5a0,#00c87a)" : "linear-gradient(135deg,#4d9fff,#3b82f6)";
  const glowColor  = isSriEmail ? "rgba(0,229,160,.28)" : "rgba(77,159,255,.28)";
  const btnColor   = isSriEmail ? "linear-gradient(135deg,#00e5a0,#00c87a)" : "linear-gradient(135deg,#4d9fff,#3b82f6)";

  function triggerUnlock() {
    inputRef.current?.focus();
  }

  function handleChange(e) {
    const v = e.target.value;
    setPw(v);
    setErr("");
    if (v === "aar@1234") { onUnlock(); }
  }

  function tryPassword() {
    if (pw !== "aar@1234") { setErr("Incorrect password"); return; }
    onUnlock();
  }

  return (
    <div style={{ display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", height:"100vh", background:"var(--aa-bg)", padding:"32px 28px", position:"relative", overflow:"hidden" }}>
      <div style={{ position:"absolute", top:-60, left:"50%", transform:"translateX(-50%)", width:300, height:300, background:"radial-gradient(circle,rgba(77,159,255,.06) 0%,transparent 65%)", pointerEvents:"none" }} />

      <div style={{ width:76, height:76, borderRadius:"50%", background:avatarGrad, display:"flex", alignItems:"center", justifyContent:"center", fontSize:28, fontWeight:800, color:"#000", marginBottom:14, boxShadow:`0 4px 28px ${glowColor}` }}>
        {initials}
      </div>
      <div style={{ fontSize:22, fontWeight:800, letterSpacing:-.5, marginBottom:3 }}>{name}</div>
      <div style={{ fontSize:12, color:"var(--aa-text3)", marginBottom:36 }}>FINIO · Locked</div>

      {/* Hidden username — tells iOS Keychain which account to offer */}
      <input type="text" name="username" autoComplete="username" value={user} readOnly
        style={{ position:"absolute", opacity:0, pointerEvents:"none", width:1, height:1 }} />

      {IS_IOS ? (
        <>
          {/* iOS: password field hidden — Face ID/Keychain fills it invisibly */}
          <input
            ref={inputRef}
            type="password"
            name="password"
            autoComplete="current-password"
            value={pw}
            onChange={handleChange}
            style={{ position:"absolute", opacity:0, pointerEvents:"none", width:1, height:1 }}
          />
          <button onClick={triggerUnlock} style={{ width:"100%", padding:"16px 0", borderRadius:16, border:"none", cursor:"pointer", fontSize:16, fontWeight:700, color:"#000", background:btnColor, fontFamily:"inherit", display:"flex", alignItems:"center", justifyContent:"center", gap:8 }}>
            <span style={{ fontSize:20 }}>🔒</span> Unlock with Face ID / Touch ID
          </button>
        </>
      ) : (
        <>
          {/* Desktop / non-iOS: visible password field for testing */}
          <input
            ref={inputRef}
            type="password"
            name="password"
            autoComplete="current-password"
            placeholder="Password"
            value={pw}
            onChange={handleChange}
            onKeyDown={e => e.key === "Enter" && tryPassword()}
            style={{ width:"100%", padding:"14px 16px", borderRadius:14, marginBottom:8,
              border:`1px solid ${err ? "#ff5f72" : "var(--aa-border2)"}`,
              background:"var(--aa-input)", color:"var(--aa-text)", fontSize:15,
              fontFamily:"inherit", outline:"none", boxSizing:"border-box" }}
          />
          {err && <div style={{ color:"#ff5f72", fontSize:12, marginBottom:8, alignSelf:"flex-start" }}>{err}</div>}
          <button onClick={tryPassword} style={{ width:"100%", padding:"14px 0", borderRadius:14, border:"none", cursor:"pointer", fontSize:15, fontWeight:700, color:"#000", background:btnColor, fontFamily:"inherit" }}>
            Unlock
          </button>
        </>
      )}

      <button onClick={onLogout} style={{ marginTop:20, background:"none", border:"none", color:"var(--aa-text4)", fontSize:12, cursor:"pointer", fontFamily:"inherit" }}>
        Sign out completely
      </button>
    </div>
  );
}

// ─── HOME TAB ────────────────────────────────────────────────────────────────
function HomeTab({ data, cats, yr, mo, cadInr, portSum, showInr, onGoTab }) {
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
      {/* Hero */}
      <div style={{ background:"var(--aa-hero)", border:"1px solid rgba(0,229,160,.1)", borderRadius:18, padding:18, marginBottom:12, position:"relative", overflow:"hidden" }}>
        <div style={{ position:"absolute", top:-30, right:-30, width:120, height:120, background:"radial-gradient(circle,rgba(0,229,160,.08) 0%,transparent 70%)", pointerEvents:"none" }} />
        <div style={{ fontSize:10, fontWeight:700, letterSpacing:1.5, textTransform:"uppercase", color:"var(--aa-odk3)", marginBottom:3 }}>Cash Balance — {MONTHS_FULL[mo]} {yr}</div>
        <div style={{ fontSize:32, fontWeight:800, fontFamily:"monospace", letterSpacing:-1, color: cash >= 0 ? "#00e5a0" : "#ff5f72" }}>{fS(cash)}</div>
        {showInr && cadInr && <div style={{ fontSize:11, color:"var(--aa-odk2)", fontFamily:"monospace", marginTop:2 }}>{fI(cash, cadInr)}</div>}
        {chg !== null && <div style={{ fontSize:11, fontFamily:"monospace", color: parseFloat(chg)>=0?"#00e5a0":"#ff5f72", marginTop:3 }}>{parseFloat(chg)>=0?"↑":"↓"} {Math.abs(chg)}% vs {MONTHS[prevMo]}</div>}
        <div style={{ display:"flex", gap:8, marginTop:14 }}>
          {[["Income", earn, "#00e5a0", null], ["Expense", exp, "#e05568", ep+"%"], ["Invested", inv, "#4d9fff", ip+"%"]].map(([l,v,c,p]) => (
            <div key={l} style={{ flex:1, background:"var(--aa-odk-card)", borderRadius:10, padding:"9px 10px", border:"1px solid var(--aa-odk-border)" }}>
              <div style={{ fontSize:9, fontWeight:700, letterSpacing:.7, textTransform:"uppercase", color:"var(--aa-odk3)", marginBottom:2 }}>{l}</div>
              <div style={{ fontSize:13, fontWeight:700, fontFamily:"monospace", color:c }}>{fS(v)}</div>
              {p && <div style={{ fontSize:9, fontWeight:700, fontFamily:"monospace", color:c, opacity:.75 }}>{p}</div>}
              {showInr && cadInr && <div style={{ fontSize:9, color:"var(--aa-odk4)", fontFamily:"monospace" }}>{fI(v, cadInr)}</div>}
            </div>
          ))}
        </div>
      </div>

      {/* Portfolio card */}
      <div style={{ background:"var(--aa-port)", border:"1px solid rgba(77,159,255,.16)", borderRadius:16, padding:15, marginBottom:12, display:"flex", justifyContent:"space-between", alignItems:"center" }}>
        <div>
          <div style={{ fontSize:9, fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", color:"rgba(77,159,255,.9)", marginBottom:2 }}>Portfolio Market Value</div>
          <div style={{ fontSize:20, fontWeight:800, fontFamily:"monospace", color:"#4d9fff" }}>{fS(mv)}</div>
          {showInr && cadInr && <div style={{ fontSize:10, color:"var(--aa-odk2)", fontFamily:"monospace" }}>{fI(mv, cadInr)}</div>}
        </div>
        <div onClick={() => onGoTab("port")} style={{ textAlign:"right", cursor:"pointer", padding:"4px 0 4px 12px" }}>
          <div style={{ fontSize:22, fontWeight:800, fontFamily:"monospace", color: profit>=0?"#00e5a0":"#ff5f72" }}>{profit>=0?"+":""}{pct.toFixed(1)}%</div>
          <div style={{ fontSize:11, fontFamily:"monospace", color: profit>=0?"#00e5a0":"#ff5f72" }}>{profit>=0?"+":""}{fS(profit)}</div>
          <div style={{ fontSize:9, color:"var(--aa-odk3)", marginTop:2 }}>Overall P&amp;L · tap for detail</div>
        </div>
      </div>

      {/* Yearly Summary */}
      <div style={{ background:"var(--aa-yr)", border:"1px solid rgba(77,159,255,.13)", borderRadius:18, padding:18, marginBottom:12, position:"relative", overflow:"hidden" }}>
        <div style={{ position:"absolute", top:-30, right:-30, width:120, height:120, background:"radial-gradient(circle,rgba(77,159,255,.07) 0%,transparent 70%)", pointerEvents:"none" }} />
        <div style={{ fontSize:10, fontWeight:700, letterSpacing:1.5, textTransform:"uppercase", color:"var(--aa-odk3)", marginBottom:3 }}>Year Summary — {yr}</div>
        <div style={{ fontSize:32, fontWeight:800, fontFamily:"monospace", letterSpacing:-1, color: ySav >= 0 ? "#00e5a0" : "#ff5f72" }}>{fS(ySav)}</div>
        <div style={{ fontSize:11, fontFamily:"monospace", color: ySav >= 0 ? "rgba(0,229,160,.82)" : "rgba(224,85,104,.82)", marginTop:2 }}>
          {ySav >= 0 ? "Saved" : "Deficit"} · {ySp}% of income
        </div>
        {showInr && cadInr && <div style={{ fontSize:11, color:"var(--aa-odk3)", fontFamily:"monospace", marginTop:1 }}>{fI(ySav, cadInr)}</div>}
        {yEarn > 0 && (
          <div style={{ height:6, borderRadius:3, overflow:"hidden", display:"flex", gap:2, margin:"12px 0" }}>
            <div style={{ width:`${yEp}%`, background:"linear-gradient(90deg,#d96070,#a82848)", borderRadius:"3px 0 0 3px", minWidth: yExp>0?3:0 }} />
            <div style={{ width:`${yIp}%`, background:"linear-gradient(90deg,#c084fc,#3d8bff)", minWidth: yInv>0?3:0 }} />
            <div style={{ flex:1, background:"linear-gradient(90deg,#00f0b0,#00b8e0)", borderRadius:"0 3px 3px 0" }} />
          </div>
        )}
        <div style={{ display:"flex", gap:8 }}>
          {[["Income", yEarn, "#00f0b0", null], ["Expense", yExp, "#d96070", yEp+"%"], ["Invest", yInv, "#c084fc", yIp+"%"]].map(([l,v,c,p]) => (
            <div key={l} style={{ flex:1, background:"var(--aa-odk-card)", borderRadius:10, padding:"9px 10px", border:"1px solid var(--aa-odk-border)" }}>
              <div style={{ fontSize:9, fontWeight:700, letterSpacing:.7, textTransform:"uppercase", color:"var(--aa-odk3)", marginBottom:2 }}>{l}</div>
              <div style={{ fontSize:13, fontWeight:700, fontFamily:"monospace", color:c }}>{fS(v)}</div>
              {p && <div style={{ fontSize:9, fontWeight:700, fontFamily:"monospace", color:c, opacity:.7 }}>{p}</div>}
            </div>
          ))}
        </div>
      </div>

      {/* Allocation bar */}
      {earn > 0 && (
        <Card style={{ marginBottom:12 }}>
          <div style={{ fontSize:9, fontWeight:700, letterSpacing:1, textTransform:"uppercase", color:"var(--aa-text3)", marginBottom:8 }}>Income Allocation — {MONTHS[mo]}</div>
          <div style={{ height:10, borderRadius:5, overflow:"hidden", display:"flex", gap:2, marginBottom:8 }}>
            <div style={{ width:`${ep}%`, background:"linear-gradient(90deg,#d96070,#a82848)", borderRadius:"5px 0 0 5px", minWidth: exp>0?3:0 }} />
            <div style={{ width:`${ip}%`, background:"linear-gradient(90deg,#c084fc,#3d8bff)", minWidth: inv>0?3:0 }} />
            <div style={{ flex:1, background:"linear-gradient(90deg,#00f0b0,#00b8e0)", borderRadius:"0 5px 5px 0" }} />
          </div>
          <div style={{ display:"flex", gap:12, flexWrap:"wrap" }}>
            {[["Expense", ep, "#d96070"], ["Invest", ip, "#c084fc"], ["Balance", sp, "#00f0b0"]].map(([l,p,c]) => (
              <div key={l} style={{ display:"flex", alignItems:"center", gap:4, fontSize:10, color:"var(--aa-text2)" }}>
                <div style={{ width:8, height:8, borderRadius:2, background:c, flexShrink:0 }} />{l} {p}%
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Trend chart */}
      <SLabel>6-Month Trend</SLabel>
      <Card>
        <div style={{ display:"flex", gap:10, flexWrap:"wrap", marginBottom:10 }}>
          {[["Income","#00f0b0"],["Expenses","#d96070"],["Invested","#a87eff"]].map(([l,c]) => (
            <div key={l} style={{ display:"flex", alignItems:"center", gap:4, fontSize:10, color:"var(--aa-text2)" }}>
              <div style={{ width:9, height:9, borderRadius:2, background:c }} />{l}
            </div>
          ))}
        </div>
        <ResponsiveContainer width="100%" height={170}>
          <BarChart data={trendData} barSize={13} barCategoryGap="22%">
            <defs>
              <linearGradient id="hInc" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#00f0b0" stopOpacity={1}/><stop offset="100%" stopColor="#00b8e0" stopOpacity={0.8}/></linearGradient>
              <linearGradient id="hExp" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#d96070" stopOpacity={0.85}/><stop offset="100%" stopColor="#a02040" stopOpacity={0.6}/></linearGradient>
              <linearGradient id="hInv" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#c084fc" stopOpacity={1}/><stop offset="100%" stopColor="#3d8bff" stopOpacity={0.8}/></linearGradient>
            </defs>
            <XAxis dataKey="name" tick={{ fill:"var(--aa-text3)", fontSize:10 }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill:"var(--aa-text3)", fontSize:9 }} axisLine={false} tickLine={false} tickFormatter={v => fS(v)} width={48} />
            <Tooltip contentStyle={{ background:"var(--aa-bg2)", border:"1px solid var(--aa-border2)", borderRadius:8, fontSize:12 }} formatter={v => fC(v)} cursor={{ fill:"rgba(255,255,255,.04)" }} />
            <Bar dataKey="Income"   fill="url(#hInc)" radius={[5,5,0,0]} />
            <Bar dataKey="Expense"  fill="url(#hExp)" radius={[5,5,0,0]} />
            <Bar dataKey="Invested" fill="url(#hInv)" radius={[5,5,0,0]} />
          </BarChart>
        </ResponsiveContainer>
      </Card>

    </div>
  );
}

// ─── SECTION TAB (Earn / Exp / Inv) ──────────────────────────────────────────
function SectionTab({ sec, data, cats, yr, mo, cadInr, showInr, onSetData, onAddCat, onRenameCat, onEditCat, onDeleteCat, lims, onSetLim, toast }) {
  const [open, setOpen] = useState(new Set());
  const [editMode, setEditMode] = useState(false);
  const [editFields, setEditFields] = useState({});   // { [k]: { n, i } }
  const [editingLim, setEditingLim] = useState(null);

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

  return (
    <div>
      {/* Section total */}
      <div style={{ background:"var(--aa-bg2)", border:"1px solid rgba(255,255,255,.08)", borderRadius:14, padding:"13px 15px", marginBottom:12 }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:6 }}>
          <div style={{ fontSize:11, fontWeight:600, color:"var(--aa-text2)" }}>{labels[sec]} — {MONTHS[mo]} {yr}</div>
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
        <button onClick={() => editMode ? exitEditMode() : enterEditMode()} style={{ background:"none", border:"none", color: editMode ? "#00e5a0" : "var(--aa-text3)", cursor:"pointer", fontSize:10, fontWeight:700, padding:"0 2px", fontFamily:"inherit", letterSpacing:.5 }}>
          {editMode ? "✓ Done" : "✏️ Edit"}
        </button>
      </SLabel>

      {secCats.map(cat => {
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
        const balColor     = effectiveLim ? (rrspBalance < effectiveLim * 0.15 ? "#ff5f72" : rrspBalance < effectiveLim * 0.4 ? "#ffb84d" : "var(--aa-text3)") : "";

        return (
          <div key={cat.k} style={{ background:"var(--aa-card)", border:"1px solid rgba(255,255,255,.06)", borderRadius:12, marginBottom:7, overflow:"hidden" }}>
            <div style={{ display:"flex", alignItems:"center", padding:"10px 12px", gap:9, userSelect:"none" }}>
              {editMode ? (
                <input
                  value={editFields[cat.k]?.i ?? cat.i}
                  onClick={e => e.stopPropagation()}
                  onChange={e => setEditFields(prev => ({ ...prev, [cat.k]: { ...prev[cat.k], i: e.target.value } }))}
                  style={{ width:32, height:28, borderRadius:7, background:"var(--aa-input)", border:"1px solid rgba(0,229,160,.35)", textAlign:"center", fontSize:16, outline:"none", flexShrink:0, fontFamily:"inherit" }}
                />
              ) : (
                <div onClick={() => togCat(cat.k)} style={{ width:28, height:28, borderRadius:7, background:IBG[sec], display:"flex", alignItems:"center", justifyContent:"center", fontSize:13, flexShrink:0, cursor:"pointer" }}>{cat.i}</div>
              )}
              <div onClick={() => !editMode && togCat(cat.k)} style={{ flex:1, minWidth:0, cursor: editMode ? "default" : "pointer" }}>
                {editMode ? (
                  <input
                    value={editFields[cat.k]?.n ?? cat.n}
                    onClick={e => e.stopPropagation()}
                    onChange={e => setEditFields(prev => ({ ...prev, [cat.k]: { ...prev[cat.k], n: e.target.value } }))}
                    onKeyDown={e => e.key === "Enter" && exitEditMode()}
                    style={{ fontSize:12, fontWeight:600, background:"var(--aa-input)", border:"1px solid rgba(0,229,160,.35)", borderRadius:6, color:"var(--aa-text)", padding:"2px 7px", outline:"none", width:"100%", fontFamily:"inherit" }}
                  />
                ) : (
                  <div style={{ fontSize:12, fontWeight:600, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis", maxWidth:150 }}>{cat.n}</div>
                )}
                {effectiveLim && !editMode && (
                  <div style={{ fontSize:9, color:balColor, fontFamily:"monospace" }}>
                    {rrspLabel} · Bal {fC(rrspBalance)}
                  </div>
                )}
              </div>
              {editMode ? (
                <button onClick={() => { if (confirm(`Delete "${cat.n}"?`)) onDeleteCat(sec, cat.k); }}
                  style={{ background:"rgba(255,95,114,.15)", border:"1px solid rgba(255,95,114,.3)", borderRadius:7, padding:"5px 9px", color:"#ff5f72", fontSize:11, fontWeight:700, cursor:"pointer", fontFamily:"inherit", flexShrink:0 }}>
                  ✕
                </button>
              ) : (
                <>
                  <div onClick={() => togCat(cat.k)} style={{ textAlign:"right", flexShrink:0, cursor:"pointer" }}>
                    <div style={{ fontSize:13, fontWeight:700, fontFamily:"monospace", color: val > 0 ? acc : "var(--aa-text3)" }}>{val > 0 ? fC(val) : "—"}</div>
                    {val > 0 && showInr && cadInr && <div style={{ fontSize:9, fontFamily:"monospace", color:"var(--aa-text3)" }}>{fI(val, cadInr)}</div>}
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
                      <span style={{ color: rrspPct > 85 ? "#ff5f72" : "" }}>{fC(rrspTotal)} / {fC(effectiveLim)}</span>
                    </div>
                    <div style={{ height:5, background:"var(--aa-input)", borderRadius:3, overflow:"hidden" }}>
                      <div style={{ height:"100%", width:`${Math.min(rrspPct,100)}%`, background: rrspPct > 85 ? "linear-gradient(90deg,#ffb84d,#ff5f72)" : "linear-gradient(90deg,#4d9fff,#9b7ff4)", borderRadius:3 }} />
                    </div>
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
                          <button onClick={() => setEditingLim(cat.k)} style={{ background:"none", border:"none", color:"rgba(77,159,255,.45)", cursor:"pointer", fontSize:11, padding:"0 2px", lineHeight:1 }} title="Edit annual limit">✏️</button>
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

  return (
    <div>
      <SLabel>Annual Summary {yr}</SLabel>
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8, marginBottom:12 }}>
        {[["Income",yE,"#00e5a0","💚"],["Expenses",yX,"#ff5f72","🔴"],["Investments",yI,"#4d9fff","🔵"],["Net Balance",yB,yB>=0?"#00e5a0":"#ff5f72","🏦"]].map(([l,v,c,ic]) => (
          <Card key={l} style={{ padding:"12px 13px" }}>
            <div style={{ fontSize:16, marginBottom:3 }}>{ic}</div>
            <div style={{ fontSize:9, fontWeight:700, letterSpacing:.8, textTransform:"uppercase", color:"var(--aa-text3)" }}>{l}</div>
            <div style={{ fontSize:15, fontWeight:800, fontFamily:"monospace", color:c, marginTop:2 }}>{fC(v)}</div>
            {showInr && cadInr && <div style={{ fontSize:9, fontFamily:"monospace", color:"var(--aa-text3)" }}>{fI(v,cadInr)}</div>}
          </Card>
        ))}
      </div>

      <Card>
        <div style={{ display:"flex", gap:10, flexWrap:"wrap", marginBottom:10 }}>
          {[["Income","#00f0b0"],["Expenses","#d96070"],["Invested","#a87eff"]].map(([l,c]) => (
            <div key={l} style={{ display:"flex", alignItems:"center", gap:4, fontSize:10, color:"var(--aa-text2)" }}>
              <div style={{ width:9, height:9, borderRadius:2, background:c }} />{l}
            </div>
          ))}
        </div>
        <ResponsiveContainer width="100%" height={190}>
          <BarChart data={chartData} barSize={11} barCategoryGap="18%">
            <defs>
              <linearGradient id="yInc" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#00f0b0" stopOpacity={1}/><stop offset="100%" stopColor="#00b8e0" stopOpacity={0.8}/></linearGradient>
              <linearGradient id="yExp" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#d96070" stopOpacity={0.85}/><stop offset="100%" stopColor="#a02040" stopOpacity={0.6}/></linearGradient>
              <linearGradient id="yInv" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#c084fc" stopOpacity={1}/><stop offset="100%" stopColor="#3d8bff" stopOpacity={0.8}/></linearGradient>
            </defs>
            <XAxis dataKey="name" tick={{ fill:"var(--aa-text3)", fontSize:9 }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill:"var(--aa-text3)", fontSize:9 }} axisLine={false} tickLine={false} tickFormatter={v => fS(v)} width={46} />
            <Tooltip contentStyle={{ background:"var(--aa-bg2)", border:"1px solid var(--aa-border2)", borderRadius:8, fontSize:12 }} formatter={v => fC(v)} cursor={{ fill:"rgba(255,255,255,.04)" }} />
            <Bar dataKey="Income"   fill="url(#yInc)" radius={[4,4,0,0]} />
            <Bar dataKey="Expense"  fill="url(#yExp)" radius={[4,4,0,0]} />
            <Bar dataKey="Invested" fill="url(#yInv)" radius={[4,4,0,0]} />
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
                  [has?fS(e):"—", has?"#00e5a0":"var(--aa-text4)"],
                  [has?fS(x):"—", has?"#ff5f72":"var(--aa-text4)"],
                  [has?fS(i):"—", has?"#4d9fff":"var(--aa-text4)"],
                  [has?fS(b):"—", has?(b>=0?"#00e5a0":"#ff5f72"):"var(--aa-text4)"],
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
            [fS(yE),"#00e5a0"],
            [fS(yX),"#ff5f72"],
            [fS(yI),"#4d9fff"],
            [fS(yB),yB>=0?"#00e5a0":"#ff5f72"],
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
              <div style={{ fontSize:12, fontWeight:600 }}>{cat.i} {cat.n}</div>
              <div style={{ fontSize:11, fontFamily:"monospace", color: warn?"#ff5f72":"var(--aa-text2)" }}>{fC(yt)} / {fC(effLim)}</div>
            </div>
            <div style={{ fontSize:9, color:"var(--aa-text3)", marginBottom:4, fontFamily:"monospace" }}>
              {lt} {yr}–{endYr} · Mar {yr} – Feb {yr+1}
            </div>
            <div style={{ height:5, background:"var(--aa-input)", borderRadius:3, overflow:"hidden" }}>
              <div style={{ height:"100%", width:`${pU}%`, background: warn?"linear-gradient(90deg,#ffb84d,#ff5f72)":"linear-gradient(90deg,#4d9fff,#9b7ff4)", borderRadius:3 }} />
            </div>
            <div style={{ fontSize:9, color: warn?"#ff5f72":"var(--aa-text3)", marginTop:3 }}>Remaining: {fC(effLim-yt)}</div>
          </div>
        );
      })}
    </div>
  );
}

// ─── PORTFOLIO TAB ───────────────────────────────────────────────────────────
function PortfolioTab({ port, portSum, cadInr, showInr, onSetPort }) {
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name:"", cur:"CAD", pos:"", avg:"", price:"" });
  const [detail, setDetail] = useState(null);
  const [editForm, setEditForm] = useState(null);

  const { mv, profit, pct } = portSum;
  const maxMV = port.length ? Math.max(...port.map(p=>p.mvCAD||0)) : 1;

  function addHolding() {
    const pos = parseFloat(form.pos)||0, avg = parseFloat(form.avg)||0, price = parseFloat(form.price)||0;
    if (!form.name || !pos) return;
    const cur = form.cur.toUpperCase()||"CAD";
    const mv2 = pos*price, buy = pos*avg, pl = mv2-buy;
    const rate = cur==="INR"?(cadInr?1/cadInr:0.016):cur==="USD"?1.36:1;
    const newPort = [...port, { name:form.name, cur, pos, avg, price, mvCAD:mv2*rate, buyCAD:buy*rate, profit:pl*rate, pct:buy>0?(pl/buy)*100:0 }];
    onSetPort(newPort);
    setForm({ name:"", cur:"CAD", pos:"", avg:"", price:"" });
    setShowAdd(false);
  }

  if (!port.length && !showAdd) {
    return (
      <div style={{ textAlign:"center", padding:"40px 20px", color:"var(--aa-text2)" }}>
        <div style={{ fontSize:40, marginBottom:12 }}>📈</div>
        <div style={{ fontSize:15, fontWeight:700, marginBottom:8, color:"var(--aa-text)" }}>No portfolio data yet</div>
        <div style={{ fontSize:12, lineHeight:1.7, marginBottom:20 }}>Add holdings manually or populate your <code style={{ fontFamily:"monospace", color:"#4d9fff" }}>portfolio_data</code> sheet</div>
        <button onClick={() => setShowAdd(true)} style={{ background:"rgba(0,229,160,.14)", border:"1px solid rgba(0,229,160,.28)", borderRadius:12, padding:"11px 20px", color:"#00e5a0", fontSize:13, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>+ Add Holding</button>
      </div>
    );
  }

  return (
    <div>
      {/* Summary */}
      <div style={{ background:"var(--aa-port)", border:"1px solid rgba(77,159,255,.16)", borderRadius:18, padding:17, marginBottom:12 }}>
        <div style={{ fontSize:9, fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", color:"rgba(77,159,255,.6)", marginBottom:3 }}>Total Portfolio</div>
        <div style={{ fontSize:26, fontWeight:800, fontFamily:"monospace", color:"#4d9fff" }}>{fC(mv)}</div>
        {showInr && cadInr && <div style={{ fontSize:11, color:"var(--aa-text2)", fontFamily:"monospace" }}>{fI(mv,cadInr)}</div>}
        <div style={{ display:"flex", gap:16, marginTop:12 }}>
          {[["Total P&L", fC(profit), profit>=0?"#00e5a0":"#ff5f72"], ["Return", (profit>=0?"+":"")+pct.toFixed(2)+"%", profit>=0?"#00e5a0":"#ff5f72"]].map(([l,v,c]) => (
            <div key={l}>
              <div style={{ fontSize:9, fontWeight:700, textTransform:"uppercase", color:"var(--aa-text3)" }}>{l}</div>
              <div style={{ fontSize:17, fontWeight:800, fontFamily:"monospace", color:c }}>{v}</div>
            </div>
          ))}
        </div>
      </div>

      <SLabel>{port.length} Holdings</SLabel>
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
                  <div style={{ fontSize:12, fontWeight:600, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{p.name}</div>
                  <div style={{ fontSize:10, color:"var(--aa-text3)", marginTop:1 }}>{p.cur} · {p.pos} units</div>
                </div>
                <div style={{ textAlign:"right" }}>
                  <div style={{ fontSize:12, fontWeight:700, fontFamily:"monospace" }}>{fS(mv2)}</div>
                  {showInr && cadInr && <div style={{ fontSize:9, fontFamily:"monospace", color:"var(--aa-text3)" }}>{fI(mv2,cadInr)}</div>}
                </div>
                <div style={{ textAlign:"right", fontSize:12, fontWeight:800, fontFamily:"monospace", color: pct2>=0?"#00e5a0":"#ff5f72" }}>{pct2>=0?"+":""}{pct2.toFixed(1)}%</div>
              </div>
              <div style={{ marginTop:6, height:3, background:"var(--aa-input)", borderRadius:2, overflow:"hidden" }}>
                <div style={{ height:"100%", width:`${bw}%`, background: pct2>=0?"#00e5a0":"#ff5f72", borderRadius:2, opacity:.7 }} />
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
        <Card style={{ border:"1px solid rgba(0,229,160,.2)" }}>
          <div style={{ fontSize:13, fontWeight:700, marginBottom:12, color:"#00e5a0" }}>Add Holding</div>
          {[["name","Name (e.g. Apple Inc)","text"],["cur","Currency: CAD / USD / INR","text"],["pos","Units / Shares","number"],["avg","Avg buy price","number"],["price","Current price","number"]].map(([k,ph,type]) => (
            <input key={k} type={type} placeholder={ph} value={form[k]} onChange={e=>setForm(f=>({...f,[k]:e.target.value}))}
              style={{ width:"100%", padding:"9px 12px", background:"var(--aa-input)", border:"1px solid var(--aa-border2)", borderRadius:9, color:"var(--aa-text)", fontFamily:"inherit", fontSize:13, outline:"none", marginBottom:8 }}
            />
          ))}
          <div style={{ display:"flex", gap:8 }}>
            <button onClick={addHolding} style={{ flex:1, padding:11, borderRadius:10, border:"none", cursor:"pointer", fontSize:13, fontWeight:700, color:"#000", background:"#00e5a0", fontFamily:"inherit" }}>Add</button>
            <button onClick={() => setShowAdd(false)} style={{ flex:1, padding:11, borderRadius:10, border:"1px solid var(--aa-border2)", cursor:"pointer", fontSize:13, fontWeight:700, color:"var(--aa-text2)", background:"var(--aa-card2)", fontFamily:"inherit" }}>Cancel</button>
          </div>
        </Card>
      )}

      {/* Detail modal */}
      {detail !== null && port[detail] && (() => {
        const p = port[detail];
        function closeDetail() { setDetail(null); setEditForm(null); }
        function startEdit() { setEditForm({ name:p.name, cur:p.cur, pos:String(p.pos), avg:String(p.avg), price:String(p.price) }); }
        function saveEdit() {
          const pos=parseFloat(editForm.pos)||0, avg=parseFloat(editForm.avg)||0, price=parseFloat(editForm.price)||0;
          if (!editForm.name || !pos) return;
          const cur=(editForm.cur||"CAD").toUpperCase();
          const mv2=pos*price, buy=pos*avg, pl=mv2-buy;
          const rate=cur==="INR"?(cadInr?1/cadInr:0.016):cur==="USD"?1.36:1;
          const updated=[...port]; updated[detail]={ name:editForm.name, cur, pos, avg, price, mvCAD:mv2*rate, buyCAD:buy*rate, profit:pl*rate, pct:buy>0?(pl/buy)*100:0 };
          onSetPort(updated); setEditForm(null);
        }
        return (
          <div onClick={closeDetail} style={{ position:"absolute", inset:0, background:"rgba(0,0,0,.78)", zIndex:60, display:"flex", alignItems:"flex-end", justifyContent:"center" }}>
            <div onClick={e=>e.stopPropagation()} style={{ background:"var(--aa-bg3)", borderRadius:"20px 20px 0 0", padding:"18px 20px 32px", width:"100%", border:"1px solid rgba(255,255,255,.08)", borderBottom:"none" }}>
              <div style={{ width:34, height:4, background:"var(--aa-border2)", borderRadius:2, margin:"0 auto 14px" }} />
              {editForm ? (
                <>
                  <div style={{ fontSize:13, fontWeight:700, color:"#00e5a0", marginBottom:12 }}>Edit Holding</div>
                  {[["name","Name","text"],["cur","Currency (CAD/USD/INR)","text"],["pos","Units / Shares","number"],["avg","Avg buy price","number"],["price","Current price","number"]].map(([k,ph,type]) => (
                    <input key={k} type={type} placeholder={ph} value={editForm[k]} onChange={e=>setEditForm(f=>({...f,[k]:e.target.value}))}
                      style={{ width:"100%", padding:"9px 12px", background:"var(--aa-input)", border:"1px solid var(--aa-border2)", borderRadius:9, color:"var(--aa-text)", fontFamily:"inherit", fontSize:13, outline:"none", marginBottom:8, boxSizing:"border-box" }} />
                  ))}
                  <div style={{ display:"flex", gap:8, marginTop:4 }}>
                    <button onClick={saveEdit} style={{ flex:1, padding:12, borderRadius:10, border:"none", cursor:"pointer", fontSize:13, fontWeight:700, color:"#000", background:"#00e5a0", fontFamily:"inherit" }}>Save</button>
                    <button onClick={() => setEditForm(null)} style={{ flex:1, padding:12, borderRadius:10, border:"1px solid var(--aa-border2)", cursor:"pointer", fontSize:13, fontWeight:700, color:"var(--aa-text2)", background:"var(--aa-card2)", fontFamily:"inherit" }}>Cancel</button>
                  </div>
                </>
              ) : (
                <>
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:3 }}>
                    <div>
                      <div style={{ fontSize:16, fontWeight:800 }}>{p.name}</div>
                      <div style={{ fontSize:12, color:"var(--aa-text2)", marginTop:2 }}>{p.cur} · {p.pos} units @ avg {p.avg}</div>
                    </div>
                    <button onClick={startEdit} style={{ background:"var(--aa-input)", border:"1px solid var(--aa-border2)", borderRadius:8, padding:"5px 10px", color:"var(--aa-text)", fontSize:12, cursor:"pointer", fontFamily:"inherit", flexShrink:0 }}>✏️ Edit</button>
                  </div>
                  <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8, margin:"14px 0" }}>
                    {[["Market Value",fC(p.mvCAD||0),"#4d9fff"],["P&L",fC(p.profit||0),(p.profit||0)>=0?"#00e5a0":"#ff5f72"],["Return",(p.pct||0).toFixed(2)+"%",(p.pct||0)>=0?"#00e5a0":"#ff5f72"],["INR Value",cadInr?fI(p.mvCAD||0,cadInr):"—","#ffb84d"]].map(([l,v,c]) => (
                      <div key={l} style={{ background:"var(--aa-bg2)", borderRadius:8, padding:"10px 12px" }}>
                        <div style={{ fontSize:9, fontWeight:700, textTransform:"uppercase", color:"var(--aa-text3)", marginBottom:2 }}>{l}</div>
                        <div style={{ fontSize:14, fontWeight:800, fontFamily:"monospace", color:c }}>{v}</div>
                      </div>
                    ))}
                  </div>
                  <button onClick={closeDetail} style={{ width:"100%", padding:13, borderRadius:12, border:"1px solid var(--aa-border2)", cursor:"pointer", fontSize:14, fontWeight:700, color:"var(--aa-text2)", background:"var(--aa-card2)", fontFamily:"inherit" }}>Close</button>
                  <button onClick={() => { const np=[...port]; np.splice(detail,1); onSetPort(np); closeDetail(); }}
                    style={{ width:"100%", padding:12, borderRadius:12, border:"1px solid rgba(255,95,114,.25)", cursor:"pointer", fontSize:13, fontWeight:700, color:"#ff5f72", background:"rgba(255,95,114,.1)", fontFamily:"inherit", marginTop:8 }}>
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
    <button onClick={onClick} style={{ width:42, height:24, background: on?"#00e5a0":"var(--aa-border2)", borderRadius:12, position:"relative", cursor:"pointer", border:"none", transition:"background .3s", flexShrink:0 }}>
      <div style={{ position:"absolute", width:18, height:18, borderRadius:"50%", background:"#fff", top:3, left: on?21:3, transition:"left .3s", boxShadow:"0 1px 4px rgba(0,0,0,.3)" }} />
    </button>
  );
}

function SettingsTab({ cfg, cadInr, showInr, onToggleInr, onSaveCfg, onSyncSheet, sheetLoading, onLogout, onClear, user, theme, onToggleTheme, onFetchFX }) {
  const [editCfg, setEditCfg] = useState(false);
  const [form, setForm] = useState({ sid:cfg?.sid||"", ak:cfg?.ak||"", sa:cfg?.sa||"" });
  const [curForm, setCurForm] = useState({ baseCur: cfg?.baseCur||"CAD", convCur: cfg?.convCur||"INR" });
  const [familyEdit, setFamilyEdit] = useState(false);
  const [familyName, setFamilyName] = useState(cfg?.familyName || "Sri & Saru Family");
  const [nameEdit, setNameEdit] = useState(false);
  const defaultName = user === "sriramravi19@gmail.com" ? "Sri" : "Saru";
  const [displayName, setDisplayName] = useState(cfg?.displayName || defaultName);
  const isSri = user === "sriramravi19@gmail.com";
  const base = cfg?.baseCur || "CAD";
  const conv = cfg?.convCur || "INR";
  const shownName = cfg?.displayName || defaultName;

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
            <button onClick={onSave} style={{ padding:"9px 14px", borderRadius:9, border:"none", cursor:"pointer", fontSize:12, fontWeight:700, color:"#000", background:"#00e5a0", fontFamily:"inherit" }}>Save</button>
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
      <Card style={{ display:"flex", alignItems:"center", gap:12, marginBottom:8 }}>
        <div style={{ width:46, height:46, borderRadius:"50%", background: isSri ? "linear-gradient(135deg,#00e5a0,#00c87a)" : "linear-gradient(135deg,#4d9fff,#3b82f6)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:18, fontWeight:700, color:"#000", flexShrink:0 }}>
          {shownName.slice(0,2).toUpperCase()}
        </div>
        <div style={{ flex:1 }}>
          <div style={{ fontSize:14, fontWeight:700 }}>{shownName}</div>
          <div style={{ fontSize:11, color:"var(--aa-text3)", marginTop:2 }}>{user}</div>
        </div>
        <button onClick={onLogout} style={{ background:"rgba(255,95,114,.1)", border:"1px solid rgba(255,95,114,.25)", borderRadius:8, padding:"7px 12px", color:"#ff5f72", fontSize:12, fontWeight:600, cursor:"pointer", fontFamily:"inherit" }}>Sign out</button>
      </Card>

      {/* Display name */}
      <Card style={{ marginBottom:8 }}>
        <div style={{ fontSize:11, fontWeight:700, color:"var(--aa-text3)", letterSpacing:.5, marginBottom:6 }}>DISPLAY NAME</div>
        {nameEdit ? (
          <div style={{ display:"flex", gap:8 }}>
            <input value={displayName} onChange={e => setDisplayName(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") { onSaveCfg({ ...cfg, displayName: displayName.trim() || defaultName }); setNameEdit(false); } }}
              placeholder={defaultName}
              style={{ flex:1, padding:"9px 12px", background:"var(--aa-input)", border:"1px solid var(--aa-border2)", borderRadius:9, color:"var(--aa-text)", fontFamily:"inherit", fontSize:13, outline:"none" }}
              autoFocus
            />
            <button onClick={() => { onSaveCfg({ ...cfg, displayName: displayName.trim() || defaultName }); setNameEdit(false); }}
              style={{ padding:"9px 14px", borderRadius:9, border:"none", cursor:"pointer", fontSize:12, fontWeight:700, color:"#000", background:"#00e5a0", fontFamily:"inherit" }}>Save</button>
            <button onClick={() => { setDisplayName(cfg?.displayName || defaultName); setNameEdit(false); }}
              style={{ padding:"9px 12px", borderRadius:9, border:"1px solid var(--aa-border2)", cursor:"pointer", fontSize:12, color:"var(--aa-text3)", background:"transparent", fontFamily:"inherit" }}>✕</button>
          </div>
        ) : (
          <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between" }}>
            <span style={{ fontSize:14, fontWeight:600 }}>{shownName}</span>
            <button onClick={() => setNameEdit(true)}
              style={{ padding:"6px 12px", borderRadius:8, border:"1px solid var(--aa-border2)", cursor:"pointer", fontSize:11, fontWeight:600, color:"var(--aa-text2)", background:"transparent", fontFamily:"inherit" }}>Edit</button>
          </div>
        )}
        <div style={{ fontSize:10, color:"var(--aa-text4)", marginTop:5 }}>Your name shown in the lock screen &amp; notifications</div>
      </Card>

      {/* Family name */}
      <Card style={{ marginBottom:12 }}>
        <div style={{ fontSize:11, fontWeight:700, color:"var(--aa-text3)", letterSpacing:.5, marginBottom:6 }}>FAMILY NAME</div>
        {familyEdit ? (
          <div style={{ display:"flex", gap:8 }}>
            <input value={familyName} onChange={e => setFamilyName(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") { onSaveCfg({ ...cfg, familyName: familyName.trim() || "Sri & Saru Family" }); setFamilyEdit(false); } }}
              placeholder="e.g. Sri & Saru Family"
              style={{ flex:1, padding:"9px 12px", background:"var(--aa-input)", border:"1px solid var(--aa-border2)", borderRadius:9, color:"var(--aa-text)", fontFamily:"inherit", fontSize:13, outline:"none" }}
              autoFocus
            />
            <button onClick={() => { onSaveCfg({ ...cfg, familyName: familyName.trim() || "Sri & Saru Family" }); setFamilyEdit(false); }}
              style={{ padding:"9px 14px", borderRadius:9, border:"none", cursor:"pointer", fontSize:12, fontWeight:700, color:"#000", background:"#00e5a0", fontFamily:"inherit" }}>Save</button>
            <button onClick={() => { setFamilyName(cfg?.familyName || "Sri & Saru Family"); setFamilyEdit(false); }}
              style={{ padding:"9px 12px", borderRadius:9, border:"1px solid var(--aa-border2)", cursor:"pointer", fontSize:12, color:"var(--aa-text3)", background:"transparent", fontFamily:"inherit" }}>✕</button>
          </div>
        ) : (
          <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between" }}>
            <span style={{ fontSize:14, fontWeight:600 }}>{cfg?.familyName || "Sri & Saru Family"}</span>
            <button onClick={() => setFamilyEdit(true)}
              style={{ padding:"6px 12px", borderRadius:8, border:"1px solid var(--aa-border2)", cursor:"pointer", fontSize:11, fontWeight:600, color:"var(--aa-text2)", background:"transparent", fontFamily:"inherit" }}>Edit</button>
          </div>
        )}
        <div style={{ fontSize:10, color:"var(--aa-text4)", marginTop:5 }}>Shown on the login screen</div>
      </Card>

      <SLabel>Google Sheets</SLabel>
      <Card style={{ padding:"4px 14px" }}>
        <SettingRow label="Connection" sub={cfg?.sid?"Connected to your sheet":"Not configured"} right={<Dot color={cfg?.sid?"#00e5a0":"#ff5f72"} />} />
        <SettingRow label="Write access" sub={cfg?.sa?"Service account key set — writes enabled":"No key — read only"} right={<Dot color={cfg?.sa?"#00e5a0":"#ffb84d"} />} />
        {cfg?.sid && <SettingRow label="Sheet ID" sub={<span style={{ fontFamily:"monospace", fontSize:10, wordBreak:"break-all" }}>{cfg.sid}</span>} right={null} />}
      </Card>
      <button onClick={() => setEditCfg(!editCfg)} style={{ width:"100%", padding:11, borderRadius:12, border:"1px solid rgba(255,255,255,.08)", background:"var(--aa-card)", color:"var(--aa-text2)", fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:"inherit", marginBottom:8 }}>
        {editCfg ? "Close Config" : "Edit Sheets Configuration"}
      </button>
      {editCfg && (
        <Card style={{ border:"1px solid rgba(0,229,160,.2)", marginBottom:8 }}>
          {[["sid","Spreadsheet ID"],["ak","API Key (AIzaSy...)"]].map(([k,ph]) => (
            <input key={k} placeholder={ph} value={form[k]} onChange={e=>setForm(f=>({...f,[k]:e.target.value}))}
              style={{ width:"100%", padding:"10px 12px", background:"var(--aa-input)", border:"1px solid var(--aa-border2)", borderRadius:9, color:"var(--aa-text)", fontFamily:"inherit", fontSize:13, outline:"none", marginBottom:8 }}
            />
          ))}
          <textarea placeholder={"Service Account JSON\n{\"type\":\"service_account\",\"project_id\":\"...\", ...}"} value={form.sa} onChange={e=>setForm(f=>({...f,sa:e.target.value}))}
            rows={4}
            style={{ width:"100%", padding:"10px 12px", background:"var(--aa-input)", border:"1px solid var(--aa-border2)", borderRadius:9, color:"var(--aa-text)", fontFamily:"monospace", fontSize:11, outline:"none", marginBottom:8, resize:"vertical", boxSizing:"border-box" }}
          />
          <button onClick={() => { onSaveCfg(form); setEditCfg(false); }} style={{ width:"100%", padding:12, borderRadius:11, border:"none", cursor:"pointer", fontSize:13, fontWeight:700, color:"#000", background:"#00e5a0", fontFamily:"inherit" }}>Save Configuration</button>
        </Card>
      )}
      <button onClick={onSyncSheet} disabled={sheetLoading} style={{ width:"100%", padding:11, borderRadius:12, border:"1px solid rgba(0,229,160,.2)", background:"rgba(0,229,160,.07)", color: sheetLoading ? "var(--aa-text4)" : "#00e5a0", fontSize:13, fontWeight:600, cursor: sheetLoading ? "default" : "pointer", fontFamily:"inherit", marginBottom:8 }}>
        {sheetLoading ? "Loading from Sheet…" : "↓ Pull latest from Sheet"}
      </button>

      <SLabel>Currency</SLabel>
      <Card style={{ padding:"12px 14px", marginBottom:8 }}>
        <div style={{ display:"flex", gap:8, marginBottom:10 }}>
          <div style={{ flex:1 }}>
            <div style={{ fontSize:10, fontWeight:700, color:"var(--aa-text3)", marginBottom:4, letterSpacing:.5 }}>BASE CURRENCY</div>
            <input
              value={curForm.baseCur}
              onChange={e => setCurForm(f => ({ ...f, baseCur: e.target.value.toUpperCase() }))}
              placeholder="CAD"
              maxLength={4}
              style={{ width:"100%", padding:"9px 10px", background:"var(--aa-input)", border:"1px solid var(--aa-border2)", borderRadius:9, color:"var(--aa-text)", fontFamily:"monospace", fontSize:14, fontWeight:700, outline:"none", boxSizing:"border-box", textAlign:"center", letterSpacing:1 }}
            />
          </div>
          <div style={{ flex:1 }}>
            <div style={{ fontSize:10, fontWeight:700, color:"var(--aa-text3)", marginBottom:4, letterSpacing:.5 }}>CONVERT TO</div>
            <input
              value={curForm.convCur}
              onChange={e => setCurForm(f => ({ ...f, convCur: e.target.value.toUpperCase() }))}
              placeholder="INR"
              maxLength={4}
              style={{ width:"100%", padding:"9px 10px", background:"var(--aa-input)", border:"1px solid var(--aa-border2)", borderRadius:9, color:"#4d9fff", fontFamily:"monospace", fontSize:14, fontWeight:700, outline:"none", boxSizing:"border-box", textAlign:"center", letterSpacing:1 }}
            />
          </div>
          <button
            onClick={() => {
              const updated = { ...cfg, baseCur: curForm.baseCur||"CAD", convCur: curForm.convCur||"INR" };
              onSaveCfg(updated);
              setTimeout(() => onFetchFX(true), 100);
            }}
            style={{ alignSelf:"flex-end", padding:"9px 13px", borderRadius:9, border:"none", cursor:"pointer", fontSize:12, fontWeight:700, color:"#000", background:"linear-gradient(135deg,#00e5a0,#00c4ea)", fontFamily:"inherit", flexShrink:0 }}>
            Apply
          </button>
        </div>
        {cadInr && cadInr !== 1 && (
          <div style={{ fontSize:11, color:"var(--aa-text3)", fontFamily:"monospace" }}>
            1 {base} = <span style={{ color:"#4d9fff", fontWeight:700 }}>{cadInr.toFixed(4)}</span> {conv}
          </div>
        )}
      </Card>

      <SLabel>Display</SLabel>
      <Card style={{ padding:"4px 14px" }}>
        <SettingRow label={`Show ${conv} conversion`} sub={cadInr && cadInr !== 1 ? `1 ${base} = ${cadInr.toFixed(2)} ${conv}` : "Fetching rate…"} right={<Toggle on={showInr} onClick={onToggleInr} />} />
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"11px 0", borderTop:"1px solid var(--aa-line)" }}>
          <div>
            <div style={{ fontSize:13, fontWeight:600 }}>Theme</div>
            <div style={{ fontSize:11, color:"var(--aa-text3)", marginTop:1 }}>{theme === 'system' ? 'Follows device setting' : theme === 'dark' ? 'Always dark' : 'Always light'}</div>
          </div>
          <div style={{ display:"flex", gap:4 }}>
            {[['system','Auto'],['light','Light'],['dark','Dark']].map(([t,label]) => (
              <button key={t} onClick={() => onToggleTheme(t)}
                style={{ padding:"6px 11px", borderRadius:8, border:`1px solid ${theme===t ? "var(--aa-acc-inv)" : "var(--aa-border2)"}`, background: theme===t ? "rgba(77,159,255,.15)" : "transparent", color: theme===t ? "#4d9fff" : "var(--aa-text3)", fontSize:11, fontWeight:700, cursor:"pointer", fontFamily:"inherit", transition:"all .15s" }}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </Card>

      <SLabel>Data</SLabel>
      <Card style={{ padding:"4px 14px" }}>
        <SettingRow label="Clear all local data" sub="Cannot be undone" right={
          <button onClick={onClear} style={{ background:"rgba(255,95,114,.1)", border:"1px solid rgba(255,95,114,.25)", borderRadius:8, padding:"6px 12px", color:"#ff5f72", fontSize:12, fontWeight:600, cursor:"pointer", fontFamily:"inherit" }}>Clear</button>
        } />
      </Card>

      <SLabel>Share with {isSri ? "Saru" : "Sri"}</SLabel>
      <Card style={{ border:"1px solid rgba(77,159,255,.18)", background:"rgba(77,159,255,.07)" }}>
        <div style={{ fontSize:12, color:"var(--aa-text2)", lineHeight:1.8 }}>
          {cfg?.sid ? (
            <>✅ Sheets connected!<br /><strong style={{ color:"var(--aa-text)" }}>For {isSri?"Saru":"Sri"}:</strong><br />
            1. Open this same app URL<br />
            2. Tap ⚙️ → Edit Sheets Configuration<br />
            3. Enter the same Sheet ID &amp; API Key<br />
            4. Both share the same live data</>
          ) : "Connect Google Sheets first (Edit Sheets Configuration above), then share the app URL + Sheet ID with your partner."}
        </div>
      </Card>

      <div style={{ textAlign:"center", padding:"20px 0 8px", color:"var(--aa-text4)", fontSize:11 }}>
        FINIO · v{APP_VERSION}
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
        <div style={{ width:18, height:18, borderRadius:5, border:`2px solid ${checked ? "#4d9fff" : "var(--aa-border2)"}`, background: checked ? "#4d9fff" : "transparent", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0, transition:"all .15s" }}>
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
                  <div style={{ display:"flex", alignItems:"center", background:"var(--aa-input)", border:"1px solid #4d9fff55", borderRadius:11, overflow:"hidden" }}>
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
                    <span style={{ fontSize:12, fontWeight:700, fontFamily:"monospace", color:"#4d9fff" }}>
                      {MONTHS[startMo]} {startYr} → {MONTHS[endMo]} {endYr}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        <button onClick={handleAdd}
          style={{ width:"100%", padding:13, borderRadius:12, border:"none", cursor:"pointer", fontSize:14, fontWeight:700, color:"#000", background:"linear-gradient(135deg,#00e5a0,#00c4ea)", fontFamily:"inherit", marginTop:4 }}>
          Add Category
        </button>
        <button onClick={onClose} style={{ width:"100%", padding:12, borderRadius:12, border:"1px solid var(--aa-border2)", cursor:"pointer", fontSize:13, fontWeight:700, color:"var(--aa-text2)", background:"var(--aa-card2)", fontFamily:"inherit", marginTop:8 }}>Cancel</button>
      </div>
    </div>
  );
}

// ─── SESSION HELPERS ─────────────────────────────────────────────────────────
const getSession = () => { try { return JSON.parse(localStorage.getItem(SESSION_KEY)); } catch { return null; } };
const saveSession = (patch) => { try { const s = getSession() || {}; localStorage.setItem(SESSION_KEY, JSON.stringify({ ...s, ...patch })); } catch {} };
const clearSession = () => { try { localStorage.removeItem(SESSION_KEY); } catch {} };

async function registerBiometric(userId) {
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const cred = await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { name:"AA Finance", id: location.hostname },
      user: { id: new TextEncoder().encode(userId), name: userId, displayName: userId.includes("sriramravi") ? "Sri" : "Saru" },
      pubKeyCredParams: [{ type:"public-key", alg:-7 }, { type:"public-key", alg:-257 }],
      authenticatorSelection: { authenticatorAttachment:"platform", userVerification:"required", residentKey:"preferred" },
      timeout: 60000,
    }
  });
  localStorage.setItem(BIO_CRED_KEY, JSON.stringify({ credId: Array.from(new Uint8Array(cred.rawId)), userId }));
}

// ─── GOOGLE SHEETS SYNC ──────────────────────────────────────────────────────

async function getServiceAccountToken(saJson) {
  const sa = JSON.parse(saJson);
  const now = Math.floor(Date.now() / 1000);
  const b64url = obj => btoa(JSON.stringify(obj)).replace(/=+$/,"").replace(/\+/g,"-").replace(/\//g,"_");
  const sigInput = `${b64url({ alg:"RS256", typ:"JWT" })}.${b64url({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/spreadsheets",
    aud: "https://oauth2.googleapis.com/token",
    iat: now, exp: now + 3600,
  })}`;
  const pem = sa.private_key.replace(/-----[^-]+-----/g,"").replace(/\s/g,"");
  const keyData = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", keyData, { name:"RSASSA-PKCS1-v1_5", hash:"SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(sigInput));
  const sigB64 = btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/=+$/,"").replace(/\+/g,"-").replace(/\//g,"_");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method:"POST", headers:{"Content-Type":"application/x-www-form-urlencoded"},
    body:`grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${sigInput}.${sigB64}`,
  });
  const j = await res.json();
  if (!j.access_token) throw new Error("Token failed: " + JSON.stringify(j));
  return j.access_token;
}

// New sheet layout: one tab per year, categories as rows, months as columns
// Row 1 header: Section | Category | Jan | Feb | ... | Dec
// Rows 2..N: one fixed row per category (earn → exp → inv order)
const ALL_CATS = [
  ...DCATS.earn.map(c => ({ sec:"earn", ...c })),
  ...DCATS.exp.map(c  => ({ sec:"exp",  ...c })),
  ...DCATS.inv.map(c  => ({ sec:"inv",  ...c })),
];

// 1-based sheet row for a sec+key (row 1 = header, row 2 = first cat)
function catRowNum(sec, k) {
  const idx = ALL_CATS.findIndex(c => c.sec === sec && c.k === k);
  return idx === -1 ? null : idx + 2;
}

// Column letter for month index (0=Jan → C, 11=Dec → N)
// A=Section, B=Category, C..N = Jan..Dec
function moColLetter(mo) {
  return String.fromCharCode(65 + mo + 2);
}

// Ensure a per-year tab exists with the pivoted skeleton layout
async function ensureYearTab(sid, token, yr) {
  const meta = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sid}`,
    { headers:{ Authorization:`Bearer ${token}` } }
  );
  const metaJ = await meta.json();
  if (metaJ.error) throw new Error(JSON.stringify(metaJ.error));

  const exists = (metaJ.sheets || []).some(s => s.properties.title === String(yr));
  if (!exists) {
    const cr = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${sid}:batchUpdate`,
      { method:"POST", headers:{ Authorization:`Bearer ${token}`, "Content-Type":"application/json" },
        body: JSON.stringify({ requests:[{ addSheet:{ properties:{ title:String(yr) } } }] }) }
    );
    const crJ = await cr.json();
    if (crJ.error) throw new Error(JSON.stringify(crJ.error));
  }

  // Check if layout already written
  const chk = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sid}/values/${encodeURIComponent(`${yr}!A1`)}`,
    { headers:{ Authorization:`Bearer ${token}` } }
  );
  const chkJ = await chk.json();
  if (chkJ.values?.[0]?.[0] === "Section") return; // already set up

  // Write full skeleton: header + all category rows
  const rows = [
    ["Section", "Category", ...MONTHS],
    ...ALL_CATS.map(c => [c.sec, c.k, ...Array(12).fill("")]),
  ];
  const range = encodeURIComponent(`${yr}!A1:N${rows.length}`);
  const upd = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sid}/values/${range}?valueInputOption=RAW`,
    { method:"PUT", headers:{ Authorization:`Bearer ${token}`, "Content-Type":"application/json" },
      body: JSON.stringify({ values: rows }) }
  );
  const updJ = await upd.json();
  if (updJ.error) throw new Error("Layout write failed: " + JSON.stringify(updJ.error));
}

// Fetch all year tabs and return { data }
async function fetchSheetData(sid, token) {
  const meta = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sid}`,
    { headers:{ Authorization:`Bearer ${token}` } }
  );
  const metaJ = await meta.json();
  if (metaJ.error) throw new Error(JSON.stringify(metaJ.error));

  const yearTabs = (metaJ.sheets || [])
    .map(s => s.properties.title)
    .filter(t => /^\d{4}$/.test(t) && parseInt(t) >= 2000 && parseInt(t) <= 2100);

  const data = {};
  for (const tabName of yearTabs) {
    const tabYr = parseInt(tabName);
    const res = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${sid}/values/${encodeURIComponent(tabName)}`,
      { headers:{ Authorization:`Bearer ${token}` } }
    );
    const j = await res.json();
    if (j.error) continue;
    const rows = j.values || [];
    if (rows.length < 2) continue;

    data[tabYr] = {};
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      const sec = row[0], k = row[1];
      if (!sec || !k) continue;
      for (let mo = 0; mo < 12; mo++) {
        const val = (row[mo + 2] || "").trim();
        if (!val) continue;
        if (!data[tabYr][mo]) data[tabYr][mo] = { earn:{}, exp:{}, inv:{} };
        if (data[tabYr][mo][sec]) data[tabYr][mo][sec][k] = val;
      }
    }
  }
  return { data };
}

// Write a single cell in the per-year pivoted tab
async function writeSheetCell(sid, token, yr, mo, sec, k, v) {
  const rowNum = catRowNum(sec, k);
  if (!rowNum) throw new Error(`Unknown category: ${sec}.${k}`);
  const cell = encodeURIComponent(`${yr}!${moColLetter(mo)}${rowNum}`);
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sid}/values/${cell}?valueInputOption=RAW`,
    { method:"PUT", headers:{ Authorization:`Bearer ${token}`, "Content-Type":"application/json" },
      body: JSON.stringify({ values:[[String(v)]] }) }
  );
  const j = await res.json();
  if (j.error) throw new Error(JSON.stringify(j.error));
}

// ─── NOTIFICATIONS SHEET SYNC ────────────────────────────────────────────────
const NOTIFY_TAB = "aa_notifications"; // Columns: A=ISO timestamp, B=from name, C=message

// Append a notification row; auto-creates the tab on first use
async function appendNotification(sid, token, from, msg) {
  const range   = encodeURIComponent(`${NOTIFY_TAB}!A:C`);
  const hdrs    = { Authorization:`Bearer ${token}`, "Content-Type":"application/json" };
  const payload = JSON.stringify({ values:[[new Date().toISOString(), from, msg]] });
  const url     = `https://sheets.googleapis.com/v4/spreadsheets/${sid}/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;

  let j = await (await fetch(url, { method:"POST", headers:hdrs, body:payload })).json();
  if (j.error) {
    // Tab doesn't exist yet — create it then retry once
    await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sid}:batchUpdate`, {
      method:"POST", headers:hdrs,
      body: JSON.stringify({ requests:[{ addSheet:{ properties:{ title:NOTIFY_TAB } } }] }),
    });
    j = await (await fetch(url, { method:"POST", headers:hdrs, body:payload })).json();
    if (j.error) throw new Error(JSON.stringify(j.error));
  }
}

// Return all notification rows [[ts, from, msg], ...]
async function fetchNotifications(sid, token) {
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sid}/values/${encodeURIComponent(`${NOTIFY_TAB}!A:C`)}`,
    { headers:{ Authorization:`Bearer ${token}` } }
  );
  const j = await res.json();
  if (j.error) return []; // Tab not created yet
  return (j.values || []).filter(r => r.length >= 3);
}

// ─── PORTFOLIO SHEET SYNC ────────────────────────────────────────────────────
const PORT_TAB = "portfolio_data";
const PORT_HEADER = ["Name","Currency","Units","AvgBuy","CurPrice","MarketValueCAD","BuyCostCAD","ProfitCAD","PctReturn"];

// Write full portfolio list to the portfolio_data tab (clear + overwrite)
async function writePortfolioToSheet(sid, token, port) {
  // Ensure tab exists
  const meta = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sid}`,
    { headers:{ Authorization:`Bearer ${token}` } });
  const metaJ = await meta.json();
  if (metaJ.error) throw new Error(JSON.stringify(metaJ.error));
  const exists = (metaJ.sheets || []).some(s => s.properties.title === PORT_TAB);
  if (!exists) {
    await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sid}:batchUpdate`, {
      method:"POST", headers:{ Authorization:`Bearer ${token}`, "Content-Type":"application/json" },
      body: JSON.stringify({ requests:[{ addSheet:{ properties:{ title:PORT_TAB } } }] })
    });
  }
  // Clear then write
  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sid}/values/${encodeURIComponent(PORT_TAB)}:clear`,
    { method:"POST", headers:{ Authorization:`Bearer ${token}`, "Content-Type":"application/json" } }
  );
  const rows = [PORT_HEADER, ...port.map(p => [
    p.name, p.cur, p.pos, p.avg, p.price, p.mvCAD, p.buyCAD, p.profit, p.pct
  ])];
  const range = encodeURIComponent(`${PORT_TAB}!A1:I${rows.length}`);
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sid}/values/${range}?valueInputOption=RAW`,
    { method:"PUT", headers:{ Authorization:`Bearer ${token}`, "Content-Type":"application/json" },
      body: JSON.stringify({ values: rows }) }
  );
  const j = await res.json();
  if (j.error) throw new Error(JSON.stringify(j.error));
}

// Read portfolio_data tab and return array of holdings (null if tab missing)
async function fetchPortfolioFromSheet(sid, token) {
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sid}/values/${encodeURIComponent(PORT_TAB)}`,
    { headers:{ Authorization:`Bearer ${token}` } }
  );
  const j = await res.json();
  if (j.error) return null;
  const rows = j.values || [];
  if (rows.length < 2) return [];
  return rows.slice(1)
    .map(r => ({
      name:   r[0] || "",
      cur:    r[1] || "CAD",
      pos:    parseFloat(r[2]) || 0,
      avg:    parseFloat(r[3]) || 0,
      price:  parseFloat(r[4]) || 0,
      mvCAD:  parseFloat(r[5]) || 0,
      buyCAD: parseFloat(r[6]) || 0,
      profit: parseFloat(r[7]) || 0,
      pct:    parseFloat(r[8]) || 0,
    }))
    .filter(h => h.name);
}

// ─── ROOT APP ─────────────────────────────────────────────────────────────────
export default function App() {
  const [screen, setScreen] = useState(() => {
    const s = getSession();
    if (!s?.user) return "login";
    const idle = Date.now() - (s.lastActive || 0);
    if (idle > INACTIVITY_MS) { clearSession(); return "login"; }
    if (idle < 2 * 60 * 1000) return "app";   // active within last 2 min → skip lock
    return "lock";
  });
  const [user, setUser] = useState(() => getSession()?.user || "");
  const [tab,    setTab]    = useState("home");
  const [yr,     setYr]     = useState(NOW.getFullYear());
  const [mo,     setMo]     = useState(NOW.getMonth());
  const [data,   setData]   = useState(() => ls.get(SK) || {});
  const [cats,   setCats]   = useState(() => {
    const saved = ls.get(CATK);
    if (!saved) return { earn:[...DCATS.earn], exp:[...DCATS.exp], inv:[...DCATS.inv] };
    // Always apply lim from DCATS so code-level limit changes are never stuck in localStorage
    const limMap = Object.fromEntries([...DCATS.earn,...DCATS.exp,...DCATS.inv].map(c => [c.k, c.lim]));
    const fix = arr => arr.map(c => ({ ...c, lim: limMap[c.k] !== undefined ? limMap[c.k] : c.lim }));
    return { earn: fix(saved.earn || DCATS.earn), exp: fix(saved.exp || DCATS.exp), inv: fix(saved.inv || DCATS.inv) };
  });
  const [port,   setPort]   = useState(() => ls.get(PK)  || []);
  const [lims,   setLims]   = useState(() => ls.get(LIMK) || {});
  const [cfg,    setCfg]    = useState(() => { const s = ls.get(CK); return s ? { ...DEFAULT_CFG, ...s } : DEFAULT_CFG; });
  const [cadInr, setCadInr] = useState(() => {
    const c = ls.get(FXK);
    const today = new Date().toISOString().slice(0, 10);
    return c?.date === today ? c.rate : null;
  });
  const [showInr,setShowInr]= useState(true);
  const [toastMsg,setToast] = useState("");
  const [addCatSec, setAddCatSec] = useState(null);
  const [sheetLoading, setSheetLoading] = useState(false);
  const [theme, setTheme] = useState(() => ls.get(THEME_K) || 'system');

  // persist
  useEffect(() => { ls.set(SK, data); }, [data]);
  useEffect(() => { ls.set(CATK, cats); }, [cats]);
  useEffect(() => { ls.set(PK, port); }, [port]);
  useEffect(() => { ls.set(LIMK, lims); }, [lims]);
  useEffect(() => { if (cfg) ls.set(CK, cfg); }, [cfg]);

  // Inject CSS variables for current theme (resolves 'system' via matchMedia)
  useEffect(() => {
    function applyTheme(t) {
      const resolved = t === 'system'
        ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
        : t;
      let el = document.getElementById('aa-theme');
      if (!el) { el = document.createElement('style'); el.id = 'aa-theme'; document.head.appendChild(el); }
      el.textContent = THEME_CSS[resolved];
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

  // Inactivity lock — 20 min of no interaction
  useEffect(() => {
    if (screen !== "app") return;
    let timer;
    function bump() {
      clearTimeout(timer);
      const s = getSession();
      saveSession({ lastActive: Date.now() });
      timer = setTimeout(() => setScreen("lock"), INACTIVITY_MS);
    }
    const evts = ["mousedown","touchstart","keydown","pointerdown","scroll"];
    evts.forEach(e => window.addEventListener(e, bump, { passive:true }));
    bump();
    return () => { clearTimeout(timer); evts.forEach(e => window.removeEventListener(e, bump)); };
  }, [screen]);

  // Lock when tab has been in background for >2 min
  useEffect(() => {
    let hiddenAt = null;
    function onVis() {
      if (document.hidden) { hiddenAt = Date.now(); return; }
      if (screen === "app" && hiddenAt && Date.now() - hiddenAt > 2 * 60 * 1000) setScreen("lock");
      hiddenAt = null;
    }
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [screen]);

  // Auto-load from sheet on login
  useEffect(() => { if (screen === "app") loadFromSheet(); }, [screen]); // eslint-disable-line

  // ── Cross-device notifications ──────────────────────────────────────────────
  // Tracks the ISO timestamp of the last notification we've already shown.
  // null = first check this session → mark everything as seen without alerting.
  const lastNotifTs = useRef(null);

  // Request browser notification permission once the user is in the app
  useEffect(() => {
    if (screen !== "app") return;
    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }
  }, [screen]);

  // Poll for new notifications from the other user
  useEffect(() => {
    if (screen !== "app" || !cfg?.sid || !cfg?.sa) return;

    const myName = cfg?.displayName || (user === "sriramravi19@gmail.com" ? "Sri" : "Saru");

    async function checkNotifs() {
      try {
        const tok  = await getServiceAccountToken(cfg.sa);
        const rows = await fetchNotifications(cfg.sid, tok);
        if (!rows.length) return;

        if (lastNotifTs.current === null) {
          // First check — silently mark all existing as seen
          lastNotifTs.current = rows[rows.length - 1][0];
          return;
        }

        // Only rows newer than last seen AND from the other user
        const fresh = rows.filter(r => r[0] > lastNotifTs.current && r[1] !== myName);
        if (!fresh.length) return;

        lastNotifTs.current = fresh[fresh.length - 1][0];

        fresh.forEach(r => {
          const text = `${r[1]} ${r[2]}`;
          showToast(`🔔 ${text}`);
          if (typeof Notification !== "undefined" && Notification.permission === "granted") {
            new Notification("AA Finance", { body: text, icon: "/icon-192.png", tag: "aa-notif" });
          }
        });
      } catch(e) {
        // Silently swallow — notifications are best-effort
        console.warn("Notif check failed:", e);
      }
    }

    // Check whenever the app comes back into view (e.g. wife opens app)
    function onVisible() { if (!document.hidden) checkNotifs(); }
    document.addEventListener("visibilitychange", onVisible);

    // Also poll every 2 minutes while active
    const interval = setInterval(checkNotifs, 2 * 60 * 1000);

    // Run immediately on mount / when cfg changes
    checkNotifs();

    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(interval);
    };
  }, [screen, cfg, user]); // eslint-disable-line

  // FX — fetch once per day, cache in localStorage
  useEffect(() => { fetchFX(); }, []); // eslint-disable-line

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

  async function loadFromSheet() {
    if (!cfg?.sid || !cfg?.sa) return;
    setSheetLoading(true);
    try {
      const token = await getServiceAccountToken(cfg.sa);
      await ensureYearTab(cfg.sid, token, yr);
      const [{ data: sheetData }, portData] = await Promise.all([
        fetchSheetData(cfg.sid, token),
        fetchPortfolioFromSheet(cfg.sid, token),
      ]);
      if (Object.keys(sheetData).length > 0) {
        setData(sheetData);
        ls.set(SK, sheetData);
      }
      if (portData && portData.length > 0) {
        setPort(portData);
        ls.set(PK, portData);
      }
      showToast("Sheet loaded ✓");
    } catch(e) {
      console.error("Sheet load failed:", e);
      showToast("Sheet load failed ✗");
    }
    setSheetLoading(false);
  }

  function handleLogin(email, demo) {
    if (demo) {
      const existing = ls.get(SK);
      if (!existing || !Object.keys(existing).length) {
        const d = seedDemo();
        setData(d);
        ls.set(SK, d);
      }
      const existingPort = ls.get(PK);
      if (!existingPort || !existingPort.length) {
        const dp = [
          { name:"Apple Inc", cur:"USD", pos:10, avg:155, price:189, mvCAD:2570, buyCAD:2107, profit:463, pct:21.9 },
          { name:"TD Bank", cur:"CAD", pos:50, avg:82, price:88, mvCAD:4400, buyCAD:4100, profit:300, pct:7.3 },
          { name:"XEQT ETF", cur:"CAD", pos:100, avg:26, price:29, mvCAD:2900, buyCAD:2600, profit:300, pct:11.5 },
          { name:"Infosys", cur:"INR", pos:15, avg:1480, price:1620, mvCAD:295, buyCAD:270, profit:25, pct:9.3 },
        ];
        setPort(dp);
        ls.set(PK, dp);
      }
    }
    saveSession({ user: email, lastActive: Date.now(), demo: !!demo });
    setUser(email);
    setScreen("app");
    // Offer biometric registration on first login (non-demo, if platform supports it)
    if (!demo && !localStorage.getItem(BIO_CRED_KEY) && window.PublicKeyCredential) {
      PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
        .then(ok => { if (ok) registerBiometric(email).catch(() => {}); })
        .catch(() => {});
    }
  }

  function handleUnlock() {
    saveSession({ lastActive: Date.now() });
    setScreen("app");
  }

  function handleLogout() {
    clearSession();
    setUser("");
    setScreen("login");
  }

  const portSum = useCallback(() => {
    let mv=0, buy=0;
    port.forEach(p => { mv += (p.mvCAD||0); buy += (p.buyCAD||0); });
    return { mv, profit:mv-buy, pct: buy>0?((mv-buy)/buy)*100:0 };
  }, [port])();

  function handleSetData(sec, k, v) {
    setData(prev => {
      const d = JSON.parse(JSON.stringify(prev));
      if (!d[yr]) d[yr] = {};
      if (!d[yr][mo]) d[yr][mo] = { earn:{}, exp:{}, inv:{} };
      d[yr][mo][sec][k] = v;
      return d;
    });
    showToast("Saved ✓");
    if (cfg?.sid && cfg?.sa) {
      const myName  = user === "sriramravi19@gmail.com" ? "Sri" : "Saru";
      const catName = (cats[sec] || []).find(c => c.k === k)?.n || k;
      const notifMsg = `updated ${MONTHS[mo]} ${catName}: ${fC(parseFloat(v) || 0)}`;
      getServiceAccountToken(cfg.sa)
        .then(tok => Promise.all([
          ensureYearTab(cfg.sid, tok, yr).then(() => writeSheetCell(cfg.sid, tok, yr, mo, sec, k, v)),
          appendNotification(cfg.sid, tok, myName, notifMsg),
        ]))
        .then(() => showToast("Synced ✓"))
        .catch(e => { console.error("Sync failed:", e); showToast("Sync failed ✗"); });
    }
  }

  function handleSetPort(newPort) {
    setPort(newPort);
    ls.set(PK, newPort);
    if (cfg?.sid && cfg?.sa) {
      const myName = cfg?.displayName || (user === "sriramravi19@gmail.com" ? "Sri" : "Saru");
      getServiceAccountToken(cfg.sa)
        .then(tok => Promise.all([
          writePortfolioToSheet(cfg.sid, tok, newPort),
          appendNotification(cfg.sid, tok, myName, "updated Portfolio"),
        ]))
        .then(() => showToast("Portfolio synced ✓"))
        .catch(e => { console.error("Portfolio sync failed:", e); showToast("Portfolio sync failed ✗"); });
    }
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

  function handleSetLim(k, startYr, val) {
    setLims(prev => ({ ...prev, [k]: { ...(prev[k] || {}), [startYr]: val } }));
    showToast("Limit updated ✓");
  }

  const years = Array.from({ length:6 }, (_,i) => NOW.getFullYear()-3+i);
  const navItems = [["home","🏠","Home"],["earn","💰","Earn"],["exp","🛒","Spend"],["inv","📈","Invest"],["yr","📅","Yearly"]];
  const tabItems = [["home","🏠 Home"],["earn","💰 Income"],["exp","🛒 Expenses"],["inv","📈 Invest"],["yr","📅 Yearly"],["port","📊 Portfolio"],["settings","⚙️"]];
  const swipeTabs = ["home","earn","exp","inv","yr"];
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

  if (screen === "login") return <LoginScreen onLogin={handleLogin} />;
  if (screen === "lock")  return <LockScreen user={user} displayName={cfg?.displayName} onUnlock={handleUnlock} onLogout={handleLogout} />;

  return (
    <div style={S.app}>
      {/* TOPBAR */}
      <div style={S.topbar}>
        <div style={{ ...S.brand, cursor:"pointer" }} onClick={() => setTab("home")}>
          <div style={S.brandIco}>💰</div>
          <div><div style={S.brandName}>FINIO</div><div style={{ fontSize:10, color:"var(--aa-text3)" }}>Sri &amp; Saru</div></div>
        </div>
        <div style={S.topRight}>
          {showInr && (
            <div style={{ ...S.fxChip, opacity: cadInr ? 1 : .5 }} onClick={() => fetchFX(true)}>
              {cadInr && cadInr !== 1 ? `${_convCur} ${cadInr.toFixed(2)}` : `${_convCur} …`}
            </div>
          )}
          <div style={S.uChip} onClick={() => setTab("settings")}>
            <div style={S.uAv}>{user==="sriramravi19@gmail.com"?"Sri":"Saru"}</div>
            {user==="sriramravi19@gmail.com"?"Sri":"Saru"}
          </div>
        </div>
      </div>

      {/* TIMEBAR */}
      <div style={S.timebar}>
        <div style={S.yrSel}>📅
          <select value={yr} onChange={e=>setYr(parseInt(e.target.value))} style={{ background:"transparent", border:"none", color:"var(--aa-text)", fontSize:12, fontWeight:700, outline:"none", cursor:"pointer", fontFamily:"inherit" }}>
            {years.map(y => <option key={y} value={y} style={{ background:"var(--aa-bg2)" }}>{y}</option>)}
          </select>
        </div>
        <div style={S.yrSel}>
          <select value={mo} onChange={e=>setMo(parseInt(e.target.value))} style={{ background:"transparent", border:"none", color:"var(--aa-acc-earn)", fontSize:12, fontWeight:700, outline:"none", cursor:"pointer", fontFamily:"inherit" }}>
            {MONTHS.map((m,i) => <option key={i} value={i} style={{ background:"var(--aa-bg2)", color:"var(--aa-text)" }}>{m}</option>)}
          </select>
        </div>
        <div style={{ flex:1 }} />
        <button onClick={() => setTab("port")} style={{ display:"flex", alignItems:"center", gap:4, padding:"5px 10px", background: tab==="port" ? "rgba(77,159,255,.18)" : "var(--aa-bg2)", border:`1px solid ${tab==="port" ? "rgba(77,159,255,.4)" : "var(--aa-border2)"}`, borderRadius:7, fontSize:11, fontWeight:700, color: tab==="port" ? "#4d9fff" : "var(--aa-text2)", cursor:"pointer", fontFamily:"inherit", flexShrink:0 }}>
          📊 Portfolio
        </button>
      </div>

      {/* PULL-TO-REFRESH INDICATOR */}
      {ptrDist > 0 && (
        <div style={{ height: ptrDist, display:"flex", alignItems:"center", justifyContent:"center", overflow:"hidden", transition:"height .1s", flexShrink:0, background:"var(--aa-bg)" }}>
          <div style={{ fontSize:18, opacity: ptrDist >= 52 ? 1 : ptrDist / 52, transform:`rotate(${(ptrDist/68)*360}deg)`, transition:"opacity .1s" }}>↻</div>
          <span style={{ fontSize:10, color:"var(--aa-text3)", marginLeft:6, fontWeight:600 }}>{ptrDist >= 52 ? "Release to refresh" : "Pull to refresh"}</span>
        </div>
      )}

      {/* CONTENT */}
      <div style={S.content} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
        {tab === "home"     && <HomeTab data={data} cats={cats} yr={yr} mo={mo} cadInr={cadInr} portSum={portSum} showInr={showInr} onGoTab={setTab} />}
        {(tab==="earn"||tab==="exp"||tab==="inv") && (
          <SectionTab sec={tab} data={data} cats={cats} yr={yr} mo={mo} cadInr={cadInr} showInr={showInr}
            onSetData={handleSetData}
            onAddCat={setAddCatSec}
            onRenameCat={handleRenameCat}
            onEditCat={handleEditCat}
            onDeleteCat={handleDeleteCat}
            lims={lims}
            onSetLim={handleSetLim}
            toast={showToast}
          />
        )}
        {tab === "yr"       && <YearlyTab data={data} cats={cats} yr={yr} cadInr={cadInr} showInr={showInr} lims={lims} onSelectMonth={m => { setMo(m); setTab("home"); }} />}
        {tab === "port"     && <PortfolioTab port={port} portSum={portSum} cadInr={cadInr} showInr={showInr} onSetPort={handleSetPort} />}
        {tab === "settings" && <SettingsTab cfg={cfg} cadInr={cadInr} showInr={showInr}
          onToggleInr={() => setShowInr(v => !v)}
          onSaveCfg={f => { setCfg(f); ls.set(CK, f); showToast("Config saved ✓"); }}
          onSyncSheet={loadFromSheet}
          sheetLoading={sheetLoading}
          onLogout={() => { if (confirm("Sign out?")) handleLogout(); }}
          onClear={() => { if (confirm("Delete ALL local data?")) { [SK,CATK,PK].forEach(k=>ls.del(k)); setData({}); setCats({ earn:[...DCATS.earn], exp:[...DCATS.exp], inv:[...DCATS.inv] }); setPort([]); showToast("Data cleared"); } }}
          user={user}
          theme={theme}
          onToggleTheme={t => setTheme(t)}
          onFetchFX={fetchFX}
        />}
      </div>

      {/* BOTTOM NAV */}
      <div style={S.bnav}>
        {navItems.map(([t,ic,lb]) => (
          <NavBtn key={t} active={tab===t} icon={ic} label={lb} onClick={() => setTab(t)} />
        ))}
      </div>

      {/* ADD CAT MODAL */}
      {addCatSec && <AddCatModal sec={addCatSec} onAdd={handleAddCat} onClose={() => setAddCatSec(null)} />}

      {/* TOAST */}
      <Toast msg={toastMsg} />
    </div>
  );
}
