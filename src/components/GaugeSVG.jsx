// Open-ring progress gauge — used inside the Hero. ~270° track + filled arc.
// Pass `pct` 0..100. The gap at the bottom is fixed at 90°.

export default function GaugeSVG({ pct = 0, size = 200, color = "#14b8a6", track = "rgba(255,255,255,.12)", children }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const cx = size / 2, cy = size / 2;
  const r = size * 0.42;
  const stroke = size * 0.08;
  // 270° sweep, starting at 135° (bottom-left), ending at 405° (bottom-right)
  const start = 135 * Math.PI / 180;
  const end   = 405 * Math.PI / 180;
  const sweep = end - start;
  const totalLen = sweep * r;
  const filledLen = (clamped / 100) * totalLen;

  function arc(startAngle, endAngle) {
    const sx = cx + r * Math.cos(startAngle);
    const sy = cy + r * Math.sin(startAngle);
    const ex = cx + r * Math.cos(endAngle);
    const ey = cy + r * Math.sin(endAngle);
    const largeArc = (endAngle - startAngle) > Math.PI ? 1 : 0;
    return `M ${sx} ${sy} A ${r} ${r} 0 ${largeArc} 1 ${ex} ${ey}`;
  }

  return (
    <div style={{ position:"relative", width:size, height:size, margin:"0 auto" }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {/* track */}
        <path d={arc(start, end)} fill="none" stroke={track} strokeWidth={stroke} strokeLinecap="round" />
        {/* filled portion */}
        {clamped > 0 && (
          <path d={arc(start, end)} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
            strokeDasharray={`${filledLen} ${totalLen}`} />
        )}
      </svg>
      {/* Inner content is constrained to the gauge's open centre so long labels like
          "Left this month" / "As of May 2026" wrap instead of colliding with the ring arcs. */}
      <div style={{
        position:"absolute", inset:0, display:"flex", flexDirection:"column",
        alignItems:"center", justifyContent:"center", pointerEvents:"none",
        padding:`0 ${size * 0.12}px`, textAlign:"center", boxSizing:"border-box",
        overflow:"hidden",
      }}>
        {children}
      </div>
    </div>
  );
}
