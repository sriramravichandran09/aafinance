// Gradient hero header. Used at the top of Overview, Budget, Save, and Hub tabs.
// The topbar above the content already consumes the safe-area-inset-top, so the Hero
// does NOT add it here. The topbar padding change (App.jsx S.topbar) is the source of truth.
// Vertical padding is compressed vs the original to maximise row space on small phones.

import GaugeSVG from "./GaugeSVG.jsx";

export default function Hero({
  accentVar = "--acc-overview",
  bigNumber,
  smallTopLabel,
  smallBottomLabel,
  gaugePct = null,
  innerIcon = null,
  children,
}) {
  const accent = `var(${accentVar})`;
  const bg = `linear-gradient(180deg, ${accent} 0%, color-mix(in srgb, ${accent} 55%, var(--bg)) 50%, var(--bg) 100%)`;

  return (
    <div style={{
      position: "relative",
      background: bg,
      padding: "20px 20px 16px",
      borderRadius: "0 0 24px 24px",
      color: "#fff",
      textAlign: "center",
    }}>
      {smallTopLabel && (
        <div style={{
          fontSize: 11, fontWeight: 700, letterSpacing: 1.6,
          textTransform: "uppercase", opacity: .8, marginBottom: 10,
        }}>
          {smallTopLabel}
        </div>
      )}

      {gaugePct != null ? (
        <GaugeSVG pct={gaugePct} size={160} color="#fff" track="rgba(255,255,255,.18)">
          {innerIcon && <div style={{ fontSize: 24, marginBottom: 4 }}>{innerIcon}</div>}
          {bigNumber && <div style={{ fontSize: 26, fontWeight: 900, letterSpacing: "-.5px" }}>{bigNumber}</div>}
          {smallBottomLabel && (
            <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: 1.2, textTransform: "uppercase", opacity: .85, marginTop: 3 }}>
              {smallBottomLabel}
            </div>
          )}
        </GaugeSVG>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "12px 0 4px" }}>
          {innerIcon && <div style={{ fontSize: 30, marginBottom: 2 }}>{innerIcon}</div>}
          {bigNumber && <div style={{ fontSize: 32, fontWeight: 900, letterSpacing: "-.5px" }}>{bigNumber}</div>}
          {smallBottomLabel && (
            <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: 1.2, textTransform: "uppercase", opacity: .85 }}>
              {smallBottomLabel}
            </div>
          )}
        </div>
      )}

      {children}
    </div>
  );
}
