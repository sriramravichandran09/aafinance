// Save (Vault) tab — Aurora hero + editable YTD investment rows + the existing portfolio component.
// Tapping an investment row opens a Flow-style bottom-sheet (editable name, tactile numpad for
// this month's contribution, and an annual-limit field), matching the Flow tab's interaction.

import { useState } from "react";
import Hero from "../components/Hero.jsx";
import { orbColor } from "../components/orb.js";
import CatIcon from "../components/CatIcon.jsx";
import { evalExpr, keyStyle } from "../components/CalcKeypad.jsx";
import { tapLight, success } from "../utils/haptics.js";

const INLINE_KEYS = [
  ["7","8","9","÷"],
  ["4","5","6","×"],
  ["1","2","3","−"],
  [".","0","⌫","+"],
];

export default function SaveTab({
  portSum, fC, fS, fI, showInr, cadInr,
  yr, mo, data, cats, lims,
  getEffectiveLim, MONTHS, MONTHS_FULL = [], getMD,
  onSetData, onSetLim, onRenameCat, onAddCat,
  PortfolioTab, portfolioProps,
}) {
  const [editSheet, setEditSheet] = useState(null); // { cat } | null
  // Per-section collapse (Contributions / Holdings), persisted like the Flow tab's sections.
  const [collapsed, setCollapsed] = useState(() => {
    try { return JSON.parse(localStorage.getItem("aaFamVaultCollapsed")) || {}; } catch { return {}; }
  });
  const toggleCollapse = (sec) => setCollapsed(prev => {
    const next = { ...prev, [sec]: !prev[sec] };
    try { localStorage.setItem("aaFamVaultCollapsed", JSON.stringify(next)); } catch {}
    return next;
  });
  const invCats = (cats?.inv || []);
  const md = getMD(data, yr, mo);

  const rows = invCats.map(c => {
    let ytd = 0;
    for (let m = 0; m <= mo; m++) ytd += parseFloat(getMD(data, yr, m)?.inv?.[c.k] || 0);
    return { cat: c, ytd, lim: getEffectiveLim(c, yr, mo, lims), thisMo: parseFloat(md?.inv?.[c.k] || 0) };
  });

  // YTD total across all investment categories
  let ytdTotal = 0;
  for (let m = 0; m <= mo; m++) {
    invCats.forEach(c => { ytdTotal += parseFloat(getMD(data, yr, m)?.inv?.[c.k] || 0); });
  }
  // Combined wealth: portfolio market value + YTD contributions (non-portfolio cash investments)
  const combinedWealth = portSum.mv + (portSum.mv === 0 ? ytdTotal : 0);
  const heroNumber = portSum.mv > 0 ? fC(portSum.mv) : fC(ytdTotal);
  const heroLabel  = portSum.mv > 0
    ? (portSum.profit >= 0
        ? `▲ ${fC(portSum.profit)} (${portSum.pct.toFixed(1)}%)`
        : `▼ ${fC(Math.abs(portSum.profit))} (${Math.abs(portSum.pct).toFixed(1)}%)`)
    : `YTD · ${MONTHS_FULL[mo]} ${yr}`;

  return (
    <div style={{ paddingBottom: 90 }}>
      <Hero
        accentVar="--acc-save"
        smallTopLabel={portSum.mv > 0 ? "Portfolio market value" : "Total invested YTD"}
        bigNumber={heroNumber}
        smallBottomLabel={heroLabel}
      />

      {/* YTD stats row */}
      <div className="zf-rise" style={{ padding:"0 16px 0", display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginTop:"-6px", marginBottom:"4px" }}>
        <div style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", padding:"12px 14px" }}>
          <div style={{ fontSize:10, fontWeight:700, letterSpacing:1.1, textTransform:"uppercase", color:"var(--tx-mut)", marginBottom:4 }}>YTD Contributed</div>
          <div style={{ fontSize:18, fontWeight:800, color:"color-mix(in srgb, var(--invest) 78%, #fff)" }}>{fC(ytdTotal)}</div>
          {showInr && cadInr && fI && ytdTotal > 0 && <div style={{ fontSize:9, fontFamily:"monospace", color:"var(--tx-mut)", marginTop:2 }}>{fI(ytdTotal, cadInr)}</div>}
        </div>
        <div style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", padding:"12px 14px" }}>
          <div style={{ fontSize:10, fontWeight:700, letterSpacing:1.1, textTransform:"uppercase", color:"var(--tx-mut)", marginBottom:4 }}>
            {MONTHS[mo]} Contribution
          </div>
          <div style={{ fontSize:18, fontWeight:800, color:"color-mix(in srgb, var(--invest) 78%, #fff)" }}>
            {fC(rows.reduce((s, r) => s + r.thisMo, 0))}
          </div>
          {showInr && cadInr && fI && rows.reduce((s, r) => s + r.thisMo, 0) > 0 && (
            <div style={{ fontSize:9, fontFamily:"monospace", color:"var(--tx-mut)", marginTop:2 }}>{fI(rows.reduce((s, r) => s + r.thisMo, 0), cadInr)}</div>
          )}
        </div>
      </div>

      <div className="zf-rise" style={{ padding:"16px 16px 0", animationDelay:".08s" }}>
        <div
          onClick={() => tapLight() || toggleCollapse("contrib")}
          style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"0 4px 8px", cursor:"pointer" }}
        >
          <span style={{ display:"flex", alignItems:"center", gap:6, fontSize:12, fontWeight:800, letterSpacing:1, textTransform:"uppercase", color:"var(--tx-mut)" }}>
            <span style={{ display:"inline-block", transform: collapsed.contrib ? "rotate(-90deg)" : "rotate(0deg)", transition:"transform .18s", fontSize:10, opacity:.85 }}>▼</span>
            Contributions · {MONTHS[mo]} {yr}
            {collapsed.contrib && <span style={{ fontSize:10, fontWeight:600, textTransform:"none", letterSpacing:.3 }}>· {rows.length} item{rows.length !== 1 ? "s" : ""}</span>}
          </span>
          <span style={{ fontSize:13, fontWeight:800, color:"color-mix(in srgb, var(--invest) 78%, #fff)" }}>{fC(ytdTotal)}</span>
        </div>
        {!collapsed.contrib && (
        <div style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", overflow:"hidden" }}>
          {rows.map(({ cat, ytd, lim, thisMo }) => {
            const pct = lim ? Math.min(100, (ytd / lim) * 100) : null;
            const over = lim != null && ytd > lim;
            const color = orbColor(cat);
            return (
              <div
                key={cat.k}
                className="zf-press"
                onClick={() => { tapLight(); setEditSheet({ cat }); }}
                style={{ borderBottom:"1px solid var(--bg-3)", padding:"12px 16px", cursor:"pointer" }}
              >
                <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom: pct != null ? 7 : 0 }}>
                  <div style={{ width:34, height:34, borderRadius:"50%", background:color, boxShadow:`0 0 12px ${color}55`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:17, flexShrink:0 }}>
                    <CatIcon cat={cat} size={19} title={cat.n} />
                  </div>
                  <span style={{ flex:1, fontSize:14, fontWeight:600, color:"var(--tx)" }}>{cat.n}</span>
                  <div style={{ textAlign:"right" }}>
                    <span style={{ fontSize:14, fontWeight:800, color:"color-mix(in srgb, var(--invest) 78%, #fff)" }}>
                      {fC(ytd)}{lim ? <span style={{ color:"var(--tx-mut)", fontWeight:600 }}> / {fS(lim)}</span> : null}
                    </span>
                    {showInr && cadInr && fI && ytd > 0 && (
                      <div style={{ fontSize:9, fontFamily:"monospace", color:"var(--tx-mut)", marginTop:1 }}>{fI(ytd, cadInr)}</div>
                    )}
                  </div>
                </div>
                {pct != null && (
                  <div style={{ height:6, background:"var(--bg-3)", borderRadius:3, overflow:"hidden" }}>
                    <div style={{ width:`${pct}%`, height:"100%", background: over ? "var(--expense)" : "var(--invest)" }} />
                  </div>
                )}
                <div style={{ fontSize:10, color:"color-mix(in srgb, var(--tx) 70%, transparent)", marginTop:5, fontWeight:600, paddingLeft:46 }}>
                  {MONTHS[mo]}: {fC(thisMo)}
                </div>
              </div>
            );
          })}
          <div onClick={() => onAddCat && onAddCat("inv")} style={{ padding:"12px 16px", display:"flex", alignItems:"center", gap:10, cursor:"pointer", color:"var(--tx-mut)", fontSize:13, fontWeight:600 }}>
            <span style={{ fontSize:18, lineHeight:1 }}>＋</span> Add investment
          </div>
        </div>
        )}
      </div>

      <div style={{ padding:"16px 16px 0" }}>
        <div
          onClick={() => tapLight() || toggleCollapse("holdings")}
          style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"0 4px 8px", cursor:"pointer" }}
        >
          <span style={{ display:"flex", alignItems:"center", gap:6, fontSize:12, fontWeight:800, letterSpacing:1, textTransform:"uppercase", color:"var(--tx-mut)" }}>
            <span style={{ display:"inline-block", transform: collapsed.holdings ? "rotate(-90deg)" : "rotate(0deg)", transition:"transform .18s", fontSize:10, opacity:.85 }}>▼</span>
            Holdings
          </span>
          {portSum?.mv > 0 && <span style={{ fontSize:13, fontWeight:800, color:"var(--tx)" }}>{fC(portSum.mv)}</span>}
        </div>
      </div>
      {!collapsed.holdings && (
        <div style={{ padding:"0 0 0" }}>
          <PortfolioTab {...portfolioProps} />
        </div>
      )}

      {editSheet && (
        <InvestmentEditSheet
          cat={editSheet.cat}
          mo={mo} yr={yr} MONTHS={MONTHS}
          fC={fC} fI={fI} showInr={showInr} cadInr={cadInr}
          amount={String(md?.inv?.[editSheet.cat.k] || "")}
          limit={getEffectiveLim(editSheet.cat, yr, mo, lims)}
          onClose={() => setEditSheet(null)}
          onSave={({ name, amount, limit }) => {
            const k = editSheet.cat.k;
            if (name && name.trim() && name.trim() !== editSheet.cat.n) onRenameCat && onRenameCat("inv", k, name.trim());
            const parsed = evalExpr(amount);
            onSetData("inv", k, Number.isFinite(parsed) ? parsed : 0);
            onSetLim(k, yr, limit);
            setEditSheet(null);
          }}
        />
      )}
    </div>
  );
}

