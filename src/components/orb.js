// Category-icon → orb color mapping. Pure module (no App import) so components stay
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
