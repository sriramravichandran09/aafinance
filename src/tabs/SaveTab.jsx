// Save tab — Aurora hero + the existing PortfolioTab for holdings + a YTD investment summary.

import Hero from "../components/Hero.jsx";

export default function SaveTab({ portSum, fC, yr, mo, data, cats, lims, getEffectiveLim, MONTHS, getMD, PortfolioTab, portfolioProps }) {
  // YTD invested per category, against contribution limit if present
  const invCats = (cats?.inv || []);
  const ytdRows = invCats.map(c => {
    let ytd = 0;
    for (let m = 0; m <= mo; m++) ytd += parseFloat(getMD(data, yr, m)?.inv?.[c.k] || 0);
    const lim = getEffectiveLim(c, yr, mo, lims);
    return { cat: c, ytd, lim };
  }).filter(r => r.ytd > 0 || r.lim != null).sort((a, b) => b.ytd - a.ytd);

  return (
    <div style={{ paddingBottom: 80 }}>
      <Hero
        accentVar="--acc-save"
        smallTopLabel="Portfolio value"
        bigNumber={fC(portSum.mv)}
        smallBottomLabel={portSum.profit >= 0
          ? `▲ ${fC(portSum.profit)} (${portSum.pct.toFixed(1)}%)`
          : `▼ ${fC(Math.abs(portSum.profit))} (${Math.abs(portSum.pct).toFixed(1)}%)`}
      />

      {ytdRows.length > 0 && (
        <div style={{ padding:"16px 16px 0" }}>
          <div style={{ fontSize:11, fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", color:"var(--tx-mut)", padding:"0 4px 8px" }}>
            YTD contributions
          </div>
          <div style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", padding:"6px 16px" }}>
            {ytdRows.map(({ cat, ytd, lim }) => {
              const pct = lim ? Math.min(100, (ytd / lim) * 100) : null;
              return (
                <div key={cat.k} style={{ padding:"10px 0", borderBottom:"1px solid var(--bg-3)" }}>
                  <div style={{ display:"flex", justifyContent:"space-between", marginBottom:6 }}>
                    <span style={{ fontSize:13, fontWeight:600, color:"var(--tx)" }}>{cat.n}</span>
                    <span style={{ fontSize:13, fontWeight:700, color:"var(--invest)" }}>{fC(ytd)}{lim ? ` / ${fC(lim)}` : ""}</span>
                  </div>
                  {pct != null && (
                    <div style={{ height:6, background:"var(--bg-3)", borderRadius:3, overflow:"hidden" }}>
                      <div style={{ width:`${pct}%`, height:"100%", background: pct >= 100 ? "var(--expense)" : "var(--invest)" }} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div style={{ padding:"16px 0 0" }}>
        <PortfolioTab {...portfolioProps} />
      </div>
    </div>
  );
}
