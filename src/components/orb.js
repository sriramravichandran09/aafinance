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

export function catEmoji(cat) {
  const i = cat?.i;
  if (!i) return "💠";
  if (CAT_EMOJI[i]) return CAT_EMOJI[i];
  // a non-alphabetic value means the user stored a literal emoji
  if (!/^[a-z]+$/i.test(i)) return i;
  return "💠";
}
