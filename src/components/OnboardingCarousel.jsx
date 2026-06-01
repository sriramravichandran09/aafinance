// OnboardingCarousel — full-screen first-launch showcase (Task 3).
//
// Visual language matches the in-app hero headers: each pillar lives on its own accent gradient
// (purple / teal / amber / coral) fading into the dark page bg, with a large vivid graphic tile,
// a bright bold heading and a short punchy line. Advancing is swipe-driven (scroll-snap); the
// final pane carries the two entry actions on the signature purple→teal brand gradient.
//
// Pure inline styles (no Tailwind). Parent passes onSignIn()/onOffline().

import { useState, useRef } from "react";

// ── Hand-rolled vector icons (white stroke — they sit on a vivid accent tile) ──
function IconGlobe() {
  return (
    <svg width="76" height="76" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <circle cx="32" cy="32" r="22" stroke="#fff" strokeWidth="3" />
      <ellipse cx="32" cy="32" rx="9" ry="22" stroke="#fff" strokeWidth="3" />
      <path d="M11 26h42M11 38h42" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <path d="M32 10v44" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".55" />
    </svg>
  );
}
function IconShield() {
  return (
    <svg width="76" height="76" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d="M32 8l20 7v14c0 13-8.5 22-20 27-11.5-5-20-14-20-27V15l20-7z" stroke="#fff" strokeWidth="3" strokeLinejoin="round" />
      <rect x="24" y="30" width="16" height="13" rx="2.5" stroke="#fff" strokeWidth="3" />
      <path d="M27.5 30v-4a4.5 4.5 0 019 0v4" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
function IconDrive() {
  return (
    <svg width="76" height="76" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d="M24 12h16l16 28H40L24 12z" stroke="#fff" strokeWidth="3" strokeLinejoin="round" />
      <path d="M24 12L8 40l8 12 16-28-8-12z" stroke="#fff" strokeWidth="3" strokeLinejoin="round" opacity=".6" />
      <path d="M16 52h32l8-12H40l-8 12z" stroke="#fff" strokeWidth="3" strokeLinejoin="round" opacity=".82" />
    </svg>
  );
}
function IconChip() {
  return (
    <svg width="76" height="76" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect x="18" y="18" width="28" height="28" rx="6" stroke="#fff" strokeWidth="3" />
      <rect x="27" y="27" width="10" height="10" rx="2" stroke="#fff" strokeWidth="3" />
      {[24, 32, 40].map(p => (
        <g key={p}>
          <path d={`M${p} 18v-7M${p} 46v7`} stroke="#fff" strokeWidth="3" strokeLinecap="round" />
          <path d={`M18 ${p}h-7M46 ${p}h7`} stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        </g>
      ))}
    </svg>
  );
}

// Privacy bullets for the dedicated "Your data, your device" pane.
const PRIVACY_POINTS = [
  ["📱", "On-device only", "var(--acc-overview)"],
  ["🚫", "No cloud, 100% local", "var(--acc-budget)"],
  ["💸", "No subscriptions", "var(--acc-save)"],
  ["🔐", "Face ID / Touch ID locked", "var(--acc-tools)"],
];

// Each pillar owns a hero accent (the same tokens the in-app headers use).
// `points` marks the privacy pane, which renders the colour-tiled bullet grid instead of a body line.
const PILLARS = [
  { accent: "var(--acc-overview)", icon: IconShield, emoji: "🔒", title: "Your data, your device",               body: "Everything stays on your phone — never sent to a server, never shared. Not even with us.", points: true },
  { accent: "var(--acc-budget)",   icon: IconGlobe,  emoji: "🌎", title: "The whole family's money, in one place", body: "Cross-border assets and real-time cash flow — income, spending, investments and loans, together." },
  { accent: "var(--acc-save)",     icon: IconShield, emoji: "🔐", title: "Encrypted before it leaves",            body: "Sealed with AES-GCM on your device. Only your family passphrase can open it — no one else." },
  { accent: "var(--acc-tools)",    icon: IconDrive,  emoji: "☁️", title: "Your Google Drive, no middle-man",      body: "No ZyncFin server. Your history lives in your own private Drive file and syncs peer-to-peer." },
  { accent: "var(--acc-overview)", icon: IconChip,   emoji: "🤖", title: "ZyncBot thinks on-device",             body: "Ask in plain language. Statements are parsed locally — your details never hit an outside network." },
];

export default function OnboardingCarousel({ onSignIn, onOffline }) {
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const scrollRef = useRef(null);
  const isLast = page === PILLARS.length - 1;
  const accent = PILLARS[page].accent;

  function onScroll(e) {
    const w = e.target.clientWidth || 1;
    const p = Math.round(e.target.scrollLeft / w);
    if (p !== page) setPage(p);
  }
  function goTo(i) {
    const el = scrollRef.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  }

  async function handleSignIn() {
    setErr(""); setLoading(true);
    try { await onSignIn(); }
    catch (e) {
      setErr(e?.message?.includes("timed out") ? "Sign-in timed out — tap again." : (e?.message || "Sign-in failed — please try again."));
      setLoading(false);
    }
  }

  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 200, background: "var(--bg)",
      display: "flex", flexDirection: "column",
      paddingTop: "env(safe-area-inset-top, 0px)",
      paddingBottom: "calc(18px + env(safe-area-inset-bottom, 0px))",
      // The whole backdrop softly tints to the active pane's accent for a cohesive hero feel.
      transition: "background .4s",
    }}>
      {/* Top: brand + skip */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 20px 0" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ width: 26, height: 26, borderRadius: 8, background: "linear-gradient(135deg, var(--acc-overview), var(--acc-budget))", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 900, fontSize: 14, letterSpacing: "-1px" }}>Z</div>
          <span style={{ fontSize: 15, fontWeight: 800, color: "var(--tx)", letterSpacing: "-.3px" }}>ZyncFin</span>
        </div>
        <button onClick={onSignIn} disabled={loading}
          style={{ background: "none", border: "none", color: "var(--tx-mut)", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", padding: 6 }}>
          Skip
        </button>
      </div>

      {/* Paging track */}
      <div ref={scrollRef} onScroll={onScroll}
        style={{ flex: 1, display: "flex", overflowX: "auto", overflowY: "hidden", scrollSnapType: "x mandatory", WebkitOverflowScrolling: "touch", scrollbarWidth: "none" }}>
        {PILLARS.map((p, i) => {
          const Icon = p.icon;
          return (
            <div key={i} style={{ flex: "0 0 100%", width: "100%", scrollSnapAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "0 32px", textAlign: "center", boxSizing: "border-box" }}>
              {/* Big vivid accent-gradient graphic tile (hero language), with outer glow + emoji badge */}
              <div style={{ position: "relative", marginBottom: 44 }}>
                <div style={{ position: "absolute", inset: -46, background: `radial-gradient(circle, ${p.accent} 0%, transparent 68%)`, opacity: .32, pointerEvents: "none" }} />
                <div style={{
                  position: "relative", width: 156, height: 156, borderRadius: 40,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  background: `linear-gradient(150deg, ${p.accent}, color-mix(in srgb, ${p.accent} 55%, var(--bg)))`,
                  boxShadow: `0 18px 50px color-mix(in srgb, ${p.accent} 45%, transparent), inset 0 1px 0 rgba(255,255,255,.25)`,
                }}>
                  <Icon />
                  <div style={{ position: "absolute", bottom: -14, right: -14, width: 46, height: 46, borderRadius: "50%", background: "var(--bg-1)", border: `2px solid ${p.accent}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22, boxShadow: "0 6px 16px rgba(0,0,0,.4)" }}>{p.emoji}</div>
                </div>
              </div>

              <div style={{ fontSize: 27, fontWeight: 900, letterSpacing: "-.6px", color: "var(--tx)", lineHeight: 1.2, marginBottom: 14, maxWidth: 320 }}>
                {p.title}
              </div>
              <div style={{ fontSize: 15, color: "var(--tx-mut)", lineHeight: 1.6, maxWidth: 320, fontWeight: 500 }}>
                {p.body}
              </div>

              {/* Privacy pane: colour-tiled bullet grid under the body line */}
              {p.points && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 26, width: "100%", maxWidth: 340 }}>
                  {PRIVACY_POINTS.map(([ico, txt, acc]) => (
                    <div key={txt} style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", gap: 8, padding: "16px 10px", borderRadius: 16,
                      background: `color-mix(in srgb, ${acc} 12%, var(--bg-1))`, border: `1px solid color-mix(in srgb, ${acc} 35%, transparent)` }}>
                      <div style={{ width: 42, height: 42, borderRadius: 13, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 21,
                        background: `linear-gradient(135deg, ${acc}, color-mix(in srgb, ${acc} 55%, var(--bg)))`, boxShadow: `0 6px 16px color-mix(in srgb, ${acc} 40%, transparent)` }}>{ico}</div>
                      <span style={{ fontSize: 12, color: "var(--tx)", fontWeight: 600, lineHeight: 1.3 }}>{txt}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Dots + swipe hint */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "10px 0 18px" }}>
        <div style={{ display: "flex", gap: 8 }}>
          {PILLARS.map((_, i) => (
            <button key={i} onClick={() => goTo(i)} aria-label={`Slide ${i + 1}`}
              style={{ width: i === page ? 24 : 8, height: 8, borderRadius: 4, border: "none", padding: 0, cursor: "pointer", background: i === page ? accent : "var(--tx-dim)", transition: "width .25s, background .25s" }} />
          ))}
        </div>
        {!isLast && (
          <div style={{ fontSize: 12.5, color: "var(--tx-mut)", fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
            Swipe to continue <span style={{ animation: "zfNudge 1.2s ease-in-out infinite", display: "inline-block" }}>→</span>
          </div>
        )}
      </div>

      {/* Final-pane actions only (no flat button on the showcase panes — swipe advances them) */}
      {isLast && (
        <div style={{ padding: "0 28px" }}>
          {err && <div style={{ color: "#ff7a8a", fontSize: 12, textAlign: "center", marginBottom: 10 }}>{err}</div>}
          <button onClick={handleSignIn} disabled={loading}
            style={{ width: "100%", padding: "16px 0", borderRadius: 16, border: "none", cursor: loading ? "default" : "pointer", fontSize: 15, fontWeight: 800, fontFamily: "inherit",
              color: "#fff", background: "linear-gradient(135deg, var(--acc-overview), var(--acc-budget))",
              boxShadow: "0 10px 28px color-mix(in srgb, var(--acc-overview) 45%, transparent)", opacity: loading ? .7 : 1,
              display: "flex", alignItems: "center", justifyContent: "center", gap: 10, marginBottom: 12 }}>
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
              <path fill="#fff" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.6 30.2.5 24 .5 14.6.5 6.5 5.9 2.6 13.7l7.8 6c1.9-5.6 7.2-9.7 13.6-9.7z" opacity=".9" />
              <path fill="#fff" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4 6.9-9.9 6.9-17.5z" opacity=".7" />
              <path fill="#fff" d="M10.4 28.3c-.5-1.4-.8-2.9-.8-4.5s.3-3.1.8-4.5l-7.8-6C.9 16.5 0 20.1 0 23.8s.9 7.3 2.6 10.5l7.8-6z" opacity=".5" />
              <path fill="#fff" d="M24 47.5c6.2 0 11.4-2 15.2-5.5l-7.5-5.8c-2 1.4-4.7 2.3-7.7 2.3-6.4 0-11.7-4.1-13.6-9.7l-7.8 6C6.5 42.1 14.6 47.5 24 47.5z" opacity=".8" />
            </svg>
            {loading ? "Connecting…" : "Continue with Google"}
          </button>
          <button onClick={onOffline} disabled={loading}
            style={{ width: "100%", padding: "14px 0", borderRadius: 16, cursor: loading ? "default" : "pointer", fontSize: 14, fontWeight: 700, fontFamily: "inherit",
              color: "var(--tx)", background: "var(--bg-2)", border: "1px solid var(--bg-3)" }}>
            Run Local Offline Mode
          </button>
        </div>
      )}

      <style>{`@keyframes zfNudge { 0%,100% { transform: translateX(0); } 50% { transform: translateX(5px); } }`}</style>
    </div>
  );
}
