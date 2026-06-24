// Hub tab — tile grid (Buddy-style). Each tile either opens a focused settings
// sheet or executes an in-place toggle (Face ID, Theme).
//
// Accent Colors tile: moved from the inline AccentPicker block into its own 2×4 grid
// tile that opens a translucent bottom-sheet on tap, matching the Personal Info /
// Currency / Theme tile aesthetic.
//
// Sub-sheet swipe-to-dismiss: all sub-sheet wrappers listen for a leftward or downward
// swipe gesture (onTouchStart / onTouchMove / onTouchEnd) and dismiss on threshold.

import { useState, useRef } from "react";
import Hero from "../components/Hero.jsx";

export default function ToolsTab({
  user, cfg, theme, bioEmail,
  onOpenSettings, onCycleTheme, onToggleBio,
  accentVars, onSetAccent, appVersion,
}) {
  const themeLabel = theme === "system" ? "Auto" : theme === "dark" ? "Dark" : "Light";
  const bioOn = bioEmail === user;

  const [accentSheetOpen, setAccentSheetOpen] = useState(false);

  const TILES = [
    { key:"categories", title:"Categories",     desc:"Add, rename or remove",                icon:"📋", color:"var(--orb-1)", action:"open" },
    { key:"family",     title:"Family Sharing",  desc:"Spouse + workspace",                  icon:"👨‍👩‍👧", color:"var(--orb-7)", action:"open" },
    { key:"security",   title:"Face ID",         desc: bioOn ? "On — tap to turn off" : "Off — tap to turn on", icon:"🛡️", color:"var(--orb-3)", action:"toggleBio", on:bioOn },
    { key:"theme",      title:"Theme",           desc:`Currently: ${themeLabel}`,             icon:"🎨", color:"var(--orb-2)", action:"cycleTheme" },
    { key:"currency",   title:"Currency",        desc:"Base + convert + live FX",             icon:"💱", color:"var(--orb-5)", action:"open" },
    { key:"backup",     title:"Backup",          desc:"Export / restore JSON",                icon:"💾", color:"var(--orb-6)", action:"open" },
    { key:"personal",   title:"Personal Info",   desc:"Name, spouse, DOB",                   icon:"👤", color:"var(--orb-8)", action:"open" },
    { key:"accents",    title:"Accent Colors",   desc:"Per-section theme highlights",         icon:"🎨", color:"var(--orb-4)", action:"openAccents" },
  ];

  function handleTile(t) {
    if (t.action === "cycleTheme")  return onCycleTheme();
    if (t.action === "toggleBio")   return onToggleBio();
    if (t.action === "openAccents") return setAccentSheetOpen(true);
    onOpenSettings(t.key === "settings" ? null : t.key);
  }

  return (
    <div style={{ paddingBottom: 90 }}>
      <Hero
        accentVar="--acc-tools"
        smallTopLabel="Hub"
        bigNumber=""
        innerIcon="💼"
        smallBottomLabel={cfg?.displayName || user}
      />

      <div style={{ padding:"16px" }}>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
          {TILES.map((t, i) => (
            <TileCard key={t.key} tile={t} onTap={() => handleTile(t)} delay={i * 0.05} />
          ))}
        </div>
      </div>

      {/* App version footer */}
      {appVersion && (
        <div style={{ textAlign:"center", padding:"24px 16px 12px", fontSize:11, color:"var(--tx-dim)", fontWeight:600, letterSpacing:.3 }}>
          ZyncFin · v{appVersion}
        </div>
      )}

      {/* Accent color bottom-sheet */}
      {accentSheetOpen && (
        <AccentBottomSheet
          accentVars={accentVars}
          onSetAccent={onSetAccent}
          onClose={() => setAccentSheetOpen(false)}
        />
      )}
    </div>
  );
}

// ── Single tile card ──────────────────────────────────────────────────────────
function TileCard({ tile: t, onTap, delay = 0 }) {
  return (
    <div onClick={onTap} className="zf-press zf-rise" style={{
      background: "var(--bg-1)",
      border: "1px solid var(--bg-2)",
      borderRadius: "var(--r-tile)", padding: "16px", cursor: "pointer",
      position: "relative",
      animationDelay: `${delay}s`,
    }}>
      {/* State dot for in-place toggles */}
      {t.action === "toggleBio" && (
        <div style={{
          position:"absolute", top:14, right:14, width:10, height:10,
          borderRadius:"50%",
          background: t.on ? "var(--balance)" : "var(--tx-dim)",
          boxShadow: t.on ? "0 0 8px var(--balance)" : "none",
        }} />
      )}
      <div style={{
        width:46, height:46, borderRadius:13,
        display:"flex", alignItems:"center", justifyContent:"center",
        background: `color-mix(in srgb, ${t.color} 22%, var(--bg-2))`,
        fontSize:22, marginBottom:12,
        border: `1px solid color-mix(in srgb, ${t.color} 35%, transparent)`,
      }}>{t.icon}</div>
      <div style={{ fontSize:14, fontWeight:700, color:"var(--tx)", marginBottom:3 }}>{t.title}</div>
      <div style={{ fontSize:11, color:"var(--tx-mut)", lineHeight:1.5 }}>{t.desc}</div>
    </div>
  );
}

// ── Accent color bottom-sheet ─────────────────────────────────────────────────
// Translucent liquid-glass panel with swipe-to-dismiss.
const ACCENT_SLOTS   = [["overview","Overview"],["budget","Flow"],["save","Vault"],["tools","Hub"]];
// Fallback preview colours when a section has no override yet (match :root CSS tokens).
const ACCENT_DEFAULTS = { overview:"#9b7ff4", budget:"#14b8a6", save:"#ffb84d", tools:"#4d9fff" };
const ACCENT_SWATCHES = [
  "#9b7ff4","#14b8a6","#ffb84d","#ff5f72",
  "#2dd4bf","#4d9fff","#a3e635","#ec407a","#ffa726",
  "#f97316","#06b6d4","#8b5cf6","#10b981","#f43f5e",
];

