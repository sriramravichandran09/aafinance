// Tools tab — colorful tile grid (Buddy-style). Each tile opens its OWN focused
// settings sheet (Categories, Family, Currency, …). Two tiles are self-contained
// quick toggles that change in place without opening anything:
//   • Theme   → cycles Auto / Light / Dark
//   • Face ID → toggles quick-unlock on / off
// The "All Settings" tile opens the full sheet.

import Hero from "../components/Hero.jsx";

export default function ToolsTab({
  user, cfg, theme, bioEmail,
  onOpenSettings, onCycleTheme, onToggleBio,
  accentVars, onSetAccent,
}) {
  const themeLabel = theme === "system" ? "Auto" : theme === "dark" ? "Dark" : "Light";
  const bioOn = bioEmail === user;

  // toggle: handled in place. open: routes to a focused settings sheet.
  const TILES = [
    { key:"categories", title:"Categories",     desc:"Add, rename or remove",     icon:"📋", color:"var(--orb-1)", action:"open" },
    { key:"family",     title:"Family Sharing",  desc:"Spouse + workspace",        icon:"👨‍👩‍👧", color:"var(--orb-7)", action:"open" },
    { key:"security",   title:"Face ID",         desc: bioOn ? "On — tap to turn off" : "Off — tap to turn on", icon:"🛡️", color:"var(--orb-3)", action:"toggleBio", on:bioOn },
    { key:"theme",      title:"Theme",           desc:`Currently: ${themeLabel}`,  icon:"🎨", color:"var(--orb-2)", action:"cycleTheme" },
    { key:"currency",   title:"Currency",        desc:"Base + convert + live FX",  icon:"💱", color:"var(--orb-5)", action:"open" },
    { key:"backup",     title:"Backup",          desc:"Export / restore JSON",     icon:"💾", color:"var(--orb-6)", action:"open" },
    { key:"personal",   title:"Personal Info",   desc:"Name, spouse, DOB",         icon:"👤", color:"var(--orb-8)", action:"open" },
    { key:"settings",   title:"All Settings",    desc:"Everything in one place",   icon:"⚙️", color:"var(--orb-4)", action:"open" },
  ];

  function handleTile(t) {
    if (t.action === "cycleTheme") return onCycleTheme();
    if (t.action === "toggleBio")  return onToggleBio();
    onOpenSettings(t.key === "settings" ? null : t.key);
  }

  return (
    <div style={{ paddingBottom: 90 }}>
      <Hero
        accentVar="--acc-tools"
        smallTopLabel="Tools"
        bigNumber=""
        innerIcon="💼"
        smallBottomLabel={cfg?.displayName || user}
      />

      <div style={{ padding:"16px" }}>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12, marginBottom:18 }}>
          {TILES.map(t => (
            <div key={t.key} onClick={() => handleTile(t)} style={{
              background:"var(--bg-1)", borderRadius:"var(--r-tile)", padding:"16px", cursor:"pointer",
              position:"relative",
            }}>
              {/* live state dot for the in-place toggles */}
              {t.action === "toggleBio" && (
                <div style={{ position:"absolute", top:14, right:14, width:9, height:9, borderRadius:"50%", background: t.on ? "var(--balance)" : "var(--tx-dim)" }} />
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
          ))}
        </div>

        <AccentPicker accentVars={accentVars} onSetAccent={onSetAccent} />
      </div>
    </div>
  );
}

function AccentPicker({ accentVars, onSetAccent }) {
  const SLOTS = [["overview","Overview"],["budget","Budget"],["save","Save"],["tools","Tools"]];
  const SWATCHES = ["#9b7ff4","#14b8a6","#ffb84d","#ff5f72","#2dd4bf","#4d9fff","#a3e635","#ec407a","#ffa726"];
  return (
    <div style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", padding:"14px 16px" }}>
      <div style={{ fontSize:11, fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", color:"var(--tx-mut)", marginBottom:10 }}>Section accent colors</div>
      {SLOTS.map(([key, label]) => (
        <div key={key} style={{ display:"flex", alignItems:"center", padding:"8px 0", gap:10 }}>
          <div style={{ flex:1, fontSize:13, color:"var(--tx)" }}>{label}</div>
          <div style={{ display:"flex", gap:6, flexWrap:"wrap" }}>
            {SWATCHES.map(sw => (
              <button key={sw} onClick={() => onSetAccent(key, sw)} aria-label={`Set ${label} to ${sw}`}
                style={{
                  width:22, height:22, borderRadius:11,
                  border: (accentVars?.[key] || "").toLowerCase() === sw.toLowerCase() ? "2px solid var(--tx)" : "1px solid var(--bg-3)",
                  background: sw, cursor:"pointer", padding:0, flexShrink:0,
                }} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