// Flow-style bottom-sheet for editing an investment category: editable name title, a tactile
// numpad for this month's contribution, and an annual-limit field.
function InvestmentEditSheet({ cat, mo, yr, MONTHS, fC, fI, showInr, cadInr, amount, limit, onClose, onSave }) {
  const accent = "var(--acc-save)";
  const [name, setName]   = useState(cat.n || "");
  const [expr, setExpr]   = useState(amount || "");
  const [lim,  setLim]    = useState(limit != null ? String(limit) : "");
  const [activeKey, setActiveKey] = useState(null);
  const [field, setField] = useState("amount"); // which input the numpad drives: "amount" | "limit"

  const live = evalExpr(expr);
  const showLive = Number.isFinite(live) && /[+\-×÷]/.test(expr.slice(1));
  const enteredAmt = Number.isFinite(live) ? live : (parseFloat(expr) || 0);

  const [touchStartY, setTouchStartY] = useState(null);
  function handleTouchStart(e) { setTouchStartY(e.touches[0].clientY); }
  function handleTouchMove(e) { if (touchStartY !== null && e.touches[0].clientY - touchStartY > 70) onClose(); }
  function handleTouchEnd() { setTouchStartY(null); }

  function pressKey(k) {
    const set = field === "amount" ? setExpr : setLim;
    const cur = field === "amount" ? expr : lim;
    if (k === "⌫") { set(cur.slice(0, -1)); return; }
    if ("÷×−+".includes(k)) {
      if (field === "limit") return; // limit is a plain number, no math
      if (/[+\-×÷]$/.test(cur)) { set(cur.slice(0, -1) + k); return; }
    }
    set(cur + k);
  }

  function handleSave() {
    success();
    const limNum = lim.trim() === "" ? null : (parseFloat(evalExpr(lim)) || parseFloat(lim) || null);
    onSave({ name, amount: expr, limit: limNum });
  }

  return (
    <>
      <div onClick={onClose} className="zf-backdrop" style={{ position:"fixed", inset:0, zIndex:500, background:"rgba(0,0,0,.55)" }} />
      <div
        onTouchStart={handleTouchStart} onTouchMove={handleTouchMove} onTouchEnd={handleTouchEnd}
        className="zf-sheet"
        style={{
          position:"fixed", left:0, right:0, bottom:0, zIndex:501,
          background:"rgba(13,15,28,.97)", backdropFilter:"blur(24px)", WebkitBackdropFilter:"blur(24px)",
          borderRadius:"24px 24px 0 0", border:"1px solid rgba(255,255,255,.08)", borderBottom:"none",
          paddingBottom:"calc(16px + env(safe-area-inset-bottom, 0px))",
          boxShadow:"0 -8px 40px rgba(0,0,0,.55)", maxHeight:"92vh", overflowY:"auto",
        }}
      >
        <div style={{ display:"flex", justifyContent:"center", padding:"12px 0 4px" }}>
          <div style={{ width:36, height:4, borderRadius:2, background:"rgba(255,255,255,.2)" }} />
        </div>

        {/* Header: section·month + editable name title */}
        <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", padding:"6px 18px 12px", gap:12 }}>
          <div style={{ flex:1, minWidth:0 }}>
            <div style={{ fontSize:11, fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", color: accent, marginBottom:4 }}>
              Investment · {MONTHS[mo]}
            </div>
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") e.target.blur(); }}
              placeholder="Investment name"
              aria-label="Investment name"
              style={{ width:"100%", padding:"4px 0", background:"transparent", border:"none", borderBottom:"1px solid rgba(255,255,255,.18)", color:"#fff", fontFamily:"inherit", fontSize:18, fontWeight:800, outline:"none", boxSizing:"border-box" }}
            />
          </div>
          <button onClick={onClose} style={{ background:"rgba(255,255,255,.08)", border:"none", borderRadius:20, width:34, height:34, cursor:"pointer", color:"rgba(255,255,255,.6)", fontSize:16, display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>✕</button>
        </div>

        <div style={{ padding:"0 16px" }}>
          {/* Field selector: contribution vs annual limit */}
          <div style={{ display:"flex", gap:8, marginBottom:10 }}>
            {[["amount", `${MONTHS[mo]} contribution`], ["limit", "Annual limit"]].map(([f, lbl]) => {
              const on = field === f;
              return (
                <button key={f} onClick={() => setField(f)} style={{
                  flex:1, padding:"9px 0", borderRadius:12,
                  border:`1px solid ${on ? accent : "rgba(255,255,255,.12)"}`,
                  background: on ? `color-mix(in srgb, ${accent} 18%, transparent)` : "rgba(255,255,255,.04)",
                  color:"#fff", fontSize:12, fontWeight:700, cursor:"pointer", fontFamily:"inherit",
                }}>{lbl}</button>
              );
            })}
          </div>

          {/* Display for the active field */}
          <div style={{ background:"rgba(255,255,255,.05)", border:`1px solid ${field === "amount" ? "var(--acc-save)55" : "rgba(255,255,255,.18)"}`, borderRadius:14, padding:"10px 14px", marginBottom:10, minHeight:52, display:"flex", flexDirection:"column", justifyContent:"center" }}>
            <div style={{ fontSize:10, fontWeight:700, letterSpacing:.6, textTransform:"uppercase", color:"rgba(255,255,255,.4)", marginBottom:2 }}>
              {field === "amount" ? `${MONTHS[mo]} ${yr} contribution` : "Annual limit (optional)"}
            </div>
            <div style={{ fontSize:24, fontWeight:800, color:"#fff", textAlign:"right", wordBreak:"break-all", fontFamily:"'Inter',system-ui,sans-serif" }}>
              {(field === "amount" ? expr : lim) || "0"}
            </div>
            {field === "amount" && showLive && (
              <div style={{ fontSize:12, color:"rgba(255,255,255,.5)", fontWeight:600, textAlign:"right", marginTop:2 }}>= {Math.round(live * 100) / 100}</div>
            )}
            {field === "amount" && showInr && cadInr && fI && enteredAmt > 0 && (
              <div style={{ fontSize:11, fontFamily:"monospace", color:"rgba(255,255,255,.45)", textAlign:"right", marginTop:2 }}>{fI(enteredAmt, cadInr)}</div>
            )}
          </div>

          {/* Numpad */}
          <div style={{ display:"grid", gridTemplateColumns:"repeat(4, 1fr)", gap:6, marginBottom:12 }}>
            {INLINE_KEYS.flat().map(k => (
              <button
                key={k}
                onPointerDown={() => { setActiveKey(k); tapLight(); }}
                onPointerUp={() => { setActiveKey(null); pressKey(k); }}
                onPointerLeave={() => setActiveKey(null)}
                onPointerCancel={() => setActiveKey(null)}
                style={keyStyle({ k, accent, isActive: activeKey === k })}
              >
                {k}
              </button>
            ))}
          </div>

          <button onClick={handleSave} style={{ width:"100%", padding:"14px 0", borderRadius:16, border:"none", background:`linear-gradient(135deg, ${accent}, color-mix(in srgb, ${accent} 70%, #000))`, color:"#fff", fontSize:15, fontWeight:800, cursor:"pointer", fontFamily:"inherit", boxShadow:`0 6px 20px ${accent}44` }}>
            Save
          </button>
        </div>
      </div>
    </>
  );
}
