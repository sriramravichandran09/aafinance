// DopamineBuffer — a 24-hour impulse kill-switch for the Flow tab. Non-essential luxury
// desires are parked here behind a countdown. While locked, the UI shows the opportunity
// cost (share of monthly income + days of typical spending) to cool emotional buying.
// After 24h the item unlocks: buy it (logs nothing — you decide IRL) or skip it.

import { useState, useEffect } from "react";

const WINDOW_MS = 24 * 60 * 60 * 1000;

function fmtCountdown(ms) {
  if (ms <= 0) return "ready";
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return `${h}h ${m}m left`;
}

export default function DopamineBuffer({ items = [], onSetItems, fC, monthlyIncome = 0, avgDailySpend = 0 }) {
  const [now, setNow] = useState(Date.now());
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  function add() {
    const amt = parseFloat(amount) || 0;
    if (!name.trim() || amt <= 0) return;
    onSetItems([...(items || []), { id: "imp_" + Date.now(), name: name.trim(), amount: amt, createdAt: Date.now() }]);
    setName(""); setAmount(""); setAdding(false);
  }
  function remove(id) { onSetItems((items || []).filter(i => i.id !== id)); }

  const lockedTotal = (items || []).reduce((s, i) => s + (now - i.createdAt < WINDOW_MS ? i.amount : 0), 0);

  return (
    <div style={{ padding:"4px 16px 0" }}>
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"0 4px 8px" }}>
        <span style={{ fontSize:12, fontWeight:800, letterSpacing:1, textTransform:"uppercase", color:"var(--tx-mut)" }}>🧊 Impulse buffer</span>
        <button onClick={() => setAdding(a => !a)} style={{ background:"none", border:"none", color:"var(--acc-budget)", fontSize:13, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>{adding ? "Cancel" : "＋ Add"}</button>
      </div>

      <div style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", overflow:"hidden" }}>
        {adding && (
          <div style={{ padding:"12px 16px", display:"flex", flexDirection:"column", gap:8, borderBottom:"1px solid var(--bg-3)" }}>
            <input value={name} onChange={e => setName(e.target.value)} placeholder="What do you want to buy?" autoFocus
              style={inp} />
            <div style={{ display:"flex", gap:8 }}>
              <input value={amount} onChange={e => setAmount(e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" placeholder="Amount"
                style={{ ...inp, flex:1 }} />
              <button onClick={add} style={{ padding:"10px 18px", borderRadius:12, border:"none", background:"var(--acc-budget)", color:"#fff", fontSize:14, fontWeight:800, cursor:"pointer", fontFamily:"inherit" }}>Park it</button>
            </div>
          </div>
        )}

        {(items || []).length === 0 && !adding && (
          <div style={{ padding:"16px", fontSize:12, color:"var(--tx-mut)", lineHeight:1.6 }}>
            Tempted by something non-essential? Park it for 24 hours first. You'll see what it really costs before the money leaves your pocket.
          </div>
        )}

        {(items || []).map(it => {
          const elapsed = now - it.createdAt;
          const ready = elapsed >= WINDOW_MS;
          const pct = Math.min(100, (elapsed / WINDOW_MS) * 100);
          const incomePct = monthlyIncome > 0 ? (it.amount / monthlyIncome) * 100 : 0;
          const days = avgDailySpend > 0 ? it.amount / avgDailySpend : 0;
          return (
            <div key={it.id} style={{ padding:"12px 16px", borderBottom:"1px solid var(--bg-3)" }}>
              <div style={{ display:"flex", alignItems:"baseline", justifyContent:"space-between" }}>
                <span style={{ fontSize:14, fontWeight:700, color:"var(--tx)" }}>{it.name}</span>
                <span style={{ fontSize:14, fontWeight:800, color:"var(--expense)" }}>{fC(it.amount)}</span>
              </div>
              <div style={{ fontSize:11, color:"var(--tx-mut)", marginTop:4, lineHeight:1.5 }}>
                {incomePct > 0 && <>≈ {incomePct.toFixed(1)}% of monthly income</>}
                {days > 0 && <> · {days.toFixed(1)} days of typical spending</>}
              </div>
              {!ready ? (
                <>
                  <div style={{ height:5, background:"var(--bg-3)", borderRadius:3, overflow:"hidden", marginTop:8 }}>
                    <div style={{ width:`${pct}%`, height:"100%", background:"var(--acc-budget)" }} />
                  </div>
                  <div style={{ fontSize:10, color:"var(--tx-mut)", marginTop:5, fontWeight:600 }}>⏳ {fmtCountdown(WINDOW_MS - elapsed)} — sit tight</div>
                </>
              ) : (
                <div style={{ display:"flex", gap:8, marginTop:10 }}>
                  <button onClick={() => remove(it.id)} style={{ flex:1, padding:"9px 0", borderRadius:10, border:"1px solid var(--bg-3)", background:"transparent", color:"var(--tx)", fontSize:12, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>Still want it</button>
                  <button onClick={() => remove(it.id)} style={{ flex:1, padding:"9px 0", borderRadius:10, border:"none", background:"var(--balance)", color:"#06210a", fontSize:12, fontWeight:800, cursor:"pointer", fontFamily:"inherit" }}>Skip & save {fC(it.amount)}</button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {lockedTotal > 0 && (
        <div style={{ fontSize:11, color:"var(--tx-mut)", textAlign:"center", padding:"8px 0 0", fontWeight:600 }}>
          {fC(lockedTotal)} cooling off right now
        </div>
      )}
    </div>
  );
}

const inp = { width:"100%", padding:"10px 12px", background:"var(--bg-2)", border:"1px solid var(--bg-3)", borderRadius:12, color:"var(--tx)", fontFamily:"inherit", fontSize:14, outline:"none", boxSizing:"border-box" };
