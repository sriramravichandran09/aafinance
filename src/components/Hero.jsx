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

// Blend two [r,g,b] colours: `t` fraction of `a` over `b` (CSS color-mix semantics).
function mix(a, b, t) { return a.map((v, i) => Math.round(v * t + b[i] * (1 - t))); }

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
  // Original full fade — accent at the top easing all the way to the page background at the
  // bottom. Legibility is handled by the luminance-based text colour below, not by clamping
  // the gradient.
  const bg = `linear-gradient(180deg, ${accent} 0%, color-mix(in srgb, ${accent} 55%, var(--bg)) 50%, var(--bg) 100%)`;

  // Pick a legible text colour by measuring the *actual backdrop* the hero content sits on:
  // the gauge/number is vertically centred where the gradient is ~55% accent blended with the
  // page background. Computing luminance of that blend (not the raw accent) fixes both white
  // text on a light accent and dark text fading into a white page background in light mode.
  const resolveTx = () => {
    try {
      const root = getComputedStyle(document.documentElement);
      const accentRGB = toRGB(root.getPropertyValue(accentVar)) || [120, 120, 120];
      const bgRGB     = toRGB(root.getPropertyValue("--bg")) || [255, 255, 255];
      const backdrop  = mix(accentRGB, bgRGB, 0.55); // matches the gradient at the content's midpoint
      return luminanceRGB(backdrop) > 0.55 ? "#1a1a1a" : "#fff";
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
