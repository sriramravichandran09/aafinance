// Save tab — Aurora hero + editable YTD investment rows + the existing portfolio component.
// Tapping an investment row reveals inline editors for this month's actual and the annual limit.

import { useState } from "react";
import Hero from "../components/Hero.jsx";
import { orbColor, catEmoji } from "../components/orb.js";
import DebtTracker from "../vault/DebtTracker.jsx";

export default function SaveTab({
  portSum, fC, fS, yr, mo, data, cats, lims,
  getEffectiveLim, MONTHS, getMD,
  onSetData, onSetLim, CalcInput,
  PortfolioTab, portfolioProps,
  liabilities, onSetLiabilities,
}) {
  const [openKey, setOpenKey] = useState(null);
  const invCats = (cats?.inv || []);
  const md = getMD(data, yr, mo);

  const rows = invCats.map(c => {
    let ytd = 0;
    for (let m = 0; m <= mo; m++) ytd += parseFloat(getMD(data, yr, m)?.inv?.[c.k] || 0);
    return { cat: c, ytd, lim: getEffectiveLim(c, yr, mo, lims), thisMo: parseFloat(md?.inv?.[c.k] || 0) };
  });

  return (
    <div style={{ paddingBottom: 90 }}>
      <Hero
        accentVar="--acc-save"
        smallTopLabel="Portfolio value"
        bigNumber={fC(portSum.mv)}
        smallBottomLabel={portSum.profit >= 0
          ? `▲ ${fC(portSum.profit)} (${portSum.pct.toFixed(1)}%)`
          : `▼ ${fC(Math.abs(portSum.profit))} (${Math.abs(portSum.pct).toFixed(1)}%)`}
      />

      {rows.length > 0 && (
        <div style={{ padding:"16px 16px 0" }}>
          <div style={{ fontSize:12, fontWeight:800, letterSpacing:1, textTransform:"uppercase", color:"var(--tx-mut)", padding:"0 4px 8px" }}>
            Contributions · {MONTHS[mo]} {yr}
          </div>
          <div style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", overflow:"hidden" }}>
            {rows.map(({ cat, ytd, lim, thisMo }) => {
              const pct = lim ? Math.min(100, (ytd / lim) * 100) : null;
              const over = lim != null && ytd > lim;
              const open = openKey === cat.k;
              const color = orbColor(cat);
              return (
                <div key={cat.k} style={{ borderBottom:"1px solid var(--bg-3)" }}>
                  <div onClick={() => setOpenKey(open ? null : cat.k)} style={{ padding:"12px 16px", cursor:"pointer" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom: pct != null ? 7 : 0 }}>
                      <div style={{ width:34, height:34, borderRadius:"50%", background:color, boxShadow:`0 0 12px ${color}55`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:17, flexShrink:0 }}>
                        {catEmoji(cat)}
                      </div>
                      <span style={{ flex:1, fontSize:14, fontWeight:600, color:"var(--tx)" }}>{cat.n}</span>
                      <span style={{ fontSize:14, fontWeight:800, color:"var(--invest)" }}>
                        {fC(ytd)}{lim ? <span style={{ color:"var(--tx-mut)", fontWeight:600 }}> / {fS(lim)}</span> : null}
                      </span>
                    </div>
                    {pct != null && (
                      <div style={{ height:6, background:"var(--bg-3)", borderRadius:3, overflow:"hidden" }}>
                        <div style={{ width:`${pct}%`, height:"100%", background: over ? "var(--expense)" : "var(--invest)" }} />
                      </div>
                    )}
                    <div style={{ fontSize:10, color:"var(--tx-mut)", marginTop:5, fontWeight:600, paddingLeft:46 }}>
                      {MONTHS[mo]}: {fC(thisMo)} · tap to edit
                    </div>
                  </div>
                  {open && (
                    <div style={{ padding:"0 16px 14px", display:"flex", flexDirection:"column", gap:10 }}>
                      <div>
                        <div style={{ fontSize:10, fontWeight:700, letterSpacing:.6, textTransform:"uppercase", color:"var(--tx-mut)", marginBottom:5 }}>{MONTHS[mo]} {yr} contribution</div>
                        <CalcInput value={String(md?.inv?.[cat.k] || "")} accent="var(--invest)" onChange={v => onSetData("inv", cat.k, v)} />
                      </div>
                      <div>
                        <div style={{ fontSize:10, fontWeight:700, letterSpacing:.6, textTransform:"uppercase", color:"var(--tx-mut)", marginBottom:5 }}>Annual limit</div>
                        <CalcInput value={String(getEffectiveLim(cat, yr, mo, lims) ?? "")} accent="var(--tx-mut)" onChange={v => onSetLim(cat.k, yr, parseFloat(v) || null)} />
                      </div>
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

      <DebtTracker liabilities={liabilities || []} onSetLiabilities={onSetLiabilities} fC={fC} />
    </div>
  );
}
