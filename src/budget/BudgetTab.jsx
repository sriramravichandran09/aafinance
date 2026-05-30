// Budget tab — a single unified, actuals-first view (replaces the old Plan/Remaining/Insights
// 3-lens model that confused users because actuals had no entry point).
//
// One scroll:
//   • Gradient hero: "$X left this month" + gauge (spent+invested vs income)
//   • Month navigator
//   • Breakdown card (Income / Spent / Invested / Left with colored squares)
//   • Income / Expenses / Investments section cards — tap a row to edit the ACTUAL amount,
//     and optionally a monthly BUDGET target; a progress bar shows actual vs target.
//   • Insights strip: daily burn, savings rate, 6-month trend.

import { useState } from "react";
import Hero from "../components/Hero.jsx";
import DonutSVG from "../components/DonutSVG.jsx";
import { ORB_VARS, orbColor } from "../components/orb.js";

export default function BudgetTab({
  yr, mo, cats, data, plan, lims,
  onSetData, onSetPlan, onSetLim, onAddCat,
  onSetYr, onSetMo,
  fC, fS, MONTHS, MONTHS_FULL,
  getMD, secSum, getEffectiveLim, CalcInput, BarChartSVG,
}) {
  const [openKey, setOpenKey] = useState(null);

  const md = getMD(data, yr, mo);
  const mp = (plan?.[yr]?.[mo]) || { earn:{}, exp:{}, inv:{} };
  const income   = secSum(data, yr, mo, "earn");
  const spent    = secSum(data, yr, mo, "exp");
  const invested = secSum(data, yr, mo, "inv");
  const left     = income - spent - invested;
  const usedPct  = income > 0 ? Math.min(100, ((spent + invested) / income) * 100) : 0;

  function prevMonth() {
    if (mo === 0) { onSetMo(11); onSetYr(yr - 1); } else onSetMo(mo - 1);
    setOpenKey(null);
  }
  function nextMonth() {
    if (mo === 11) { onSetMo(0); onSetYr(yr + 1); } else onSetMo(mo + 1);
    setOpenKey(null);
  }

  const SECTIONS = [
    { sec:"earn", title:"Income",      accent:"var(--income)"  },
    { sec:"exp",  title:"Expenses",    accent:"var(--expense)" },
    { sec:"inv",  title:"Investments", accent:"var(--invest)"  },
  ];

  // ── Insights numbers
  const now = new Date();
  const isCurMonth = yr === now.getFullYear() && mo === now.getMonth();
  const daysInMonth = new Date(yr, mo + 1, 0).getDate();
  const daysElapsed = isCurMonth ? Math.max(1, now.getDate()) : daysInMonth;
  const daysLeft = Math.max(0, daysInMonth - daysElapsed);
  const dailyLeft = daysLeft > 0 ? Math.max(0, left) / daysLeft : Math.max(0, left);
  const savRate = income > 0 ? Math.round((left / income) * 100) : 0;

  // Top expenses for donut
  const expEntries = Object.entries(md.exp || {})
    .map(([k, v]) => ({ name: (cats.exp || []).find(c => c.k === k)?.n || k, value: parseFloat(v) || 0 }))
    .filter(x => x.value > 0).sort((a, b) => b.value - a.value).slice(0, 6);
  const donutColors = ORB_VARS;

  // 6-month trend
  const trend = [];
  for (let i = 5; i >= 0; i--) {
    let m = mo - i, y = yr;
    if (m < 0) { m += 12; y--; }
    trend.push({ name: MONTHS[m], Income: secSum(data, y, m, "earn"), Expense: secSum(data, y, m, "exp"), Invested: secSum(data, y, m, "inv") });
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
          <DonutSVG size={104} thickness={13} segments={expEntries.map((e, i) => ({ value: e.value, color: donutColors[i % 8] }))}>
            <div style={{ fontSize:9, fontWeight:700, letterSpacing:1, color:"var(--tx-mut)", textTransform:"uppercase" }}>Spent</div>
            <div style={{ fontSize:14, fontWeight:800, color:"var(--tx)" }}>{fS(spent)}</div>
          </DonutSVG>
          <div style={{ flex:1, display:"flex", flexDirection:"column", gap:8 }}>
            <BreakdownRow color="var(--income)"  label="Income"   value={fC(income)} />
            <BreakdownRow color="var(--expense)" label="Spent"    value={fC(spent)} />
            <BreakdownRow color="var(--invest)"  label="Invested" value={fC(invested)} />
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
                  const rowKey = `${sec}_${cat.k}`;
                  const actual = parseFloat(md?.[sec]?.[cat.k] || 0);
                  // budget target: for invest use limit system, otherwise the plan blob
                  const planned = sec === "inv"
                    ? getEffectiveLim(cat, yr, mo, lims)
                    : parseFloat(mp?.[sec]?.[cat.k] || 0) || null;
                  const pct = planned ? Math.min(100, (actual / planned) * 100) : null;
                  const over = planned != null && actual > planned;
                  const open = openKey === rowKey;
                  const color = orbColor(cat);
                  return (
                    <div key={cat.k} style={{ borderBottom:"1px solid var(--bg-3)" }}>
                      <div onClick={() => setOpenKey(open ? null : rowKey)}
                        style={{ display:"flex", alignItems:"center", gap:12, padding:"12px 16px", cursor:"pointer" }}>
                        <div style={{ width:34, height:34, borderRadius:"50%", background:color, boxShadow:`0 0 12px ${color}55`, display:"flex", alignItems:"center", justifyContent:"center", color:"#fff", fontWeight:800, fontSize:14, flexShrink:0 }}>
                          {(cat.n || "?").trim().charAt(0).toUpperCase()}
                        </div>
                        <div style={{ flex:1, minWidth:0 }}>
                          <div style={{ fontSize:14, fontWeight:600, color:"var(--tx)", whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{cat.n}</div>
                          {planned != null && (
                            <div style={{ height:4, background:"var(--bg-3)", borderRadius:2, overflow:"hidden", marginTop:5 }}>
                              <div style={{ width:`${pct}%`, height:"100%", background: over ? "var(--expense)" : accent }} />
                            </div>
                          )}
                        </div>
                        <div style={{ textAlign:"right", flexShrink:0 }}>
                          <div style={{ fontSize:14, fontWeight:800, color: actual > 0 ? "var(--tx)" : "var(--tx-dim)" }}>{fC(actual)}</div>
                          {planned != null && <div style={{ fontSize:10, color: over ? "var(--expense)" : "var(--tx-mut)", fontWeight:600 }}>of {fS(planned)}</div>}
                        </div>
                      </div>
                      {open && (
                        <div style={{ padding:"0 16px 14px 62px", display:"flex", flexDirection:"column", gap:10 }}>
                          <LabeledInput label={`Actual — ${MONTHS[mo]}`} accent={accent}
                            value={String(md?.[sec]?.[cat.k] || "")}
                            CalcInput={CalcInput}
                            onChange={v => onSetData(sec, cat.k, v)} />
                          {sec === "inv" ? (
                            <LabeledInput label="Annual limit" accent="var(--tx-mut)"
                              value={String(getEffectiveLim(cat, yr, mo, lims) ?? "")}
                              CalcInput={CalcInput}
                              onChange={v => onSetLim(cat.k, yr, parseFloat(v) || null)} />
                          ) : (
                            <LabeledInput label="Monthly budget (optional)" accent="var(--tx-mut)"
                              value={String(mp?.[sec]?.[cat.k] || "")}
                              CalcInput={CalcInput}
                              onChange={v => onSetPlan(sec, cat.k, v)} />
                          )}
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

      {/* Insights strip */}
      <div style={{ padding:"0 16px" }}>
        <div style={{ fontSize:12, fontWeight:800, letterSpacing:1, textTransform:"uppercase", color:"var(--tx-mut)", padding:"4px 4px 10px" }}>Insights</div>

        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12, marginBottom:12 }}>
          <div style={{ background:"linear-gradient(135deg, var(--acc-budget), color-mix(in srgb, var(--acc-budget) 55%, var(--bg)))", borderRadius:"var(--r-card)", padding:"14px 16px", color:"#fff" }}>
            <div style={{ fontSize:10, fontWeight:700, letterSpacing:1, textTransform:"uppercase", opacity:.85, marginBottom:6 }}>Daily budget</div>
            <div style={{ fontSize:22, fontWeight:900 }}>{fC(dailyLeft)}</div>
            <div style={{ fontSize:10, fontWeight:600, opacity:.85, marginTop:3 }}>{daysLeft > 0 ? `${daysLeft} days left` : "month ended"}</div>
          </div>
          <div style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", padding:"14px 16px" }}>
            <div style={{ fontSize:10, fontWeight:700, letterSpacing:1, textTransform:"uppercase", color:"var(--tx-mut)", marginBottom:6 }}>Savings rate</div>
            <div style={{ fontSize:22, fontWeight:900, color: savRate >= 20 ? "var(--balance)" : "var(--tx)" }}>{savRate}%</div>
            <div style={{ fontSize:10, fontWeight:600, color:"var(--tx-mut)", marginTop:3 }}>{savRate >= 20 ? "✅ on track" : "target ≥ 20%"}</div>
          </div>
        </div>

        <div style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", padding:"14px 12px" }}>
          <div style={{ fontSize:10, fontWeight:700, letterSpacing:1, textTransform:"uppercase", color:"var(--tx-mut)", marginBottom:6, padding:"0 4px" }}>6-month trend</div>
          <BarChartSVG data={trend} height={170} fmtY={fS} fmtT={fC} series={[
            { key:"Income",   color:"var(--income)"  },
            { key:"Expense",  color:"var(--expense)" },
            { key:"Invested", color:"var(--invest)"  },
          ]} />
        </div>
      </div>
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

function LabeledInput({ label, value, onChange, accent, CalcInput }) {
  return (
    <div>
      <div style={{ fontSize:10, fontWeight:700, letterSpacing:.6, textTransform:"uppercase", color:"var(--tx-mut)", marginBottom:5 }}>{label}</div>
      <CalcInput value={value} accent={accent} onChange={onChange} />
    </div>
  );
}
