// Gradient hero header. Used at the top of Overview, Budget, Save, and Hub tabs.
// The topbar above the content already consumes the safe-area-inset-top, so the Hero
// does NOT add it here. The topbar padding change (App.jsx S.topbar) is the source of truth.
// Vertical padding is compressed vs the original to maximise row space on small phones.

import { useEffect, useState } from "react";
import GaugeSVG from "./GaugeSVG.jsx";

// Parse a hex / rgb(a) color string → [r,g,b] (0..255), or null if unparseable.
function toRGB(colorStr) {
  if (!colorStr) return null;
  const s = colorStr.trim();
  const hex = s.match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    let h = hex[1];
    if (h.length === 3) h = h.split("").map(c => c + c).join("");
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const m = s.match(/(\d+\.?\d*)/g);
  if (m && m.length >= 3) return [Number(m[0]), Number(m[1]), Number(m[2])];
  return null;
}

// Relative luminance (0..1) from an [r,g,b] triple.
function luminanceRGB([r, g, b]) {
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
  // Full fade — accent at the top easing all the way to the page background at the bottom.
  // Legibility is handled by the luminance-based adaptive text colour + halo shadow below,
  // not by clamping the gradient.
  const bg = `linear-gradient(180deg, ${accent} 0%, color-mix(in srgb, ${accent} 55%, var(--bg)) 50%, var(--bg) 100%)`;

  // Text colour is chosen against the LOWER (more faded) part of the gradient — where the
  // big number and labels sit — not the saturated top. We sample the 38%-mixed colour and
  // pick white or a warm dark ink for best contrast there. Then we tune per accent so each
  // tab "looks good": bright accents (orange/yellow) → dark ink; the rest → white.
  const resolveTx = () => {
    try {
      const root = getComputedStyle(document.documentElement);
      const accentRGB = toRGB(root.getPropertyValue(accentVar).trim());
      const bgRGB = toRGB(root.getPropertyValue("--bg")) || [10, 12, 20];
      if (accentRGB) {
        // Approximate the gradient colour where text sits: 70% accent + 30% page bg
        // (roughly the mid-lower band). Decide text colour from THAT, not the pure accent.
        const mix = (a, b, t) => Math.round(a * t + b * (1 - t));
        const bandRGB = [
          mix(accentRGB[0], bgRGB[0], 0.7),
          mix(accentRGB[1], bgRGB[1], 0.7),
          mix(accentRGB[2], bgRGB[2], 0.7),
        ];
        const L = luminanceRGB(bandRGB);
        // Threshold 0.45: orange/yellow (bright) → dark ink; purple/teal/coral/red → white.
        return L > 0.45 ? "#241404" : "#ffffff";
      }
      return luminanceRGB(bgRGB) > 0.5 ? "#10243a" : "#fff";
    } catch { return "#fff"; }
  };
  const [txColor, setTxColor] = useState(resolveTx);
  const [isLight, setIsLight] = useState(false);
  useEffect(() => {
    const color = resolveTx();
    setTxColor(color);
    setIsLight(color !== "#ffffff");
  }, [accentVar]);
  // Shadow: white text gets a stronger dark halo so it stays crisp over the coloured band;
  // dark ink gets a soft light glow to lift it off the accent.
  const txShadow = isLight
    ? "0 1px 5px rgba(255,255,255,.45)"
    : "0 1px 4px rgba(0,0,0,.55), 0 0 18px rgba(0,0,0,.25)";

  return (
    <div style={{
      position: "relative",
      background: bg,
      // Full-bleed band: no rounded bottom corners so the head colour runs edge-to-edge with
      // no page background peeking through the corners (looked like odd white/dark notches,
      // especially in dark mode). Pulled up under the topbar with a small negative top margin.
      padding: "20px 20px 20px",
      marginTop: -1,
      color: txColor,
      textShadow: txShadow,
      textAlign: "center",
    }}>
      {smallTopLabel && (
        <div style={{
          fontSize: 12, fontWeight: 800, letterSpacing: 1.4,
          textTransform: "uppercase", marginBottom: 10,
          // Heading is always bold white with a dark shadow, regardless of the accent.
          color: "#ffffff", textShadow: "0 2px 4px rgba(0,0,0,.65)",
        }}>
          {smallTopLabel}
        </div>
      )}

      {gaugePct != null ? (
        <GaugeSVG pct={gaugePct} size={176} color={txColor} track={txColor === "#fff" ? "rgba(255,255,255,.18)" : "rgba(0,0,0,.15)"}>
          {innerIcon && <div style={{ fontSize: 24, marginBottom: 4 }}>{innerIcon}</div>}
          {bigNumber && <div style={{ fontSize: 26, fontWeight: 900, letterSpacing: "-.5px" }}>{bigNumber}</div>}
          {smallBottomLabel && (
            <div style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: .3, textTransform: "uppercase", marginTop: 3, lineHeight: 1.25, color: "#ffffff", textShadow: "0 1px 3px rgba(0,0,0,.6)" }}>
              {smallBottomLabel}
            </div>
          )}
        </GaugeSVG>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "12px 0 4px" }}>
          {innerIcon && <div style={{ fontSize: 30, marginBottom: 2 }}>{innerIcon}</div>}
          {bigNumber && <div style={{ fontSize: 32, fontWeight: 900, letterSpacing: "-.5px" }}>{bigNumber}</div>}
          {smallBottomLabel && (
            <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: 1.2, textTransform: "uppercase", color: "#ffffff", textShadow: "0 1px 3px rgba(0,0,0,.6)" }}>
              {smallBottomLabel}
            </div>
          )}
        </div>
      )}

      {children}
    </div>
  );
}
