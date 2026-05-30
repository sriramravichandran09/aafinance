// Gradient hero header. Used at the top of Overview and the Budget tab.
// Accent color comes from --acc-overview / --acc-budget / etc.

import GaugeSVG from "./GaugeSVG.jsx";

export default function Hero({
  accentVar = "--acc-overview",
  bigNumber,
  smallTopLabel,
  smallBottomLabel,
  gaugePct = null,
  innerIcon = null,
  height = 280,
  children,
}) {
  const accent = `var(${accentVar})`;
  // bg gradient: saturated accent at the top, fading into app bg by the bottom
  const bg = `linear-gradient(180deg, ${accent} 0%, color-mix(in srgb, ${accent} 55%, var(--bg)) 50%, var(--bg) 100%)`;

  return (
    <div style={{
      position:"relative",
      background: bg,
      padding:"40px 20px 28px",
      paddingTop:"calc(40px + env(safe-area-inset-top, 0px))",
      borderRadius:"0 0 28px 28px",
      color:"#fff",
      textAlign:"center",
    }}>
      {smallTopLabel && (
        <div style={{ fontSize:11, fontWeight:700, letterSpacing:1.6, textTransform:"uppercase", opacity:.8, marginBottom:18 }}>
          {smallTopLabel}
        </div>
      )}
      {gaugePct != null ? (
        <GaugeSVG pct={gaugePct} size={200} color="#fff" track="rgba(255,255,255,.18)">
          {innerIcon && <div style={{ fontSize:30, marginBottom:8 }}>{innerIcon}</div>}
          {bigNumber && <div style={{ fontSize:32, fontWeight:900, letterSpacing:"-.5px" }}>{bigNumber}</div>}
          {smallBottomLabel && <div style={{ fontSize:10, fontWeight:700, letterSpacing:1.4, textTransform:"uppercase", opacity:.85, marginTop:4 }}>{smallBottomLabel}</div>}
        </GaugeSVG>
      ) : (
        <div style={{ display:"flex", flexDirection:"column", alignItems:"center", gap:6, padding:"20px 0" }}>
          {innerIcon && <div style={{ fontSize:36, marginBottom:4 }}>{innerIcon}</div>}
          {bigNumber && <div style={{ fontSize:38, fontWeight:900, letterSpacing:"-.5px" }}>{bigNumber}</div>}
          {smallBottomLabel && <div style={{ fontSize:10, fontWeight:700, letterSpacing:1.4, textTransform:"uppercase", opacity:.85 }}>{smallBottomLabel}</div>}
        </div>
      )}
      {children}
    </div>
  );
}
