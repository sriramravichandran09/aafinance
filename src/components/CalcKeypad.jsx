// CalcKeypad — a tactile overlay keypad that slides up from the safe-area bottom when a
// ledger amount is being entered. Parses "1500+2500"-style math safely (no eval) and pipes
// the computed total back on confirm. "Liquid Glass" dark styling.

import { useState, useEffect } from "react";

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

export default function CalcKeypad({ open, value = "", label, accent = "var(--acc-budget)", onConfirm, onClose }) {
  const [expr, setExpr] = useState(String(value || ""));
  useEffect(() => { if (open) setExpr(String(value || "")); }, [open, value]);
  if (!open) return null;

  const live = evalExpr(expr);
  const showLive = Number.isFinite(live) && /[+\-×÷*/]/.test(expr.slice(1));

  function press(k) {
    if (k === "⌫") { setExpr(e => e.slice(0, -1)); return; }
    // Avoid two operators in a row
    if ("+−×÷".includes(k) && /[+\-×÷]$/.test(expr)) { setExpr(e => e.slice(0, -1) + k); return; }
    setExpr(e => e + k);
  }
  function confirm() {
    const v = evalExpr(expr);
    onConfirm(Number.isFinite(v) ? v : 0);
  }

  return (
    <div style={{ position:"fixed", inset:0, zIndex:500, display:"flex", flexDirection:"column", justifyContent:"flex-end" }}>
      <div onClick={onClose} style={{ flex:1, background:"rgba(0,0,0,.5)", backdropFilter:"blur(2px)", WebkitBackdropFilter:"blur(2px)" }} />
      <div style={{
        background:"rgba(20,22,34,.86)", backdropFilter:"blur(24px)", WebkitBackdropFilter:"blur(24px)",
        borderTop:"1px solid rgba(255,255,255,.08)", borderRadius:"22px 22px 0 0",
        padding:"14px 14px calc(14px + env(safe-area-inset-bottom, 0px))",
      }}>
        {label && <div style={{ fontSize:11, fontWeight:700, letterSpacing:.8, textTransform:"uppercase", color:"var(--tx-mut)", padding:"2px 6px 8px" }}>{label}</div>}

        {/* Display */}
        <div style={{ background:"rgba(255,255,255,.04)", border:"1px solid rgba(255,255,255,.08)", borderRadius:14, padding:"12px 16px", marginBottom:12, minHeight:54, display:"flex", flexDirection:"column", justifyContent:"center" }}>
          <div style={{ fontSize:26, fontWeight:800, color:"var(--tx)", fontFamily:"'Inter',system-ui,sans-serif", wordBreak:"break-all", textAlign:"right" }}>{expr || "0"}</div>
          {showLive && <div style={{ fontSize:13, color:"var(--tx-mut)", fontWeight:600, textAlign:"right", marginTop:2 }}>= {Math.round(live * 100) / 100}</div>}
        </div>

        {/* Keys */}
        <div style={{ display:"grid", gridTemplateColumns:"repeat(4, 1fr)", gap:8 }}>
          {KEYS.flat().map(k => {
            const isOp = "÷×−+".includes(k);
            return (
              <button key={k} onClick={() => press(k)} style={{
                padding:"15px 0", borderRadius:14, border:"1px solid rgba(255,255,255,.06)",
                background: isOp ? "color-mix(in srgb, " + accent + " 22%, transparent)" : "rgba(255,255,255,.05)",
                color: isOp ? accent : "var(--tx)", fontSize:20, fontWeight:700, cursor:"pointer", fontFamily:"inherit",
              }}>{k}</button>
            );
          })}
        </div>

        {/* Actions */}
        <div style={{ display:"flex", gap:8, marginTop:8 }}>
          <button onClick={() => setExpr("")} style={{ flex:"0 0 28%", padding:"15px 0", borderRadius:14, border:"1px solid rgba(255,255,255,.08)", background:"rgba(255,255,255,.04)", color:"var(--tx-mut)", fontSize:15, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>C</button>
          <button onClick={confirm} style={{ flex:1, padding:"15px 0", borderRadius:14, border:"none", background:`linear-gradient(135deg, ${accent}, color-mix(in srgb, ${accent} 60%, #000))`, color:"#fff", fontSize:16, fontWeight:800, cursor:"pointer", fontFamily:"inherit" }}>✓ Done</button>
        </div>
      </div>
    </div>
  );
}
