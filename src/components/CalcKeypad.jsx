// CalcKeypad — a tactile overlay keypad that slides up from the safe-area bottom when a
// ledger amount is being entered. Parses "1500+2500"-style math safely (no eval) and pipes
// the computed total back on confirm. High-contrast slate key palette for iOS readability.

import { useState, useEffect } from "react";
import { tapLight, tapMedium } from "../utils/haptics.js";

// Tokenize + shunting-yard + RPN eval. Safe: only numbers and + - * / ever execute.
export function evalExpr(input) {
  if (input == null || input === "") return NaN;
  const norm = String(input).replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-");
  const tokens = norm.match(/(\d+\.?\d*|\.\d+|[+\-*/])/g);
  if (!tokens) return NaN;
  const prec = { "+": 1, "-": 1, "*": 2, "/": 2 };
  const out = [], ops = [];
  for (const t of tokens) {
    if (/^[\d.]/.test(t)) out.push(parseFloat(t));
    else { while (ops.length && prec[ops[ops.length - 1]] >= prec[t]) out.push(ops.pop()); ops.push(t); }
  }
  while (ops.length) out.push(ops.pop());
  const st = [];
  for (const t of out) {
    if (typeof t === "number") { st.push(t); continue; }
    const b = st.pop(), a = st.pop();
    if (a == null || b == null) return NaN;
    st.push(t === "+" ? a + b : t === "-" ? a - b : t === "*" ? a * b : (b === 0 ? NaN : a / b));
  }
  return st.length === 1 ? st[0] : NaN;
}

const KEYS = [
  ["7","8","9","÷"],
  ["4","5","6","×"],
  ["1","2","3","−"],
  [".","0","⌫","+"],
];

// Shared key-frame style generator used by both CalcKeypad and CategoryEditSheet inline numpad.
// Returns an inline-style object for a single key button.
export function keyStyle({ k, accent, isActive }) {
  const isOp  = "÷×−+".includes(k);
  const isDel = k === "⌫";
  // Key surfaces use clearly elevated, visible slate tones so they read against
  // the near-black panel background. Operator keys carry an accent-colour tint.
  // Delete key: warm red-tinted. Regular digits: bright mid-slate.
  return {
    padding: "16px 0",
    borderRadius: 14,
    border: isOp
      ? `1px solid color-mix(in srgb, ${accent} 70%, transparent)`
      : isDel
      ? "1px solid rgba(255,100,110,.40)"
      : "1px solid rgba(255,255,255,.18)",
    background: isOp
      ? `color-mix(in srgb, ${accent} 38%, rgba(52,68,96,1))`
      : isDel
      ? "rgba(200,50,65,.30)"
      : isActive
      ? "rgba(80,100,140,.95)"   // pressed state — clearly lighter
      : "rgba(55,72,100,.98)",   // resting digit — clearly above the panel black
    color: isOp ? "#fff" : isDel ? "#ffc8cc" : "#ffffff",
    fontSize: isDel ? 18 : 20,
    fontWeight: 700,
    cursor: "pointer",
    fontFamily: "inherit",
    transform: isActive ? "scale(.90)" : "scale(1)",
    transition: "transform .06s ease, background .08s",
    WebkitTapHighlightColor: "transparent",
    userSelect: "none",
    outline: "none",
    // Subtle lift shadow makes keys look physically raised above the panel surface
    boxShadow: isActive
      ? "inset 0 1px 3px rgba(0,0,0,.40)"
      : "0 2px 8px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.08)",
  };
}

