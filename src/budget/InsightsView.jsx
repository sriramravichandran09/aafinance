// INSIGHTS lens — daily burn, budget breakdown donut, savings rate. Uses BarChartSVG for trend.

import DonutSVG from "../components/DonutSVG.jsx";

export default function InsightsView({ yr, mo, cats, data, plan, fC, fS, MONTHS_FULL, MONTHS, BarChartSVG }) {
  const md = data?.[yr]?.[mo] || { earn:{}, exp:{}, inv:{} };
  const mp = plan?.[yr]?.[mo] || { earn:{}, exp:{}, inv:{} };
  const sum = (obj) => Object.values(obj || {}).reduce((s, v) => s + (parseFloat(v) || 0), 0);
  const earnAct = sum(md.earn), expAct = sum(md.exp), invAct = sum(md.inv);
  const expPlan = sum(mp.exp);

  // Daily burn — current month only
  const now = new Date();
  const isCurMonth = yr === now.getFullYear() && mo === now.getMonth();
  const daysInMonth = new Date(yr, mo + 1, 0).getDate();
  const daysElapsed = isCurMonth ? Math.max(1, now.getDate()) : daysInMonth;
  const daysLeft = daysInMonth - daysElapsed;
  const remaining = Math.max(0, expPlan - expAct);
  const perDayLeft = daysLeft > 0 ? remaining / daysLeft : remaining;

  // Top 5 spending categories
  const expEntries = Object.entries(md.exp || {}).map(([k, v]) => {
    const cat = (cats.exp || []).find(c => c.k === k);
    return { name: cat?.n || k, value: parseFloat(v) || 0 };
  }).filter(x => x.value > 0).sort((a, b) => b.value - a.value).slice(0, 5);

  // Savings rate
  const future = (earnAct - expAct);
  const savRate = earnAct > 0 ? Math.round((future / earnAct) * 100) : 0;

  // Trend (last 6 months)
  const trend = [];
  for (let i = 5; i >= 0; i--) {
    let m = mo - i, y = yr;
    if (m < 0) { m += 12; y--; }
    const r = data?.[y]?.[m] || { earn:{}, exp:{}, inv:{} };
    trend.push({
      name: MONTHS[m],
      Income:   sum(r.earn),
      Expense:  sum(r.exp),
      Invested: sum(r.inv),
    });
  }

  const donutColors = ["var(--orb-1)","var(--orb-2)","var(--orb-3)","var(--orb-4)","var(--orb-5)"];

  return (
    <div style={{ padding:"14px 16px 80px" }}>
      {/* Daily burn */}
      <div style={{ background:"linear-gradient(135deg, var(--acc-budget), color-mix(in srgb, var(--acc-budget) 60%, var(--bg)))", borderRadius:"var(--r-card)", padding:"18px 20px", color:"#fff", marginBottom:14 }}>
        <div style={{ fontSize:11, fontWeight:700, letterSpacing:1.4, textTransform:"uppercase", opacity:.85, marginBottom:8 }}>Daily Budget</div>
        <div style={{ display:"flex", alignItems:"baseline", gap:8 }}>
          <div style={{ fontSize:30, fontWeight:900, letterSpacing:-.5 }}>{fC(perDayLeft)}</div>
          <div style={{ fontSize:13, fontWeight:600, opacity:.85 }}>/ day</div>
        </div>
        <div style={{ fontSize:11, fontWeight:600, opacity:.85, marginTop:4 }}>
          {daysLeft > 0 ? `${daysLeft} days left in ${MONTHS_FULL[mo]}` : `${MONTHS_FULL[mo]} ended`} · {fC(remaining)} remaining
        </div>
      </div>

      {/* Savings rate + Breakdown donut */}
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12, marginBottom:14 }}>
        <div style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", padding:"14px" }}>
          <div style={{ fontSize:10, fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", color:"var(--tx-mut)", marginBottom:6 }}>Savings rate</div>
          <div style={{ fontSize:24, fontWeight:900, color:"var(--balance)" }}>{savRate}%</div>
          <div style={{ fontSize:10, fontWeight:600, color:"var(--tx-mut)", marginTop:4 }}>{savRate >= 20 ? "✅ On track" : "Target ≥ 20%"}</div>
        </div>
        <div style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", padding:"14px", display:"flex", alignItems:"center", justifyContent:"center" }}>
          <DonutSVG size={120} thickness={14} segments={expEntries.map((e, i) => ({ value: e.value, color: donutColors[i] }))}>
            <div style={{ fontSize:10, fontWeight:700, letterSpacing:1, color:"var(--tx-mut)", textTransform:"uppercase" }}>Top 5</div>
            <div style={{ fontSize:14, fontWeight:800, color:"var(--tx)" }}>{fS(expAct)}</div>
          </DonutSVG>
        </div>
      </div>

      {/* Top 5 list */}
      {expEntries.length > 0 && (
        <div style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", padding:"12px 16px", marginBottom:14 }}>
          <div style={{ fontSize:10, fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", color:"var(--tx-mut)", marginBottom:10 }}>Top spending</div>
          {expEntries.map((e, i) => (
            <div key={e.name} style={{ display:"flex", alignItems:"center", gap:10, padding:"6px 0" }}>
              <div style={{ width:10, height:10, borderRadius:3, background: donutColors[i] }} />
              <div style={{ flex:1, fontSize:13, color:"var(--tx)" }}>{e.name}</div>
              <div style={{ fontSize:13, fontWeight:700, color:"var(--tx)" }}>{fC(e.value)}</div>
            </div>
          ))}
        </div>
      )}

      {/* 6-month trend */}
      <div style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", padding:"14px 12px" }}>
        <div style={{ fontSize:10, fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", color:"var(--tx-mut)", marginBottom:6, padding:"0 4px" }}>6-month trend</div>
        <BarChartSVG data={trend} height={170} fmtY={fS} fmtT={fC} series={[
          { key:"Income",   color:"var(--income)"  },
          { key:"Expense",  color:"var(--expense)" },
          { key:"Invested", color:"var(--invest)"  },
        ]} />
      </div>
    </div>
  );
}
