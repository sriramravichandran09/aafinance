// PLAN lens — set planned amounts per category for this month.
// Compact rows; each cell uses CalcInput from App (reused via prop), with the pendant orb badge.

import { PendantCompact } from "../components/Pendant.jsx";

export default function PlanView({ yr, mo, cats, plan, onSetPlan, fC, MONTHS_FULL, CalcInput }) {
  const monthPlan = plan?.[yr]?.[mo] || { earn:{}, exp:{}, inv:{} };
  const sumSec = (sec) => Object.values(monthPlan[sec] || {}).reduce((s, v) => s + (parseFloat(v) || 0), 0);
  const earn = sumSec("earn"), exp = sumSec("exp"), inv = sumSec("inv");
  const leftToAllocate = earn - exp - inv;

  const SEC = [
    ["earn", "Income",      "var(--income)"],
    ["exp",  "Expenses",    "var(--expense)"],
    ["inv",  "Investments", "var(--invest)"],
  ];

  return (
    <div style={{ padding:"14px 16px 80px" }}>
      {/* Header banner */}
      <div style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", padding:"16px 18px", marginBottom:14 }}>
        <div style={{ fontSize:11, fontWeight:700, letterSpacing:1.4, textTransform:"uppercase", color:"var(--tx-mut)", marginBottom:6 }}>
          {MONTHS_FULL[mo]} {yr} · Plan
        </div>
        <div style={{ fontSize:30, fontWeight:900, color: leftToAllocate >= 0 ? "var(--balance)" : "var(--expense)", letterSpacing:-.5 }}>
          {fC(leftToAllocate)}
        </div>
        <div style={{ fontSize:11, fontWeight:600, color:"var(--tx-mut)", marginTop:2 }}>
          {leftToAllocate >= 0 ? "Left to allocate" : "Over-allocated"}
        </div>
      </div>

      {SEC.map(([sec, title, color]) => (
        <div key={sec} style={{ marginBottom:18 }}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", padding:"0 4px 8px" }}>
            <div style={{ fontSize:11, fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", color }}>{title}</div>
            <div style={{ fontSize:13, fontWeight:700, color:"var(--tx)" }}>{fC(sumSec(sec))}</div>
          </div>
          <div style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", padding:"4px 16px" }}>
            {(cats[sec] || []).map(cat => (
              <div key={cat.k} style={{ display:"flex", alignItems:"center", gap:12, padding:"6px 0", borderBottom:"1px solid var(--bg-3)" }}>
                <div style={{ flex:1 }}>
                  <PendantCompact cat={cat} />
                </div>
                <div style={{ width:140 }}>
                  <CalcInput value={String(monthPlan[sec]?.[cat.k] || "")} accent={color}
                    onChange={v => onSetPlan(sec, cat.k, v)} />
                </div>
              </div>
            ))}
            {(cats[sec] || []).length === 0 && (
              <div style={{ fontSize:12, color:"var(--tx-mut)", padding:"12px 0", textAlign:"center" }}>
                No {title.toLowerCase()} categories yet.
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
