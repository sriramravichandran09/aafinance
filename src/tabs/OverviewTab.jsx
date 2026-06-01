// Overview dashboard — gradient hero, net worth, portfolio glance, this-month stats, ZyncBot launcher.

import Hero from "../components/Hero.jsx";
import DopamineBuffer from "../components/DopamineBuffer.jsx";
import { currentStatus, periodsToLabel, liabilityExpensesForMonth } from "../utils/debtEngine.js";

// Normalise a stored liability into the shape the amortization engine expects.
function _liabEngine(l) {
  const rate = parseFloat(l.annualInterestRate) || 0;
  return {
    initialPrincipal: parseFloat(l.initialPrincipal) || 0,
    amortizationYears: parseFloat(l.amortizationYears) || 0,
    paymentFrequency: l.paymentFrequency || "monthly",
    startDate: l.startDate || null,
    history: l.history?.length ? l.history : [{ effectiveFromPeriod: 0, annualInterestRate: rate / 100 }],
    extraPayments: l.extraPayments || [],
  };
}
const _LOAN_ICONS = { mortgage:"🏠", car_loan:"🚗", personal:"📉", student:"🎓", other:"🏷️" };

export default function OverviewTab({
  user, cfg, yr, mo, data, port, portSum, fC, fS, fI,
  MONTHS, MONTHS_FULL, secSum, BarChartSVG, onOpenChat, onGoTab,
  showInr, cadInr, onToggleInr, fxDate, liabilities,
  impulseItems, onSetImpulse,
}) {
  const baseCur = cfg?.baseCur || "CAD";
  const convCur = cfg?.convCur || "INR";
  // Currency-mirror helper: returns the converted string only when the mirror toggle is on.
  const inr = (n) => (showInr && cadInr && fI ? fI(n, cadInr) : "");
  // data is already augData_ (current month has liability EMIs merged in by App.jsx).
  // For historical months in the trend we compute liability EMIs on the fly.
  const md = data?.[yr]?.[mo] || { earn:{}, exp:{}, inv:{} };
  const sum = (obj) => Object.values(obj || {}).reduce((s, v) => s + (parseFloat(v) || 0), 0);
  const earn = sum(md.earn), exp = sum(md.exp), inv = sum(md.inv);
  const surplus = earn - exp - inv;

  // Use portSum.mv (live-price-aware, computed in App) rather than re-deriving from stale mvCAD.
  const portMV = portSum?.mv ?? (port || []).reduce((s, p) => s + (p.mvCAD || 0), 0);
  // YTD invested — sum invest rows across all months up to and including the viewed month.
  let ytdInv = 0;
  for (let m = 0; m <= mo; m++) {
    const r = data?.[yr]?.[m]?.inv;
    if (r) ytdInv += Object.values(r).reduce((s, v) => s + (parseFloat(v) || 0), 0);
  }
  const netWorth = portMV + ytdInv;
  // Decorative gauge: share of income kept this month (capped 0..100). Gives the ring meaning
  // while keeping the net-worth number centered inside it (Buddy-style).
  const savePct = earn > 0 ? Math.max(0, Math.min(100, (surplus / earn) * 100)) : 0;

  // FX staleness: rate is stale if it wasn't fetched today
  const today = new Date().toISOString().slice(0, 10);
  const fxStale = fxDate && fxDate !== today;

  // ── Insights (moved here from the Budget tab) ────────────────────────────────
  const now = new Date();
  const isCurMonth = yr === now.getFullYear() && mo === now.getMonth();
  const daysInMonth = new Date(yr, mo + 1, 0).getDate();
  const daysElapsed = isCurMonth ? Math.max(1, now.getDate()) : daysInMonth;
  const daysLeft = Math.max(0, daysInMonth - daysElapsed);
  const dailyLeft = daysLeft > 0 ? Math.max(0, surplus) / daysLeft : Math.max(0, surplus);
  const savRate = earn > 0 ? Math.round((surplus / earn) * 100) : 0;
  // 6-month trend — include liability EMIs for each historical month so the
  // Expense bars match what the Flow tab shows for those months.
  const trend = [];
  if (secSum) {
    for (let i = 5; i >= 0; i--) {
      let m = mo - i, y = yr;
      if (m < 0) { m += 12; y--; }
      const isCurrentMonth = y === yr && m === mo;
      // Current month already has EMIs in augData_; past months need them added.
      let expenseTotal = secSum(data, y, m, "exp");
      if (!isCurrentMonth && liabilities && liabilities.length) {
        const liabExp = liabilityExpensesForMonth(liabilities, y, m);
        expenseTotal += Object.values(liabExp).reduce((s, v) => s + (parseFloat(v) || 0), 0);
      }
      trend.push({ name: MONTHS[m], Income: secSum(data, y, m, "earn"), Expense: expenseTotal, Invested: secSum(data, y, m, "inv") });
    }
  }

  return (
    <div style={{ paddingBottom: 80 }}>
      <Hero
        accentVar="--acc-overview"
        smallTopLabel={`${(cfg?.displayName || user.split("@")[0])}'s net worth`}
        gaugePct={savePct}
        innerIcon="💎"
        bigNumber={fC(netWorth)}
        smallBottomLabel={`As of ${MONTHS_FULL[mo]} ${yr}`}
      >
        {/* Net-worth currency mirror — rendered inside the hero (below the gauge) so it
            sits within the gradient flow and isn't clipped by the rounded bottom edge. */}
        {inr(netWorth) && (
          <div style={{ textAlign:"center", marginTop:10, fontSize:13, fontFamily:"monospace", fontWeight:800, color:"#5b3fae", textShadow:"none" }}>
            ≈ {inr(netWorth)}
          </div>
        )}
      </Hero>

      {/* Quick stats grid */}
      <div style={{ padding:"16px 16px 0", display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
        <StatTile label="This month income"  value={fC(earn)} sub={inr(earn)} color="var(--income)"  onClick={() => onGoTab("budget")} />
        <StatTile label="This month spent"   value={fC(exp)}  sub={inr(exp)}  color="var(--expense)" onClick={() => onGoTab("budget")} />
        <StatTile label="Invested this month" value={fC(inv)} sub={inr(inv)} color="var(--invest)"  onClick={() => onGoTab("save")} />
        <StatTile label={surplus >= 0 ? "Surplus" : "Deficit"} value={fC(Math.abs(surplus))} sub={inr(Math.abs(surplus))} color={surplus >= 0 ? "var(--balance)" : "var(--expense)"} onClick={() => onGoTab("budget")} />
      </div>

      {/* Portfolio glance */}
      {port && port.length > 0 && (
        <div onClick={() => onGoTab("save")} style={{ margin:"16px", padding:"16px 18px", background:"var(--bg-1)", borderRadius:"var(--r-card)", cursor:"pointer" }}>
          <div style={{ fontSize:11, fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", color:"var(--tx-mut)", marginBottom:8 }}>Portfolio</div>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline" }}>
            <div>
              <div style={{ fontSize:24, fontWeight:900, color:"var(--tx)" }}>{fC(portSum.mv)}</div>
              {inr(portSum.mv) && <div style={{ fontSize:11, fontFamily:"monospace", color:"var(--tx-mut)", marginTop:1 }}>≈ {inr(portSum.mv)}</div>}
              <div style={{ fontSize:12, color: portSum.profit >= 0 ? "var(--income)" : "var(--expense)", fontWeight:600, marginTop:2 }}>
                {portSum.profit >= 0 ? "▲" : "▼"} {fC(Math.abs(portSum.profit))} ({Math.abs(portSum.pct).toFixed(1)}%)
              </div>
            </div>
            <div style={{ fontSize:11, color:"var(--tx-mut)", fontWeight:600 }}>{port.length} holding{port.length === 1 ? "" : "s"} ›</div>
          </div>
        </div>
      )}

      {/* Liabilities glance — outstanding balance + remaining period per loan */}
      {liabilities && liabilities.length > 0 && (() => {
        const rows = liabilities.map(l => {
          const st = currentStatus(_liabEngine(l));
          return { l, st, left: periodsToLabel(Math.max(0, st.payoffPeriod - st.elapsedPeriods), st.periodsPerYear) };
        });
        const totalBal = rows.reduce((s, r) => s + r.st.balanceNow, 0);
        return (
          <div onClick={() => onGoTab("budget")} style={{ margin:"16px", padding:"16px 18px", background:"var(--bg-1)", borderRadius:"var(--r-card)", cursor:"pointer" }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", marginBottom:10 }}>
              <div style={{ fontSize:11, fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", color:"var(--tx-mut)" }}>Liabilities</div>
              <div style={{ textAlign:"right" }}>
                <span style={{ fontSize:16, fontWeight:900, color:"var(--tx)" }}>{fC(totalBal)}</span>
                {inr(totalBal) && <div style={{ fontSize:10, fontFamily:"monospace", color:"var(--tx-mut)", marginTop:1 }}>≈ {inr(totalBal)}</div>}
              </div>
            </div>
            <div style={{ display:"flex", flexDirection:"column", gap:9 }}>
              {rows.map(({ l, st, left }) => (
                <div key={l.id} style={{ display:"flex", alignItems:"center", gap:10 }}>
                  <div style={{ fontSize:18, flexShrink:0 }}>{_LOAN_ICONS[l.loanClass] || "🏷️"}</div>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:13, fontWeight:700, color:"var(--tx)", whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{l.name || "Loan"}</div>
                    <div style={{ height:4, background:"var(--bg-3)", borderRadius:2, overflow:"hidden", marginTop:4 }}>
                      <div style={{ width:`${Math.round(st.pctPaid)}%`, height:"100%", background:"var(--acc-overview)" }} />
                    </div>
                  </div>
                  <div style={{ textAlign:"right", flexShrink:0 }}>
                    <div style={{ fontSize:13, fontWeight:800, color:"var(--tx)" }}>{fC(st.balanceNow)}</div>
                    <div style={{ fontSize:10, color:"var(--tx-mut)", fontWeight:600 }}>{left} left</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* Insights */}
      <div style={{ padding:"0 16px" }}>
        <div style={{ fontSize:12, fontWeight:800, letterSpacing:1, textTransform:"uppercase", color:"var(--tx-mut)", padding:"4px 4px 10px" }}>Insights</div>

        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12, marginBottom:12 }}>
          <div style={{ background:"linear-gradient(135deg, var(--acc-overview), color-mix(in srgb, var(--acc-overview) 55%, var(--bg)))", borderRadius:"var(--r-card)", padding:"14px 16px", color:"#fff" }}>
            <div style={{ fontSize:10, fontWeight:700, letterSpacing:1, textTransform:"uppercase", opacity:.85, marginBottom:6 }}>In My Pocket Today</div>
            <div style={{ fontSize:22, fontWeight:900 }}>{fC(dailyLeft)}</div>
            <div style={{ fontSize:10, fontWeight:600, opacity:.85, marginTop:3 }}>
              {daysLeft > 0 ? `${daysLeft}d left · ${fC(surplus)} surplus` : "month ended"}
            </div>
          </div>
          <div style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", padding:"14px 16px" }}>
            <div style={{ fontSize:10, fontWeight:700, letterSpacing:1, textTransform:"uppercase", color:"var(--tx-mut)", marginBottom:6 }}>Savings rate</div>
            <div style={{ fontSize:22, fontWeight:900, color: savRate >= 20 ? "var(--balance)" : "var(--tx)" }}>{savRate}%</div>
            <div style={{ fontSize:10, fontWeight:600, color:"var(--tx-mut)", marginTop:3 }}>{savRate >= 20 ? "✅ on track" : "target ≥ 20%"}</div>
          </div>
        </div>

        {BarChartSVG && (
          <div style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", padding:"14px 12px" }}>
            <div style={{ fontSize:10, fontWeight:700, letterSpacing:1, textTransform:"uppercase", color:"var(--tx-mut)", marginBottom:6, padding:"0 4px" }}>6-month trend</div>
            <BarChartSVG data={trend} height={170} fmtY={fS} fmtT={fC} series={[
              { key:"Income",   color:"var(--income)"  },
              { key:"Expense",  color:"var(--expense)" },
              { key:"Invested", color:"var(--invest)"  },
            ]} />
          </div>
        )}
      </div>

      {/* 24-Hour Dopamine Buffer — moved here from Flow so the impulse-buffer nudge lives
          on the Pulse home screen alongside the daily-spend picture. */}
      {onSetImpulse && (
        <div style={{ padding:"12px 16px 0" }}>
          <DopamineBuffer items={impulseItems || []} onSetItems={onSetImpulse} fC={fC} monthlyIncome={earn} avgDailySpend={daysElapsed > 0 ? exp / daysElapsed : exp} />
        </div>
      )}

      {/* FX Mirror quick toggle */}
      {onToggleInr && (
        <div style={{ margin:"0 16px 12px", display:"flex", alignItems:"center", justifyContent:"space-between", padding:"10px 14px", background:"var(--bg-1)", borderRadius:"var(--r-card)" }}>
          <div>
            <div style={{ fontSize:12, fontWeight:700, color:"var(--tx)" }}>{convCur} mirror</div>
            {cadInr ? (
              <div style={{ fontSize:10, color: fxStale ? "#e8a530" : "var(--tx-mut)", fontWeight:600, marginTop:2 }}>
                {fxStale ? "⚠ stale · " : ""}1 {baseCur} = {cadInr.toFixed(2)} {convCur}{fxDate && !fxStale ? " · live" : ""}
              </div>
            ) : (
              <div style={{ fontSize:10, color:"var(--tx-mut)", marginTop:2 }}>Rate not loaded — open Hub → Settings</div>
            )}
          </div>
          <div onClick={onToggleInr} style={{ width:44, height:24, borderRadius:12, background: showInr ? "var(--acc-overview)" : "var(--bg-3)", cursor:"pointer", position:"relative", transition:"background .2s", flexShrink:0 }}>
            <div style={{ position:"absolute", top:2, left: showInr ? 22 : 2, width:20, height:20, borderRadius:10, background:"#fff", boxShadow:"0 1px 4px rgba(0,0,0,.3)", transition:"left .2s" }} />
          </div>
        </div>
      )}

      {/* ZyncBot launcher — pinned to the baseline, after the analytics charts */}
      <div onClick={onOpenChat} style={{ margin:"16px", padding:"16px 18px", background:"linear-gradient(135deg, #f6c343, #d99815)", borderRadius:"var(--r-card)", color:"#3a2a05", cursor:"pointer", boxShadow:"0 8px 24px rgba(217,152,21,.28)" }}>
        <div style={{ fontSize:11, fontWeight:800, letterSpacing:1.4, textTransform:"uppercase", opacity:.75, marginBottom:6 }}>$ Ask ZyncBot</div>
        <div style={{ fontSize:14, fontWeight:700, lineHeight:1.5 }}>
          "How am I doing?" · "Net worth" · "Can I afford 500?" · "Max out RRSP"
        </div>
        <div style={{ marginTop:10, display:"flex", flexWrap:"wrap", gap:6 }}>
          {["How am I doing?", "Spending trend", "Net worth"].map(q => (
            <span key={q} style={{ background:"rgba(58,42,5,.14)", borderRadius:"var(--r-pill)", padding:"5px 11px", fontSize:11, fontWeight:700 }}>{q}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

function StatTile({ label, value, color, onClick, sub }) {
  return (
    <div onClick={onClick} style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", padding:"14px 16px", cursor:"pointer" }}>
      <div style={{ fontSize:10, fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", color:"var(--tx-mut)", marginBottom:6 }}>{label}</div>
      <div style={{ fontSize:18, fontWeight:800, color }}>{value}</div>
      {sub && <div style={{ fontSize:10, fontFamily:"monospace", color:"var(--tx-mut)", marginTop:2 }}>{sub}</div>}
    </div>
  );
}
