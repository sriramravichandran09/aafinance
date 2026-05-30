# ZyncFin 2.0 — Design & Feature Upgrade Spec

> A private, local-first family finance tracker for iPhone — now with a redesigned, Buddy-inspired UI that's cleaner, more visual, and (because of ZyncBot + E2E encryption + portfolio) more capable than Buddy itself.

This document is the **upgrade blueprint**. It keeps the existing ZyncFin architecture (React + Vite + Capacitor, Drive sync, AES-GCM encryption, family soft-lock, ZyncBot) and layers on a new visual design system + feature set inspired by the Buddy app, with several improvements that go beyond it.

---

## Part 1 — What we learned from Buddy

A competitive teardown of buddy.download's UI, and how ZyncFin should respond.

### Buddy's strengths (adopt these)

| Buddy pattern | What it does well | ZyncFin action |
|---|---|---|
| **Gradient hero header** | Teal-to-dark gradient with a big circular gauge + glanceable number ("$5,800 left to spend") | Adopt — make it themeable per section |
| **3-lens budget model** | Same month viewed as PLAN, REMAINING, INSIGHTS | Adopt — maps cleanly to our Earn/Spend/Invest data |
| **Pendant category icons** | Colored orbs "hanging" from a thin line, soft glow underneath | Adopt — far more memorable than flat list rows |
| **Donut allocation chart** | Quick proportional read of where money goes | Adopt — we already have BarChartSVG; add a DonutSVG |
| **Tools card grid** | Colorful 2-col grid, each tool = tile + title + description | Adopt — replaces our flat settings list |
| **Per-section accent color** | Overview/Budget/Wallets each have their own color | Adopt — extends our existing CSS-vars theming |
| **Daily burn insight** | "$X left to spend per day, N days remaining" | Adopt — ZyncBot already computes burn rate; surface it visually |

### Where ZyncFin already beats Buddy (keep & promote)

| Capability | Buddy | ZyncFin |
|---|---|---|
| Natural-language assistant | ❌ | ✅ **ZyncBot** (~30 intents, 98% coverage) |
| End-to-end encryption | ❌ | ✅ AES-GCM 256 + PBKDF2 |
| No backend / no data collection | ❌ (cloud) | ✅ Drive `appDataFolder`, you own the data |
| Stock portfolio + live P&L | ❌ | ✅ Yahoo Finance prices |
| Multi-currency display (base + convert) | partial | ✅ CAD base + INR convert, live FX |
| Family share with soft-lock editor | ❌ | ✅ One-editor lock, viewer overlay merge |
| Free (no premium tier) | ❌ premium upsell | ✅ fully free |

**Positioning line:** *"Everything Buddy does, plus a finance chatbot, real encryption, and your stock portfolio — and it never sends your data to anyone's server."*

---

## Part 2 — New Design System ("Aurora")

A cohesive visual language. All values are CSS variables injected at runtime (extends the existing `THEME_CSS` approach).

### 2.1 Color tokens

```css
:root {
  /* Base surfaces (dark) */
  --bg:        #07080f;   /* app background */
  --bg-1:      #0d0f1c;   /* raised card */
  --bg-2:      #131627;   /* nested card / input */
  --bg-3:      #1a1d2e;   /* hover / active */

  /* Text */
  --tx:        #e8eaf6;
  --tx-mut:    rgba(232,234,246,.55);
  --tx-dim:    rgba(232,234,246,.30);

  /* Per-section accents (themeable in Settings, like Buddy) */
  --acc-overview: #9b7ff4;   /* purple */
  --acc-budget:   #14b8a6;   /* teal  — Buddy's signature */
  --acc-save:     #ffb84d;   /* amber */
  --acc-tools:    #ff5f72;   /* coral */

  /* Money semantics */
  --income:    #2dd4bf;   /* teal-green */
  --expense:   #ff5f72;   /* coral-red */
  --invest:    #4d9fff;   /* blue */
  --balance:   #a3e635;   /* lime — Buddy uses lime for the income pendant */

  /* Category icon palette (pendant orbs) */
  --orb-1: #ffa726;  /* orange  — housing/rent */
  --orb-2: #42a5f5;  /* blue    — food/groceries */
  --orb-3: #ab47bc;  /* purple  — transport */
  --orb-4: #ef5350;  /* red     — bills */
  --orb-5: #26c6da;  /* cyan    — health */
  --orb-6: #66bb6a;  /* green   — savings */
  --orb-7: #ec407a;  /* pink    — shopping */
  --orb-8: #ffca28;  /* yellow  — fun */

  /* Radii & shadows */
  --r-card: 20px;
  --r-pill: 999px;
  --r-tile: 18px;
  --glow-orb: 0 0 18px;   /* used as: box-shadow: var(--glow-orb) <orb-color>55 */
}
```

