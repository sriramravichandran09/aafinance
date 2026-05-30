// Pendant — a colored category orb with a thin "hanging line" above and a glow beneath.
// Used in the Remaining lens of the Budget tab. Compact variant (smallish orb on left) is
// used in the Plan lens via `compact`.

import { ORB_FOR_ICON } from "../App.jsx";

const ORB_VARS = [
  "var(--orb-1)","var(--orb-2)","var(--orb-3)","var(--orb-4)",
  "var(--orb-5)","var(--orb-6)","var(--orb-7)","var(--orb-8)",
];

function orbColorFor(cat) {
  const idx = ORB_FOR_ICON[cat?.i] || ((cat?.k?.length || 0) % 8) + 1;
  return ORB_VARS[(idx - 1) % 8];
}

export function Pendant({ cat, value, label, hue, onClick }) {
  const color = hue || orbColorFor(cat);
  return (
    <div onClick={onClick} style={{ display:"flex", flexDirection:"column", alignItems:"center", gap:6, cursor: onClick ? "pointer" : "default", minWidth: 76 }}>
      <div style={{ width:2, height:14, background:"rgba(255,255,255,.15)" }} />
      <div style={{
        width:64, height:64, borderRadius:"50%",
        display:"flex", alignItems:"center", justifyContent:"center",
        fontSize:22, color:"#fff", fontWeight:800,
        background: color,
        boxShadow: `0 0 22px ${color}66, 0 6px 14px rgba(0,0,0,.35) inset`,
      }}>
        {(cat?.n || "?").trim().charAt(0).toUpperCase()}
      </div>
      {label && <div style={{ fontSize:9, letterSpacing:.6, textTransform:"uppercase", color:"var(--tx-mut)", fontWeight:700, textAlign:"center" }}>{label}</div>}
      {value != null && <div style={{ fontSize:13, color:"var(--tx)", fontWeight:700 }}>{value}</div>}
    </div>
  );
}

export function PendantCompact({ cat, right, onClick }) {
  const color = orbColorFor(cat);
  return (
    <div onClick={onClick} style={{ display:"flex", alignItems:"center", gap:12, padding:"10px 4px", cursor: onClick ? "pointer" : "default" }}>
      <div style={{ width:30, height:30, borderRadius:"50%", background: color, boxShadow:`0 0 10px ${color}55`, display:"flex", alignItems:"center", justifyContent:"center", color:"#fff", fontWeight:800, fontSize:13, flexShrink:0 }}>
        {(cat?.n || "?").trim().charAt(0).toUpperCase()}
      </div>
      <div style={{ flex:1, fontSize:13, fontWeight:600, color:"var(--tx)" }}>{cat?.n}</div>
      {right}
    </div>
  );
}

export default Pendant;
