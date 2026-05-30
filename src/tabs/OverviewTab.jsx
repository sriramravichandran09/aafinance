// Overview dashboard — gradient hero, net worth, portfolio glance, this-month stats, ZyncBot launcher.

import Hero from "../components/Hero.jsx";

export default function OverviewTab({
  user, cfg, yr, mo, data, port, portSum, fC,
  MONTHS_FULL, onOpenChat, onGoTab,
}) {
  const md = data?.[yr]?.[mo] || { earn:{}, exp:{}, inv:{} };
  const sum = (obj) => Object.values(obj || {}).reduce((s, v) => s + (parseFloat(v) || 0), 0);
  const earn = sum(md.earn), exp = sum(md.exp), inv = sum(md.inv);
  const surplus = earn - exp - inv;

  const portMV = (port || []).reduce((s, p) => s + (p.mvCAD || 0), 0);
  // YTD invested
  let ytdInv = 0;
  for (let m = 0; m <= mo; m++) {
    const r = data?.[yr]?.[m]?.inv;
    if (r) ytdInv += Object.values(r).reduce((s, v) => s + (parseFloat(v) || 0), 0);
  }
  const netWorth = portMV + ytdInv;
  // Decorative gauge: share of income kept this month (capped 0..100). Gives the ring meaning
  // while keeping the net-worth number centered inside it (Buddy-style).
  const savePct = earn > 0 ? Math.max(0, Math.min(100, (surplus / earn) * 100)) : 0;

  return (
    <div style={{ paddingBottom: 80 }}>
      <Hero
        accentVar="--acc-overview"
        smallTopLabel={`${(cfg?.displayName || user.split("@")[0])}'s net worth`}
        gaugePct={savePct}
        innerIcon="💎"
        bigNumber={fC(netWorth)}
        smallBottomLabel={`As of ${MONTHS_FULL[mo]} ${yr}`}
      />

      {/* Quick stats grid */}
      <div style={{ padding:"16px 16px 0", display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
        <StatTile label="This month income"  value={fC(earn)} color="var(--income)"  onClick={() => onGoTab("budget")} />
        <StatTile label="This month spent"   value={fC(exp)}  color="var(--expense)" onClick={() => onGoTab("budget")} />
        <StatTile label="Invested this month" value={fC(inv)} color="var(--invest)"  onClick={() => onGoTab("save")} />
        <StatTile label={surplus >= 0 ? "Surplus" : "Deficit"} value={fC(Math.abs(surplus))} color={surplus >= 0 ? "var(--balance)" : "var(--expense)"} onClick={() => onGoTab("budget")} />
      </div>

      {/* Portfolio glance */}
      {port && port.length > 0 && (
        <div onClick={() => onGoTab("save")} style={{ margin:"16px", padding:"16px 18px", background:"var(--bg-1)", borderRadius:"var(--r-card)", cursor:"pointer" }}>
          <div style={{ fontSize:11, fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", color:"var(--tx-mut)", marginBottom:8 }}>Portfolio</div>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline" }}>
            <div>
              <div style={{ fontSize:24, fontWeight:900, color:"var(--tx)" }}>{fC(portSum.mv)}</div>
              <div style={{ fontSize:12, color: portSum.profit >= 0 ? "var(--income)" : "var(--expense)", fontWeight:600, marginTop:2 }}>
                {portSum.profit >= 0 ? "▲" : "▼"} {fC(Math.abs(portSum.profit))} ({Math.abs(portSum.pct).toFixed(1)}%)
              </div>
            </div>
            <div style={{ fontSize:11, color:"var(--tx-mut)", fontWeight:600 }}>{port.length} holding{port.length === 1 ? "" : "s"} ›</div>
          </div>
        </div>
      )}

      {/* ZyncBot launcher */}
      <div onClick={onOpenChat} style={{ margin:"0 16px 16px", padding:"16px 18px", background:"linear-gradient(135deg, var(--acc-overview), color-mix(in srgb, var(--acc-overview) 50%, var(--bg)))", borderRadius:"var(--r-card)", color:"#fff", cursor:"pointer" }}>
        <div style={{ fontSize:11, fontWeight:700, letterSpacing:1.4, textTransform:"uppercase", opacity:.85, marginBottom:6 }}>Ask ZyncBot</div>
        <div style={{ fontSize:14, fontWeight:600, lineHeight:1.5 }}>
          "How am I doing?" · "Net worth" · "Can I afford 500?" · "Max out RRSP"
        </div>
        <div style={{ marginTop:10, display:"flex", flexWrap:"wrap", gap:6 }}>
          {["How am I doing?", "Spending trend", "Net worth"].map(q => (
            <span key={q} style={{ background:"rgba(255,255,255,.18)", borderRadius:"var(--r-pill)", padding:"5px 11px", fontSize:11, fontWeight:600 }}>{q}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

function StatTile({ label, value, color, onClick }) {
  return (
    <div onClick={onClick} style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", padding:"14px 16px", cursor:"pointer" }}>
      <div style={{ fontSize:10, fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", color:"var(--tx-mut)", marginBottom:6 }}>{label}</div>
      <div style={{ fontSize:18, fontWeight:800, color }}>{value}</div>
    </div>
  );
}