### 2.2 The gradient hero (Buddy's signature element)

A tall header that uses the active section's accent, fading from a saturated top to the dark app bg. Houses one big glanceable number inside a circular gauge.

```css
.hero {
  background: linear-gradient(180deg,
    var(--acc-budget) 0%,
    color-mix(in srgb, var(--acc-budget) 55%, var(--bg)) 45%,
    var(--bg) 100%);
  padding: 56px 20px 32px;
  border-radius: 0 0 28px 28px;
  position: relative;
}

/* Circular gauge (SVG): an open ring ~270° with the section icon centered */
.hero-gauge { width: 200px; height: 200px; margin: 0 auto; }
.hero-number { font: 800 36px/1 var(--font); letter-spacing: -1px; }
.hero-label  { font: 700 11px/1 var(--font); letter-spacing: 1.5px;
               text-transform: uppercase; color: rgba(255,255,255,.7); }
```

The gauge ring fills proportionally (e.g. % of income still unspent). Icon in the center swaps per view: 🏠 home for Remaining, 📊 for Insights, etc.

### 2.3 Pendant category icon (the look that makes Buddy feel premium)

A colored circular orb with a thin "hanging line" above it and a soft glow beneath. Replaces flat list rows in the Remaining view.

```css
.pendant { display:flex; flex-direction:column; align-items:center; gap:6px; }
.pendant-line { width:2px; height:18px; background:rgba(255,255,255,.15); }
.pendant-orb {
  width:64px; height:64px; border-radius:50%;
  display:flex; align-items:center; justify-content:center;
  font-size:24px; color:#fff;
  background: var(--orb-1);
  box-shadow: var(--glow-orb) color-mix(in srgb, var(--orb-1) 50%, transparent);
}
.pendant-name  { font:700 10px/1 var(--font); letter-spacing:.6px;
                 text-transform:uppercase; color:var(--tx-mut); }
.pendant-value { font:700 13px/1 var(--font); color:var(--tx); }
```

In the **Plan** (edit) view, the same categories appear as flat rows with the orb shrunk to 30px on the left — compact for editing. In the **Remaining** view they bloom into full pendants — visual for glancing.

### 2.4 Tools grid (replaces flat settings list)

2-column grid of tiles. Each tile = colored rounded-square icon + title + one-line description. Tap → opens that tool.

```css
.tools-grid { display:grid; grid-template-columns:1fr 1fr; gap:12px; }
.tool-tile  { background:var(--bg-1); border-radius:var(--r-tile);
              padding:18px 16px; cursor:pointer; }
.tool-icon  { width:56px; height:56px; border-radius:16px;
              display:flex; align-items:center; justify-content:center;
              font-size:24px; margin-bottom:12px;
              box-shadow:0 4px 16px color-mix(in srgb, var(--tile-color) 40%, transparent); }
.tool-title { font:700 15px var(--font); margin-bottom:4px; }
.tool-desc  { font:400 12px/1.5 var(--font); color:var(--tx-mut); }
```

---

## Part 3 — New navigation & screen model

### 3.1 Bottom tab bar (4 tabs, Buddy-style)

```
┌─────────┬─────────┬─────────┬─────────┐
│ Overview│  Budget │   Save  │  Tools  │
│   👁     │    ◐    │    ♥    │    💼   │
└─────────┴─────────┴─────────┴─────────┘
```

- **Overview** — dashboard: net worth, portfolio, this-month snapshot, ZyncBot launcher
- **Budget** — the 3-lens monthly view (Plan / Remaining / Insights)
- **Save** — investments, goals, RRSP/TFSA/FHSA limit tracking, savings rate
- **Tools** — the card grid (categories, export, recurring, reminders, passcode, sync, etc.)

