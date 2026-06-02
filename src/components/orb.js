// Category-icon → orb color + emoji mapping. Pure module (no App import) so components stay
// free of circular dependencies and remain unit/SSR testable.

export const ORB_FOR_ICON = {
  home:1, building:1,
  cart:2, fork:2,
  car:3, plane:3,
  bolt:4, card:4,
  shield:5, heart:5,
  coin:6, plus:6, trending:6,
  package:7, gift:7,
  user:8, landmark:8, key:8, lock:8,
};

export const ORB_VARS = [
  "var(--orb-1)","var(--orb-2)","var(--orb-3)","var(--orb-4)",
  "var(--orb-5)","var(--orb-6)","var(--orb-7)","var(--orb-8)",
];

export function orbColor(cat) {
  const idx = ORB_FOR_ICON[cat?.i] || ((cat?.k?.length || 0) % 8) + 1;
  return ORB_VARS[(idx - 1) % 8];
}

// Icon-code → emoji. Predefined categories store a short code in `cat.i`
// (e.g. "home", "cart"); custom categories store an emoji directly.
export const CAT_EMOJI = {
  user:"🧑", building:"🏢", users:"👨‍👩‍👧",
  home:"🏠", cart:"🛒", fork:"🍴",
  car:"🚗", plane:"✈️",
  bolt:"⚡", card:"💳",
  shield:"🛡️", heart:"❤️", health:"🏥",
  coin:"🪙", plus:"➕", trending:"📈", chart:"📊",
  package:"📦", gift:"🎁", file:"📄",
  landmark:"🏛️", key:"🔑", lock:"🔒",
};

// Name-keyword → emoji, checked in order (most specific first). Lets the blueprint's
// named accounts (Car Extra EMI 🚀, Indian Stocks 🐂, etc.) get a distinct glyph even
// when the underlying icon code is generic.
const NAME_KEYWORDS = [
  ["car extra","🚀"], ["car emi","🚗"], ["car loan","🚗"], ["car insurance","🛡️"],
  ["mortgage","🏠"], ["rent","🏠"], ["hydro","🔌"], ["day care","🧸"], ["daycare","🧸"],
  ["debit","💵"], ["credit card","💳"],
  ["emp contrib","🏢"], ["cra","🍁"], ["other inc","⚡"],
  ["tfsa","🛡️"], ["fhsa","🔑"], ["rrsp","🎯"], ["profit shar","🤝"],
  ["indian stock","🐂"], ["canada stock","📈"], ["stock","📈"],
  ["saving","🏦"], ["chitti","👶"], ["gold","🪙"], ["pension","⏳"],
  ["ppf","📅"], ["lic","📜"], ["blr","🗺️"], ["plot","🗺️"], ["real estate","🗺️"],
  ["salary","💼"], ["loan","📉"], ["misc","📦"], ["insurance","🛡️"],
];

export function catEmoji(cat) {
  const name = (cat?.n || "").toLowerCase();
  for (const [kw, emo] of NAME_KEYWORDS) if (name.includes(kw)) return emo;
  const i = cat?.i;
  if (!i) return "💠";
  if (CAT_EMOJI[i]) return CAT_EMOJI[i];
  // a non-alphabetic value means the user stored a literal emoji
  if (!/^[a-z]+$/i.test(i)) return i;
  return "💠";
}

// ── Cel-shaded icon system (CatIcon.jsx) ──────────────────────────────────────
// Resolve a category to a canonical glyph id. Mirrors catEmoji's precedence:
// name keyword → icon code → default. Name keywords map to the most expressive glyph
// (e.g. "car extra" → rocket, "rrsp" → target, "indian stock" → bull).
const NAME_KEYWORDS_ID = [
  ["car extra","rocket"], ["car emi","car"], ["car loan","car"], ["car insurance","shield"],
  ["mortgage","home"], ["rent","home"], ["hydro","plug"], ["day care","bear"], ["daycare","bear"],
  ["debit","cash"], ["credit card","card"],
  ["emp contrib","building"], ["cra","maple"], ["other inc","bolt"],
  ["tfsa","shield"], ["fhsa","key"], ["rrsp","target"], ["profit shar","handshake"],
  ["indian stock","bull"], ["canada stock","trending"], ["stock","trending"],
  ["saving","bank"], ["chitti","baby"], ["gold","coin"], ["pension","hourglass"],
  ["ppf","calendar"], ["lic","scroll"], ["blr","map"], ["plot","map"], ["real estate","map"],
  ["salary","briefcase"], ["loan","down"], ["misc","package"], ["insurance","shield"],
];

// Icon codes that are NOT themselves glyph ids (most are 1:1) get remapped here.
const CODE_TO_ID = { users:"users" };

export function catIconId(cat) {
  const name = (cat?.n || "").toLowerCase();
  for (const [kw, id] of NAME_KEYWORDS_ID) if (name.includes(kw)) return id;
  const i = cat?.i;
  if (!i) return "diamond";
  if (CODE_TO_ID[i]) return CODE_TO_ID[i];
  // structured icon code (alphabetic) maps straight to a glyph of the same name
  if (/^[a-z]+$/i.test(i)) return i;
  // literal emoji stored by the user → no vector glyph; fall back to default
  return "diamond";
}
