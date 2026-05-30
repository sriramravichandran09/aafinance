// Allocation donut — hand-rolled SVG, no recharts. Accepts segments [{value, color, label}].
// Renders center text via `children`. Empty input → muted ring.

export default function DonutSVG({ segments = [], size = 180, thickness = 22, children }) {
  const cx = size / 2, cy = size / 2;
  const r = (size - thickness) / 2;
  const C = 2 * Math.PI * r;
  const total = segments.reduce((s, x) => s + (x.value > 0 ? x.value : 0), 0);

  let offset = 0;
  const parts = total > 0
    ? segments.filter(s => s.value > 0).map((s, i) => {
        const frac = s.value / total;
        const len  = frac * C;
        const dasharray = `${len} ${C - len}`;
        const dashoffset = -offset;
        offset += len;
        return { ...s, dasharray, dashoffset, frac, key: i };
      })
    : [];

  return (
    <div style={{ position:"relative", width:size, height:size, margin:"0 auto" }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: "rotate(-90deg)" }}>
        {/* background track */}
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(255,255,255,.06)" strokeWidth={thickness} />
        {parts.map(p => (
          <circle key={p.key} cx={cx} cy={cy} r={r} fill="none" stroke={p.color} strokeWidth={thickness}
            strokeDasharray={p.dasharray} strokeDashoffset={p.dashoffset} strokeLinecap="butt" />
        ))}
      </svg>
      {children && (
        <div style={{ position:"absolute", inset:0, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", pointerEvents:"none" }}>
          {children}
        </div>
      )}
    </div>
  );
}