Floating **ZyncBot** button stays bottom-right, above the tab bar.

### 3.2 Budget tab — three lenses (the core Buddy interaction)

A pill toggle at the top of the Budget tab: **PLAN · REMAINING · INSIGHTS**

**PLAN** — what you intend to earn/spend/invest this month
- Donut at top: total planned expenses + "$X left to budget"
- Sections (Earn / Spend / Invest) as collapsible cards
- Each category = flat row, tap to edit with the `=1500+2500` calculator
- "+ Add category" per section, "New section" at the bottom

**REMAINING** — what's left after actuals
- Gradient hero with circular gauge: "$X LEFT TO SPEND"
- Sections show pendant orbs with "$X left" under each
- Color shifts: green when under budget, coral when over

**INSIGHTS** — analysis
- **Daily budget** card: "N days remaining · $X/day left to spend"
- **Budget breakdown**: Income $used/$planned, Savings, Fixed expenses — with colored squares
- **6-month trend** (existing BarChartSVG)
- **Savings rate** vs the 20% rule (ZyncBot already computes this)
- **Who-earns-more / whose-TFSA-is-bigger** comparison (family mode)

### 3.3 Month navigator

Rounded dark pill, centered, with chevrons: `‹  May 2026  ›`. Swipe left/right on the content area also changes month.

---

## Part 4 — Feature upgrades (to match + beat Buddy)

### 4.1 Adopt from Buddy

- [ ] **3-lens Budget view** (Plan / Remaining / Insights)
- [ ] **Gradient hero + circular gauge** with section icon
- [ ] **Pendant category orbs** with glow, in Remaining view
- [ ] **Donut allocation chart** (new `DonutSVG.jsx`, same lightweight approach as BarChartSVG)
- [ ] **Tools card grid** (Connect Bank*, Wallets, Categories, Reminders, Widgets, Export CSV, Passcode, Recurring, Reset, Contact)
- [ ] **Per-section accent color** picker in Settings (Overview/Budget/Save/Tools)
- [ ] **Daily burn rate** card in Insights
- [ ] **Icon picker** per category (pick orb color + emoji/glyph)
- [ ] **Recurring transactions** — auto-fill known monthly entries (rent, salary, EMIs) at month rollover
- [ ] **Reminders** — local notifications ("you usually log hydro by the 5th")
- [ ] **CSV export** (in addition to existing JSON backup)
- [ ] **Home-screen widgets** (iOS WidgetKit — net worth / left-to-spend)

\* *Connect Bank: Buddy uses Plaid-style aggregation. For a local-first, no-backend app this is the one feature to skip or make optional — bank aggregation requires a server and breaks the privacy promise. Recommend leaving it out and leaning into "manual + ZyncBot quick-entry is faster anyway."*

### 4.2 ZyncFin-only advantages to promote harder

- [ ] **ZyncBot front and center** — put the launcher in the Overview hero, not just a floating button. Add quick-chips: "Add expense", "How am I doing?", "Max out RRSP".
- [ ] **Portfolio tab polish** — donut allocation by holding, live P&L, per-holding sparkline.
- [ ] **Goal tracking** with progress rings ("$50k house down-payment by Dec").
- [ ] **Net-worth-over-time** line chart (assets − liabilities across months).
- [ ] **Encrypted family sharing** — surface a small lock badge so users *see* it's E2E encrypted (trust signal Buddy can't match).

### 4.3 New "even better than Buddy" ideas

- [ ] **ZyncBot voice input** — tap mic, say "rent twenty three hundred", it logs it.
- [ ] **Smart month rollover** — at month start, ZyncBot asks "Same as last month? I'll pre-fill rent, salary, EMIs." One tap to confirm.
- [ ] **Savings streaks** — gentle gamification: "3 months in a row above 20% savings rate 🔥".
- [ ] **Couple split view** — toggle any total between "Combined / Mine / Partner's".
- [ ] **What-if simulator** — "If I cut dining by $200/mo, I hit my goal 2 months sooner."

---