function AccentBottomSheet({ accentVars, onSetAccent, onClose }) {
  const touchStartY = useRef(null);
  const sheetRef    = useRef(null);

  function onTouchStart(e) { touchStartY.current = e.touches[0].clientY; }
  function onTouchMove(e) {
    if (touchStartY.current === null) return;
    if (e.touches[0].clientY - touchStartY.current > 70) onClose();
  }
  function onTouchEnd() { touchStartY.current = null; }

  return (
    <div
      onClick={onClose}
      className="zf-backdrop"
      style={{
        position:"fixed", inset:0, zIndex:600,
        background:"rgba(0,0,0,.55)",
        display:"flex", alignItems:"flex-end",
      }}
    >
      <div
        ref={sheetRef}
        onClick={e => e.stopPropagation()}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        className="zf-sheet"
        style={{
          width:"100%",
          background:"rgba(13,15,28,.96)",
          backdropFilter:"blur(24px)",
          WebkitBackdropFilter:"blur(24px)",
          borderRadius:"24px 24px 0 0",
          border:"1px solid rgba(255,255,255,.08)",
          borderBottom:"none",
          padding:"0 20px calc(32px + env(safe-area-inset-bottom, 0px))",
          boxShadow:"0 -8px 48px rgba(0,0,0,.6)",
          maxHeight:"80vh",
          overflowY:"auto",
        }}
      >
        {/* Drag handle */}
        <div style={{ display:"flex", justifyContent:"center", padding:"14px 0 4px" }}>
          <div style={{ width:36, height:4, borderRadius:2, background:"rgba(255,255,255,.2)" }} />
        </div>

        {/* Title — fixed light text because the sheet panel is always dark regardless of theme */}
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"8px 0 16px" }}>
          <div>
            <div style={{ fontSize:18, fontWeight:800, color:"#fff" }}>Accent Colors</div>
            <div style={{ fontSize:12, color:"rgba(255,255,255,.55)", marginTop:2 }}>Personalise each section's highlight colour</div>
          </div>
          <button onClick={onClose} style={{
            background:"rgba(255,255,255,.08)", border:"none", borderRadius:20,
            width:34, height:34, cursor:"pointer", color:"rgba(255,255,255,.7)", fontSize:16,
            display:"flex", alignItems:"center", justifyContent:"center",
          }}>✕</button>
        </div>

        {/* Per-section swatch pickers — each topic gets a labelled header with a live
            preview dot so it's always clear which section's accent you're editing. */}
        {ACCENT_SLOTS.map(([key, label]) => {
          const current = accentVars?.[key] || ACCENT_DEFAULTS[key] || ACCENT_SWATCHES[0];
          return (
            <div key={key} style={{
              marginBottom:14, padding:"12px 14px",
              background:"rgba(255,255,255,.03)",
              border:"1px solid rgba(255,255,255,.06)",
              borderRadius:16,
            }}>
              {/* Topic header row with live preview dot */}
              <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:12 }}>
                <div style={{
                  width:22, height:22, borderRadius:11, flexShrink:0,
                  background:`linear-gradient(135deg, ${current}, color-mix(in srgb, ${current} 55%, #000))`,
                  boxShadow:`0 0 10px ${current}88`,
                }} />
                <div style={{ fontSize:14, fontWeight:800, color:"#fff" }}>{label}</div>
                <div style={{ marginLeft:"auto", fontSize:11, fontFamily:"monospace", color:"rgba(255,255,255,.55)" }}>{current.toUpperCase()}</div>
              </div>

              {/* Gradient swatch row */}
              <div style={{ display:"flex", flexWrap:"wrap", gap:10 }}>
                {ACCENT_SWATCHES.map(sw => {
                  const active = current.toLowerCase() === sw.toLowerCase();
                  return (
                    <button
                      key={sw}
                      onClick={() => onSetAccent(key, sw)}
                      aria-label={`Set ${label} to ${sw}`}
                      style={{
                        width: 34, height: 34, borderRadius: 17,
                        border: active ? "2.5px solid #fff" : "2px solid rgba(255,255,255,.10)",
                        background:`linear-gradient(135deg, ${sw}, color-mix(in srgb, ${sw} 55%, #000))`,
                        cursor: "pointer", padding: 0, flexShrink: 0,
                        boxShadow: active ? `0 0 14px ${sw}` : `0 2px 8px ${sw}44`,
                        transform: active ? "scale(1.18)" : "scale(1)",
                        transition: "all .15s",
                        display:"flex", alignItems:"center", justifyContent:"center",
                        color:"#fff", fontSize:14, fontWeight:900,
                      }}
                    >
                      {active ? "✓" : ""}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── SwipeDismissWrapper ───────────────────────────────────────────────────────
// Wraps any sub-sheet panel and adds leftward or downward swipe-to-dismiss.
// Used by callers that render inline sub-sheets (e.g. Settings focused view).
export function SwipeDismissWrapper({ onDismiss, children, style = {} }) {
  const touchRef = useRef(null);

  function onTouchStart(e) {
    touchRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }
  function onTouchMove(e) {
    if (!touchRef.current) return;
    const dx = touchRef.current.x - e.touches[0].clientX; // positive = swiped left
    const dy = e.touches[0].clientY - touchRef.current.y;  // positive = swiped down
    if (dx > 60 || dy > 80) { onDismiss(); touchRef.current = null; }
  }
  function onTouchEnd() { touchRef.current = null; }

  return (
    <div
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      style={style}
    >
      {children}
    </div>
  );
}
