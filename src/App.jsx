import { useState, useEffect, useCallback, useRef } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from "recharts";

// ─── CONSTANTS ───────────────────────────────────────────────────────────────
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const MONTHS_FULL = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const NOW = new Date();
const SK = "aaFam6", CK = "aaFamCfg6", CATK = "aaFamCats6", PK = "aaFamPort6", LIMK = "aaFamLims6", FXK = "aaFamFx6", THEME_K = "aaFamTheme";
const CK_USER = (email) => `aaFamCfg6_${email}`;
const APP_VERSION = "2026.04.19.0422";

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
    { k:"saru_sal", n:"Spouse Salary",           i:"👩‍💼", lim:null },
    { k:"sri_sal",  n:"My Salary",             i:"💼",  lim:null },
    { k:"emp_c",    n:"Emp Contribution",        i:"🏢",  lim:null },
    { k:"other_i",  n:"Other Income",            i:"➕",  lim:null },
    { k:"cra",      n:"Canada CRA Amt",          i:"🏛️", lim:null },
  ],
  exp: [
    { k:"rent",     n:"Rent",                   i:"🏠",  lim:null },
    { k:"hydro",    n:"Hydro Bill",              i:"⚡",  lim:null },
    { k:"daycare",  n:"Day Care",               i:"🧒",  lim:null },
    { k:"sri_cc",   n:"My Credit Card",      i:"💳",  lim:null },
    { k:"saru_cc",  n:"Spouse Credit Card",     i:"💳",  lim:null },
    { k:"debit",    n:"Debit Card",             i:"💸",  lim:null },
    { k:"car_emi",  n:"Car EMI",                i:"🚗",  lim:null },
    { k:"car_xemi", n:"Car Extra EMI",          i:"🚘",  lim:null },
    { k:"car_ins",  n:"Car Insurance",          i:"🛡️", lim:null },
    { k:"misc",     n:"Miscellaneous",          i:"📦",  lim:null },
    { k:"loan",     n:"Loan",                   i:"🏦",  lim:null },
  ],
  inv: [
    { k:"sri_tfsa",   n:"My TFSA",                    i:"📈", lim:7000  },
    { k:"saru_tfsa",  n:"Spouse TFSA",                   i:"📈", lim:7000  },
    { k:"sri_fhsa",   n:"My FHSA",                    i:"🏡", lim:8000  },
    { k:"saru_fhsa",  n:"Spouse FHSA",                   i:"🏡", lim:8000  },
    { k:"sri_rrsp",   n:"My RRSP",                    i:"🔐", lim:37000 },
    { k:"saru_rrsp",  n:"Spouse RRSP",                   i:"🔐", lim:27000 },
    { k:"sri_eps",    n:"My Profit Sharing",       i:"📊", lim:null  },
    { k:"saru_eps",   n:"Spouse Profit Sharing",      i:"📊", lim:null  },
    { k:"sri_ind",    n:"My Indian Stocks",            i:"🇮🇳",lim:null  },
    { k:"saru_ind",   n:"Spouse Indian Stocks",           i:"🇮🇳",lim:null  },
    { k:"sri_sav",    n:"My Savings Acct",              i:"💰", lim:null  },
    { k:"saru_sav",   n:"Spouse Savings Acct",             i:"💰", lim:null  },
    { k:"saru_ca",    n:"Spouse Canada Stocks",           i:"🍁", lim:null  },
    { k:"captain",    n:"Captain Chitti Investment",    i:"⚓", lim:null  },
    { k:"gold",       n:"Gold",                         i:"🥇", lim:null  },
    { k:"sri_pen",    n:"My Pension",                  i:"🔒", lim:null  },
    { k:"saru_pen",   n:"Spouse Pension",                 i:"🔒", lim:null  },
    { k:"saru_ppf",   n:"Spouse PPF – Year:2034",         i:"📋", lim:null  },
    { k:"sri_ppf",    n:"My PPF – Year:2034",          i:"📋", lim:null  },
    { k:"sri_lic",    n:"My LIC – Year:2048",          i:"🛡️",lim:null  },
    { k:"aarin_lic",  n:"Child LIC – Year:2048",        i:"👦", lim:null  },
    { k:"sri_ins",    n:"My Insurance",                i:"🔐", lim:null  },
    { k:"saru_ins",   n:"Spouse Insurance",               i:"🔐", lim:null  },
    { k:"blr_plot",   n:"BLR Plot",                     i:"🏗️",lim:null  },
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
  content: { flex:1, overflowY:"auto", overflowX:"hidden", padding:"14px 18px 16px", background:"var(--aa-bg)" },
  // bnav
  bnav: { display:"flex", background:"#f5f5f7", borderTop:"2px solid rgba(255,255,255,.85)", padding:"8px 4px", paddingBottom:"calc(12px + env(safe-area-inset-bottom, 0px))", flexShrink:0 },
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
      cursor:"pointer", fontFamily:"'Inter',system-ui,sans-serif",
    }}>
      <span style={{ fontSize:21, color: active ? "var(--aa-acc-earn)" : "rgba(0,0,0,.40)" }}>{icon}</span>
      <span style={{ fontSize:10, fontWeight:700, color: active ? "var(--aa-acc-earn)" : "rgba(0,0,0,.40)", textTransform:"uppercase", letterSpacing:.5 }}>{label}</span>
    </button>
  );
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
  home: { title:"Welcome to FINIO", body:"Your monthly financial dashboard. See income, expenses, and investments at a glance. Swipe left or right to navigate between sections." },
  earn: { title:"Track your income", body:"Enter earnings for each source. Tap a category to update the amount. Use + to add new income types — salary, freelance, or any other source." },
  exp:  { title:"Track your spending", body:"Record monthly expenses by category. You can type math like 500+200 and FINIO calculates the total. Tap + to add custom expense categories." },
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
        { k:"earn_sal1",  n:`${A} Salary`,         i:"💼",  lim:null },
        ...(married ? [{ k:"earn_sal2", n:`${sp} Salary`,   i:"👩‍💼", lim:null }] : []),
        { k:"earn_emp",   n:"Employer Contrib.",    i:"🏢",  lim:null },
        { k:"earn_other", n:"Other Income",         i:"➕",  lim:null },
        { k:"earn_cra",   n:"CRA / Tax Refund",     i:"🏛️", lim:null },
      ],
      exp: [
        { k:"exp_rent",   n:"Rent / Mortgage",      i:"🏠",  lim:null },
        { k:"exp_hydro",  n:"Hydro / Utilities",    i:"⚡",  lim:null },
        { k:"exp_groc",   n:"Groceries",            i:"🛒",  lim:null },
        { k:"exp_cc1",    n:`${A} Credit Card`,     i:"💳",  lim:null },
        ...(married ? [{ k:"exp_cc2", n:`${sp} Credit Card`, i:"💳", lim:null }] : []),
        { k:"exp_car",    n:"Car / Transport",      i:"🚗",  lim:null },
        { k:"exp_ins",    n:"Insurance",            i:"🛡️", lim:null },
        { k:"exp_misc",   n:"Miscellaneous",        i:"📦",  lim:null },
      ],
      inv: [
        { k:"inv_tfsa1",  n:`${A} TFSA`,            i:"📈",  lim:7000  },
        ...(married ? [{ k:"inv_tfsa2", n:`${sp} TFSA`,   i:"📈",  lim:7000  }] : []),
        { k:"inv_rrsp1",  n:`${A} RRSP`,            i:"🔐",  lim:31560 },
        ...(married ? [{ k:"inv_rrsp2", n:`${sp} RRSP`,   i:"🔐",  lim:31560 }] : []),
        { k:"inv_fhsa1",  n:`${A} FHSA`,            i:"🏡",  lim:8000  },
        { k:"inv_sav",    n:"Savings",              i:"💰",  lim:null  },
      ],
    },
    India: {
      earn: [
        { k:"earn_sal1",  n:`${A} Salary`,          i:"💼",  lim:null },
        ...(married ? [{ k:"earn_sal2", n:`${sp} Salary`,   i:"👩‍💼", lim:null }] : []),
        { k:"earn_other", n:"Other Income",         i:"➕",  lim:null },
        { k:"earn_rent_r",n:"Rental Income",        i:"🏘️", lim:null },
      ],
      exp: [
        { k:"exp_rent",   n:"Rent / EMI",           i:"🏠",  lim:null },
        { k:"exp_groc",   n:"Groceries",            i:"🛒",  lim:null },
        { k:"exp_cc1",    n:`${A} Credit Card`,     i:"💳",  lim:null },
        ...(married ? [{ k:"exp_cc2", n:`${sp} Credit Card`, i:"💳", lim:null }] : []),
        { k:"exp_school", n:"School / Daycare",     i:"🧒",  lim:null },
        { k:"exp_util",   n:"Utilities",            i:"⚡",  lim:null },
        { k:"exp_misc",   n:"Miscellaneous",        i:"📦",  lim:null },
      ],
      inv: [
        { k:"inv_ppf1",   n:`${A} PPF`,             i:"📋",  lim:150000 },
        ...(married ? [{ k:"inv_ppf2", n:`${sp} PPF`,     i:"📋",  lim:150000 }] : []),
        { k:"inv_mf",     n:"Mutual Funds",         i:"📊",  lim:null   },
        { k:"inv_lic",    n:"LIC / Insurance",      i:"🛡️", lim:null   },
        { k:"inv_nps",    n:"NPS",                  i:"🔒",  lim:null   },
        { k:"inv_gold",   n:"Gold",                 i:"🥇",  lim:null   },
        { k:"inv_sav",    n:"Savings",              i:"💰",  lim:null   },
      ],
    },
    USA: {
      earn: [
        { k:"earn_sal1",  n:`${A} Salary`,          i:"💼",  lim:null  },
        ...(married ? [{ k:"earn_sal2", n:`${sp} Salary`,  i:"👩‍💼", lim:null }] : []),
        { k:"earn_other", n:"Other Income",         i:"➕",  lim:null  },
      ],
      exp: [
        { k:"exp_rent",   n:"Rent / Mortgage",      i:"🏠",  lim:null },
        { k:"exp_groc",   n:"Groceries",            i:"🛒",  lim:null },
        { k:"exp_cc1",    n:`${A} Credit Card`,     i:"💳",  lim:null },
        ...(married ? [{ k:"exp_cc2", n:`${sp} Credit Card`, i:"💳", lim:null }] : []),
        { k:"exp_car",    n:"Car / Transport",      i:"🚗",  lim:null },
        { k:"exp_ins",    n:"Insurance",            i:"🛡️", lim:null },
        { k:"exp_misc",   n:"Miscellaneous",        i:"📦",  lim:null },
      ],
      inv: [
        { k:"inv_401k1",  n:`${A} 401(k)`,          i:"🔐",  lim:23000 },
        ...(married ? [{ k:"inv_401k2", n:`${sp} 401(k)`,  i:"🔐",  lim:23000 }] : []),
        { k:"inv_ira1",   n:`${A} Roth IRA`,        i:"📈",  lim:7000  },
        ...(married ? [{ k:"inv_ira2",  n:`${sp} Roth IRA`, i:"📈",  lim:7000  }] : []),
        { k:"inv_hsa",    n:"HSA",                  i:"🏥",  lim:4150  },
        { k:"inv_brok",   n:"Brokerage",            i:"📊",  lim:null  },
        { k:"inv_sav",    n:"Savings",              i:"💰",  lim:null  },
      ],
    },
    UK: {
      earn: [
        { k:"earn_sal1",  n:`${A} Salary`,          i:"💼",  lim:null },
        ...(married ? [{ k:"earn_sal2", n:`${sp} Salary`,  i:"👩‍💼", lim:null }] : []),
        { k:"earn_other", n:"Other Income",         i:"➕",  lim:null },
      ],
      exp: [
        { k:"exp_rent",   n:"Rent / Mortgage",      i:"🏠",  lim:null },
        { k:"exp_groc",   n:"Groceries",            i:"🛒",  lim:null },
        { k:"exp_cc1",    n:`${A} Credit Card`,     i:"💳",  lim:null },
        ...(married ? [{ k:"exp_cc2", n:`${sp} Credit Card`, i:"💳", lim:null }] : []),
        { k:"exp_util",   n:"Utilities",            i:"⚡",  lim:null },
        { k:"exp_misc",   n:"Miscellaneous",        i:"📦",  lim:null },
      ],
      inv: [
        { k:"inv_isa1",   n:`${A} ISA`,             i:"📈",  lim:20000 },
        ...(married ? [{ k:"inv_isa2", n:`${sp} ISA`,     i:"📈",  lim:20000 }] : []),
        { k:"inv_pension",n:"Pension",              i:"🔐",  lim:null  },
        { k:"inv_sav",    n:"Savings",              i:"💰",  lim:null  },
      ],
    },
    Other: {
      earn: [
        { k:"earn_sal1",  n:`${A} Salary`,          i:"💼",  lim:null },
        ...(married ? [{ k:"earn_sal2", n:`${sp} Salary`,  i:"👩‍💼", lim:null }] : []),
        { k:"earn_other", n:"Other Income",         i:"➕",  lim:null },
      ],
      exp: [
        { k:"exp_rent",   n:"Rent / Mortgage",      i:"🏠",  lim:null },
        { k:"exp_groc",   n:"Groceries",            i:"🛒",  lim:null },
        { k:"exp_cc1",    n:`${A} Credit Card`,     i:"💳",  lim:null },
        ...(married ? [{ k:"exp_cc2", n:`${sp} Credit Card`, i:"💳", lim:null }] : []),
        { k:"exp_util",   n:"Utilities",            i:"⚡",  lim:null },
        { k:"exp_misc",   n:"Miscellaneous",        i:"📦",  lim:null },
      ],
      inv: [
        { k:"inv_ret1",   n:`${A} Retirement`,      i:"🔐",  lim:null },
        ...(married ? [{ k:"inv_ret2", n:`${sp} Retirement`, i:"🔐", lim:null }] : []),
        { k:"inv_sav",    n:"Savings",              i:"💰",  lim:null },
        { k:"inv_stock",  n:"Stocks / Funds",       i:"📊",  lim:null },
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

  return null;
}

// ─── INSIGHT POPUP ────────────────────────────────────────────────────────────
function InsightPopup({ insight, onDismiss }) {
  if (!insight) return null;
  const icons = { no_entries:"📝", same_income:"📊", cc_increase:"💳", no_invest:"📈" };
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
  "Template setup: pick only the categories you need during onboarding",
  "Portfolio: smart refresh — weekdays 3×, weekends 1×, and on new stock added",
  "Portfolio: INR holdings now correctly converted to base currency in total P&L",
  "Country setup: portfolio defaults (currency & exchange) set from your country",
  "Bottom bar: refreshed design with cleaner sizing and contrast",
  "Yearly view: export all entries to CSV",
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

// ─── LOGIN SCREEN ─────────────────────────────────────────────────────────────
const LAST_EMAIL_KEY = "aaFamLastUser";

function LoginScreen({ onLogin }) {
  const lastUser = localStorage.getItem(LAST_EMAIL_KEY) || "";
  const [username, setUsername] = useState(lastUser);
  const [err, setErr] = useState("");

  function handleContinue() {
    const u = username.trim().toLowerCase();
    if (!u) { setErr("Enter your username"); return; }
    setErr("");
    localStorage.setItem(LAST_EMAIL_KEY, u);
    onLogin(u);
  }

  return (
    <div style={{ display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", height:"100vh", padding:"40px 32px", background:"var(--aa-bg)", position:"relative", overflow:"hidden" }}>
      <div style={{ position:"absolute", top:-100, left:"50%", transform:"translateX(-50%)", width:320, height:320, background:"radial-gradient(circle,rgba(0,200,120,.06) 0%,transparent 70%)", pointerEvents:"none" }} />

      <div style={{ fontSize:48, marginBottom:20 }}>💰</div>
      <div style={{ fontSize:40, fontWeight:900, letterSpacing:"-1.5px", color:"var(--aa-text)", marginBottom:6, fontFamily:"'Inter',system-ui,sans-serif" }}>FINIO</div>
      <div style={{ fontSize:13, color:"var(--aa-text3)", margin:"0 0 36px", textAlign:"center", lineHeight:1.7, letterSpacing:.1 }}>
        Personal finance, your way.<br />All data stays on your device.
      </div>

      <input
        type="text"
        placeholder="Your username"
        value={username}
        onChange={e => { setUsername(e.target.value); setErr(""); }}
        onKeyDown={e => { if (e.key === "Enter") handleContinue(); }}
        autoFocus
        style={{
          width:"100%", padding:"15px 18px", borderRadius:14,
          border:`1px solid ${err ? "#e05068" : "var(--aa-border2)"}`,
          background:"var(--aa-input)", color:"var(--aa-text)", fontSize:15,
          fontFamily:"'Inter',system-ui,sans-serif", outline:"none", marginBottom:10,
          boxSizing:"border-box", fontWeight:500, letterSpacing:.1,
        }}
      />
      {err && <div style={{ color:"#e05068", fontSize:12, marginBottom:8, alignSelf:"flex-start", fontWeight:500 }}>{err}</div>}

      <button
        onClick={handleContinue}
        style={{
          width:"100%", padding:"15px 0", borderRadius:14, border:"none", cursor:"pointer",
          fontSize:15, fontWeight:700, color:"#000",
          background:"linear-gradient(135deg,#00c878,#00b06a)",
          fontFamily:"'Inter',system-ui,sans-serif", letterSpacing:.1,
        }}
      >
        Continue →
      </button>

      <div style={{ fontSize:11, color:"var(--aa-text4)", marginTop:28, textAlign:"center", lineHeight:1.8 }}>
        No account needed · No password required<br />Your data never leaves this device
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
    onComplete(name, filtered, country);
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
    <div style={{ display:"flex", flexDirection:"column", height:"100vh", background:"var(--aa-bg)", padding:"0 0 env(safe-area-inset-bottom)", overflow:"hidden" }}>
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
            FINIO stores everything locally on your phone. Your financial data is <strong style={{color:"var(--aa-text)"}}>never sent to any server</strong> and is not shared with anyone — not even us.
          </div>
          <div style={{ background:"var(--aa-card)", borderRadius:14, padding:"14px 16px", marginBottom:24, border:"1px solid var(--aa-border)" }}>
            {[["📱","Stored on your device only"],["🚫","No cloud sync (unless you set up your own Google Sheet)"],["👤","No account registration"],["🔐","Locked by your device PIN / Face ID"]].map(([ico,txt]) => (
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
                      <span style={{ fontSize:14 }}>{c.i}</span>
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

// ─── LOCK SCREEN ─────────────────────────────────────────────────────────────
function LockScreen({ user, displayName, onUnlock, onLogout }) {
  const name     = displayName || user;
  const initials = name.slice(0, 2).toUpperCase();
  const isGreen  = user.charCodeAt(0) % 2 === 0;
  const avatarGrad = isGreen ? "linear-gradient(135deg,#00c878,#00a864)" : "linear-gradient(135deg,#3b8bf0,#2563eb)";
  const glowColor  = isGreen ? "rgba(0,200,120,.22)" : "rgba(59,139,240,.22)";
  const btnColor   = isGreen ? "linear-gradient(135deg,#00c878,#00a864)" : "linear-gradient(135deg,#3b8bf0,#2563eb)";

  return (
    <div style={{ display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", height:"100vh", background:"var(--aa-bg)", padding:"40px 32px", position:"relative", overflow:"hidden" }}>
      <div style={{ position:"absolute", top:-80, left:"50%", transform:"translateX(-50%)", width:320, height:320, background:"radial-gradient(circle,rgba(0,200,120,.05) 0%,transparent 65%)", pointerEvents:"none" }} />

      <div style={{ width:80, height:80, borderRadius:"50%", background:avatarGrad, display:"flex", alignItems:"center", justifyContent:"center", fontSize:30, fontWeight:800, color:"#000", marginBottom:16, boxShadow:`0 4px 32px ${glowColor}` }}>
        {initials}
      </div>
      <div style={{ fontSize:24, fontWeight:800, letterSpacing:"-.6px", marginBottom:4, fontFamily:"'Inter',system-ui,sans-serif" }}>{name}</div>
      <div style={{ fontSize:12, color:"var(--aa-text3)", marginBottom:44, letterSpacing:.2 }}>FINIO · Locked</div>

      <button
        onClick={onUnlock}
        style={{ width:"100%", padding:"16px 0", borderRadius:14, border:"none", cursor:"pointer", fontSize:15, fontWeight:700, color:"#000", background:btnColor, fontFamily:"'Inter',system-ui,sans-serif", display:"flex", alignItems:"center", justifyContent:"center", gap:8 }}
      >
        <span style={{ fontSize:18 }}>🔓</span> Tap to Unlock
      </button>

      <button onClick={onLogout} style={{ marginTop:24, background:"none", border:"none", color:"var(--aa-text4)", fontSize:12, cursor:"pointer", fontFamily:"'Inter',system-ui,sans-serif", letterSpacing:.1 }}>
        Switch user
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
      {/* Hero — Cash Balance */}
      <div style={{ background:"var(--aa-card)", border:"1px solid var(--aa-border)", borderRadius:18, padding:20, marginBottom:10 }}>
        <div style={{ fontSize:10, fontWeight:700, letterSpacing:1.4, textTransform:"uppercase", color:"var(--aa-text3)", marginBottom:6 }}>{MONTHS_FULL[mo]} {yr}</div>
        <div style={{ fontSize:12, color:"var(--aa-text3)", marginBottom:2, fontWeight:500 }}>Cash Balance</div>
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
        <button onClick={() => editMode ? exitEditMode() : enterEditMode()} style={{ background:"none", border:"none", color: editMode ? "var(--aa-acc-earn)" : "var(--aa-text3)", cursor:"pointer", fontSize:10, fontWeight:700, padding:"0 2px", fontFamily:"inherit", letterSpacing:.5 }}>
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
                <div onClick={() => togCat(cat.k)} style={{ width:28, height:28, borderRadius:7, background:IBG[sec], display:"flex", alignItems:"center", justifyContent:"center", fontSize:13, flexShrink:0, cursor:"pointer" }}>{cat.i}</div>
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
                  style={{ background:"rgba(224,80,104,.12)", border:"1px solid rgba(224,80,104,.25)", borderRadius:7, padding:"5px 9px", color:"var(--aa-acc-exp)", fontSize:11, fontWeight:700, cursor:"pointer", fontFamily:"inherit", flexShrink:0 }}>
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
                      <span style={{ color: rrspPct > 85 ? "var(--aa-acc-exp)" : "var(--aa-text3)" }}>{fC(rrspTotal)} / {fC(effectiveLim)}</span>
                    </div>
                    <div style={{ height:4, background:"var(--aa-bg2)", borderRadius:3, overflow:"hidden" }}>
                      <div style={{ height:"100%", width:`${Math.min(rrspPct,100)}%`, background: rrspPct > 85 ? "var(--aa-acc-exp)" : "var(--aa-acc-inv)", borderRadius:3 }} />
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
    a.href = url; a.download = `FINIO_${yr}.csv`; a.click();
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
              <div style={{ fontSize:12, fontWeight:600 }}>{cat.i} {cat.n}</div>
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
        <div style={{ fontSize:12, lineHeight:1.7, marginBottom:20, color:"var(--aa-text2)" }}>Add holdings manually or populate your <code style={{ fontFamily:"monospace", color:"var(--aa-acc-inv)" }}>portfolio_data</code> sheet</div>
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
        function closeDetail() { setDetail(null); setEditForm(null); }
        function startEdit() { setEditForm({ name:p.name, cur:p.cur, market:p.market||'', ticker:p.ticker||'', pos:String(p.pos), avg:String(p.avg), price:String(p.price) }); }
        function saveEdit() {
          const pos=parseFloat(editForm.pos)||0, avg=parseFloat(editForm.avg)||0, price=parseFloat(editForm.price)||0;
          if (!editForm.name || !pos) return;
          const cur=(editForm.cur||"CAD").toUpperCase();
          const ticker=(editForm.ticker||'').toUpperCase().trim();
          const market=(editForm.market||'').toUpperCase().trim();
          const mv2=pos*price, buy=pos*avg, pl=mv2-buy;
          const rate=cur==="INR"?(cadInr?1/cadInr:0.016):cur==="USD"?1.36:1;
          const updated=[...port]; updated[detail]={ name:editForm.name, cur, ticker, market, pos, avg, price, mvCAD:mv2*rate, buyCAD:buy*rate, profit:pl*rate, pct:buy>0?(pl/buy)*100:0 };
          onSetPort(updated); setEditForm(null);
        }
        return (
          <div onClick={closeDetail} style={{ position:"absolute", inset:0, background:"rgba(0,0,0,.78)", zIndex:60, display:"flex", alignItems:"flex-end", justifyContent:"center" }}>
            <div onClick={e=>e.stopPropagation()} style={{ background:"var(--aa-bg3)", borderRadius:"20px 20px 0 0", padding:"18px 20px 32px", width:"100%", border:"1px solid rgba(255,255,255,.08)", borderBottom:"none" }}>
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
                    <button onClick={startEdit} style={{ background:"var(--aa-input)", border:"1px solid var(--aa-border2)", borderRadius:8, padding:"5px 10px", color:"var(--aa-text)", fontSize:12, cursor:"pointer", fontFamily:"inherit", flexShrink:0 }}>✏️ Edit</button>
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

function SettingsTab({ cfg, cadInr, showInr, onToggleInr, onSaveCfg, onSyncSheet, sheetLoading, onLogout, onClear, user, theme, onToggleTheme, onFetchFX }) {
  const [editCfg, setEditCfg] = useState(false);
  const [form, setForm] = useState({ sid:cfg?.sid||"", ak:cfg?.ak||"", sa:cfg?.sa||"" });
  const [familyEdit, setFamilyEdit] = useState(false);
  const [familyName, setFamilyName] = useState(cfg?.familyName || "My Family");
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
      <Card style={{ display:"flex", alignItems:"center", gap:12, marginBottom:8 }}>
        <div style={{ width:46, height:46, borderRadius:"50%", background: "linear-gradient(135deg,#00c878,#3b8bf0)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:18, fontWeight:800, color:"#000", flexShrink:0 }}>
          {shownName.slice(0,2).toUpperCase()}
        </div>
        <div style={{ flex:1 }}>
          <div style={{ fontSize:14, fontWeight:700 }}>{shownName}</div>
          <div style={{ fontSize:11, color:"var(--aa-text3)", marginTop:2 }}>@{user}</div>
        </div>
        <button onClick={onLogout} style={{ background:"rgba(224,80,104,.08)", border:"1px solid rgba(224,80,104,.22)", borderRadius:8, padding:"7px 12px", color:"#e05068", fontSize:12, fontWeight:600, cursor:"pointer", fontFamily:"inherit" }}>Sign out</button>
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
              style={{ padding:"9px 14px", borderRadius:9, border:"none", cursor:"pointer", fontSize:12, fontWeight:700, color:"#000", background:"var(--aa-acc-earn)", fontFamily:"inherit" }}>Save</button>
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
              onKeyDown={e => { if (e.key === "Enter") { onSaveCfg({ ...cfg, familyName: familyName.trim() || "My Family" }); setFamilyEdit(false); } }}
              placeholder="e.g. My Family"
              style={{ flex:1, padding:"9px 12px", background:"var(--aa-input)", border:"1px solid var(--aa-border2)", borderRadius:9, color:"var(--aa-text)", fontFamily:"inherit", fontSize:13, outline:"none" }}
              autoFocus
            />
            <button onClick={() => { onSaveCfg({ ...cfg, familyName: familyName.trim() || "My Family" }); setFamilyEdit(false); }}
              style={{ padding:"9px 14px", borderRadius:9, border:"none", cursor:"pointer", fontSize:12, fontWeight:700, color:"#000", background:"var(--aa-acc-earn)", fontFamily:"inherit" }}>Save</button>
            <button onClick={() => { setFamilyName(cfg?.familyName || "My Family"); setFamilyEdit(false); }}
              style={{ padding:"9px 12px", borderRadius:9, border:"1px solid var(--aa-border2)", cursor:"pointer", fontSize:12, color:"var(--aa-text3)", background:"transparent", fontFamily:"inherit" }}>✕</button>
          </div>
        ) : (
          <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between" }}>
            <span style={{ fontSize:14, fontWeight:600 }}>{cfg?.familyName || "My Family"}</span>
            <button onClick={() => setFamilyEdit(true)}
              style={{ padding:"6px 12px", borderRadius:8, border:"1px solid var(--aa-border2)", cursor:"pointer", fontSize:11, fontWeight:600, color:"var(--aa-text2)", background:"transparent", fontFamily:"inherit" }}>Edit</button>
          </div>
        )}
        <div style={{ fontSize:10, color:"var(--aa-text4)", marginTop:5 }}>Shown on the login screen</div>
      </Card>

      <SLabel>Google Sheets Sync</SLabel>
      {/* Enable / disable toggle first */}
      <Card style={{ padding:"4px 14px", marginBottom:8 }}>
        <SettingRow
          label="Enable Sheet sync"
          sub={cfg?.sheetSyncEnabled === false
            ? "Disabled — data saved locally only"
            : cfg?.sid ? "Enabled — syncing to your sheet" : "Disabled — configure sheet below to enable"
          }
          right={
            <Toggle
              on={cfg?.sheetSyncEnabled !== false && !!cfg?.sid}
              onClick={() => {
                const next = cfg?.sheetSyncEnabled === false ? true : false;
                onSaveCfg({ ...cfg, sheetSyncEnabled: next });
              }}
            />
          }
        />
      </Card>

      {/* Config + status only visible when sync is on or when setting it up */}
      {(cfg?.sheetSyncEnabled !== false) && (
        <>
          <Card style={{ padding:"4px 14px", marginBottom:8 }}>
            <SettingRow label="Connection" sub={cfg?.sid?"Connected to your sheet":"Not configured"} right={<Dot color={cfg?.sid?"var(--aa-acc-earn)":"var(--aa-acc-exp)"} />} />
            <SettingRow label="Write access" sub={cfg?.sa?"Service account key set":"No service account key"} right={<Dot color={cfg?.sa?"var(--aa-acc-earn)":"#e8a530"} />} />
            {cfg?.sid && <SettingRow label="Sheet ID" sub={<span style={{ fontFamily:"monospace", fontSize:10, wordBreak:"break-all" }}>{cfg.sid}</span>} right={null} />}
          </Card>
          <button onClick={() => setEditCfg(!editCfg)} style={{ width:"100%", padding:11, borderRadius:12, border:"1px solid rgba(255,255,255,.08)", background:"var(--aa-card)", color:"var(--aa-text2)", fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:"inherit", marginBottom:8 }}>
            {editCfg ? "Close Config" : (cfg?.sid ? "Edit Sheets Configuration" : "Set Up Google Sheets")}
          </button>
          {editCfg && (
            <Card style={{ border:"1px solid var(--aa-border2)", marginBottom:8 }}>
              {[["sid","Spreadsheet ID"],["ak","API Key (AIzaSy...)"]].map(([k,ph]) => (
                <input key={k} placeholder={ph} value={form[k]} onChange={e=>setForm(f=>({...f,[k]:e.target.value}))}
                  style={{ width:"100%", padding:"10px 12px", background:"var(--aa-input)", border:"1px solid var(--aa-border2)", borderRadius:9, color:"var(--aa-text)", fontFamily:"inherit", fontSize:13, outline:"none", marginBottom:8 }}
                />
              ))}
              <textarea placeholder={"Service Account JSON\n{\"type\":\"service_account\",\"project_id\":\"...\", ...}"} value={form.sa} onChange={e=>setForm(f=>({...f,sa:e.target.value}))}
                rows={4}
                style={{ width:"100%", padding:"10px 12px", background:"var(--aa-input)", border:"1px solid var(--aa-border2)", borderRadius:9, color:"var(--aa-text)", fontFamily:"monospace", fontSize:11, outline:"none", marginBottom:8, resize:"vertical", boxSizing:"border-box" }}
              />
              <button onClick={() => { onSaveCfg({ ...cfg, ...form, sheetSyncEnabled: true }); setEditCfg(false); }} style={{ width:"100%", padding:12, borderRadius:11, border:"none", cursor:"pointer", fontSize:13, fontWeight:700, color:"#000", background:"var(--aa-acc-earn)", fontFamily:"inherit" }}>Save &amp; Enable Sync</button>
            </Card>
          )}
          {cfg?.sid && (
            <button onClick={onSyncSheet} disabled={sheetLoading} style={{ width:"100%", padding:11, borderRadius:12, border:"1px solid var(--aa-border2)", background:"var(--aa-bg2)", color: sheetLoading ? "var(--aa-text4)" : "var(--aa-acc-earn)", fontSize:13, fontWeight:600, cursor: sheetLoading ? "default" : "pointer", fontFamily:"inherit", marginBottom:8 }}>
              {sheetLoading ? "Loading from Sheet…" : "↓ Pull latest from Sheet"}
            </button>
          )}
        </>
      )}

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
        {/* Base currency badge */}
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between" }}>
          <div>
            <div style={{ fontSize:11, color:"var(--aa-text3)", marginBottom:2 }}>Base currency</div>
            {selectedCountry === "Other" ? (
              <div style={{ display:"flex", gap:8, alignItems:"center" }}>
                <input value={otherCur} onChange={e => setOtherCur(e.target.value.toUpperCase())} maxLength={4} placeholder="USD"
                  style={{ width:70, padding:"6px 10px", background:"var(--aa-input)", border:"1px solid var(--aa-border2)", borderRadius:8, color:"var(--aa-text)", fontFamily:"monospace", fontSize:14, fontWeight:700, outline:"none", textAlign:"center", letterSpacing:1 }}
                />
                <button onClick={applyOtherBase}
                  style={{ padding:"7px 12px", borderRadius:8, border:"none", cursor:"pointer", fontSize:12, fontWeight:700, color:"#000", background:"var(--aa-acc-earn)", fontFamily:"inherit" }}>
                  Apply
                </button>
              </div>
            ) : (
              <div style={{ fontSize:22, fontWeight:800, letterSpacing:".5px", color:"var(--aa-text)", fontFamily:"monospace" }}>
                {COUNTRY_CURRENCIES[selectedCountry]}
              </div>
            )}
          </div>
        </div>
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

      <SLabel>Data</SLabel>
      <Card style={{ padding:"4px 14px" }}>
        <SettingRow label="Clear all local data" sub="Cannot be undone" right={
          <button onClick={onClear} style={{ background:"rgba(224,80,104,.08)", border:"1px solid rgba(224,80,104,.22)", borderRadius:8, padding:"6px 12px", color:"var(--aa-acc-exp)", fontSize:12, fontWeight:600, cursor:"pointer", fontFamily:"inherit" }}>Clear</button>
        } />
      </Card>

      {cfg?.sid && cfg?.sheetSyncEnabled !== false && (
        <>
          <SLabel>Share with a partner</SLabel>
          <Card style={{ border:"1px solid var(--aa-border2)" }}>
            <div style={{ fontSize:12, color:"var(--aa-text2)", lineHeight:1.8 }}>
              ✅ Sheets connected!<br />
              <strong style={{ color:"var(--aa-text)" }}>For your partner:</strong><br />
              1. Open this same app URL<br />
              2. Tap ⚙️ → Set Up Google Sheets<br />
              3. Enter the same Sheet ID &amp; API Key<br />
              4. Both share the same live data
            </div>
          </Card>
        </>
      )}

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
const getSession = () => { try { return JSON.parse(localStorage.getItem(SESSION_KEY)); } catch { return null; } };
const saveSession = (patch) => { try { const s = getSession() || {}; localStorage.setItem(SESSION_KEY, JSON.stringify({ ...s, ...patch })); } catch {} };
const clearSession = () => { try { localStorage.removeItem(SESSION_KEY); } catch {} };

async function registerBiometric(userId) {
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const cred = await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { name:"FINIO", id: location.hostname },
      user: { id: new TextEncoder().encode(userId), name: userId, displayName: userId },
      pubKeyCredParams: [{ type:"public-key", alg:-7 }, { type:"public-key", alg:-257 }],
      authenticatorSelection: { authenticatorAttachment:"platform", userVerification:"required", residentKey:"preferred" },
      timeout: 60000,
    }
  });
  localStorage.setItem(BIO_CRED_KEY, JSON.stringify({ credId: Array.from(new Uint8Array(cred.rawId)), userId }));
}

async function authenticateBiometric() {
  const stored = JSON.parse(localStorage.getItem(BIO_CRED_KEY) || "null");
  if (!stored?.credId) throw new Error("No credential stored");
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  await navigator.credentials.get({
    publicKey: {
      challenge,
      allowCredentials: [{ type:"public-key", id: new Uint8Array(stored.credId) }],
      userVerification: "required",
      timeout: 60000,
    }
  });
  return stored.userId; // the email address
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
// Rows 2..N: one fixed row per category (earn → exp → inv order) + custom cats appended
const ALL_CATS = [
  ...DCATS.earn.map(c => ({ sec:"earn", ...c })),
  ...DCATS.exp.map(c  => ({ sec:"exp",  ...c })),
  ...DCATS.inv.map(c  => ({ sec:"inv",  ...c })),
];

// Build full ordered cat list: defaults first, then any custom cats not in defaults
function buildAllCats(cats) {
  const defaultKeys = new Set(ALL_CATS.map(c => c.k));
  const custom = [];
  ["earn","exp","inv"].forEach(sec => {
    (cats[sec] || []).filter(c => !defaultKeys.has(c.k)).forEach(c => custom.push({ sec, ...c }));
  });
  return [...ALL_CATS, ...custom];
}

// 1-based sheet row for a sec+key (row 1 = header, row 2 = first cat)
function catRowNum(sec, k, cats) {
  const list = cats ? buildAllCats(cats) : ALL_CATS;
  const idx = list.findIndex(c => c.sec === sec && c.k === k);
  return idx === -1 ? null : idx + 2;
}

// Column letter for month index (0=Jan → C, 11=Dec → N)
// A=Section, B=Category, C..N = Jan..Dec
function moColLetter(mo) {
  return String.fromCharCode(65 + mo + 2);
}

// Ensure a per-year tab exists with the pivoted skeleton layout.
// Returns a rowMap: { [categoryKey]: 1-based-row-number } built from the ACTUAL sheet B column
// so writeSheetCell always writes to the correct row regardless of how the sheet was set up.
async function ensureYearTab(sid, token, yr, cats) {
  const authHdr = { Authorization:`Bearer ${token}` };
  const jsonHdr = { ...authHdr, "Content-Type":"application/json" };

  const metaJ = await (await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sid}`, { headers:authHdr })).json();
  if (metaJ.error) throw new Error(JSON.stringify(metaJ.error));

  const exists = (metaJ.sheets || []).some(s => s.properties.title === String(yr));
  if (!exists) {
    const crJ = await (await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${sid}:batchUpdate`,
      { method:"POST", headers:jsonHdr, body: JSON.stringify({ requests:[{ addSheet:{ properties:{ title:String(yr) } } }] }) }
    )).json();
    if (crJ.error) throw new Error(JSON.stringify(crJ.error));
  }

  // Read B column to see what keys are already in the sheet
  const bJ = await (await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sid}/values/${encodeURIComponent(`${yr}!B:B`)}`,
    { headers:authHdr }
  )).json();
  const existingKeys = new Set((bJ.values || []).flat().filter(Boolean));

  if (!existingKeys.has("Category")) {
    // Fresh sheet — write the user's actual cats only
    const allCats = cats ? buildAllCats(cats) : ALL_CATS;
    const rows = [
      ["Section", "Category", ...MONTHS],
      ...allCats.map(c => [c.sec, c.k, ...Array(12).fill("")]),
    ];
    const updJ = await (await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${sid}/values/${encodeURIComponent(`${yr}!A1:N${rows.length}`)}?valueInputOption=RAW`,
      { method:"PUT", headers:jsonHdr, body: JSON.stringify({ values: rows }) }
    )).json();
    if (updJ.error) throw new Error("Layout write failed: " + JSON.stringify(updJ.error));
  } else {
    // Existing sheet — append only missing cats; never re-order existing rows
    const allCats = cats ? buildAllCats(cats) : ALL_CATS;
    const missing = allCats.filter(c => !existingKeys.has(c.k));
    if (missing.length > 0) {
      const appendJ = await (await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${sid}/values/${encodeURIComponent(`${yr}!A:N`)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
        { method:"POST", headers:jsonHdr, body: JSON.stringify({ values: missing.map(c => [c.sec, c.k, ...Array(12).fill("")]) }) }
      )).json();
      if (appendJ.error) throw new Error("Append rows failed: " + JSON.stringify(appendJ.error));
    }
  }

  // Re-read B column to build the definitive rowMap from the ACTUAL sheet state.
  // Row 1 = header, data rows start at row 2 (array index 1 in flat values).
  const bJ2 = await (await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sid}/values/${encodeURIComponent(`${yr}!B:B`)}`,
    { headers:authHdr }
  )).json();
  const rowMap = {};
  (bJ2.values || []).flat().forEach((key, idx) => {
    if (key && key !== "Category") rowMap[key] = idx + 1; // 1-based sheet row
  });
  return rowMap;
}

// Write a single cell in the per-year pivoted tab.
// rowMap is the return value of ensureYearTab — the actual row number for each category key.
async function writeSheetCell(sid, token, yr, mo, k, v, rowMap) {
  const rowNum = rowMap[k];
  if (!rowNum) throw new Error(`Category "${k}" not found in sheet rowMap`);
  const cell = encodeURIComponent(`${yr}!${moColLetter(mo)}${rowNum}`);
  const j = await (await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sid}/values/${cell}?valueInputOption=RAW`,
    { method:"PUT", headers:{ Authorization:`Bearer ${token}`, "Content-Type":"application/json" },
      body: JSON.stringify({ values:[[String(v)]] }) }
  )).json();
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
const PORT_HEADER = ["Name","Currency","Units","AvgBuy","CurPrice","MarketValueCAD","BuyCostCAD","ProfitCAD","PctReturn","Ticker","Market"];

// Exchange → Yahoo Finance ticker suffix
const MARKET_SUFFIX = {
  TSE:".TO", TSX:".TO", TSXV:".V", NEO:".NEO",
  NYSE:"", NASDAQ:"", AMEX:"", NYSEARCA:"",
  NSE:".NS", BSE:".BO",
  LSE:".L", ASX:".AX", HKG:".HK", FRA:".F",
};

function getYahooSymbol(p) {
  if (!p.ticker) return null;
  const suffix = MARKET_SUFFIX[(p.market || "").toUpperCase()];
  if (suffix === undefined) return p.ticker.toUpperCase(); // unknown market, use as-is
  return p.ticker.toUpperCase() + suffix;
}

const LIVE_PX_KEY = "aaFamLivePx";
// Weekday: 09:35, 13:00, 16:00 — Weekend: 09:35 only (markets closed)
const LIVE_FETCH_HOURS_WEEKDAY = [9.583, 13, 16];
const LIVE_FETCH_HOURS_WEEKEND = [9.583];

async function fetchYahooPrice(symbol) {
  const timeout = ms => new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms));
  const tryParse = async (promise) => {
    try {
      const r = await promise;
      if (!r.ok) return null;
      const j = await r.json();
      return j.chart?.result?.[0]?.meta?.regularMarketPrice
          || j.quoteResponse?.result?.[0]?.regularMarketPrice
          || null;
    } catch { return null; }
  };
  const sym = encodeURIComponent(symbol);

  // 1. Direct: query1 v8 chart
  let p = await tryParse(Promise.race([
    fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${sym}?interval=1d&range=1d&includePrePost=false`),
    timeout(6000),
  ]));
  if (p) return p;

  // 2. Direct: query2 v8 chart
  p = await tryParse(Promise.race([
    fetch(`https://query2.finance.yahoo.com/v8/finance/chart/${sym}?interval=1d&range=1d&includePrePost=false`),
    timeout(6000),
  ]));
  if (p) return p;

  // 3. CORS proxy fallback (handles PWA standalone CORS blocks)
  const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(`https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=1d`)}`;
  p = await tryParse(Promise.race([fetch(proxyUrl), timeout(10000)]));
  if (p) return p;

  return null;
}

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
    p.name, p.cur, p.pos, p.avg, p.price, p.mvCAD, p.buyCAD, p.profit, p.pct, p.ticker||'', p.market||''
  ])];
  const range = encodeURIComponent(`${PORT_TAB}!A1:K${rows.length}`);
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sid}/values/${range}?valueInputOption=RAW`,
    { method:"PUT", headers:{ Authorization:`Bearer ${token}`, "Content-Type":"application/json" },
      body: JSON.stringify({ values: rows }) }
  );
  const j = await res.json();
  if (j.error) throw new Error(JSON.stringify(j.error));
}

// Read all year tabs from the sheet and return structured data: { data: { [yr]: { [mo]: { [sec]: { [k]: val } } } } }
async function fetchSheetData(sid, token) {
  const authHdr = { Authorization:`Bearer ${token}` };
  const metaJ = await (await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sid}`, { headers:authHdr })).json();
  if (metaJ.error) throw new Error(JSON.stringify(metaJ.error));

  const yearTabs = (metaJ.sheets || [])
    .map(s => s.properties.title)
    .filter(t => /^\d{4}$/.test(t))
    .map(Number);

  const data = {};
  await Promise.all(yearTabs.map(async yr => {
    const rangeJ = await (await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${sid}/values/${encodeURIComponent(`${yr}!A:N`)}`,
      { headers:authHdr }
    )).json();
    if (rangeJ.error) return;
    const rows = rangeJ.values || [];
    if (rows.length < 2) return;
    data[yr] = {};
    for (let m = 0; m < 12; m++) data[yr][m] = { earn:{}, exp:{}, inv:{} };
    for (let ri = 1; ri < rows.length; ri++) {
      const row = rows[ri];
      const sec = row[0]; const k = row[1];
      if (!sec || !k || k === "Category") continue;
      for (let m = 0; m < 12; m++) {
        const val = row[m + 2];
        if (val && !isNaN(parseFloat(val))) {
          if (!data[yr][m][sec]) data[yr][m][sec] = {};
          data[yr][m][sec][k] = val;
        }
      }
    }
  }));
  return { data };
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
      ticker: r[9] || "",
      market: r[10] || "",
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
  const [livePrices, setLivePrices] = useState(() => ls.get(LIVE_PX_KEY) || {});
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveFetchTs, setLiveFetchTs] = useState(() => ls.get(LIVE_PX_KEY)?._ts || null);
  const isFetchingRef = useRef(false);
  const [lims,   setLims]   = useState(() => ls.get(LIMK) || {});
  const [cfg,    setCfg]    = useState(() => {
    const s = getSession();
    const email = s?.user;
    if (email) {
      const perUser = ls.get(CK_USER(email));
      if (perUser) return { ...DEFAULT_CFG, ...perUser };
      // No per-user cfg yet; migrate from shared key for existing users
      const shared = ls.get(CK);
      return shared ? { ...DEFAULT_CFG, ...shared } : DEFAULT_CFG;
    }
    return ls.get(CK) || DEFAULT_CFG;
  });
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
  const [insight, setInsight] = useState(null);
  const [showUpdate, setShowUpdate] = useState(false);

  // persist
  useEffect(() => { ls.set(SK, data); }, [data]);
  useEffect(() => { ls.set(CATK, cats); }, [cats]);
  useEffect(() => { ls.set(PK, port); }, [port]);
  useEffect(() => { ls.set(LIMK, lims); }, [lims]);
  useEffect(() => { if (cfg && user) { ls.set(CK_USER(user), cfg); ls.set(CK, cfg); } else if (cfg) { ls.set(CK, cfg); } }, [cfg, user]);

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

  // Auto-load from sheet on login (only when sync is enabled)
  useEffect(() => {
    if (screen === "app" && cfg?.sid && cfg?.sa && cfg?.sheetSyncEnabled !== false) loadFromSheet();
  }, [screen]); // eslint-disable-line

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
    if (screen !== "app" || !cfg?.sid || !cfg?.sa || cfg?.sheetSyncEnabled === false) return;

    const myName = cfg?.displayName || user.split("@")[0];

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

  // Daily trend insights — check once per calendar day when app is open
  useEffect(() => {
    if (screen !== "app") return;
    const today = new Date().toISOString().slice(0, 10);
    const seenKey = `aaFamIns_${today}`;
    if (ls.get(seenKey)) return;                // already shown today
    const found = evaluateInsights(data, cats, yr, mo);
    if (found) {
      setInsight(found);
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

  function handleLogin(email) {
    // Load the correct user's cfg — per-user key if it exists, else migrate from shared key
    const existingUserCfg = ls.get(CK_USER(email));
    if (existingUserCfg) {
      setCfg({ ...DEFAULT_CFG, ...existingUserCfg });
    } else {
      const isReturning = !!ls.get(`aaFamOnb_${email}`);
      if (isReturning) {
        // Migrate: existing user was using the shared key
        const shared = ls.get(CK);
        const migrated = shared ? { ...DEFAULT_CFG, ...shared } : DEFAULT_CFG;
        setCfg(migrated);
        ls.set(CK_USER(email), migrated); // pin to per-user key
      } else {
        setCfg(DEFAULT_CFG);
      }
    }
    saveSession({ user: email, lastActive: Date.now() });
    setUser(email);
    // New users go through onboarding first
    const onboarded = ls.get(`aaFamOnb_${email}`);
    if (!onboarded) {
      setScreen("onboard");
      return;
    }
    localStorage.setItem(LAST_EMAIL_KEY, email);
    if (ls.get(UPDATE_SEEN_KEY) !== APP_VERSION) setShowUpdate(true);
    setScreen("app");
  }

  function handleOnboardComplete(name, template, country) {
    const baseCur = COUNTRY_CURRENCIES[country] || "CAD";
    setCfg(prev => ({ ...prev, displayName: name.trim() || prev?.displayName, baseCur, sheetSyncEnabled: false, sid:"", ak:"", sa:"" }));
    setCats({ earn: template.earn, exp: template.exp, inv: template.inv });
    ls.set(`aaFamOnb_${user}`, true);
    localStorage.setItem(LAST_EMAIL_KEY, user);
    setScreen("app");
  }

  function handleUnlock() {
    saveSession({ lastActive: Date.now() });
    if (ls.get(UPDATE_SEEN_KEY) !== APP_VERSION) setShowUpdate(true);
    setScreen("app");
  }

  function handleLogout() {
    clearSession();
    setUser("");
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
    if (cfg?.sid && cfg?.sa && cfg?.sheetSyncEnabled !== false) {
      const myName  = cfg?.displayName || user.split("@")[0];
      const catName = (cats[sec] || []).find(c => c.k === k)?.n || k;
      const notifMsg = `updated ${MONTHS[mo]} ${catName}: ${fC(parseFloat(v) || 0)}`;
      getServiceAccountToken(cfg.sa)
        .then(tok => Promise.all([
          ensureYearTab(cfg.sid, tok, yr, cats).then(rowMap => writeSheetCell(cfg.sid, tok, yr, mo, k, v, rowMap)),
          appendNotification(cfg.sid, tok, myName, notifMsg),
        ]))
        .then(() => showToast("Synced ✓"))
        .catch(e => { console.error("Sync failed:", e); showToast("Sync failed ✗"); });
    }
  }

  function handleSetPort(newPort) {
    setPort(newPort);
    ls.set(PK, newPort);
    if (cfg?.sid && cfg?.sa && cfg?.sheetSyncEnabled !== false) {
      const myName = cfg?.displayName || user.split("@")[0];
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
  const navItems = [["home","🏠","Home"],["earn","💰","Earn"],["exp","🛒","Spend"],["inv","📈","Invest"],["port","📊","Portfolio"],["yr","📅","Yearly"]];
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

  if (screen === "login")  return <LoginScreen onLogin={handleLogin} />;
  if (screen === "lock")   return <LockScreen user={user} displayName={cfg?.displayName} onUnlock={handleUnlock} onLogout={handleLogout} />;
  if (screen === "onboard") return <OnboardingScreen user={user} onComplete={handleOnboardComplete} onSkip={() => { ls.set(`aaFamOnb_${user}`, true); setScreen("app"); }} />;

  return (
    <div style={S.app}>
      {/* NAVBAR — single bar: [Year|Month] [FINIO center] [FX|Yearly|User] */}
      <div style={{ position:"relative", display:"flex", alignItems:"center", gap:6, padding:"9px 14px", borderBottom:"1px solid var(--aa-border)", flexShrink:0, background:"var(--aa-bg)" }}>
        {/* Left: year + month selectors */}
        <div style={S.yrSel}>
          <select value={yr} onChange={e=>setYr(parseInt(e.target.value))} style={{ background:"transparent", border:"none", color:"var(--aa-text)", fontSize:12, fontWeight:700, outline:"none", cursor:"pointer", fontFamily:"'Inter',system-ui,sans-serif" }}>
            {years.map(y => <option key={y} value={y} style={{ background:"var(--aa-bg2)" }}>{y}</option>)}
          </select>
        </div>
        <div style={S.yrSel}>
          <select value={mo} onChange={e=>setMo(parseInt(e.target.value))} style={{ background:"transparent", border:"none", color:"var(--aa-acc-earn)", fontSize:12, fontWeight:700, outline:"none", cursor:"pointer", fontFamily:"'Inter',system-ui,sans-serif" }}>
            {MONTHS.map((m,i) => <option key={i} value={i} style={{ background:"var(--aa-bg2)", color:"var(--aa-text)" }}>{m}</option>)}
          </select>
        </div>

        {/* Center: FINIO brand — absolutely centered */}
        <div onClick={() => setTab("home")} style={{ position:"absolute", left:"50%", transform:"translateX(-50%)", textAlign:"center", cursor:"pointer", userSelect:"none" }}>
          <div style={{ fontSize:20, fontWeight:900, letterSpacing:"2px", fontFamily:"'Inter',system-ui,sans-serif", color:"var(--aa-text)", textTransform:"uppercase" }}>FINIO</div>
          {cfg?.familyName && <div style={{ fontSize:9, color:"var(--aa-text3)", letterSpacing:.5, marginTop:-1 }}>{cfg.familyName}</div>}
        </div>

        {/* Right: FX chip + username */}
        <div style={{ marginLeft:"auto", display:"flex", alignItems:"center", gap:6 }}>
          {showInr && (
            <div style={{ ...S.fxChip, opacity: cadInr ? 1 : .5 }} onClick={() => fetchFX(true)}>
              {cadInr && cadInr !== 1 ? `${_convCur} ${cadInr.toFixed(2)}` : `${_convCur} …`}
            </div>
          )}
          <div style={S.uChip} onClick={() => setTab("settings")}>
            <div style={S.uAv}>{(cfg?.displayName||user.split("@")[0]).slice(0,2).toUpperCase()}</div>
            {cfg?.displayName||user.split("@")[0]}
          </div>
        </div>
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
        {tab === "home"     && <><TipCard sec="home" /><HomeTab data={data} cats={cats} yr={yr} mo={mo} cadInr={cadInr} portSum={portSum} showInr={showInr} onGoTab={setTab} /></>}
        {(tab==="earn"||tab==="exp"||tab==="inv") && (
          <><TipCard sec={tab} /><SectionTab sec={tab} data={data} cats={cats} yr={yr} mo={mo} cadInr={cadInr} showInr={showInr}
            onSetData={handleSetData}
            onAddCat={setAddCatSec}
            onRenameCat={handleRenameCat}
            onEditCat={handleEditCat}
            onDeleteCat={handleDeleteCat}
            lims={lims}
            onSetLim={handleSetLim}
            toast={showToast}
          /></>
        )}
        {tab === "yr"       && <><TipCard sec="yr" /><YearlyTab data={data} cats={cats} yr={yr} cadInr={cadInr} showInr={showInr} lims={lims} onSelectMonth={m => { setMo(m); setTab("home"); }} /></>}
        {tab === "port"     && <><TipCard sec="port" /><PortfolioTab port={port} portSum={portSum} cadInr={cadInr} showInr={showInr} onSetPort={handleSetPort} livePrices={livePrices} onFetchLive={fetchLivePrices} liveLoading={liveLoading} liveFetchTs={liveFetchTs} cfg={cfg} /></>}
        {tab === "settings" && <SettingsTab cfg={cfg} cadInr={cadInr} showInr={showInr}
          onToggleInr={() => setShowInr(v => !v)}
          onSaveCfg={f => { setCfg(f); showToast("Config saved ✓"); }}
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

      {/* DAILY INSIGHT POPUP */}
      <InsightPopup insight={insight} onDismiss={() => setInsight(null)} />

      {/* UPDATE POPUP */}
      {showUpdate && <UpdatePopup onDismiss={() => { ls.set(UPDATE_SEEN_KEY, APP_VERSION); setShowUpdate(false); }} />}

      {/* TOAST */}
      <Toast msg={toastMsg} />
    </div>
  );
}