## Part 5 — Component build list

New/changed components, all in the existing lightweight (no heavy libs) style:

```
src/
  components/
    Hero.jsx            # NEW — gradient header + circular gauge (SVG)
    GaugeSVG.jsx        # NEW — open-ring progress gauge
    DonutSVG.jsx        # NEW — allocation donut (hand-rolled, no recharts)
    Pendant.jsx         # NEW — hanging orb category icon
    SectionCard.jsx     # NEW — collapsible Earn/Spend/Invest card
    ToolsGrid.jsx       # NEW — 2-col colorful tool tiles
    IconPicker.jsx      # NEW — orb color + glyph picker for categories
    BarChartSVG.jsx     # KEEP — already exists
  budget/
    PlanView.jsx        # NEW — edit/plan lens
    RemainingView.jsx   # NEW — pendant glance lens
    InsightsView.jsx    # NEW — daily burn + breakdown + trends
  theme/
    sectionThemes.js    # NEW — per-section accent management
```

Everything else (App.jsx routing, auth/, sync/, chat/) stays — this is a **view-layer upgrade**, not an architecture change. The Drive sync, encryption, family soft-lock, and ZyncBot parser are untouched.

---

## Part 6 — Implementation order (recommended)

1. **Design tokens first** — drop the new `:root` variables into `THEME_CSS`. Nothing breaks; old screens just get new colors.
2. **Hero + GaugeSVG** — build the gradient header as a standalone component, drop it on Overview.
3. **Pendant + DonutSVG** — build the two signature visuals.
4. **Budget 3-lens** — refactor the existing month view into Plan/Remaining/Insights tabs reusing your current data layer.
5. **ToolsGrid** — convert the settings/tools list into the card grid.
6. **Per-section theming** — add the color picker in Settings.
7. **New features** — recurring, reminders, CSV, widgets, then the "even better" ideas.

Each step is independently shippable — you can `npx cap sync ios && cmd+R` after any one.

---

## Part 7 — Unchanged technical foundation (reference)

Everything below is **as-is** from ZyncFin 1.0 — included so this doc is self-contained.

- **Stack:** React 19 + Vite 8, Capacitor 8 (iOS), `@capgo/capacitor-social-login` (Google), `@aparajita/capacitor-biometric-auth` (Face ID), `@capacitor/preferences` (Keychain KV), Web Crypto (AES-GCM + PBKDF2). No recharts, no backend.
- **Auth:** Google Sign-In only; Face ID quick-unlock after first sign-in.
- **Solo sync:** per-user `localStorage` keys → 30s debounced upload to Drive `appDataFolder` as `zyncfin-snapshot.json`; conflict modal on divergent login.
- **Family sync:** `ZyncFin-Family.json` in owner's Drive, shared via Drive ACL; AES-GCM encrypted (PBKDF2, salt = fileId); soft-lock single editor with 30-min auto-expiry; viewer-edits overlay merge; auto-pull 5 min / auto-push 10s while holding lock.
- **ZyncBot:** rule-based parser, ~30 intents, fuzzy typo correction, multi-turn slot dialogs, smart fallback. 98.1% coverage on the 103-query stress set. Regenerate corpus: `node scripts/generate-bot-dataset.mjs --me sri --spouse saru`.
- **iOS install (no App Store):** Xcode personal team signing, bundle `com.zyncfin.app`, trust profile, re-sign every 7 days.
- **Google Cloud setup:** enable Drive API; OAuth consent (External/Testing); scopes `openid email profile drive.appdata drive.file`; iOS + Web client IDs in `.env`.

---

## Part 8 — Honest verdict

Buddy's UI is genuinely well done — the gradient hero, pendant icons, and 3-lens budget are worth copying. But Buddy is a **cloud app with a premium upsell and bank aggregation**. ZyncFin's edge is the opposite: **private by design, free, encrypted, with a finance chatbot and live portfolio Buddy doesn't have.**

So the goal isn't to clone Buddy — it's to **borrow its visual polish** and pair it with the features that make ZyncFin fundamentally more trustworthy and more capable. Do Parts 2–4 and ZyncFin doesn't just look as good as Buddy; it out-features it while keeping every byte of data on the user's own device.
