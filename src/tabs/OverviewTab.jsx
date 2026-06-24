// Overview dashboard — gradient hero, net worth, portfolio glance, this-month stats, ZyncBot launcher.

import Hero from "../components/Hero.jsx";
import DopamineBuffer from "../components/DopamineBuffer.jsx";
import { currentStatus, periodsToLabel, liabilityDisplayForMonth } from "../utils/debtEngine.js";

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
  MONTHS, MONTHS_FULL, secSum, BarChartSVG, onOpenChat, onGoTab, onSetYr, availableYears = [],
  showInr, cadInr, onToggleInr, fxDate, liabilities,
  impulseItems, onSetImpulse,
}) {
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

  // Net worth = total investment saving (portfolio market value) + cash in hand to date.
  // "Cash in hand" is the cumulative leftover across every month up to and including the
  // viewed one: Σ(income − expense − investment contribution). Expense includes liability
  // EMIs so it lines up with what the Flow tab shows (current month already merged in
  // augData_; earlier months get EMIs added on the fly).
  let cashInHand = 0;
  // YTD (current fiscal year up to the viewed month) totals for the summary card.
  let ytdEarn = 0, ytdExp = 0, ytdInv = 0;
  const years = Object.keys(data || {}).map(Number).sort((a, b) => a - b);
  for (const y of years) {
    for (let m = 0; m < 12; m++) {
      if (y > yr || (y === yr && m > mo)) continue; // only up to the viewed month
      const rec = data?.[y]?.[m];
      if (!rec) continue;
      const isCurrent = y === yr && m === mo;
      const mEarn = sum(rec.earn);
      const mInv  = sum(rec.inv);
      let mExp = sum(rec.exp);
      if (!isCurrent && liabilities && liabilities.length) {
        // Use the ym-tagged display value (scheduled EMI + that month's logged prepayments) so a
        // prepayment recorded in a past month is reflected in net worth from any viewed month —
        // the date-approximation variant could land an extra in the wrong calendar month.
        const liabExp = liabilityDisplayForMonth(liabilities, y, m);
        mExp += Object.values(liabExp).reduce((s, v) => s + (parseFloat(v) || 0), 0);
      }
      cashInHand += mEarn - mExp - mInv;
      if (y === yr) { ytdEarn += mEarn; ytdExp += mExp; ytdInv += mInv; }
    }
  }
  const netWorth = portMV + cashInHand;
  // Decorative gauge: share of income kept this month (capped 0..100). Gives the ring meaning
  // while keeping the net-worth number centered inside it (Buddy-style).
  const savePct = earn > 0 ? Math.max(0, Math.min(100, (surplus / earn) * 100)) : 0;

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
        const liabExp = liabilityDisplayForMonth(liabilities, y, m);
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
        smallBottomLabel={inr(netWorth) ? `${inr(netWorth)} · As of ${MONTHS_FULL[mo]} ${yr}` : `As of ${MONTHS_FULL[mo]} ${yr}`}
      />

      {/* Quick stats grid — labelled with the viewed month so it's clear which period it is */}
      <div className="zf-rise" style={{ padding:"16px 16px 0", display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
        <StatTile label={`${MONTHS_FULL[mo]} income`}  value={fC(earn)} sub={inr(earn)} color="var(--income)"  onClick={() => onGoTab("budget")} />
        <StatTile label={`${MONTHS_FULL[mo]} spent`}   value={fC(exp)}  sub={inr(exp)}  color="var(--expense)" onClick={() => onGoTab("budget")} />
        <StatTile label={`Invested in ${MONTHS_FULL[mo]}`} value={fC(inv)} sub={inr(inv)} color="var(--invest)"  onClick={() => onGoTab("save")} />
        <StatTile label={surplus >= 0 ? "Surplus" : "Deficit"} value={fC(Math.abs(surplus))} sub={inr(Math.abs(surplus))} color={surplus >= 0 ? "var(--balance)" : "var(--expense)"} onClick={() => onGoTab("budget")} />
      </div>

      {/* YTD summary — income / expense / invested for the year so far, with a mini bar chart */}
      <div className="zf-rise" style={{ padding:"16px 16px 0", animationDelay:".06s" }}>
        <div style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", padding:"16px 18px", border:"1px solid var(--bg-2)" }}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:14 }}>
            <div style={{ display:"flex", alignItems:"center", gap:6 }}>
              {onSetYr && availableYears.length > 0 ? (
                <select
                  value={yr}
                  onChange={e => onSetYr(parseInt(e.target.value, 10))}
                  aria-label="Select year"
                  style={{
                    background:"var(--bg-3)", border:"1px solid var(--bg-3)", borderRadius:8,
                    color:"var(--tx)", fontSize:11, fontWeight:800, letterSpacing:1.2, textTransform:"uppercase",
                    padding:"4px 24px 4px 9px", cursor:"pointer", fontFamily:"inherit", outline:"none",
                    appearance:"none", WebkitAppearance:"none",
                    backgroundImage:"url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 10 10'><path d='M1 3l4 4 4-4' fill='none' stroke='%23999' stroke-width='1.5'/></svg>\")",
                    backgroundRepeat:"no-repeat", backgroundPosition:"right 8px center",
                  }}
                >
                  {availableYears.map(y => <option key={y} value={y}>{y}</option>)}
                </select>
              ) : (
                <span style={{ fontSize:11, fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", color:"var(--tx-mut)" }}>{yr}</span>
              )}
              <span style={{ fontSize:11, fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", color:"var(--tx-mut)" }}>year to date</span>
            </div>
            <div style={{ fontSize:11, fontWeight:600, color:"var(--tx-dim)" }}>Jan–{MONTHS[mo]}</div>
          </div>
          {(() => {
            const rows = [
              ["Income",   ytdEarn, "var(--income)"],
              ["Expense",  ytdExp,  "var(--expense)"],
              ["Invested", ytdInv,  "var(--invest)"],
            ];
            const max = Math.max(1, ...rows.map(r => r[1]));
            return (
              <div style={{ display:"flex", flexDirection:"column", gap:11 }}>
                {rows.map(([label, val, color]) => (
                  <div key={label}>
                    <div style={{ display:"flex", justifyContent:"space-between", marginBottom:4 }}>
                      <span style={{ fontSize:12, fontWeight:600, color:"var(--tx-mut)" }}>{label}</span>
                      <span style={{ fontSize:13, fontWeight:800, color:"var(--tx)" }}>{fC(val)}</span>
                    </div>
                    <div style={{ height:6, background:"var(--bg-3)", borderRadius:6, overflow:"hidden" }}>
                      <div style={{ width:`${Math.round((val / max) * 100)}%`, height:"100%", background:`linear-gradient(90deg, ${color}, color-mix(in srgb, ${color} 70%, #fff))`, borderRadius:6, transition:"width .4s cubic-bezier(.22,.61,.36,1)" }} />
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      </div>

      {/* Portfolio glance */}
      {port && port.length > 0 && (
        <div onClick={() => onGoTab("save")} className="zf-press zf-rise" style={{ margin:"16px", padding:"16px 18px", background:"var(--bg-1)", borderRadius:"var(--r-card)", cursor:"pointer", animationDelay:".12s" }}>
          <div style={{ fontSize:11, fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", color:"var(--tx-mut)", marginBottom:8 }}>Portfolio</div>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
            <div>
              <div style={{ fontSize:26, fontWeight:900, color:"var(--tx)", letterSpacing:"-.4px" }}>{fC(portSum.mv)}</div>
              <div style={{ display:"flex", alignItems:"center", gap:6, marginTop:4 }}>
                <span style={{
                  display:"inline-flex", alignItems:"center", gap:3,
                  background: portSum.profit >= 0 ? "color-mix(in srgb, var(--income) 15%, transparent)" : "color-mix(in srgb, var(--expense) 15%, transparent)",
                  color: portSum.profit >= 0 ? "var(--income)" : "var(--expense)",
                  borderRadius:"var(--r-pill)", padding:"3px 8px",
                  fontSize:11, fontWeight:800,
                }}>
                  {portSum.profit >= 0 ? "▲" : "▼"} {fC(Math.abs(portSum.profit))} ({Math.abs(portSum.pct).toFixed(1)}%)
                </span>
              </div>
            </div>
            <div style={{ fontSize:12, color:"var(--tx-mut)", fontWeight:600 }}>{port.length} holding{port.length === 1 ? "" : "s"} ›</div>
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
          <div onClick={() => onGoTab("budget")} className="zf-press zf-rise" style={{ margin:"16px", padding:"16px 18px", background:"var(--bg-1)", borderRadius:"var(--r-card)", cursor:"pointer", animationDelay:".18s" }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", marginBottom:10 }}>
              <div style={{ fontSize:11, fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", color:"var(--tx-mut)" }}>Liabilities</div>
              <div style={{ textAlign:"right" }}>
                <span style={{ fontSize:16, fontWeight:900, color:"var(--tx)" }}>{fC(totalBal)}</span>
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
      <div className="zf-rise" style={{ padding:"0 16px", animationDelay:".24s" }}>
        <div style={{ fontSize:11, fontWeight:800, letterSpacing:1.2, textTransform:"uppercase", color:"var(--tx-mut)", padding:"4px 4px 10px" }}>Insights</div>

        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12, marginBottom:12 }}>
          <div style={{ background:"linear-gradient(135deg, var(--acc-overview), color-mix(in srgb, var(--acc-overview) 45%, var(--bg)))", borderRadius:"var(--r-card)", padding:"16px", color:"#fff", boxShadow:"0 4px 20px color-mix(in srgb, var(--acc-overview) 30%, transparent)" }}>
            <div style={{ fontSize:9, fontWeight:800, letterSpacing:1.1, textTransform:"uppercase", opacity:.8, marginBottom:8 }}>In My Pocket Today</div>
            <div style={{ fontSize:24, fontWeight:900, letterSpacing:"-.5px" }}>{fC(dailyLeft)}</div>
            <div style={{ fontSize:10, fontWeight:600, opacity:.8, marginTop:5 }}>
              {daysLeft > 0 ? `${daysLeft}d left · ${fC(surplus)} surplus` : "month ended"}
            </div>
          </div>
          <div style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", padding:"16px", border:"1px solid var(--bg-2)" }}>
            <div style={{ fontSize:9, fontWeight:800, letterSpacing:1.1, textTransform:"uppercase", color:"var(--tx-mut)", marginBottom:8 }}>Savings rate</div>
            <div style={{ fontSize:24, fontWeight:900, letterSpacing:"-.5px", color: savRate >= 20 ? "var(--balance)" : savRate >= 10 ? "var(--invest)" : "var(--expense)" }}>{savRate}%</div>
            <div style={{ fontSize:10, fontWeight:600, color:"var(--tx-mut)", marginTop:5 }}>
              {savRate >= 20 ? "🎯 on track" : savRate >= 10 ? "📈 getting there" : "target ≥ 20%"}
            </div>
          </div>
        </div>

        {BarChartSVG && (
          <div style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", padding:"16px 12px", border:"1px solid var(--bg-2)" }}>
            <div style={{ fontSize:10, fontWeight:700, letterSpacing:1, textTransform:"uppercase", color:"var(--tx-mut)", marginBottom:8, padding:"0 4px" }}>6-month trend</div>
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

      {/* ZyncBot launcher — pinned to the baseline, after the analytics charts */}
      <div onClick={onOpenChat} className="zf-press zf-rise" style={{ margin:"16px", padding:"18px 20px", background:"linear-gradient(135deg, #f6c343 0%, #e8a800 60%, #c78a00 100%)", borderRadius:"var(--r-card)", color:"#2a1d00", cursor:"pointer", boxShadow:"0 8px 32px rgba(217,152,21,.35)", animationDelay:".30s" }}>
        <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:8 }}>
          <div style={{ fontSize:22, lineHeight:1 }}>🤖</div>
          <div style={{ fontSize:11, fontWeight:900, letterSpacing:1.5, textTransform:"uppercase", opacity:.7 }}>Ask ZyncBot</div>
        </div>
        <div style={{ fontSize:13, fontWeight:700, lineHeight:1.55, opacity:.85 }}>
          "How am I doing?" · "Net worth" · "Can I afford $500?" · "Max out RRSP"
        </div>
        <div style={{ marginTop:12, display:"flex", flexWrap:"wrap", gap:7 }}>
          {["How am I doing?", "Spending trend", "Net worth"].map(q => (
            <span key={q} style={{ background:"rgba(0,0,0,.12)", borderRadius:"var(--r-pill)", padding:"6px 13px", fontSize:11, fontWeight:800 }}>{q}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

function StatTile({ label, value, color, onClick, sub }) {
  return (
    <div onClick={onClick} className="zf-press" style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", padding:"14px 16px", cursor:"pointer", position:"relative", overflow:"hidden", border:"1px solid var(--bg-2)" }}>
      <div style={{ position:"absolute", top:0, left:0, right:0, height:3, background:`linear-gradient(90deg, ${color}, color-mix(in srgb, ${color} 40%, transparent))`, borderRadius:"var(--r-card) var(--r-card) 0 0" }} />
      <div style={{ fontSize:10, fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", color:"var(--tx-mut)", marginBottom:6, marginTop:4 }}>{label}</div>
      <div style={{ fontSize:19, fontWeight:900, color, letterSpacing:"-.3px" }}>{value}</div>
      {sub && <div style={{ fontSize:10, fontFamily:"monospace", color:"var(--tx-mut)", marginTop:3 }}>{sub}</div>}
    </div>
  );
}
