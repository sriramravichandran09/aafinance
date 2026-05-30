// Flow tab — monthly cash-flow: income vs expenses only (investments live in the Vault tab).
//
// Dual-Tap Interceptor: on each category row,
//   • tapping the NAME label opens a rename modal
//   • tapping the AMOUNT cell opens the slide-up CalcKeypad to log the value
// Expenses also expose a low-visibility "＋ budget" link (progressive disclosure) that opens
// the keypad for a monthly target. Income rows have no budget field.
//
// The 24-Hour Dopamine Buffer (impulse kill-switch) sits at the bottom of the tab.

import { useState } from "react";
import Hero from "../components/Hero.jsx";
import DonutSVG from "../components/DonutSVG.jsx";
import CalcKeypad from "../components/CalcKeypad.jsx";
import DopamineBuffer from "../components/DopamineBuffer.jsx";
import { ORB_VARS, orbColor, catEmoji } from "../components/orb.js";

export default function BudgetTab({
  yr, mo, cats, data, plan,
  onSetData, onSetPlan, onAddCat, onRenameCat,
  onSetYr, onSetMo,
  fC, fS, MONTHS, MONTHS_FULL,
  getMD, secSum,
  impulseItems, onSetImpulse,
}) {
  const [keypad, setKeypad] = useState(null);   // { sec, k, kind:"actual"|"budget", value, label, accent }
  const [renaming, setRenaming] = useState(null); // { sec, k, value }

  const md = getMD(data, yr, mo);
  const mp = (plan?.[yr]?.[mo]) || { earn:{}, exp:{}, inv:{} };
  const income = secSum(data, yr, mo, "earn");
  const spent  = secSum(data, yr, mo, "exp");
  const left   = income - spent;
  const usedPct = income > 0 ? Math.min(100, (spent / income) * 100) : 0;

  const now = new Date();
  const isCurMonth = yr === now.getFullYear() && mo === now.getMonth();
  const daysElapsed = isCurMonth ? Math.max(1, now.getDate()) : new Date(yr, mo + 1, 0).getDate();
  const avgDailySpend = spent / daysElapsed;

  function prevMonth() { if (mo === 0) { onSetMo(11); onSetYr(yr - 1); } else onSetMo(mo - 1); }
  function nextMonth() { if (mo === 11) { onSetMo(0); onSetYr(yr + 1); } else onSetMo(mo + 1); }

  const SECTIONS = [
    { sec:"earn", title:"Income",   accent:"var(--income)"  },
    { sec:"exp",  title:"Expenses", accent:"var(--expense)" },
  ];

  const expEntries = Object.entries(md.exp || {})
    .map(([k, v]) => ({ value: parseFloat(v) || 0 }))
    .filter(x => x.value > 0).sort((a, b) => b.value - a.value).slice(0, 6);

  function commitKeypad(val) {
    if (!keypad) return;
    if (keypad.kind === "actual") onSetData(keypad.sec, keypad.k, val);
    else onSetPlan("exp", keypad.k, val);
    setKeypad(null);
  }
  function commitRename(name) {
    if (renaming && name.trim()) onRenameCat(renaming.sec, renaming.k, name.trim());
    setRenaming(null);
  }

  return (
    <div style={{ paddingBottom: 90 }}>
      <Hero
        accentVar="--acc-budget"
        smallTopLabel={`${MONTHS_FULL[mo]} ${yr}`}
        gaugePct={usedPct}
        innerIcon={left >= 0 ? "💰" : "⚠️"}
        bigNumber={fC(Math.abs(left))}
        smallBottomLabel={left >= 0 ? "Left this month" : "Over budget"}
      />

      {/* Month navigator */}
      <div style={{ display:"flex", justifyContent:"center", padding:"16px 16px 4px" }}>
        <div style={{ display:"inline-flex", alignItems:"center", gap:18, background:"var(--bg-1)", borderRadius:"var(--r-pill)", padding:"8px 18px" }}>
          <button onClick={prevMonth} style={navBtn}>‹</button>
          <span style={{ fontSize:15, fontWeight:700, color:"var(--tx)", minWidth:120, textAlign:"center" }}>{MONTHS_FULL[mo]} {yr}</span>
          <button onClick={nextMonth} style={navBtn}>›</button>
        </div>
      </div>

      {/* Breakdown card */}
      <div style={{ padding:"12px 16px 0" }}>
        <div style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", padding:"16px 18px", display:"flex", gap:16, alignItems:"center" }}>
          <DonutSVG size={104} thickness={13} segments={expEntries.map((e, i) => ({ value: e.value, color: ORB_VARS[i % 8] }))}>
            <div style={{ fontSize:9, fontWeight:700, letterSpacing:1, color:"var(--tx-mut)", textTransform:"uppercase" }}>Spent</div>
            <div style={{ fontSize:14, fontWeight:800, color:"var(--tx)" }}>{fS(spent)}</div>
          </DonutSVG>
          <div style={{ flex:1, display:"flex", flexDirection:"column", gap:8 }}>
            <BreakdownRow color="var(--income)"  label="Income" value={fC(income)} />
            <BreakdownRow color="var(--expense)" label="Spent"  value={fC(spent)} />
            <BreakdownRow color="var(--balance)" label={left >= 0 ? "Left" : "Over"} value={fC(Math.abs(left))} bold />
          </div>
        </div>
      </div>

      {/* Section cards */}
      <div style={{ padding:"16px" }}>
        {SECTIONS.map(({ sec, title, accent }) => {
          const list = cats[sec] || [];
          const secTotal = secSum(data, yr, mo, sec);
          return (
            <div key={sec} style={{ marginBottom:16 }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", padding:"0 4px 8px" }}>
                <span style={{ fontSize:12, fontWeight:800, letterSpacing:1, textTransform:"uppercase", color: accent }}>{title}</span>
                <span style={{ fontSize:14, fontWeight:800, color:"var(--tx)" }}>{fC(secTotal)}</span>
              </div>
              <div style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", overflow:"hidden" }}>
                {list.map(cat => {
                  const actual = parseFloat(md?.[sec]?.[cat.k] || 0);
                  const planned = sec === "exp" ? (parseFloat(mp?.exp?.[cat.k] || 0) || null) : null;
                  const pct = planned ? Math.min(100, (actual / planned) * 100) : null;
                  const over = planned != null && actual > planned;
                  const color = orbColor(cat);
                  return (
                    <div key={cat.k} style={{ borderBottom:"1px solid var(--bg-3)", padding:"11px 16px" }}>
                      <div style={{ display:"flex", alignItems:"center", gap:12 }}>
                        <div style={{ width:34, height:34, borderRadius:"50%", background:color, boxShadow:`0 0 12px ${color}55`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:17, flexShrink:0 }}>
                          {catEmoji(cat)}
                        </div>
                        {/* Tap NAME → rename */}
                        <div onClick={() => setRenaming({ sec, k: cat.k, value: cat.n })}
                          style={{ flex:1, minWidth:0, cursor:"pointer" }}>
                          <div style={{ fontSize:14, fontWeight:600, color:"var(--tx)", whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{cat.n}</div>
                          {planned != null && (
                            <div style={{ height:4, background:"var(--bg-3)", borderRadius:2, overflow:"hidden", marginTop:5 }}>
                              <div style={{ width:`${pct}%`, height:"100%", background: over ? "var(--expense)" : accent }} />
                            </div>
                          )}
                        </div>
                        {/* Tap AMOUNT → calculator keypad */}
                        <div onClick={() => setKeypad({ sec, k: cat.k, kind:"actual", value: String(md?.[sec]?.[cat.k] || ""), label: `${cat.n} — ${MONTHS[mo]}`, accent })}
                          style={{ textAlign:"right", flexShrink:0, cursor:"pointer", padding:"2px 0 2px 8px" }}>
                          <div style={{ fontSize:15, fontWeight:800, color: actual > 0 ? "var(--tx)" : "var(--tx-dim)" }}>{fC(actual)}</div>
                          {planned != null && <div style={{ fontSize:10, color: over ? "var(--expense)" : "var(--tx-mut)", fontWeight:600 }}>of {fS(planned)}</div>}
                        </div>
                      </div>
                      {/* Expense-only progressive budget disclosure */}
                      {sec === "exp" && planned == null && (
                        <div onClick={() => setKeypad({ sec, k: cat.k, kind:"budget", value:"", label:`Monthly budget — ${cat.n}`, accent:"var(--tx-mut)" })}
                          style={{ marginLeft:46, marginTop:6, fontSize:11, fontWeight:600, color:"var(--tx-dim)", cursor:"pointer" }}>
                          ＋ set monthly budget
                        </div>
                      )}
                    </div>
                  );
                })}
                <div onClick={() => onAddCat(sec)} style={{ padding:"12px 16px", display:"flex", alignItems:"center", gap:10, cursor:"pointer", color:"var(--tx-mut)", fontSize:13, fontWeight:600 }}>
                  <span style={{ fontSize:18, lineHeight:1 }}>＋</span> Add category
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 24-Hour Dopamine Buffer */}
      <DopamineBuffer items={impulseItems || []} onSetItems={onSetImpulse} fC={fC} monthlyIncome={income} avgDailySpend={avgDailySpend} />

      {/* Calculator keypad overlay */}
      <CalcKeypad
        open={!!keypad}
        value={keypad?.value}
        label={keypad?.label}
        accent={keypad?.accent}
        onConfirm={commitKeypad}
        onClose={() => setKeypad(null)}
      />

      {/* Rename modal */}
      {renaming && (
        <RenameModal value={renaming.value} onSave={commitRename} onClose={() => setRenaming(null)} />
      )}
    </div>
  );
}

const navBtn = { background:"none", border:"none", color:"var(--tx)", fontSize:22, fontWeight:700, cursor:"pointer", lineHeight:1, padding:"0 4px", fontFamily:"inherit" };

function BreakdownRow({ color, label, value, bold }) {
  return (
    <div style={{ display:"flex", alignItems:"center", gap:8 }}>
      <div style={{ width:10, height:10, borderRadius:3, background:color, flexShrink:0 }} />
      <div style={{ flex:1, fontSize:12, color:"var(--tx-mut)", fontWeight: bold ? 700 : 500 }}>{label}</div>
      <div style={{ fontSize:13, fontWeight: bold ? 800 : 700, color:"var(--tx)" }}>{value}</div>
    </div>
  );
}

function RenameModal({ value, onSave, onClose }) {
  const [v, setV] = useState(value || "");
  return (
    <div onClick={onClose} style={{ position:"fixed", inset:0, zIndex:480, background:"rgba(0,0,0,.6)", display:"flex", alignItems:"center", justifyContent:"center", padding:"24px" }}>
      <div onClick={e => e.stopPropagation()} style={{ width:"100%", maxWidth:360, background:"var(--bg-1)", borderRadius:"var(--r-card)", padding:"18px" }}>
        <div style={{ fontSize:15, fontWeight:800, color:"var(--tx)", marginBottom:12 }}>Rename category</div>
        <input value={v} onChange={e => setV(e.target.value)} autoFocus
          onKeyDown={e => { if (e.key === "Enter") onSave(v); }}
          style={{ width:"100%", padding:"12px 14px", background:"var(--bg-2)", border:"1px solid var(--bg-3)", borderRadius:12, color:"var(--tx)", fontFamily:"inherit", fontSize:15, fontWeight:600, outline:"none", boxSizing:"border-box" }} />
        <div style={{ display:"flex", gap:8, marginTop:14 }}>
          <button onClick={onClose} style={{ flex:"0 0 32%", padding:"11px 0", borderRadius:12, border:"1px solid var(--bg-3)", background:"transparent", color:"var(--tx-mut)", fontSize:13, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>Cancel</button>
          <button onClick={() => onSave(v)} style={{ flex:1, padding:"11px 0", borderRadius:12, border:"none", background:"var(--acc-budget)", color:"#fff", fontSize:14, fontWeight:800, cursor:"pointer", fontFamily:"inherit" }}>Save</button>
        </div>
      </div>
    </div>
  );
}
