// Gradient hero header. Used at the top of Overview, Budget, Save, and Hub tabs.
// The topbar above the content already consumes the safe-area-inset-top, so the Hero
// does NOT add it here. The topbar padding change (App.jsx S.topbar) is the source of truth.
// Vertical padding is compressed vs the original to maximise row space on small phones.

import { useEffect, useState } from "react";
import GaugeSVG from "./GaugeSVG.jsx";

// Relative luminance (0..1) of a hex/rgb color string. Used to pick black vs white text.
function luminance(colorStr) {
  if (!colorStr) return 0;
  let r, g, b;
  const hex = colorStr.trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    let h = hex[1];
    if (h.length === 3) h = h.split("").map(c => c + c).join("");
    r = parseInt(h.slice(0, 2), 16); g = parseInt(h.slice(2, 4), 16); b = parseInt(h.slice(4, 6), 16);
  } else {
    const m = colorStr.match(/(\d+\.?\d*)/g);
    if (!m || m.length < 3) return 0;
    [r, g, b] = m.map(Number);
  }
  const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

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
  // Keep the accent saturated through most of the hero so text always has a coloured backdrop;
  // only soften toward the bottom edge (never all the way to the page background, which would
  // make white text invisible in light mode).
  const bg = `linear-gradient(180deg, ${accent} 0%, color-mix(in srgb, ${accent} 82%, var(--bg)) 65%, color-mix(in srgb, ${accent} 60%, var(--bg)) 100%)`;

  // Resolve the accent variable and pick a legible text color (light accents → dark text,
  // dark accents → white). Computed synchronously on first render to avoid a white-text flash,
  // and re-resolved if the accent var changes (e.g. user picks a new accent / theme flip).
  const resolveTx = () => {
    try {
      const resolved = getComputedStyle(document.documentElement).getPropertyValue(accentVar).trim();
      return luminance(resolved) > 0.6 ? "#1a1a1a" : "#fff";
    } catch { return "#fff"; }
  };
  const [txColor, setTxColor] = useState(resolveTx);
  useEffect(() => { setTxColor(resolveTx()); }, [accentVar]);

  return (
    <div style={{
      position: "relative",
      background: bg,
      padding: "20px 20px 16px",
      borderRadius: "0 0 24px 24px",
      color: txColor,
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
        <GaugeSVG pct={gaugePct} size={160} color={txColor} track={txColor === "#fff" ? "rgba(255,255,255,.18)" : "rgba(0,0,0,.15)"}>
          {innerIcon && <div style={{ fontSize: 24, marginBottom: 4 }}>{innerIcon}</div>}
          {bigNumber && <div style={{ fontSize: 26, fontWeight: 900, letterSpacing: "-.5px" }}>{bigNumber}</div>}
          {smallBottomLabel && (
            <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: .4, textTransform: "uppercase", opacity: .85, marginTop: 3, whiteSpace: "nowrap" }}>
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
