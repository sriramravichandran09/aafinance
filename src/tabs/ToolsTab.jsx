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
  accentVars, onSetAccent,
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
          {TILES.map(t => (
            <TileCard key={t.key} tile={t} onTap={() => handleTile(t)} />
          ))}
        </div>
      </div>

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
function TileCard({ tile: t, onTap }) {
  return (
    <div onClick={onTap} style={{
      background: "rgba(255,255,255,.04)",
      backdropFilter: "blur(16px)",
      WebkitBackdropFilter: "blur(16px)",
      border: "1px solid rgba(255,255,255,.08)",
      borderRadius: "var(--r-tile)", padding: "16px", cursor: "pointer",
      position: "relative", transition: "background .15s",
    }}>
      {/* State dot for in-place toggles */}
      {t.action === "toggleBio" && (
        <div style={{
          position:"absolute", top:14, right:14, width:9, height:9,
          borderRadius:"50%", background: t.on ? "var(--balance)" : "var(--tx-dim)",
        }} />
      )}
      <div style={{
        width:48, height:48, borderRadius:14,
        display:"flex", alignItems:"center", justifyContent:"center",
        background: t.color, fontSize:22, marginBottom:10,
        boxShadow: `0 6px 16px color-mix(in srgb, ${t.color} 40%, transparent)`,
      }}>{t.icon}</div>
      <div style={{ fontSize:14, fontWeight:700, color:"var(--tx)", marginBottom:2 }}>{t.title}</div>
      <div style={{ fontSize:11, color:"var(--tx-mut)", lineHeight:1.45 }}>{t.desc}</div>
    </div>
  );
}

// ── Accent color bottom-sheet ─────────────────────────────────────────────────
// Translucent liquid-glass panel with swipe-to-dismiss.
const ACCENT_SLOTS   = [["overview","Overview"],["budget","Budget"],["save","Save"],["tools","Hub"]];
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

        {/* Title */}
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"8px 0 16px" }}>
          <div>
            <div style={{ fontSize:18, fontWeight:800, color:"var(--tx)" }}>Accent Colors</div>
            <div style={{ fontSize:12, color:"var(--tx-mut)", marginTop:2 }}>Personalise each section's highlight colour</div>
          </div>
          <button onClick={onClose} style={{
            background:"rgba(255,255,255,.08)", border:"none", borderRadius:20,
            width:34, height:34, cursor:"pointer", color:"var(--tx-mut)", fontSize:16,
            display:"flex", alignItems:"center", justifyContent:"center",
          }}>✕</button>
        </div>

        {/* Per-section swatch pickers */}
        {ACCENT_SLOTS.map(([key, label]) => (
          <div key={key} style={{ marginBottom:18 }}>
            <div style={{ fontSize:11, fontWeight:700, letterSpacing:1, textTransform:"uppercase", color:"var(--tx-mut)", marginBottom:10 }}>
              {label}
            </div>
            <div style={{ display:"flex", flexWrap:"wrap", gap:10 }}>
              {ACCENT_SWATCHES.map(sw => {
                const active = (accentVars?.[key] || "").toLowerCase() === sw.toLowerCase();
                return (
                  <button
                    key={sw}
                    onClick={() => onSetAccent(key, sw)}
                    aria-label={`Set ${label} to ${sw}`}
                    style={{
                      width: 36, height: 36, borderRadius: 18,
                      border: active ? "3px solid var(--tx)" : "2px solid rgba(255,255,255,.12)",
                      background: sw, cursor: "pointer", padding: 0, flexShrink: 0,
                      boxShadow: active ? `0 0 12px ${sw}88` : `0 2px 8px ${sw}44`,
                      transform: active ? "scale(1.15)" : "scale(1)",
                      transition: "all .15s",
                    }}
                  />
                );
              })}
            </div>
          </div>
        ))}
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