export default function CalcKeypad({ open, value = "", label, accent = "var(--acc-budget)", onConfirm, onClose }) {
  const [expr, setExpr] = useState(String(value || ""));
  const [activeKey, setActiveKey] = useState(null);

  useEffect(() => { if (open) setExpr(String(value || "")); }, [open, value]);
  if (!open) return null;

  const live = evalExpr(expr);
  const showLive = Number.isFinite(live) && /[+\-×÷*/]/.test(expr.slice(1));

  function press(k) {
    if (k === "⌫") { setExpr(e => e.slice(0, -1)); return; }
    if ("+−×÷".includes(k) && /[+\-×÷]$/.test(expr)) { setExpr(e => e.slice(0, -1) + k); return; }
    setExpr(e => e + k);
  }
  function confirm() {
    const v = evalExpr(expr);
    onConfirm(Number.isFinite(v) ? v : 0);
  }

  return (
    <div style={{ position:"fixed", inset:0, zIndex:500, display:"flex", flexDirection:"column", justifyContent:"flex-end" }}>
      <div onClick={onClose} style={{ flex:1, background:"rgba(0,0,0,.52)", backdropFilter:"blur(3px)", WebkitBackdropFilter:"blur(3px)" }} />
      <div style={{
        background:"rgba(14,20,36,.98)",
        backdropFilter:"blur(28px)",
        WebkitBackdropFilter:"blur(28px)",
        borderTop:"1px solid rgba(255,255,255,.10)",
        borderRadius:"22px 22px 0 0",
        padding:"14px 14px calc(14px + env(safe-area-inset-bottom, 0px))",
        boxShadow:"0 -8px 40px rgba(0,0,0,.55)",
      }}>
        {label && (
          <div style={{ fontSize:11, fontWeight:700, letterSpacing:.8, textTransform:"uppercase", color:"rgba(255,255,255,.45)", padding:"2px 6px 8px" }}>
            {label}
          </div>
        )}

        {/* Display row */}
        <div style={{
          background:"rgba(255,255,255,.07)",
          border:"1px solid rgba(255,255,255,.13)",
          borderRadius:14, padding:"12px 16px", marginBottom:12, minHeight:54,
          display:"flex", flexDirection:"column", justifyContent:"center",
        }}>
          <div style={{ fontSize:26, fontWeight:800, color:"#fff", fontFamily:"'Inter',system-ui,sans-serif", wordBreak:"break-all", textAlign:"right" }}>
            {expr || "0"}
          </div>
          {showLive && (
            <div style={{ fontSize:13, color:"rgba(255,255,255,.55)", fontWeight:600, textAlign:"right", marginTop:2 }}>
              = {Math.round(live * 100) / 100}
            </div>
          )}
        </div>

        {/* Key grid */}
        <div style={{ display:"grid", gridTemplateColumns:"repeat(4, 1fr)", gap:8 }}>
          {KEYS.flat().map(k => (
            <button
              key={k}
              onPointerDown={() => { setActiveKey(k); tapLight(); }}
              onPointerUp={() => { setActiveKey(null); press(k); }}
              onPointerLeave={() => setActiveKey(null)}
              onPointerCancel={() => setActiveKey(null)}
              style={keyStyle({ k, accent, isActive: activeKey === k })}
            >
              {k}
            </button>
          ))}
        </div>

        {/* Action row */}
        <div style={{ display:"flex", gap:8, marginTop:8 }}>
          <button
            onClick={() => setExpr("")}
            style={{
              flex:"0 0 28%", padding:"15px 0", borderRadius:14,
              border:"1px solid rgba(255,255,255,.12)",
              background:"rgba(255,255,255,.08)",
              color:"rgba(255,255,255,.65)",
              fontSize:15, fontWeight:700, cursor:"pointer", fontFamily:"inherit",
            }}
          >
            C
          </button>
          <button
            onClick={() => { tapMedium(); confirm(); }}
            style={{
              flex:1, padding:"15px 0", borderRadius:14, border:"none",
              background:`linear-gradient(135deg, ${accent}, color-mix(in srgb, ${accent} 60%, #000))`,
              color:"#fff", fontSize:16, fontWeight:800, cursor:"pointer", fontFamily:"inherit",
              boxShadow:`0 4px 16px color-mix(in srgb, ${accent} 40%, transparent)`,
            }}
          >
            ✓ Done
          </button>
        </div>
      </div>
    </div>
  );
}
