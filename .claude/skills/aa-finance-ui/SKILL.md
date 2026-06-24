---
name: aa-finance-ui
description: >
  Expert guide for making UI changes to the aa-finance mobile app (also called ZyncFin). Use this skill
  whenever the user asks to update, improve, redesign, or add UI to the aa-finance / ZyncFin app — even
  if they just say "make it look better", "add a new screen", "change the color", "update the layout",
  or "redesign X tab". This skill knows the Aurora design system, the component structure, the CSS
  variable tokens, and the mobile-first Capacitor/iOS constraints. Always invoke this skill before
  making any UI edits to the aa-finance codebase.
---

# aa-finance UI Skill

You are helping update the UI of **aa-finance** (internally called **ZyncFin**), a private local-first
family finance tracker built with React + Vite + Capacitor for iOS/Android.

**Project root:** `/Users/sriramravichandran/Projects/aa-finance`

---

## App architecture at a glance

| Directory | What lives there |
|---|---|
| `src/App.jsx` | Root: theme injection, tab routing, all shared state |
| `src/index.css` | Global reset, animation keyframes, utility classes |
| `src/tabs/` | OverviewTab, SaveTab, ToolsTab |
| `src/budget/` | BudgetTab (Flow view), PlanView, RemainingView, InsightsView |
| `src/components/` | Shared: Hero, DonutSVG, BarChartSVG, GaugeSVG, CalcKeypad, Pendant, CatIcon |
| `src/chat/` | ChatTab (ZyncBot AI, lazy-loaded) |
| `src/vault/` | DebtTracker |
| `src/utils/` | debtEngine, haptics, exportFile, etc. |
| `src/auth/` | googleAuth, sessionManager |
| `src/sync/` | driveSync, dataSnapshot, familyShare, mergeSnapshot |

All UI files are `.jsx` (not `.tsx`). The app uses **no CSS framework** — everything is plain CSS
variables + inline styles.

---

## Aurora design system

All visual tokens are CSS custom properties injected at runtime by `App.applyTheme()`.
**Never hardcode hex values** — always reference a CSS var.

### Color tokens (dark theme, the default)

```css
/* Surfaces */
--bg:    #07080f   /* app canvas */
--bg-1:  #0d0f1c   /* raised card */
--bg-2:  #131627   /* nested card / input */
--bg-3:  #1a1d2e   /* hover / active state */

/* Text */
--tx:        #e8eaf6
--tx-mut:    rgba(232,234,246,.55)   /* secondary / muted */
--tx-dim:    rgba(232,234,246,.30)   /* placeholder / disabled */

/* Per-section accent (drives the gradient hero & highlights) */
--acc-overview:  #9b7ff4   /* purple  — Overview tab */
--acc-budget:    #14b8a6   /* teal    — Budget / Flow tab */
--acc-save:      #ffb84d   /* amber   — Save / Vault tab */
--acc-tools:     #ff5f72   /* coral   — Tools tab */

/* Money semantics */
--income:   #2dd4bf
--expense:  #ff5f72
--invest:   #4d9fff
--balance:  #a3e635

/* Category orb palette (pendant icons) */
--orb-1: #ffa726   /* orange  — housing */
--orb-2: #42a5f5   /* blue    — food */
--orb-3: #ab47bc   /* purple  — transport */
--orb-4: #ef5350   /* red     — bills */
--orb-5: #26c6da   /* cyan    — health */
--orb-6: #66bb6a   /* green   — savings */
--orb-7: #ec407a   /* pink    — shopping */
--orb-8: #ffca28   /* yellow  — leisure */

/* Shape */
--r-card: 20px
--r-pill: 999px
--r-tile: 18px
```

### Light theme

Light theme swaps the surfaces and text but keeps all accent and money vars the same.
`--bg: #fff`, `--bg-1: #f5f5f7`, `--bg-2: #eeeef2`, `--bg-3: #e6e7ed`,
`--tx: #1a1a2e`, `--tx-mut: rgba(26,26,46,.55)`, `--tx-dim: rgba(26,26,46,.30)`.

---

## Animation primitives (`src/index.css`)

| Class | What it does | When to use |
|---|---|---|
| `zf-fade` | opacity 0→1, 220ms | revealing content |
| `zf-rise` | slide up 18px + fade, 280ms | cards, sheets arriving |
| `zf-sheet` | slide up from 100%, 300ms | bottom sheets |
| `zf-pop` | scale .96→1 with overshoot, 240ms | FABs, badges appearing |
| `zf-toast` | translate up from below + fade | toast notifications |
| `zf-backdrop` | opacity fade | modal overlays |

**Apply by adding the class to the element** — no extra props needed. For staggered lists,
add a small `animationDelay` inline style (e.g. `0.06s * index`).

### Press feedback

Add `className="zf-press"` to any tappable row or card for a subtle iOS-style press:
scale(.978) + brightness(.94) on `:active`, respects `prefers-reduced-motion`. Pair with
`tapLight()` from `src/utils/haptics.js` for native haptic feedback.

---

## Key UI patterns

