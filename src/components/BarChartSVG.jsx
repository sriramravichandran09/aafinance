import { useState, useRef, useLayoutEffect } from "react";

// Lightweight grouped bar chart. Replaces recharts (~180 KB) with ~80 LOC of SVG.
//
// Props:
//   data:     [{ name: "Jan", series1: 100, series2: 50, ... }]
//   series:   [{ key: "Income", color: "#fff" }, ...]
//   height:   pixel height of the chart
//   fmtY:     function(value) → label for y-axis ticks
//   fmtT:     function(value) → label for tooltip values

export default function BarChartSVG({ data, series, height = 170, fmtY = v => String(v), fmtT = v => String(v) }) {
  const wrapRef = useRef(null);
  const [w, setW] = useState(320);
  const [hover, setHover] = useState(null); // { idx, x, y } or null

  useLayoutEffect(() => {
    if (!wrapRef.current) return;
    const ro = new ResizeObserver(entries => {
      const cr = entries[0].contentRect;
      setW(Math.max(120, Math.floor(cr.width)));
    });
    ro.observe(wrapRef.current);
    return () => ro.disconnect();
  }, []);

  const padL = 44, padR = 8, padT = 6, padB = 22;
  const innerW = Math.max(40, w - padL - padR);
  const innerH = Math.max(30, height - padT - padB);

  // Compute y-axis range: round max up to a nice number
  let max = 0;
  for (const row of data || []) for (const s of series) max = Math.max(max, Number(row[s.key]) || 0);
  if (max <= 0) max = 1;
  const niceMax = niceCeil(max);
  const ticks = [0, niceMax * 0.5, niceMax];

  const groupCount = Math.max(1, (data || []).length);
  const groupW = innerW / groupCount;
  const barW = Math.max(2, Math.min(13, (groupW - 6) / series.length));
  const groupGap = (groupW - barW * series.length) / 2;

  function y(v) { return padT + innerH - (innerH * (v / niceMax)); }

  function onMove(e) {
    const rect = wrapRef.current.getBoundingClientRect();
    const px = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left;
    const py = (e.touches ? e.touches[0].clientY : e.clientY) - rect.top;
    const xInGroup = px - padL;
    const idx = Math.floor(xInGroup / groupW);
    if (idx >= 0 && idx < groupCount) setHover({ idx, x: px, y: py });
    else setHover(null);
  }
  function onLeave() { setHover(null); }

  return (
    <div ref={wrapRef} style={{ width:"100%", height, position:"relative", userSelect:"none" }}
      onMouseMove={onMove} onMouseLeave={onLeave}
      onTouchStart={onMove} onTouchMove={onMove} onTouchEnd={onLeave}>
      <svg width="100%" height={height} viewBox={`0 0 ${w} ${height}`} style={{ display:"block" }}>
        {/* Y-axis ticks + horizontal gridlines */}
        {ticks.map((t, i) => (
          <g key={i}>
            <text x={padL - 6} y={y(t) + 3} fill="var(--aa-text3)" fontSize="9" textAnchor="end" fontFamily="Inter,system-ui,sans-serif">{fmtY(t)}</text>
            <line x1={padL} x2={w - padR} y1={y(t)} y2={y(t)} stroke="var(--aa-border2)" strokeDasharray={i === 0 ? "0" : "2,3"} strokeOpacity={i === 0 ? 0.5 : 0.3} />
          </g>
        ))}

        {/* Bars */}
        {(data || []).map((row, gi) => {
          const gx = padL + gi * groupW + groupGap;
          const hovered = hover && hover.idx === gi;
          return (
            <g key={gi}>
              {hovered && <rect x={padL + gi * groupW} y={padT} width={groupW} height={innerH} fill="rgba(255,255,255,0.04)" />}
              {series.map((s, si) => {
                const v = Number(row[s.key]) || 0;
                if (v <= 0) return null;
                const bh = innerH * (v / niceMax);
                const bx = gx + si * barW;
                const by = padT + innerH - bh;
                return (
                  <rect key={s.key} x={bx} y={by} width={barW} height={bh} rx={Math.min(4, barW / 2)} ry={Math.min(4, barW / 2)} fill={s.color} />
                );
              })}
              <text x={padL + gi * groupW + groupW / 2} y={height - 6} fill="var(--aa-text3)" fontSize="10" textAnchor="middle" fontFamily="Inter,system-ui,sans-serif">{row.name}</text>
            </g>
          );
        })}
      </svg>

      {/* Tooltip */}
      {hover && data?.[hover.idx] && (
        <div style={{
          position:"absolute", left: Math.min(w - 130, Math.max(0, hover.x + 8)), top: Math.max(0, hover.y - 56),
          background:"var(--aa-bg2)", border:"1px solid var(--aa-border2)", borderRadius:10, padding:"7px 10px",
          fontSize:11, fontFamily:"Inter,system-ui,sans-serif", color:"var(--aa-text)", pointerEvents:"none",
          minWidth:120, boxShadow:"0 2px 8px rgba(0,0,0,.25)", zIndex:1,
        }}>
          <div style={{ fontWeight:700, marginBottom:3 }}>{data[hover.idx].name}</div>
          {series.map(s => (
            <div key={s.key} style={{ display:"flex", justifyContent:"space-between", gap:8, lineHeight:1.5 }}>
              <span style={{ color: s.color }}>{s.key}</span>
              <span>{fmtT(Number(data[hover.idx][s.key]) || 0)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function niceCeil(n) {
  if (n <= 0) return 1;
  const pow = Math.pow(10, Math.floor(Math.log10(n)));
  const norm = n / pow;
  let nice;
  if (norm <= 1) nice = 1;
  else if (norm <= 2) nice = 2;
  else if (norm <= 5) nice = 5;
  else nice = 10;
  return nice * pow;
}
