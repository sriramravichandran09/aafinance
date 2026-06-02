// CatIcon — cel-shaded anime icon system for category glyphs.
//
// Style: bold ink outline + flat white fill + ONE darker shadow band (the cel "shade"),
// designed to sit on the colored category orbs (the orb still carries the grouping colour).
// All glyphs live on a 32×32 grid. Resolution (name keyword / icon code → glyph id) is in
// orb.js via catIconId(), so this component stays a pure renderer.
//
// Replaces the old emoji glyphs returned by catEmoji().

import { catIconId } from "./orb.js";

// Shorthands ─ ink outline + white fill come from the parent <g>; shade paths paint a
// translucent dark band for the cel-shaded depth.
const SHADE = { fill: "#0c0e18", stroke: "none", opacity: 0.16 };
const NEON  = { fill: "none", stroke: "#9b7ff4", strokeWidth: 1, opacity: 0.55 };

// Each entry returns the glyph body (outline+white from the wrapping <g>).
const GLYPHS = {
  coin: (
    <>
      <circle cx="16" cy="16" r="11" />
      <path d="M16 5 a11 11 0 0 1 0 22 a11 11 0 0 0 0 -22" {...SHADE} />
      <circle cx="16" cy="16" r="7" fill="none" />
      <path d="M16 11 v10 M13.5 13 h4.2 a1.6 1.6 0 0 1 0 3.2 h-3.4 a1.6 1.6 0 0 0 0 3.2 h4.2" fill="none" strokeWidth="1.4" />
    </>
  ),
  cash: (
    <>
      <rect x="4" y="9" width="24" height="14" rx="2.5" />
      <path d="M4 23 h24 v-3 a3 3 0 0 1 -3 3 h-21" {...SHADE} />
      <circle cx="16" cy="16" r="3.4" fill="none" />
      <circle cx="8" cy="16" r="1" stroke="none" /><circle cx="24" cy="16" r="1" stroke="none" />
    </>
  ),
  home: (
    <>
      <path d="M5 16 L16 6 L27 16 L27 27 L5 27 Z" />
      <path d="M16 6 L27 16 L27 27 L18 27 Z" {...SHADE} />
      <path d="M5 16 L16 6 L27 16" fill="none" />
      <rect x="13" y="19" width="6" height="8" />
    </>
  ),
  building: (
    <>
      <rect x="7" y="5" width="18" height="22" rx="1.5" />
      <path d="M25 5 v22 h-5 V5 Z" {...SHADE} />
      <g fill="#0c0e18" stroke="none" opacity=".55">
        <rect x="10.5" y="9" width="3" height="3"/><rect x="15" y="9" width="3" height="3"/><rect x="19.5" y="9" width="3" height="3"/>
        <rect x="10.5" y="14" width="3" height="3"/><rect x="15" y="14" width="3" height="3"/><rect x="19.5" y="14" width="3" height="3"/>
      </g>
      <rect x="13.5" y="21" width="5" height="6" />
    </>
  ),
  bank: (
    <>
      <path d="M16 4 L28 11 H4 Z" />
      <rect x="6" y="11" width="20" height="13" />
      <path d="M16 4 L28 11 h-4 L16 6.6 Z M26 11 v13 h-4 V11 Z" {...SHADE} />
      <g fill="none"><line x1="9" y1="13" x2="9" y2="23"/><line x1="14" y1="13" x2="14" y2="23"/><line x1="18" y1="13" x2="18" y2="23"/><line x1="23" y1="13" x2="23" y2="23"/></g>
      <rect x="4" y="24" width="24" height="3.5" rx="1" />
    </>
  ),
  landmark: (
    <>
      <path d="M16 4 L28 11 H4 Z" />
      <g fill="none"><line x1="9" y1="13" x2="9" y2="22"/><line x1="14" y1="13" x2="14" y2="22"/><line x1="18" y1="13" x2="18" y2="22"/><line x1="23" y1="13" x2="23" y2="22"/></g>
      <rect x="4" y="24" width="24" height="3.5" rx="1" />
      <path d="M16 4 L28 11 h-5 L16 6.4 Z" {...SHADE} />
    </>
  ),
  car: (
    <>
      <path d="M4 20 L6 14 Q7 12 10 12 H22 Q25 12 26 14 L28 20 V23 H4 Z" />
      <path d="M16 12 H22 Q25 12 26 14 L28 20 V23 H16 Z" {...SHADE} />
      <path d="M9 14 H23 L24.5 19 H7.5 Z" fill="#0c0e18" stroke="none" opacity=".5" />
      <circle cx="10" cy="23" r="3" /><circle cx="22" cy="23" r="3" />
    </>
  ),
  rocket: (
    <>
      <path d="M16 3 Q23 9 23 18 L20 22 H12 L9 18 Q9 9 16 3 Z" />
      <path d="M16 3 Q23 9 23 18 L20 22 H16 Z" {...SHADE} />
      <circle cx="16" cy="13" r="2.6" fill="none" />
      <path d="M12 22 L8 27 L11 23 Z M20 22 L24 27 L21 23 Z" />
      <path d="M14 22 q2 4 4 0" fill="#ff5f72" stroke="none" />
    </>
  ),
  plane: (
    <>
      <path d="M3 18 L29 8 L24 14 L14 17 L11 26 L9 19 Z" />
      <path d="M29 8 L24 14 L14 17 Z" {...SHADE} />
    </>
  ),
  cart: (
    <>
      <path d="M4 6 H8 L11 19 H24 L27 10 H10" fill="none" strokeWidth="1.6" />
      <circle cx="12" cy="24" r="2.2" /><circle cx="22" cy="24" r="2.2" />
      <path d="M11 12 H25 L23.5 18 H12 Z" {...SHADE} opacity=".4" />
    </>
  ),
  fork: (
    <>
      <path d="M9 4 V12 Q9 15 12 15 V28 M9 4 V10 M12 4 V10" fill="none" strokeWidth="1.5" />
      <path d="M21 4 Q25 5 25 11 Q25 14 22 14 V28" fill="none" strokeWidth="1.5" />
    </>
  ),
  bolt: (
    <>
      <path d="M17 3 L7 18 H14 L13 29 L24 13 H16 Z" />
      <path d="M17 3 L16 13 H24 L13 29 Z" {...SHADE} />
    </>
  ),
  plug: (
    <>
      <path d="M11 4 V10 M21 4 V10" fill="none" strokeWidth="1.8" />
      <path d="M8 10 H24 V14 Q24 20 16 20 Q8 20 8 14 Z" />
      <path d="M16 10 H24 V14 Q24 20 16 20 Z" {...SHADE} />
      <path d="M16 20 V28" fill="none" strokeWidth="1.8" />
    </>
  ),
  card: (
    <>
      <rect x="4" y="8" width="24" height="16" rx="3" />
      <path d="M28 11 V21 a3 3 0 0 1 -3 3 H16 V8 H25 a3 3 0 0 1 3 3" {...SHADE} />
      <rect x="4" y="12" width="24" height="3.5" stroke="none" fill="#0c0e18" opacity=".55" />
      <rect x="8" y="19" width="7" height="2.4" stroke="none" fill="#0c0e18" opacity=".4" />
    </>
  ),
  shield: (
    <>
      <path d="M16 3 L27 7 V15 Q27 24 16 29 Q5 24 5 15 V7 Z" />
      <path d="M16 3 L27 7 V15 Q27 24 16 29 Z" {...SHADE} />
      <path d="M11 16 L15 20 L21 11" fill="none" strokeWidth="1.8" />
    </>
  ),
  heart: (
    <>
      <path d="M16 27 C4 18 5 8 12 8 Q16 8 16 12 Q16 8 20 8 C27 8 28 18 16 27 Z" />
      <path d="M16 12 Q16 8 20 8 C27 8 28 18 16 27 Z" {...SHADE} />
    </>
  ),
  health: (
    <>
      <rect x="5" y="5" width="22" height="22" rx="5" />
      <path d="M27 10 V22 a5 5 0 0 1 -5 5 H10 Z" {...SHADE} />
      <path d="M16 10 V22 M10 16 H22" fill="none" stroke="#ff5f72" strokeWidth="3" />
    </>
  ),
  trending: (
    <>
      <path d="M4 22 L13 13 L18 18 L27 7" fill="none" strokeWidth="2" />
      <path d="M20 7 H27 V14" fill="none" strokeWidth="2" />
    </>
  ),
  chart: (
    <>
      <rect x="5" y="16" width="5" height="11" /><rect x="13.5" y="9" width="5" height="18" /><rect x="22" y="12" width="5" height="15" />
      <path d="M8 16 v11 M16.5 9 v18 M25 12 v15" stroke="none" />
      <g {...SHADE}><rect x="8" y="16" width="2" height="11"/><rect x="16.5" y="9" width="2" height="18"/><rect x="25" y="12" width="2" height="15"/></g>
    </>
  ),
  down: (
    <>
      <path d="M4 9 L13 18 L18 13 L27 22" fill="none" strokeWidth="2" />
      <path d="M27 15 V22 H20" fill="none" strokeWidth="2" />
    </>
  ),
  bull: (
    <>
      <path d="M8 8 Q4 6 3 10 Q6 11 8 12 M24 8 Q28 6 29 10 Q26 11 24 12" />
      <path d="M8 9 Q8 22 16 25 Q24 22 24 9 Q20 12 16 12 Q12 12 8 9 Z" />
      <path d="M16 12 Q20 12 24 9 Q24 22 16 25 Z" {...SHADE} />
      <circle cx="12.5" cy="16" r="1.3" stroke="none" /><circle cx="19.5" cy="16" r="1.3" stroke="none" />
      <path d="M13 21 q3 2 6 0" fill="none" strokeWidth="1.4" />
    </>
  ),
  package: (
    <>
      <path d="M16 4 L28 10 V22 L16 28 L4 22 V10 Z" />
      <path d="M16 16 L28 10 V22 L16 28 Z" {...SHADE} />
      <path d="M4 10 L16 16 L28 10 M16 16 V28" fill="none" />
      <path d="M10 7 L22 13" fill="none" stroke="#0c0e18" opacity=".4" />
    </>
  ),
  gift: (
    <>
      <rect x="5" y="12" width="22" height="15" rx="2" />
      <rect x="4" y="8" width="24" height="5" rx="1.5" />
      <path d="M16 8 Q11 8 11 5 Q14 5 16 8 Q18 5 21 5 Q21 8 16 8 Z" />
      <path d="M16 8 V27" fill="none" stroke="#ff5f72" strokeWidth="2.4" />
      <path d="M27 13 V27 H16 V13 Z" {...SHADE} opacity=".12" />
    </>
  ),
  file: (
    <>
      <path d="M8 4 H19 L25 10 V28 H8 Z" />
      <path d="M19 4 L25 10 H19 Z" {...SHADE} />
      <g fill="none" strokeWidth="1.4"><line x1="12" y1="14" x2="21" y2="14"/><line x1="12" y1="18" x2="21" y2="18"/><line x1="12" y1="22" x2="18" y2="22"/></g>
    </>
  ),
  scroll: (
    <>
      <path d="M8 6 Q8 4 11 4 H23 Q26 4 26 7 V24 Q26 27 23 27 H10 Q8 27 8 24" />
      <path d="M23 4 Q26 4 26 7 V24 Q26 27 23 27 Z" {...SHADE} />
      <path d="M8 6 Q5 6 5 9 Q5 11 8 11" fill="none" />
      <g fill="none" strokeWidth="1.3"><line x1="12" y1="11" x2="22" y2="11"/><line x1="12" y1="15" x2="22" y2="15"/><line x1="12" y1="19" x2="19" y2="19"/></g>
    </>
  ),
  calendar: (
    <>
      <rect x="5" y="6" width="22" height="21" rx="2.5" />
      <path d="M5 11 H27 V24 a3 3 0 0 1 -3 3 H8 Z" {...SHADE} opacity=".1" />
      <path d="M5 11 H27" fill="none" />
      <path d="M10 3 V8 M22 3 V8" fill="none" strokeWidth="1.8" />
      <g fill="#0c0e18" stroke="none" opacity=".5"><rect x="9" y="15" width="3" height="3"/><rect x="14.5" y="15" width="3" height="3"/><rect x="20" y="15" width="3" height="3"/></g>
    </>
  ),
  hourglass: (
    <>
      <path d="M7 4 H25 M7 28 H25" fill="none" strokeWidth="2" />
      <path d="M9 4 Q9 13 16 16 Q23 13 23 4 M9 28 Q9 19 16 16 Q23 19 23 28" />
      <path d="M16 16 Q23 13 23 4 H16 Z" {...SHADE} />
      <path d="M12 24 Q16 21 20 24 Z" fill="#ffb84d" stroke="none" />
    </>
  ),
  target: (
    <>
      <circle cx="16" cy="16" r="12" />
      <path d="M16 4 a12 12 0 0 1 0 24 a12 12 0 0 0 0 -24" {...SHADE} />
      <circle cx="16" cy="16" r="7.5" fill="none" />
      <circle cx="16" cy="16" r="3" fill="#ff5f72" stroke="none" />
    </>
  ),
  key: (
    <>
      <circle cx="10" cy="10" r="6" />
      <circle cx="10" cy="10" r="2.4" fill="none" />
      <path d="M14 14 L26 26 M22 22 L25 19 M19 19 L23 23" fill="none" strokeWidth="2" />
      <path d="M10 4 a6 6 0 0 1 0 12 a6 6 0 0 0 0 -12" {...SHADE} />
    </>
  ),
  lock: (
    <>
      <rect x="6" y="13" width="20" height="15" rx="3" />
      <path d="M10 13 V9 a6 6 0 0 1 12 0 v4" fill="none" strokeWidth="2" />
      <path d="M26 16 V25 a3 3 0 0 1 -3 3 H16 V13 H23 a3 3 0 0 1 3 3" {...SHADE} />
      <circle cx="16" cy="19" r="2" stroke="none" /><rect x="15" y="20" width="2" height="4" stroke="none" />
    </>
  ),
  user: (
    <>
      <circle cx="16" cy="11" r="6" />
      <path d="M5 28 Q5 18 16 18 Q27 18 27 28 Z" />
      <path d="M16 5 a6 6 0 0 1 0 12 a6 6 0 0 0 0 -12 M16 18 Q27 18 27 28 H16 Z" {...SHADE} />
    </>
  ),
  users: (
    <>
      <circle cx="11" cy="11" r="5" />
      <circle cx="22" cy="12" r="4.2" />
      <path d="M2 27 Q2 18 11 18 Q20 18 20 27 Z" />
      <path d="M19 18 Q30 18 30 27 H22" fill="none" />
      <path d="M22 7.8 a4.2 4.2 0 0 1 0 8.4 a4.2 4.2 0 0 0 0 -8.4" {...SHADE} />
    </>
  ),
  baby: (
    <>
      <circle cx="16" cy="16" r="11" />
      <path d="M16 5 a11 11 0 0 1 0 22 a11 11 0 0 0 0 -22" {...SHADE} />
      <path d="M16 6 Q12 5 13 9" fill="none" strokeWidth="1.5" />
      <circle cx="12.5" cy="16" r="1.3" stroke="none" /><circle cx="19.5" cy="16" r="1.3" stroke="none" />
      <path d="M13 20 q3 2.5 6 0" fill="none" strokeWidth="1.4" />
    </>
  ),
  bear: (
    <>
      <circle cx="9" cy="8" r="3.4" /><circle cx="23" cy="8" r="3.4" />
      <circle cx="16" cy="17" r="10" />
      <path d="M16 7 a10 10 0 0 1 0 20 a10 10 0 0 0 0 -20" {...SHADE} />
      <circle cx="12.5" cy="16" r="1.3" stroke="none" /><circle cx="19.5" cy="16" r="1.3" stroke="none" />
      <circle cx="16" cy="20" r="1.6" stroke="none" />
    </>
  ),
  maple: (
    <>
      <path d="M16 3 L18 9 L23 7 L21 12 L27 12 L22 16 L27 20 L20 19 L21 26 L16 22 L11 26 L12 19 L5 20 L10 16 L5 12 L11 12 L9 7 L14 9 Z" />
      <path d="M16 3 L18 9 L23 7 L21 12 L27 12 L22 16 L27 20 L20 19 L21 26 L16 22 Z" {...SHADE} />
    </>
  ),
  map: (
    <>
      <path d="M4 8 L12 5 L20 8 L28 5 V24 L20 27 L12 24 L4 27 Z" />
      <path d="M12 5 V24 M20 8 V27" fill="none" strokeWidth="1.3" />
      <path d="M20 8 L28 5 V24 L20 27 Z" {...SHADE} />
      <circle cx="22" cy="14" r="3" fill="#ff5f72" stroke="none" /><circle cx="22" cy="14" r="1" fill="#fff" stroke="none" />
    </>
  ),
  briefcase: (
    <>
      <rect x="4" y="11" width="24" height="15" rx="2.5" />
      <path d="M11 11 V8 a2 2 0 0 1 2 -2 H19 a2 2 0 0 1 2 2 V11" fill="none" strokeWidth="1.8" />
      <path d="M28 14 V23 a3 3 0 0 1 -3 3 H16 V11 H28 Z" {...SHADE} opacity=".1" />
      <rect x="4" y="16" width="24" height="3" stroke="none" fill="#0c0e18" opacity=".45" />
    </>
  ),
  handshake: (
    <>
      <path d="M3 12 L9 11 L16 15 L20 12 L29 13 V20 L22 21 L16 18 L11 20 L3 19 Z" />
      <path d="M16 15 L20 12 L29 13 V20 L22 21 L16 18 Z" {...SHADE} />
      <path d="M9 11 L9 19 M22 13 L22 21" fill="none" strokeWidth="1.2" />
    </>
  ),
  plus: (
    <>
      <circle cx="16" cy="16" r="12" />
      <path d="M16 4 a12 12 0 0 1 0 24 a12 12 0 0 0 0 -24" {...SHADE} />
      <path d="M16 10 V22 M10 16 H22" fill="none" strokeWidth="2.4" />
    </>
  ),
  diamond: (
    <>
      <path d="M8 5 H24 L29 12 L16 28 L3 12 Z" />
      <path d="M16 5 L24 5 L29 12 L16 28 Z" {...SHADE} />
      <path d="M3 12 H29 M8 5 L11 12 L16 28 M24 5 L21 12 L16 28" fill="none" strokeWidth="1" />
    </>
  ),
};

export default function CatIcon({ cat, code, size = 28, title }) {
  const id = code || catIconId(cat);
  const body = GLYPHS[id] || GLYPHS.diamond;
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" role="img"
      aria-label={title || id} style={{ display: "block", overflow: "visible" }}>
      <g fill="#ffffff" stroke="#0d0f1c" strokeOpacity="0.55"
         strokeWidth="1.1" strokeLinejoin="round" strokeLinecap="round">
        {body}
      </g>
    </svg>
  );
}

export { GLYPHS };