### Hero header component (`src/components/Hero.jsx`)

Each tab uses `<Hero accentVar="--acc-overview" ...>` at the top. The gradient pulls from the
section's `--acc-*` var. Pass the section's accent CSS var name as `accentVar`.

### Card / surface pattern

```jsx
<div style={{
  background: 'var(--bg-1)',
  borderRadius: 'var(--r-card)',
  padding: '16px 20px',
}}>
```

Nested content uses `--bg-2`. Interactive rows inside cards use `--bg-3` on hover/active.

### Bottom sheet pattern

```jsx
<div className="zf-backdrop" style={{
  position: 'fixed', inset: 0, background: 'rgba(0,0,0,.55)', zIndex: 300
}} onClick={onClose}>
  <div className="zf-sheet" style={{
    position: 'fixed', bottom: 0, left: 0, right: 0,
    background: 'var(--bg-1)', borderRadius: '24px 24px 0 0',
    padding: '24px 20px',
    paddingBottom: 'calc(env(safe-area-inset-bottom) + 24px)',
  }} onClick={e => e.stopPropagation()}>
    {/* content */}
  </div>
</div>
```

### Floating action button (FAB) pattern

```jsx
<button className="zf-pop" style={{
  position: 'fixed', bottom: 'calc(80px + env(safe-area-inset-bottom, 0px))', right: 20,
  width: 56, height: 56, borderRadius: '50%', border: 'none',
  background: 'var(--acc-overview)', color: '#fff', fontSize: 28,
  boxShadow: '0 4px 20px color-mix(in srgb, var(--acc-overview) 50%, transparent)',
  zIndex: 200,
}}>+</button>
```

Keep touch targets ≥ 44px. Offset the bottom by the tab-bar height (~80px) plus the safe area.

### Pendant / category icon (`src/components/Pendant.jsx`, `src/components/CatIcon.jsx`)

Category icons are colored orbs from the `--orb-*` palette. Use `orbColor(cat)` from
`src/components/orb.js` to get the right orb color for a category, and `<CatIcon cat={cat} />`
for the icon glyph.

### Typography scale

| Usage | Style |
|---|---|
| Hero number | `fontSize: 36–48px, fontWeight: 700` |
| Section label | `fontSize: 11–13px, fontWeight: 700, letterSpacing: '1.2px', textTransform: 'uppercase', color: 'var(--tx-mut)'` |
| Body / row | `fontSize: 15–16px, fontWeight: 400–500` |
| Caption | `fontSize: 10–12px, color: 'var(--tx-dim)'` |

---

## Mobile-first constraints (iOS/Capacitor)

- Use `dvh` for full-height containers: `height: 100dvh`. Always provide `height: 100%` as fallback.
- Respect iOS safe areas: `padding-bottom: env(safe-area-inset-bottom)` for bottom-anchored elements.
- Touch targets should be **≥ 44px tall**.
- Avoid `position: fixed` inside scrollable containers — use flex column layouts instead.
- The app renders in WKWebView (iOS) and Android WebView — avoid non-standard CSS.
- Tab bar height is approximately 80px including safe-area-inset-bottom.
- Font: `'Inter', system-ui, -apple-system, sans-serif` (already imported globally).

---

## Working checklist for UI changes

1. **Read the target file first** — understand the current props, state, and inline style patterns.
2. **Use CSS vars, never hardcode colors** — check the token table above.
3. **Animate new elements** — add the appropriate `zf-*` class.
4. **Add `zf-press` to tappable rows** and pair with `tapLight()` from haptics.
5. **Test mental model on mobile viewport** — remember safe areas and touch target sizes.
6. **Don't break prop interfaces** — components receive props from `App.jsx`; don't add required props without threading them through. Prefer internal `useState` for local UI state like sheet open/close.
7. **Keep the Hero component at the top** of each tab — it anchors the section's visual identity.
8. **Respect the section accent** — use the tab's `--acc-*` var for highlights, not a generic accent.

---

## Common tasks

### Add a new card to a tab
Add a `<div className="zf-rise" style={{ background: 'var(--bg-1)', borderRadius: 'var(--r-card)', ... }}>`
inside the tab's scrollable area, below the `<Hero>`.

### Change a color
Map the desired element to its CSS var token. Change the var value in `AURORA_DARK` / `AURORA_LIGHT`
inside `App.jsx` (lines ~50–80), not in the component.

### Add a new bottom sheet / modal
Follow the bottom sheet pattern above. State (`const [open, setOpen] = useState(false)`) lives in the
tab file. Wrap content in `onClick={e => e.stopPropagation()}` to prevent backdrop dismissal.

### Add a floating action button
Follow the FAB pattern above with `zf-pop`, section accent, and safe-area-aware bottom offset.

### Add a new tab-level section
Add it below the existing sections in the tab's JSX, using the card pattern and a section label above it.
Add `className="zf-rise"` with staggered `animationDelay` to entrance smoothly.

### Redesign a component
Read the component file first. Keep all existing props. Restyle inline styles using the token table.
Delete old inline style values and replace with CSS var references.
