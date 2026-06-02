# ZyncFin — Ultimate Premium Master Specification

A private family finance and cross-border wealth tracking engine for iOS. Log income, expenses, and investments month-by-month, watch your global stock portfolio with live price feeds, optimize multi-type debt payoff paths (mortgages, car loans), and interact with **ZyncBot** using natural language. Everything is end-to-end encrypted, backed up securely via your private Google Drive infrastructure, and shared seamlessly with a spouse.

Built with React 19 + Vite 8 + Capacitor 8. Designed with a premium "Liquid Glass" tactile design language inspired by elite mobile budgeting platforms, completely bypassing third-party subscription or cloud costs through serverless local-first coordination.

---

## Implementation Status (updated 2026-05-30)

**Shipped**
- Trendy tab routing: **Pulse / Flow / Vault / Hub**.
- Single-line header `[Z] ZyncFin · <Name> Finances` (FX chip + settings cog removed); workspace switcher + Face-ID indicator inline.
- Full-bleed heroes, uniform dark canvas (`--bg`), no stray side gutters.
- Gold `$` ZyncBot trigger; the "Ask ZyncBot" launcher pinned to the Pulse baseline below the charts.
- **Pulse** insights: gauge + **"In My Pocket Today"** daily-burn tile (surplus ÷ days remaining, with days-left + monthly-surplus subtitle) + savings-rate tile + 6-month vector bar chart.
- **Pulse FX mirror toggle**: INR quick-toggle row above ZyncBot launcher; shows live rate when fresh, amber `⚠ stale` badge when cached rate is not from today (`fxDate` state in App.jsx).
- **Flow**: investments stripped out; income has no budget field; expense budget is a progressive-disclosure link; **Dual-Tap** rows (name → rename modal, amount → `CalcKeypad`); **24-Hour Dopamine Buffer** (`src/components/DopamineBuffer.jsx`) with opportunity-cost framing.
- **Inline calculator keypad** (`src/components/CalcKeypad.jsx`) — slide-up, safe expression eval (no `eval`).
- **Vault**: gradient portfolio panel + **Universal Liability Tracker** (`src/vault/DebtTracker.jsx`) on the period-by-period **debt engine** (`src/utils/debtEngine.js`: variable mid-tenure rates, extra payments, prepayment simulator, SVG progress ring). Unit-tested in `scripts/test-debt.mjs` (8/8).
- **Hub**: decomposed atomic settings sheets (Categories / Personal / Currency / Family); Theme + Face ID one-tap inline toggles; category icon taxonomy (by name) in circular orbs.
- Face-ID quick-unlock with a 12-hour grace window (no prompt on every refresh).
- **Offline / guest login path**: "Use offline (no account)" secondary button on `LoginScreen`; boots as `GUEST_EMAIL = "guest@local"` — skips Google OAuth, Drive token refresh, and Face ID enroll prompt; data stays fully local.
- **ZyncBot anagram typo resilience**: `_fuzzyScore` in `ChatTab.jsx` now checks sorted-character anagrams before Levenshtein (score 0.88), fixing `"tsfa"` → TFSA and similar 4-letter transpositions that previously scored 0.50 and silently fell through.
- **ZyncBot theme control**: `"change theme to dark/light/auto"` intent branch wired; calls `onSetTheme` prop (passed from App.jsx), persists to `THEME_K`, shows toast. Falls back gracefully if prop absent.

**Pending (not yet built)**
- Remittance Strike FX ribbon — gold alert bar when live CAD/INR crosses user-defined strike (e.g., 62.10); calculates real-world remittance advantage in CAD.
- Gamified SVG goal thermometers + haptics (Vault investment rows).
- Dynamic Tax Runway Exporter — `isTaxDeductible` category flag → CRA / India IT bundles exported to Drive.
- Full `OnboardingCarousel.jsx` — horizontal momentum-paging cards for first-launch funnel (offline bypass is live on login screen; the carousel wrapper itself is not built).
- MCP adapter (`src/chat/mcpAdapter.js`) for Claude Desktop / external tool integrations.
- Append-only LWW sync (`reconcileEngine.js`) and Tailwind v4 migration — intentionally deferred to protect the working snapshot sync and avoid a large no-functional-gain rewrite.

**QA / Beta Test Findings (2026-05-30)**
- 104/104 stress tests pass (`node scripts/qa-stress-tests.mjs`): LWW merge, CalcKeypad boundaries, Drive retry protocol, AES-GCM crypto, snapshot persistence, biometric grace window, debt engine regressions.
- `BUG-LWW-01` fixed: cats[] now uses keyed-map diff (`diffCats`/`mergeCats` in `src/sync/mergeSnapshot.js`) instead of coarse array replace — concurrent category additions from two devices are both preserved.
- Node.js 25 `localStorage` stub fixed in all test scripts (force-replace unconditionally before any `load()` calls).
- Beta test identified and fixed: offline login blocked (fixed), `"tsfa"` anagram not resolved (fixed), theme intent missing in ZyncBot (fixed), "In My Pocket" metric absent (shipped), FX toggle buried in Settings (surfaced to Pulse), stale FX rate silent (amber badge added).

---

## Onboarding & First-Time Launch Experience

ZyncFin implements an automated, high-conversion visual onboarding funnel for first-time launches to ensure a frictionless introduction.

```
┌────────────────────────────────────────────────────────┐
│               ✨ Welcome to ZyncFin                    │
│                                                        │
│       [📊] Track Together, Sync Forever               │
│            Your financial journey begins here.         │
│                                                        │
│       💸 Budgeting Built for Families                  │
│            Separate scopes, unified transparency.      │
│                                                        │
│       🔒 100% Private & Serverless                     │
│            Your data belongs to your Google Drive.     │
│                                                        │
│   [  Sign In with Google  ]   [ 🌐 Run Offline Mode ]  │ ← Dual-Action Gateway
└────────────────────────────────────────────────────────┘
```

### The Interactive Carousel Funnel
- **Dynamic Onboarding Sheets**: If no local cache keys are found on app initialization, a smooth horizontal paging card carousel (`src/components/OnboardingCarousel.jsx`) activates with native-feeling momentum scrolling. 
- **The Dual-Action Gateway**: Offers a prominent primary action trigger to link a Google account for cross-device syncing, paired with an explicit alternative option button: **"Run Offline Mode"**. This local-first bypass allows the user to immediately initialize local ledger memory stores (`localStorage`) without requiring network connectivity, web configurations, or cloud credential screens.

---

## Architecture & Visual System

ZyncFin implements an ultra-responsive, card-centric design framework optimized for haptic scannability, structural consistency, and full-bleed fluid transitions across viewports.

```
┌────────────────────────────────────────────────────────┐
│  ZyncFin - Sriram Finances                             │ ← Single-Line Header Layout
├────────────────────────────────────────────────────────┤
│                 💳 In My Pocket Today                  │
│                        $142.50                         │ ← Rolling Daily Burn Velocity
├────────────────────────────────────────────────────────┤
│  OVERALL SUMMARY CAPSULED                             │
│  ┌──────────────────────────────────────────────────┐  │
│  │ 💵 Left to Spend                     $4,250.00   │  │
│  │ 📈 Total Portfolio Value            $112,450.00   │  │ ← Rounded Tactile Grid Panels
│  │ 🏆 Portfolio Yield Performance    +$12,450 (+8.2%)│  │
│  └──────────────────────────────────────────────────┘  │
├────────────────────────────────────────────────────────┤
│  SPENDS PROGRESSIVE METERS (Ours / Sri / Saru)         │
│  ┌──────────────────────────────────────────────────┐  │
│  │ 🛒 Day Care     (●) [██████████░░░░] 65%   $1,400 │  │ ← Predefined Category Icon & Progress Bar
│  │ ⚡ Hydro Bill   (●) [████░░░░░░░░░░] 32%     $150 │  │
│  └──────────────────────────────────────────────────┘  │
├────────────────────────────────────────────────────────┤
│  [📈 Pulse]     [💸 Flow]      [🔒 Vault]     [⚙️ Hub]  │ ← Fixed Native Trendy Haptic Tab Bar
└────────────────────────────────────────────────────────┘
```

### Advanced UI Subsystems
- **"Liquid Glass" Card-Centric Visuals**: The layout structures utilize rounded corners (`border-radius: 16px`), rich structural depth shadowing, and high-contrast typography markers over a clean black dark canvas. To maximize premium interface styling, the layout uses deep backdrop blur layers (`backdrop-filter: blur(24px)`) and semi-transparent panes (`rgba(255, 255, 255, 0.04)`).
- **Full-Bleed Sheet Extensions**: The color gradients of the prominent hero modules at the top of **each tab** extend all the way to the physical edges of the screen (full-bleed left and right via negative margins like `-mx-4` or explicit absolute edge pinning) instead of being wrapped inside bounded, restricted grid boxes.
- **Dark Mode Uniformity**: The entire application workspace, including nested configuration drawers, settings panels, and tools sheets, implements a uniform dark-mode color scheme (`#0B0E14`) extending across all device screen borders. This completely eliminates uneven boxing anomalies or white outer border lines.
- **"In My Pocket" Velocity Vector**: Displays an automated, rolling disposable income metric for the current day or week. Computed dynamically on initialization by calculating: `[Total Projected Income] - [Fixed Expenses] - [Target Savings/Investment Allocations]`, providing immediate spending parameters without manual calculations.
- **Embedded Math Keypad (`src/components/CalcKeypad.jsx`)**: Active transactional forms call a smooth, native-feeling calculator overlay panel. Inputs process evaluation expressions locally (`1500+2500`) and pipe the computed totals directly into the underlying category row upon confirmation.
- **Reactive UI Synchronization**: Modifying ledger amounts, logging items via chat, or flipping the global currency slide recalculates all downstream data matrix structures (Net Worth, Profit %, and FX conversion views) immediately in-memory without initiating page or tab re-renders.

---

## Trendy Application Tab Routing Matrix

The core navigation interface breaks away from standard financial terminology to leverage four sleek, intuitive tabs:

### 1. 📈 Pulse (Dashboard / Central Insights)
- **Central Intelligence Center**: Hosts your aggregated financial status data blocks. 
- **Visual Insights Charts**: Displays financial health, burn rates, and savings trends as beautiful vector graphics and interactive charts rather than static rows of raw text lines.
- **Remittance Strike Trigger Dashboard**: Features an integrated FX monitoring ribbon. When live-fetched exchange parameters match user-defined strike boundaries (e.g., `1 CAD = 62.10 INR`), a prominent gold ambient alert bar illuminates across the top layout node, calculating the immediate real-world cash advantage of transferring funds back home right now.
- **ZyncBot Module Re-alignment**: The "Ask ZyncBot" chat panel is located at the **absolute baseline** of the view layout hierarchy, launching beneath your insights charts.
- **ZyncBot Trigger Element**: The floating chat access icon uses a clean **Dollar Symbol ($) backed by a premium Gold gradient fill container**.

### 2. 💸 Flow (Budget / Core Ledger Entries)
- **Earnings Card Configurations**: Displays active income tracks cleanly (Saru Salary, Sri Salary, etc.). The legacy "monthly budget optional" constraint field has been completely removed from this card.
- **Outlays Card Configurations**: Displays active expenses (Rent, Hydro, Day Care, etc.). The monthly target budget row is completely hidden by default. It exists as a tiny, low-visibility optional link; tapping it opens a progressive disclosure input animation to allow explicit value assignment without cluttering the screen.
- **The 24-Hour Dopamine Buffer Sheet**: Incorporates an impulse kill-switch subsystem. High-cost, non-essential luxury desires are dropped here first and locked behind a strict 24-hour cache countdown timer array. While active, the UI displays dynamic opportunity cost calculations showing exactly how many loan cycles or essential categories that dollar amount would cover, cooling emotional buying behavior before cash leaves your pocket.
- **Dual-Tap Interceptor Matrix**: Tapping a category row splits the intent execution depending on where you press:
  * Clicking on the **Category Name Text** triggers an editing modal to let you rename the element (e.g., changing "Salary" to a customized label).
  * Clicking on the **Value Cell or Amount Box** launches the custom numerical calculator keypad for logging financial values.
- **Pure Cash Flow Allocation**: All long-term investment details have been stripped from this tab entirely to isolate active daily cash performance metrics.

### 3. 🔒 Vault (Savings / Wealth Portfolio / Universal Liability Tracker)
- **Consolidated Assets Hub**: Serves as the single source of truth for all family investments, mid-to-long-term savings instruments, and long-term liabilities. Houses your TFSA, FHSA, RRSP limits, Profit Sharing, Gold accounts, Pension streams, and Indian/Canadian Stock tracks.
- **Universal Liability Tracker Module**: A dedicated debt sub-panel that unifies and tracks multiple long-term liabilities independently (e.g., Primary Mortgage, Car Loan, Personal Lines). Each loan runs on an independent instance of the period-by-period calculation core.
- **Gamified Milestone Thermometers**: Replaces flat data rows with high-fidelity, hand-rolled responsive SVG geometric progress rings and goal thermometer graphics. Logging wealth or loan milestones fires clean haptic vibrations on the phone shell as the SVG rings expand visually toward completion.
- **Premium Asset Rows**: Re-skins legacy design elements into modern premium gradient panel components.
- **Macro Wealth Forecasting (`src/components/ForecastTab.jsx`)**: Evaluates compounding interest run-rates, year-to-date registered headroom metrics, and multi-currency property assets (such as the BLR Plot and localized PPF tracks) to model future retirement projections.

### 4. ⚙️ Hub (Tools / Settings Workspaces)
- **Decomposed Setting Workspaces**: Tapping items inside the Hub tab (Categories, Family Sharing, Face ID, Personal Info, Currency) maps directly to isolated, atomic editing sheets rather than launching a bulky configuration window.
- **Dynamic Tax Runway Exporter (`src/utils/taxFilters.js`)**: Features an automated export layout layer. Background boolean markers (`isTaxDeductible: true`) track core qualified categories (Day Care, RRSP layers, PPF investments). Tapping export compiles and routes cleanly formatted deduction data direct to your private Google Drive sandbox, partitioned into independent **Canada CRA** and **India IT Return** filing bundles.
- **Personal Info Option**: Opens an exclusive editing container focused solely on user profile identifiers.
- **Currency Option**: Displays dedicated currency parameters and selection tokens.
- **Dynamic Accent Tiles**: Selecting color accent rows opens localized options directly inside the tile asset block to let you modify or cycle application theme highlights seamlessly.
- **Theme Matching Engine**: Syncs configuration modules with our existing one-tap Theme logic, switching application components cleanly across Dark, Auto, and Light viewport properties.

---

## Predefined Category Icon Taxonomy

To ensure sharp scannability without complex server lookups, ZyncFin binds an internal, zero-dependency icon mapping directory to all core structural accounts:

### Earnings & Income Records
* `Saru Salary` ── 💼 (Professional Briefcase)
* `Sri Salary` ── 👔 (Executive Tie)
* `Emp Contribution` ── 🏢 (Corporate Asset Node)
* `Other Income` ── ⚡ (Dynamic Lightning Bolt)
* `Canada CRA amt` ── 🍁 (Maple Leaf Node)

### Outlays & Expenses Records
* `Rent` ── 🏠 (Residential Home Shield)
* `Hydro Bill` ── 🔌 (Power Utility Vector)
* `Day Care` ── 🧸 (Family Childcare Token)
* `Sri - Credit Card` ── 💳 (Platinum Core Card)
* `Saru - Credit Card` ── 💳 (Emerald Sapphire Card)
* `Debit Card` ── 💵 (Liquid Asset Ledger)
* `Car EMI` ── 🚗 (Automotive Asset Node)
* `Car Extra EMI` ── 🚀 (Velocity Acceleration Indicator)
* `Car Insurance` ── 🛡️ (Vehicle Defensive Boundary)
* `Miscellaneous` ── 📦 (General Container Loop)
* `Loan` ── 📉 (Liability Reduction Metric)

### Vault Savings, Long-Term Investments, Mortgages & Car Loans
* `Sri TFSA` / `Saru TFSA` ── 🛡️ (Tax-Sheltered Shield)
* `Sri FHSA` / `Saru FHSA` ── 🔑 (First Home Growth Key)
* `Sri RRSP` / `Saru RRSP` ── 🎯 (Retirement Capital Target)
* `Profit Sharing Tracks` ── 🤝 (Collaborative Equity Node)
* `Indian Stocks` ── 🐂 (Global Equity Market Bull)
* `Canada Stocks` ── 📈 (North American Capital Vector)
* `Savings Accounts` ── 🏦 (Institutional Asset Vault)
* `Captain Chitti Investment` ── 👶 (Next-Gen Growth Shield)
* `Gold Accounts` ── 🪙 (High-Entropy Bullion Gold Ring)
* `Pensions` ── ⏳ (Temporal Capital Horizon)
* `PPF Layers (2034)` ── 📅 (Fixed Horizon Term Lock)
* `LIC Elements (2048)` ── 📜 (Generational Insurance Envelope)
* `Main Home Mortgage` ── 🏠 (Amortized Debt Vector)
* `Family Car Loan` ── 🚗 (Automotive Liability Tracker)
* `BLR Plot` ── 🗺️ (Real Estate Structural Asset)

---

## Universal Multi-Asset Debt Payoff & Acceleration Engine

ZyncFin features an advanced, period-by-period optimization matrix built directly inside the **🔒 Vault** dashboard to track mortgages and car loans independently, manage biweekly or monthly intervals, simulate real-time prepayment benefits, and dynamically adapt to mid-term interest shifts.

### 1. Mathematical Amortization Formula
The regular periodic payment $M$ for any loan configuration instance is derived sequentially via:

$$M = P rac{r(1+r)^n}{(1+r)^n - 1}$$

Where:
* $P$ = Outstanding Principal Balance
* $r$ = Periodic Interest Rate (Annual Rate / 12 for monthly, Annual Rate / 26 for biweekly parameters)
* $n$ = Remaining Compounding Periods inside the designated repayment tenure

### 2. Architectural Strategy: Sequential Amortization Array
To bypass the limitations of simple closed-form financial equations, the math core runs a fluid chronological loop. Each liability asset (Mortgage, Car Loan) instantiates a clean tracker object model inside `localStorage`:

```json
{
  "id": "liability-car-loan",
  "updatedAt": "2026-05-30T13:45:00.000Z",
  "type": "liability",
  "loanClass": "car_loan",
  "name": "Family Car Loan",
  "initialPrincipal": 45000,
  "amortizationYears": 5,
  "paymentFrequency": "monthly", 
  "history": [
    { "effectiveFromPeriod": 0, "annualInterestRate": 0.0649 },
    { "effectiveFromPeriod": 12, "annualInterestRate": 0.0699 }
  ],
  "extraPayments": [
    { "period": 3, "amount": 250 },
    { "period": 6, "amount": 500 }
  ]
}
```

### 3. Mid-Tenure Variable Interest Rate Modification Rule
When an interest rate adjustments occur at period $k$ (e.g., after 12 months on a car loan), the application isolates the outstanding principal balance baseline ($B_k$). It automatically spins up a localized calculation matrix where $P' = B_k$ and the remaining tenure periods $n' = n - k$, updating interest velocity parameters without corrupting past payment logs.

### 4. Prepayment Tip Simulator Module (`src/utils/debtEngine.js`)
An interactive simulator widget provides immediate visual feedback on debt acceleration. For instance, inputting an extra payment today instantly triggers an in-memory recalculation pass, displaying exactly how many interest dollars are eliminated and how many amortization periods are shaved off the remaining lifecycle.

---

## Local-First Collaborative Peer Sync Engine

To retain 100% data sovereignty and completely eliminate database configurations, servers, or cost overheads, ZyncFin converts state mutation into an **Append-Only Immutable Transaction Log** synchronized via Google Drive client permissions.

### 1. The Local Log Schema
Every record created inside the application is treated as a trackable lifecycle event. Instead of changing a file directly, mutations stack as unique log objects:

```json
{
  "id": "c6b3e819-24b9-4ed2-ba8a-9b99afbd79f1",
  "updatedAt": "2026-05-30T12:34:56.789Z",
  "deleted": false,
  "category": "Day Care",
  "amount": 4000,
  "type": "exp",
  "user": "sriramravi19@gmail.com",
  "owner": "ours"
}
```

### 2. Serverless Coordination Layer (Google Drive REST API)
- **The Core File Location**: The primary manager generates a hidden file asset named `ZyncFin-Family.json` inside their root space via the native `drive.file` scope.
- **Instant Spouse Invitation Protocol**: Inviting a family member maps directly to a background `POST` request to the Google Access Control List (ACL) endpoint:
  ```http
  POST https://www.googleapis.com/drive/v3/files/{fileId}/permissions
  Content-Type: application/json
  Authorization: Bearer [USER_OAUTH_TOKEN]

  {
    "type": "user",
    "role": "writer",
    "emailAddress": "swaroopa3090@gmail.com"
  }
  ```

### 3. Conflict Reconciliation Routine (Last-Write-Wins Element Set)
Because your data models exist as atomic elements with explicit timestamps, synchronization conflicts are logically impossible. If edits happen concurrently or while completely disconnected, the system automatically resolves the records on network reconnect using a localized merge function:

```javascript
export function reconcileLogs(localLog, remoteLog) {
  const masterLogMap = new Map();

  remoteLog.forEach(record => masterLogMap.set(record.id, record));

  localLog.forEach(localRecord => {
    const remoteRecord = masterLogMap.get(localRecord.id);
    
    if (!remoteRecord) {
      masterLogMap.set(localRecord.id, localRecord);
    } else if (new Date(localRecord.updatedAt) > new Date(remoteRecord.updatedAt)) {
      masterLogMap.set(localRecord.id, localRecord);
    }
  });

  return Array.from(masterLogMap.values());
}
```

### 4. Background Execution Lifecycle Plan
1. **Local Isolation Interceptor**: When entries are added, deleted, or edited, update your `localStorage` arrays immediately. The UI layer always reads directly from local memory frames, guaranteeing a 100% functional experience with zero interface lag even while offline.
2. **Network Listener Hook**: Integrates the native `@capacitor/network` monitoring plug. The second a state shift changes from `offline` to `online`, it invokes a background execution pass of `triggerSync()`.
3. **Passive Synchronization Heartbeat**: Configures a non-obtrusive background loop worker via a basic interval script (`setInterval`), triggering a background **Pull & Reconcile** pass every 3 to 5 minutes while the app is active to absorb new data logged concurrently by your spouse.

---

## ZyncBot: Proactive Financial Intelligence

ZyncBot operates out of an intuitive overlay panel, utilizing on-device token extraction engines to parse and evaluate transactional data streams without requiring network access.

### Model Context Protocol (MCP) Integration
ZyncFin incorporates a built-in **MCP Server Layer** (`src/chat/mcpAdapter.js`). This standardizes your encrypted financial data schema into a uniform, readable context format. When exploring deep data correlations, you can connect your local workspace securely to advanced developer configurations (such as Claude Desktop or custom script sandboxes), enabling complex data parsing without sharing your cloud credentials or exposed keys.

### Core Command & Verification Capabilities

```
                ┌──────────────────────────────────┐
                │        User Input String         │
                │ "spent 1500+2500 on daycare apr" │
                └─────────────────┬────────────────┘
                                  ▼
                ┌──────────────────────────────────┐
                │    Compromise.js Token Engine    │
                │ Math: 4000 | Cat: daycare | Apr  │
                └─────────────────┬────────────────┘
                                  ▼
                ┌──────────────────────────────────┐
                │      Dynamic Context Router      │
                │  Matches: log_expense -> Day Care│
                └─────────────────┬────────────────┘
                                  ▼
     ┌────────────────────────────┴────────────────────────────┐
     ▼                                                         ▼
[Context Rule: Normal]                                   [Context Rule: >80% Cap]
"Logged $4,000 to Day Care."                   "Day Care updated. ⚠️ Heads up, this 
                                                puts you over 80% of your income!"
```

| Action Cluster | Linguistic Input Examples | Data Extraction & Intent Optimization |
|---|---|---|
| **Log Earnings** | `add sri salary 5800`, `got 350 cra refund`, `saru paycheck 4500` | Identifies numerical values and allocates to target income rows. |
| **Log Expense** | `rent 2300 in april`, `spent 145 on hydro bill`, `paid daycare 1400` | Extracts category labels and logs target transaction items. |
| **Log Investment**| `stashed 7000 in sri tfsa`, `put 500 into gold`, `blr plot +25000` | Adds items to wealth engines and adjusts global balances. |
| **Debt Optimization** | `how much time left on car loan`, `mortgage payoff calculations` | Directs intent tokens to underlying sequential arrays to evaluate remaining liabilities. |
| **Prepayment Sim** | `what happens if i pay 5000 extra on loan`, `simulate 200 early pay` | Invokes the array calculation model to predict lifetime interest savings. |
| **Impulse Purchases** | `i want to buy a 1000 watch`, `add luxury item wishlist` | Routes statements to the 24-hour dopamine buffer sheet, starting the countdown timer. |
| **FX & Remittances** | `remittance target check`, `set inr alert 62.5` | Captures conversion limits, monitoring live exchange parameters to frame alert cards. |
| **Headroom Audits** | `how much room left in sri rrsp`, `check saru tfsa limit` | Evaluates cumulative yearly targets against master account limits. |
| **Asset Evaluation**| `what is the blr plot worth right now`, `show total yield profit` | Polls current position values to compute compound net appreciation. |
| **System Correction**| `clear rent input`, `undo last daycare entry`, `reset misc to 0` | Resets structural nodes to empty arrays, clearing transactional rows. |

### Failure Mitigation & Error Protection
1. **Dynamic Levenshtein Correction**: Text patterns evaluate against known account strings to correct parsing typos automatically (e.g., `tsfa` ↔ `TFSA`, `daycare` ↔ `Day Care`).
2. **Interactive Visual Shortcuts**: When a numerical value is registered without an explicit category destination, ZyncBot renders three contextual suggestion buttons ("Did you mean...?") based on top historical spending profiles, allowing for rapid categorization with a single tap.

---

## Tech Stack

| Layer | Component Selection | Architectural Justification |
|---|---|---|
| **Frontend Core** | React 19 + Vite 8 | High-efficiency hooks, rapid bundle splitting, and granular state containment |
| **Native Container**| Capacitor 8 | Clean native bridge shell optimizing resource utilization on iOS devices |
| **Linguistic Engine**| `compromise.js` + `compromise-numbers` | Lightweight (150KB) lexical tokenizer handling pattern matching without server dependencies |
| **Styling Matrix** | Tailwind CSS v4 | Hardware-accelerated transitions, CSS variable custom styling maps |
| **Biometric Wrapper**| `@aparajita/capacitor-biometric-auth` | Seamless integration with iOS local keychain and secure hardware enclaves |
| **Cryptographic SPI**| Web Crypto API (Native) | Native-speed PBKDF2 key generation and standard AES-GCM file encryption |

---

## Project Structure

```
src/
  App.jsx                  # Main wrapper, interface routers, and background sync engines
  main.jsx                 # Global script execution mounting and boundary failure capture layers
  chat/
    ChatTab.jsx            # Lazy-loaded ZyncBot conversation UI shell (~85KB chunk)
    responseEngine.js      # Context-aware contextual message assembly pipeline
    mcpAdapter.js          # Model Context Protocol adapter for external tool integrations
  auth/
    googleAuth.js          # Google authentication client wrappers, caching, and background token refresh
  sync/
    dataSnapshot.js        # Marshals localized key arrays into single flat sync documents
    driveSync.js           # REST operations mapping directly to user Drive sandbox folders
    familyShare.js         # Distributed locking mechanisms and background polling monitors
    familyCrypto.js        # High-entropy client-side data obfuscation loops (AES-GCM 256)
  components/
    BarChartSVG.jsx        # Hand-rolled, zero-dependency SVG analytical vector render elements
    CalcKeypad.jsx         # Custom overlay pad processing calculations and mathematical inputs
    ProgressBar.jsx        # Smooth "Liquid Glass" layout fill elements with custom animations
    ForecastTab.jsx        # Algorithmic modeling tab for multi-year cash flow simulations
    OnboardingCarousel.jsx # Momentum paging system for frictionless first-launch setup configurations
    OnboardingCarousel.jsx # Momentum paging system for frictionless first-launch setup configurations
    DebtTracker.jsx        # Universal independent mortgage and automotive liability processor
    DopamineBuffer.jsx     # Cache-backed delayed countdown sheet regulating impulsive buys
scripts/
  generate-bot-dataset.mjs # Produces ~5,200 testing utterances parameterized for shared names
  audit-bot.mjs            # Runs local verification checks to monitor intent processing margins
ios/                       # Core native Xcode project structure mappings
public/
  bot-dataset.json         # Master testing dataset array compiled for local classification verification
```

---

## Operational Installation & Deployment

### Local Initialization
```bash
npm install
npm run dev
```

### Xcode Synthesis
```bash
npm run build
npx cap sync ios
npx cap open ios
```

### Environment Configuration
Deploy a `.env` parameters file within your project execution path:
```env
VITE_GOOGLE_IOS_CLIENT_ID=000000-xxxxxx.apps.googleusercontent.com
VITE_GOOGLE_WEB_CLIENT_ID=000000-yyyyyy.apps.googleusercontent.com
```

---

## Changelog — v2026.06.02.1200 (Launch-freeze perf pass)

Addressed the few-second freeze on app launch after an update (tabs + bot stutter, then fine). Four fixes:

- **Removed the boot write storm.** `loadUserData()` was calling `ls.set()` on cfg/data right after `ls.get()`-ing them; the per-slot persistence effects already write the in-memory state back on the next commit, so this was redundant `JSON.stringify` + localStorage writes on the main thread at the worst moment. Dropped the redundant sets.
- **Trimmed fonts to the latin subset.** `main.jsx` imported all 6 Inter weights across every script (latin/ext, cyrillic/ext, greek/ext, vietnamese) = **42 `@font-face` rules + 42 woff2 files**. App is English/INR, so switched to `@fontsource/inter/latin-*` → **6 files**, cutting first-layout font resolution cost.
- **Deferred boot side-effects past first paint** via `requestIdleCallback` (timeout fallback): the notification permission/refresh, the daily FX fetch, and the trend-insight scan no longer compete with the first interactive frame.
- **Warm the lazy ZyncBot chunk on idle** in `main.jsx`, so the first bot open doesn't pay the import/parse cost.

(Confirmed not the cause: the service worker is disabled on native — `main.jsx` guards it behind `!isNativePlatform()`.)

Gate: build ✓ · smoke 4/4 · golden 39/39 · loan-stress 50/50 · check-refs ✓ · `cap copy ios` ✓.

---

## Changelog — v2026.06.02.1030 (Notification permission requested up front)

- **Fixed: iOS never showed the "Allow Notifications" prompt**, so no due-date / reminder notifications could ever fire and ZyncFin had no entry under iOS Settings → Notifications. Root cause: permission was only requested *lazily* inside `scheduleLoanReminder` / `scheduleReminderAt`, which short-circuit when there's nothing to schedule (no future-dated loan, no detected recurring bill) — so `ensureNotificationPermission()` was never reached. Now the app calls `ensureNotificationPermission()` **once on first native app entry** (in the boot effect, before `refreshAllNotifications`), guaranteeing the system prompt appears and the Settings entry exists. Local notifications need no extra Info.plist key or entitlement, so the request alone is sufficient. `npx cap copy ios` synced.

Gate: build ✓.

---

## Changelog — v2026.06.02.0900 (Multi-prepayment fix · net-worth recalc · Pulse year dropdown · portfolio + Vault polish)

- **Multi-prepayment bug fixed (root cause).** `elapsedPeriod()` in BudgetTab used `Date.now()`, so a prepayment logged on the May row and one on the June row both mapped to *today's* period index and collided. It now derives the period from the **edited month** (`ymKey`). Also hardened the persistence dedup in `handlePrepayLiability` to key strictly on calendar month (`ym`) instead of also dropping entries that merely share a `period` — previously saving June erased May. Users can now log N prepayments across different months and each is retained.
- **Net worth now recalculates from any viewed month.** OverviewTab's cash-in-hand (and the 6-month trend) used `liabilityExpensesForMonth` (date-approximated extras) for past months, so a prepayment recorded in May wasn't reflected when viewing June. Switched to `liabilityDisplayForMonth` (ym-tagged extras) so past-month prepayments flow into net worth regardless of the viewed month.
- **Pulse YTD card: year is now a dropdown.** The "{year} year to date" label became a `<select>` (built from `availableYears`) that calls `onSetYr`, letting the user switch the viewed year directly from the card.
- **Portfolio panel text is theme-aware.** The grey-gradient Total Portfolio panel switched from hardcoded `#000` to `var(--tx)` (white in dark, dark in light); P&L sub-tile background uses `color-mix(var(--tx) 9%)` so it reads in both themes.
- **Add Holding → TFSA/registered contribution now posts reliably.** The contribution basis falls back to `units × current/buy price` when the avg-buy field is blank (was computing buy=0 and posting nothing), and a confirmation toast fires. Sheet still auto-closes after Add Holding.
- **Vault sections collapsible.** Contributions and Holdings headers now have a rotating-chevron collapse toggle (mirroring Flow's Income/Expense sections), persisted in `aaFamVaultCollapsed`.
- **Vault dark-mode brightness.** Investment value figures brightened via `color-mix(var(--invest) 78%, #fff)`; the per-row month sub-line uses `color-mix(var(--tx) 70%)` instead of the dull `--tx-mut`.
- **Smoke test updated**: dropped the stale "mirror" assertion for OverviewTab (the INR-mirror toggle card was removed earlier); now asserts the INR conversion value (`₹`) and the YTD "year to date" label render.

Gate: build ✓ · smoke 4/4 · golden 39/39 · loan-stress 50/50 · check-refs ✓.

---

## Changelog — v2026.06.02.0700 (App icon refresh: brand-gradient glossy bar chart)

- **App icon redesigned** (`assets/icon.svg`) keeping the bar-chart + dollar identity but on the signature **purple→teal brand gradient** (eased through a violet mid-stop) instead of the old navy backdrop. Anime-gloss treatment: top-left sheen, bottom vignette, rim light, and a glassy highlight on each of the four data bars (distinct blue/coral/amber/green retained). White **$ badge** top-right with a soft glow ring, glyph centered in the circle.
- **All platform variants regenerated** via `capacitor-assets generate` (iOS AppIcon, Android mipmaps + round, PWA webp set) and `public/icon-192/512.png`; native `public/` copies synced through `npm run build` + `npx cap copy`. A short-lived "Z" monogram experiment was fully overwritten.

Gate: build ✓ · cap copy ✓.

---

## Changelog — v2026.06.01.1600 (Pulse INR mirror correction · black portfolio-panel text)

- **Pulse INR mirror restored where it belongs.** Reverted the blanket removal: the net-worth hero subline and the four stat tiles (income / spent / invested / surplus) again show the converted (INR) value as a `sub`, but **only** when the Hub currency-conversion toggle is on (`showInr && cadInr`). The earlier change had wrongly stripped the conversion values themselves.
- **Removed the standalone "INR mirror" toggle card** from the bottom of Pulse (the row with the enable switch). Currency conversion is now driven solely from Hub → Settings; Pulse just reflects the active state. Dropped the now-dead `baseCur`/`convCur`/`fxStale`/`fxDate` locals tied to that card.
- **Total Portfolio panel text → black.** The grey-gradient summary panel ("Total Portfolio" label + total value) now uses `color:#000`; the P&L sub-tiles keep their green/coral accents.

Gate: build ✓.

---

## Changelog — v2026.06.01.1400 (Cel-shaded anime icon set · liability edit prefill · Pulse YTD card + month labels · contribution-account dropdown · neutral portfolio panel)

- **Cel-shaded anime icon system.** New `src/components/CatIcon.jsx` — 40 vector glyphs (white ink-outline + flat fill + one cel shadow band) covering every icon code and named category. `orb.js` gains `catIconId()` (name-keyword → glyph id, mirroring `catEmoji`). Wired into Flow rows, Vault rows, and the Add-Category picker. Glyphs keep the orb colour so grouping still reads. Preview generators: `scripts/gen-icon-gallery.mjs` → `design/icon-gallery.html`; style chooser at `design/icon-style-samples.html`.
- **Liability edit prefill.** Tapping a liability category now prefills the amount field with what's actually being paid this month (scheduled EMI + recorded prepayment), rounded to 2dp, so it matches the category row (was prefilling the bare baseline → looked stale). The "Scheduled payment" badge still shows the baseline EMI; the prepayment delta is computed against it.
- **Pulse stat tiles** now label with the viewed month ("June income", "June spent", "Invested in June") instead of "This month …".
- **Pulse YTD card** — new card under the stat grid: Income / Expense / Invested for the year-to-date with mini proportional bars + amounts.
- **Pulse INR mirror removed** (net-worth hero line, stat-tile subs, portfolio & liability glances).
- **Add Holding → contribution account is a real dropdown** built from `cats.inv` (owner-attributed categories, e.g. "Sri TFSA"), replacing the hardcoded None/RRSP/TFSA/FHSA chips. `handleAddInvestmentContribution` now resolves an exact category key first (legacy type-regex fallback kept); buy value posts to the chosen category.
- **Total Portfolio panel** default gradient changed from amber to a neutral grey (`--bg-3`) with a hairline border.

Gate: build ✓ · smoke 4/4 · golden 39/39 · loan-stress 50/50 · check-refs ✓.

## Changelog — v2026.06.01.1200 (Flow liability leak · liability EMI display · Pulse net worth redefined · portfolio Add-Holding popup · gain/loss colours · gradient buttons · voice mic fix)

Batch of seven user-reported fixes:

1. **Flow phantom `liab_liab_*` + category/total mismatch.** Orphaned liability-EMI keys (from deleted loans / older builds) were sitting in the persisted ledger, so they counted in the section total + drew in the donut with the raw key as a label, but had no category row → totals didn't reconcile. Added `stripLiabKeys(data)` (App.jsx) which purges any `liab_*` key from `exp` on load and re-persists. Liability EMIs are *only* ever injected fresh via `augData_`.
2. **Liability row showed old EMI after a prepayment.** Replaced the fragile period→date approximation for the display value. Extra payments now carry a stable `ym` ("`<year>-<monthIndex>`") tag; new `liabilityDisplayForMonth()` = scheduled EMI + extras tagged for that calendar month. The Flow row shows what was actually paid (EMI + extra); the in-sheet "Scheduled payment" box still shows the bare EMI (`liabilityScheduledForMonth`). `handlePrepayLiability(…, ymKey)` dedups by `ym`; BudgetTab passes `ymKey={`${yr}-${mo}`}`.
3. **Pulse net worth redefined** (per user): now **total investment value (portfolio market value) + cash in hand to date**, where cash-in-hand = cumulative Σ(income − expense − investment contribution) across every month up to and including the viewed one (expense includes liability EMIs). Replaces the old `portMV + ytdInv`.
4. **Portfolio "Add Holding" is now a slide-up bottom-sheet popup** (was an inline form that pushed the page down). Mirrors the detail-modal liquid-glass styling; add & close without scrolling.
5. **Gain/loss colours.** Vault summary "Total P&L"/"Return" now render green (`#34d399`) when positive, coral (`#fb7185`) when negative (legible on the amber panel). Holdings list / detail / Pulse glance already coloured by sign.
6. **Dark-green buttons → brand gradient.** All primary/Save buttons that used `var(--aa-acc-earn)` (Personal Info save, name rename, inline edits, portfolio edit save, category save, registered-account chips, legacy setup wizard) now use `linear-gradient(135deg, var(--acc-overview), var(--acc-budget))` with `#fff` text. Income/value *text* colours left green (semantic).
7. **Voice mic fix.** Native path was broken: with `partialResults:true` the plugin's `start()` resolves immediately, so the old `finally { stop() }` killed the mic before any speech. Rewrote `listenOnce()` to be tap-to-start / tap-to-stop — keeps the latest partial and resolves on the `listeningState:"stopped"` event (user tap or iOS silence auto-end). Also stopped gating the permission prompt on `available()` (locale-dependent nil was skipping the dialog), so `requestPermissions()` now always fires.

Gate: build ✓ · smoke 4/4 · golden 39/39 · loan-stress 50/50 · check-refs ✓.

## Changelog — v2026.06.01.1030 (iPad sign-in: THE root cause — AppDelegate was painting the auth popup black)

The "popup window and black" wording was the clue: the popup itself renders black — it's a paint bug, not a return-to-wrong-VC bug. Trace:
1. Tap Continue → ASWebAuthenticationSession shows consent → app **resigns active**.
2. Tap Continue → auth web sheet presents → app **becomes active** → `applicationDidBecomeActive` → `applyBackground()` → `colorNonWebViews(in: window)` recursively painted **every** non-WKWebView view in the window black — **including the auth sheet's container** (on iPad it's a `.pageSheet` sharing the app window; on iPhone it's full-screen / its own window, so the walk missed it → iPhone worked, iPad didn't).

**Fix (`ios/App/App/AppDelegate.swift`):** `applyBackground()` now (a) bails out of any view-tree work when `rootViewController.presentedViewController != nil` (a modal/auth sheet is up — never touch it), and (b) drops the full recursive `colorNonWebViews` walk, colouring only the window + root VC's own view to fill native gaps. Original launch intent preserved; the auth sheet is never repainted. Our own source (App target) — no patch-package needed. iOS clean compile **BUILD SUCCEEDED**.

This is the layer the previous two iPad fixes (presenting-VC, double-dispatched callback) never reached — those were real improvements but not the paint bug. Still do Xcode **Clean Build Folder** before the device run.

## Changelog — v2026.06.01.0930 (iPad sign-in: real root cause — double-dispatched OAuth callback)

New symptom that cracked it: iPad now reached **consent → "app wants to use accounts.google.com" → popup → black** (further than before). That "accounts.google.com" prompt is `ASWebAuthenticationSession`, which GoogleSignIn 9.x uses internally and which **captures its own private-scheme callback** (`com.googleusercontent.apps.xxx://`). Two culprits, both now fixed:
- **Double-dispatched callback (primary):** `googleAuth.js` had an `appUrlOpen` listener forwarding any url containing "google"/"oauth"/"callback" into `SocialLogin.handleOpenUrl`. This second-guessed GID's in-flight session and could cancel it → the consent-then-black hang. **Removed the listener entirely** — GIDSignIn owns its callback; Capacitor's `ApplicationDelegateProxy` (AppDelegate `application(open:)`) already routes anything the SDK truly needs. Dropped the now-unused `@capacitor/app` import.
- **Presenting VC walk (secondary):** `GoogleProvider.swift` now presents from the Capacitor **bridge VC directly** instead of walking to its topmost `presentedViewController`. On iPad the web sheet is a `.pageSheet`; dismissing it returns to whatever it was presented from — a transient/detached top modal showed black. Presenting from the stable bridge VC dismisses back to the live WebView.
- **Diagnostics:** added `NSLog("[GoogleProvider] …")` at each stage (presenting VC, signIn call, completion success/error/no-result) so any remaining device failure is greppable in Console.app, instead of debugging blind.
- patch-package patch regenerated (`patches/@capgo+capacitor-social-login+8.3.22.patch`), reapply-from-clean verified; iOS clean compile **BUILD SUCCEEDED**.
- ⚠️ Still needs Xcode **Clean Build Folder** before the device run. If it still fails, capture the `[GoogleProvider]` lines from Console.app — they now pinpoint the exact stage.

## Changelog — v2026.05.31.2030 (Auth re-lock fix · notification engine · UI polish · portfolio registered-account tagging)

### Auth — auto-login security hole closed
- Re-open after idle was skipping all authentication. Two causes: (1) `BIO_UNLOCK_GRACE_MS` was **12 hours** → cut to **2 minutes** (covers reloads/quick switches only, like a banking app); (2) the no-biometric boot path opened straight into the app whenever `LAST_EMAIL_KEY` existed. Now: real account + no Face ID + past grace → **forced to Google login**; within grace → direct (with token refresh); guest → always direct (no sensitive cloud data).

### Notification engine (`src/utils/notificationEngine.js`) — bank-app model
iOS can't run analysis on a background timer, so we recompute on every app open and **pre-schedule local notifications** for future moments (delivered even when the app is closed); re-running keeps dates/content fresh. Wired into App boot (native-only, guests skip). Three jobs:
- **EMI reminders:** new toggle "🔔 Payment reminders" in the loan form (`DebtTracker`, on by default) schedules a day-before notification per loan; rescheduled each open via `nextPaymentDate`.
- **Recurring bills:** expense categories logged in ≥2 of the last 3 months (rent, hydro, …) are detected as recurring and get a 1st-of-next-month nudge. App infers recurrence — no user setup.
- **Weekly insight:** throttled to once / 7 days; builds up to 3 insights — idle cash above the 3-mo average → prepay suggestion w/ est. interest saved; expenses up >15% vs avg → flag + save-the-difference; no RRSP logged this month → contribute nudge w/ remaining room. New `scheduleReminderAt` util already existed; added `cancelLoanReminder` use.

### UI polish
- **Dynamic hero font colour (all tabs):** `Hero.jsx` now samples the gradient colour where the text actually sits (≈70% accent + 30% bg band) and picks white vs warm dark ink at a 0.45 luminance threshold. Gradient no longer fades to bare page bg — it eases to a deeper shade of the same accent so text always has a coloured backing. Result: purple/coral → crisp white; orange/teal (light mode) → dark ink. White text gets a stronger halo shadow. Fixes "white on purple barely visible".
- **Impulse buffer moved to Pulse:** `DopamineBuffer` relocated from Flow (`BudgetTab`) to the Pulse home screen (`OverviewTab`); `impulseItems`/`onSetImpulse` rewired through App. Smoke assertions updated.
- **Flow donut legend fixed:** the donut shows spend-by-category but the legend listed Income/Spent/Left (unrelated colours). Legend now labels each ring segment with its matching orb colour + %; Income/Spent/Left moved to a compact summary strip below (new `SummaryCell`).

### Portfolio — registered-account (RRSP/TFSA/FHSA) tagging
- New optional account selector in the Add Holding form (`_PortfolioTabImpl`), stored as `acct` on the holding.
- On add, when tagged, the holding's **buy value** (cost basis in base currency) is folded into the current month's matching investment category via new `handleAddInvestmentContribution(acct, amountCAD)` (prefers the self-owned `inv_<type>1` category; **adds**, never replaces). So registered buys count toward that month's contribution + room tracking.
- **Selling/removing a holding never reduces the contribution** — delete only splices `port`; edit only writes `port`. The contribution stays recorded in the month it was made (as requested).

### Verification
check-refs ✓ · smoke 4/4 (OverviewTab now asserts the impulse buffer) · golden 39/39 · loan-stress 50/50 · build clean · cap sync ios ✓.

## Changelog — v2026.05.31.1830 (Loan-bot 50-query stress hardening + iPad patch made permanent)

### ZyncBot — loan intent coverage (50-query stress test)
Built `scripts/bot-loan-stress.mjs` — 50 realistic loan questions replayed through the real engine, now a CI gate in `npm test` (exits non-zero on any fallback/crash). It surfaced 10 mis-routed answers; all fixed:
- **Hypotheticals were mutating data.** "if I pay 2000 extra now…", "show me the savings if I put 5000…", "can I afford to prepay 5000…" all **logged a real prepayment**. Added a **what-if simulator that runs before the logging handler and never writes** — triggers on `if I / would I / how much…save / simulate / what would…do / can I afford to prepay`. Handles both lump-sum (`simulatePrepayment`) and recurring (`simulateRecurringExtra`); every reply is tagged "(nothing logged)".
- **Class words now resolve as explicit.** `_findLoan` treats a *unique* class match ("mortgage"→the only mortgage, "car loan"→the only car loan) as explicit, so the bot acts instead of re-asking "which loan?". Applied to the prepay, rate-mod, and balance/payoff handlers.
- **Frequency-only loan resolution.** "add 100 along with biweekly how much can I save" (no loan word) now maps to the loan whose `paymentFrequency` matches.
- **Read-only rate/interest questions** ("what's my mortgage rate", "how much interest will I pay in total") were hijacking the rate-**change** handler (which then asked for a new value). Guarded the mutation handler to require a change verb + a target value, and added a read-only info handler (`rateAtPeriodPct` helper).
- **"next due date on the car loan"** was caught by the generic date ("Today is…") handler — guarded it to skip when loan/payment/due context is present.
- **"how much have my prepayments saved me"** fell through to income-comparison fuzzy matcher — the savings-report regex used `\bprepay\b`/`\bprepayment\b` which fail on the plural "prepayments"; loosened to `\bprepay` (no trailing boundary).
- **Tests:** +6 golden assertions (hypothetical-never-mutates ×3, class-resolves, read-only-rate, plural-prepayments) + the 50-query gate. One stale golden ("change mortgage rate with 3 loans → asks which") updated to the correct new behaviour (unique mortgage class → acts directly). 39/39 golden, 50/50 stress, 4/4 smoke.

### iPad Google sign-in — patch made permanent (patch-package)
- Installed `patch-package` + `postinstall` hook; captured the `GoogleProvider.swift` + `SocialLoginPlugin.swift` bridge-VC fix as `patches/@capgo+capacitor-social-login+8.3.22.patch`. (patch-package's own clean-reinstall tripped on a bundled symlink, so the patch was generated by diffing against the pristine npm tarball in the package-rooted format.) Verified it re-applies cleanly from a clean node_modules. **`npm install` now re-applies it automatically — the iPad fix survives reinstalls.**

## Changelog — v2026.05.31.1730 (Loan-bot fixes: next-due EMI, prepayment routing, relative reminders; iPad auth via bridge VC)

### ZyncBot — loan/liability query correctness (user-reported)
- **"Next loan due" showed the prepayment, not the EMI.** `nextPaymentDate` (debtEngine.js) returned `row.payment`, which bakes in any extra/prepayment landing in that period (schedule rows store `payment = regular + extra`). A 5k prepayment made the "next due" read ~51,988 instead of the ~4k EMI. **Fix:** return `row.payment − row.extra` (the true recurring EMI).
- **"add 500 to home loan" was logged as an expense, not a prepayment.** The prepayment trigger required `extra|prepay|toward|…`; a bare `add`/`put` toward a loan fell through to expense logging. **Fix:** added `add|put` to the prepayment verb regex (botEngine.js) — any amount directed at a known loan is now a principal prepayment.
- **Prepayment stacking.** The bot appended to `extraPayments` without de-duping the period, while the Flow-tab edit sheet (`onPrepayLiability`) replaces same-period entries. **Fix:** the bot now filters the current period before pushing, matching the UI path (idempotent on re-entry).
- **"remind me in 10 mins" / "when is next due" → "I'm not sure".** Bare relative-time reminders and bare next-due queries (no `loan`/`mortgage` keyword) hit the generic fallback. **Fix (botEngine.js):** (1) new relative-reminder handler parses `in N min/hours`, schedules a one-off alarm via new `scheduleReminderAt` (notifications.js), personalised when a loan is named; (2) `asksNextBare` answers a bare "when is next due" when exactly one loan exists.
- **New util:** `scheduleReminderAt({ title, body, at, tag })` in notifications.js — arbitrary-future one-off local notification (companion to the day-before `scheduleLoanReminder`). Wired into ChatTab ctx + botEngine ctx.
- **Tests:** +4 golden assertions in `scripts/bot-intents.mjs` (next-due EMI < 10k; add-to-loan → prepayment; relative reminder 10 min & 2 hr). 33/33 golden pass; smoke 4/4; build clean.

### iPad Google sign-in — black screen (root cause finally found)
- **The prior native patch was never compiled** — the `GoogleProvider.o` in DerivedData lacked the patch string; the device ran the original `windows.first` code. Cleared the stale `CapgoCapacitorSocialLogin.build` so Xcode recompiles from source.
- **Real fix:** `GoogleProvider.login` now presents the GIDSignIn sheet from the **Capacitor bridge view controller** (`self.bridge?.viewController`, threaded in from SocialLoginPlugin.swift) — the same always-on-screen VC the Facebook provider uses — instead of hand-rolled scene-window discovery (which on iPad can land on an offscreen/system window → black screen). Window-walking remains only as a fallback.
- **Verified:** `xcodebuild … -sdk iphonesimulator build` → **BUILD SUCCEEDED**, and the patch string is confirmed present in the freshly compiled object. ⚠️ Lives in `node_modules` — wiped by `npm install`; pending conversion to `patch-package`. Requires Xcode **Clean Build Folder** before device run.

## Changelog — v2026.05.31.1600 (M4: Vault premium hero; M5: liability-inclusive real-time recalculation)

### M5 — Dynamic real-time year-view recalculation & state synchronisation
- **Root cause:** Liability EMI injection (`augData`/`augCats`) was computed inline inside the budget-tab render closure — OverviewTab (Pulse), the 6-month trend, and the YTD card all received raw `data` with no liability rows, so "This month spent", surplus, savings rate, and trend bars were understated.
- **Fix — App.jsx:** Lifted `liabCatList_`, `liabExpMap_`, `liabBaselineMap_`, `augCats_`, `augData_` to five `useMemo` hooks at App level. All five depend on `[liabilities, yr, mo, data, cats]` — any change re-derives everything atomically. BudgetTab2 now receives the memoised values directly (no more inline IIFE).
- **Fix — OverviewTab:** Now receives `augData_` so `earn/exp/inv` and surplus for the current month include liability EMIs. The 6-month trend loop calls `liabilityExpensesForMonth(liabilities, y, m)` for each historical month and adds the result to `expenseTotal` — past-month Expense bars now match the Flow tab's numbers.
- **Fix — `liabilityExpensesForMonth` import:** Added to `OverviewTab.jsx` imports (was only in App.jsx before).

### M4 — Premium SaveTab (Vault) hero & portfolio inputs
- **Vault hero:** Label is now context-aware — `"Portfolio market value"` when stocks exist (shows `portSum.mv`); `"Total invested YTD"` when no market prices loaded (shows YTD contribution total). The misleading `portSum.mv = $0` silent hero is gone.
- **YTD stats row:** Added a 2-column stats row below the hero — "YTD Contributed" (sum of all `inv` entries Jan–current month) and "May Contribution" (this-month total) — with optional INR mirror sub-lines.
- **Smoke test:** Updated `check("SaveTab", ...)` assertion from `"Portfolio value"` → `"YTD Contributed"` to match new hero copy.

## Changelog — v2026.05.31.1420 (M1A: white-edge fix; CalcKeypad contrast; M3A: iPad auth)

### M1A — WKWebView three-sided white flash / edge bleed
- **Root cause:** (1) Shell divs used `var(--bg)` — undefined before CSS vars load — instead of `var(--aa-bg)` which always has a fallback. (2) No baseline `background-color` in HTML before JS ran. (3) No `overscroll-behavior:none` so iOS bounce exposed white.
- **`index.html`:** Added `style="background:#07080f;color-scheme:dark light"` on `<html>` tag, inline `<style>` paint-lock, and `style="background:#07080f"` on both `<body>` and `#root` — fires before any bundle parses.
- **`index.css`:** Added `color-scheme: dark light` on `:root`; gave `html` an explicit `background-color:#07080f`; added `overscroll-behavior:none` on `html,body`; switched `body`, `#root` to `height:100dvh` (dynamic viewport height — fixes iOS soft-keyboard layout); added `background:var(--aa-bg,#07080f)` on `#root`.
- **`App.jsx` shell styles:** Changed `app`, `content`, `bnav` style tokens from `var(--bg)` → `var(--aa-bg)` (always defined); `app` height `100vh` → `100dvh`.

### CalcKeypad / inline numpad high-contrast refactor
- Keys now use `rgba(55,72,100,.98)` resting (visibly elevated above the near-black panel), `rgba(80,100,140,.95)` pressed state, with an `inset 0 1px 0 rgba(255,255,255,.08)` top-edge highlight giving a physically-raised appearance. Delete key tinted warm red. Operator keys carry accent tint at higher opacity (38%). Lift shadow `0 2px 8px rgba(0,0,0,.35)` makes keys pop as tactile buttons.

### M3A — iPad Google Sign-In black-screen fix
- **Root cause:** `ASWebAuthenticationSession` on iPad loses its WKWebView presentation context, producing a black screen with no timeout/recovery path.
- **Deep-link listener (`googleAuth.js`):** Added `CapApp.addListener("appUrlOpen", ...)` on native platforms to forward OAuth callback URLs to `SocialLogin.handleOpenUrl()` — a second signal path if the SDK's internal handler stalls.
- **Two-stage login:** On retry (`forcePrompt: false`) the flow attempts a silent token restore via `getAuthorizationCode` before launching the interactive sheet — skips the presentation-context race on subsequent taps.
- **Timeout tightened** to 60s on native (was 90s); iPad-friendly error message surfaced when it fires.
- **LoginScreen retry logic:** `attempt` counter; first tap = `forcePrompt:true`, retries = `forcePrompt:false` (silent-first). iPad-specific stall message guides user to close/reopen if needed.
- `cap sync ios` run; `@capacitor/app` listener registered.

---

## Changelog — v2026.05.31.1300 (Architectural sanitation: grounded subset)

The requested sweep assumed a stack this repo doesn't use (Tailwind v3, React Context, append-only LWW `reconcileLogs`). Those parts were **not** executed (nothing to act on — inline styles, prop-drilling, snapshot sync). The applicable, safe subset was done instead:

### Import/export verification (`scripts/audit.mjs`, report-only)
- Repo-wide scan (31 files): **0 unresolved imports** — every local named import resolves to a real export; no broken paths. (Export-usage detection is informational; it false-positives on default-exported components and internal-use exports, so it is NOT a delete list and NOT gated in CI.)

### Dead imports removed (14, each verified 0 body uses)
- `ChatTab.jsx`: dropped the entire now-dead `debtEngine` import line (currentStatus/periodsToLabel/periodsPerYear/liabilityExpensesForMonth/nextPaymentDate/simulateRecurringExtra/simulatePrepayment — all moved to botEngine) plus `Card`, `resolveN`.
- `App.jsx`: `tapLight`, `success as hapticSuccess` (haptics), `LOCK_STALE_MS` (familyShare), `clearSavedPassphrase` (familyCrypto).
- `BudgetTab.jsx`, `SaveTab.jsx`: `tapMedium`.
- Left alias false-positives intact (`success as hapticSuccess` where used, `orbColor as orbColorFor` in Pendant — both referenced via alias).

### State-mirror anti-pattern — investigated, none to remove
- Scanned for prop→`useState`+`useEffect` re-sync. Candidates (`CalcInput` raw-buffer, `CalcKeypad` expr-on-open, Settings form drafts from `cfg`) are all **legitimate edit buffers** — binding them directly to props would break typing. No change (correct outcome).

### Protected paths untouched
- OAuth `appUrlOpen` listener, snapshot `triggerSync()`, family-share lock/merge logic, and biometric boot checks were not modified. Only unused *import references* in App.jsx were trimmed (no sync/auth module exports or logic changed).
- Verified: build green, `npm test` (check-refs + smoke 4/4 + 29/29 bot golden + 0.1% fallback) all pass.

---

## Changelog — v2026.05.31.1210 (BUG-015: liability prepayment baseline drift + check-refs guard)

### BUG-015 (HIGH, money math) — prepayment baseline drifted, balance read wrong
- **Symptom:** EMI ~3981; entering 5000 + Save Prepayment showed ~8977; re-editing compounded to wrong values.
- **Cause:** `liabBaselineMap` was wired to `liabExpMap = liabilityExpensesForMonth(...)`, which **includes extra payments**. After one prepayment the baseline became EMI+extra, so the next `delta = entered − baseline` was wrong, and the prefilled edit field (also extra-inclusive) inflated. The numbers compounded each save.
- **Fix:** new `liabilityScheduledForMonth()` in `debtEngine.js` returns the scheduled EMI with `extraPayments` stripped — a **stable baseline**. `App.jsx` passes that as `liabBaselineMap` (keeps `liabExpMap` only for the ledger display). `BudgetTab` prefills a liability edit with the stable baseline EMI, not the inflated ledger value. Verified: EMI holds at 3975 across repeated prepayments; entering 5000 → +1025 prepayment, balance drops; re-open prefills 3975 (no drift).

### check-refs guard (prevents the `_shuffleSeeded`/`periodsPerYear` class of regression)
- New `scripts/check-refs.mjs` (wired into `npm test` before smoke) scans `ChatTab.jsx` + `botEngine.js` for `_helper(...)` calls that aren't locally defined or imported — catching runtime ReferenceErrors that `build`/`smoke` miss because the chat UI isn't rendered. Verified it flags a deliberately-renamed helper.

---

## Changelog — v2026.05.31.1130 (QA pass 4: income attribution semantics + typo-tolerant comparison)

### BUG-010 refinement — correct income attribution for "who earns more?"
- Pass-3 fixed self-$0 by routing all un-attributed income to the account holder, but that over-corrected (generic income shouldn't count as one person's). Correct model now: spouse-owned → spouse; self-owned → you; untagged **salary-type** ("Salary","Paycheck","Wage","Take-home") → you; **all other untagged income** (Other Income, Employer Contribution, CRA, Interest, Dividends) → **Shared/Other**. Real case now reads: Sriram $80,400 (salary) · Saru $5,900 · Shared/Other $11,438.

### BUG-014 — "who earns more?" failed on typos
- Strict phrase regex meant "wjo earns more", "who earn more", "comapre our incom" fell to the generic fallback. Added a fuzzy trigger: an "earn-ish" token + a "compare-ish" token (Levenshtein/anagram ≥0.74) also fires the comparison. When matched only fuzzily, the reply prepends a confirmation — *"Did you mean **who earns more?** — here's the comparison:"* — then shows the answer (per the "confirm + answer" UX ask).

---

## Changelog — v2026.05.31.1040 (QA pass 3: user-reported routing bugs + harness blind-spot fix)

### Harness methodology fix (why earlier "0% fallback" was wrong)
- `scripts/bot-intents.mjs` `isFallback()` checked for `"Not sure what you mean"` while the engine's real smart-fallback says `🤔 I'm not sure what you meant by "…"`. Substring/tense mismatch → **every fallback that showed category guesses was invisible to the harness**, so it under-reported. Markers corrected; true fallback rate is now **3/4196 (0.1%)** — the 3 are entries naming unknown people (correct graceful fallback). Golden assertions expanded to **28**, covering every bug below.

### BUG-009 (HIGH) — nickname/abbreviated owner not isolated
- "sri tfsa balance" returned **both** owners (BUG-001's fix matched only the exact first name; "sri" ≠ "sriram"). `_ownerIntent` now matches by exact name, fuzzy (typo), **nickname prefix** ("sri"→"sriram"), and the actual owner-prefixes on the user's category keys. "saru"/"my" still isolate correctly; unspecified still shows all.

### BUG-010 (HIGH) — "who earns more?" reported account holder as $0
- Un-attributed income (a plain "Salary"/"Other Income" with no `o` field and no name-prefixed key) fell into "Shared/Other", so the logged-in user's total read **$0** while everything piled into Shared. Fixed: spouse-owned → spouse, explicit `o:"shared"` → shared, **everything else → the account holder**. (Real case: Salary 80,400 + Other 10,000 + Employer 1,000 + CRA 438 now correctly = Sriram $91,838 vs Saru $5,900.)

### BUG-011 (MEDIUM) — "export to csv" fell to fallback
- The only export guidance lived inside the hub-howto handler, which required the word "settings/hub". Added a standalone export/CSV/backup handler ("export to csv", "download my data as csv", "tax export") → Hub → Backup guidance (guest-aware).

### BUG-012 (MEDIUM) — "prepayment savings" dumped the liability list
- No dedicated handler, so it hit the generic liability-query. Added a prepayment-savings handler: per loan with recorded extra payments, computes interest saved + periods shaved vs the no-prepayment baseline; if none recorded, explains how to log one.

### BUG-013 (MEDIUM, UX) — loan rate change auto-picked with multiple loans
- "change mortgage rate to 5.5%" silently mutated the mortgage-class loan even with 3 loans tracked. `_findLoan` now reports `{loan, explicit}`; mutating handlers (rate change, extra payment, recurring-extra) **ask which loan** when the match is by class/default and >1 loan exists. Explicit names ("home loan", "trax loan") act directly.

### Note — sync "offline" message is correct
- "sync my data now → you're in offline/guest mode" is expected when `user === GUEST_EMAIL` (Run-Offline login). Signed-in (Google) sessions flush to Drive. Not a code bug; wiring verified.

---

## Changelog — v2026.05.31.0915 (Test seam: extract botEngine + CI replay; BUG-007/008)

### Pure intent engine extracted — `src/chat/botEngine.js`
- `processAndSend` (~1,840 lines) + all its helpers moved into a new pure module `createBot(ctx)` that returns `processIntent(text)`. **Zero** React/Capacitor/App.jsx imports — the only static import is the pure `debtEngine`; every external (ledger helpers `fC/fS/getMD/secSum/getEffectiveLim/rrspContributed/rrspYearRange/_getSmartReminders`, `MONTHS/MONTHS_FULL/NOW/ls`, `scheduleLoanReminder`, all callbacks, and `pendingSlot/setPendingSlot/lastWriteRef`) is injected via `ctx`.
- `ChatTab.jsx` slimmed from 2,729 → ~335 lines; its `processAndSend` is now a thin delegator that builds `ctx` and calls `createBot(ctx)(text)`. `HeadroomCard` (JSX) stays in ChatTab. Behaviour preserved — build green, smoke 4/4, and the 4,196-question replay matches.

### CI replay harness — `scripts/bot-intents.mjs` (+ `npm test`, `npm run test:bot`)
- Imports the **real** `botEngine` with injected fixture helpers (full category vocabulary mirroring the generator, self+spouse variants, a tracked loan, a holding) and replays all 4,196 deduped questions: **0 crashes, 0.0% fallback** (the lone fallback is an unknown person+category combo — correct). Plus **18 golden-answer assertions** (snapshot, spouse-vs-self isolation, net worth, affordability, debt, next-payment date, recurring-extra, range-typo, wipe, bare-category, comparison, theme, top-N, graceful garbage). `npm test` runs smoke + this.

### BUG-007 (HIGH, latent crash) — `CURRENCY_MARKET_DEFAULTS` undefined in ChatTab
- Referenced in the portfolio "shares" pending step (ChatTab L786/795) but only defined in App.jsx and never imported → `ReferenceError` when a user added a stock and reached the market step. Fixed by defining the map inside `botEngine.js`.

### BUG-008 (MEDIUM, mis-route) — "how much do I owe?" returned a snapshot
- The summary guard's `how.*we` alternative matched "how much do i **owe**" (because "owe" ends in "we"), so debt questions got a financial snapshot. Fixed: tightened to `how.*\bwe\b.*(doing|going|stand)` and added `!/\b(owe|owed|debt|loan|loans|mortgage)\b/` exclusion to the summary guard. Caught by the new replay harness.

---

## Changelog — v2026.05.31.0820 (QA pass 2: range-typo, delete vocab, bare-category + calc validation)

### BUG-004 (HIGH) — multi-month range broke on connector typo
- "add salry from jan ro may" logged **only May**. The batch-range connector was a fixed list (`to|through|thru|-|till|until`) — the typo "ro" and "and" weren't matched, so no range registered. Fixed with a typo-tolerant connector (`to|thro?u?gh|thru|til|till|until|untill|and|&|ro|tho|too|t0|tot|2|-|–|—`) on both the batch handler ([ChatTab L1326]) and the query-range extractor (L280); also strips "from" from the category hint.

### BUG-005 (MEDIUM) — delete-verb vocabulary gap
- "wipe coffee" / "scrap dining" / "erase rent" weren't understood. Added `wipe|scrap|erase|blank` to `DELETE_ONLY_RE` ([ChatTab L332]).

### BUG-006 (MEDIUM, UX) — bare category name was a dead end
- "rent?", "coffee", "uber january" (lone category, no verb/amount) fell to fallback. Added a bare-category handler before entry-parse: strong single-category match (score ≥ 4) with no amount/verb → returns that category's value for the month.

### Validation artifacts
- `zyncbot_unique_questions.md` — 4,196 deduped prompts (from 10,000; 5,804 dup removed).
- `zyncbot_qa_validation_report.md` — full report: routing coverage (real-engine fallback ≈0%, only intentional garbage), **23/23 calculation checks** (savings/investment rate, DTI, daily burn, rolling avg, affordability, goal months, trend %, FX, net worth, CA/IN tax, amortization EMI, recurring-extra payoff, combined sum), typo-handling matrix.
- **Known limitation flagged (not a bug):** tax brackets are hardcoded 2024 rates (app date 2026); bot self-caveats but numbers drift — revisit annually.
- Build green, smoke 4/4 after each fix.

---

## Changelog — v2026.05.31.0705 (QA pass: spouse/self account resolution + crash fix)

### BUG-001 (HIGH) — spouse/relation words didn't isolate one owner
- **Symptom:** "spouse tfsa balance", "wife rrsp room", "my tfsa", "set spouse fhsa limit 8000" all returned/acted on **both** owners' accounts; set-limit silently wrote to `candidates[0]` (often the wrong person).
- **Cause:** the account-balance, limit/room, and set-limit handlers matched only the literal name prefix (fuzzy ≥0.80 or `includes`). Generic words ("spouse", "wife", "my") never mapped to an owner — "spouse" scores 0.17 vs a real name.
- **Fix:** added `_ownerIntent(lower)` (name OR relation word → "spouse"/"self"/null), `_filterByOwner(list, owner)`, `_ownerLabel(owner)` in `ChatTab.jsx`, reusing the existing `_isSpouseCat`/`_isSelfCat` (`o`-field aware). All three handlers now filter by resolved owner; unspecified queries still show all (correct).

### BUG-002 (HIGH, crash) — `ReferenceError: person is not defined`
- The limit/room "couldn't find account" fallback referenced an undefined `person` (only `personMatch` existed). Since `processAndSend` has no try/catch, it threw uncaught → no reply rendered. Fixed to use `_ownerLabel(owner)`.

### BUG-003 (MEDIUM, cosmetic) — account name leaked as a "person" label
- limit/room used `lower.includes(p)` substring matching, so "tfsa room" rendered "TFSA Limits — Tfsa". Resolved by the owner-resolution refactor (no more prefix-as-person).

Docs corrected (playbook §3/§8 claims about spouse account queries were overstated). Build green, smoke 4/4, fix validated via node harness (spouse/wife/my/name all isolate the right owner; unspecified shows all).

---

## Changelog — v2026.05.31.0612 (ZyncBot Liability Agentic Commands + Payment Reminders)

### New debtEngine helpers (`src/utils/debtEngine.js`)
- `periodDate(loan, periodIndex)` — calendar date of a given amortization period from `startDate` + frequency (period 0 ≈ one period after start).
- `nextPaymentDate(loan, asOf)` — next upcoming scheduled payment `{ period, date, amount }`, or null if paid off.
- `simulateRecurringExtra(loan, extra, asOf)` — models paying `extra` on **every remaining** period from today onward; returns `{ newPayoffPeriod, newPayoffDate, periodsSaved, interestSaved, base, withExtra }`. (Existing `simulatePrepayment` covers the one-time lump sum.)

### New notifications wrapper (`src/utils/notifications.js`)
- Installed `@capacitor/local-notifications@8.2.0` (registered via `cap sync ios` → 10 iOS plugins).
- `ensureNotificationPermission()`, `scheduleLoanReminder({loanId, loanName, date, body, leadDays=1})` (fires 9am the day before the payment; stable per-loan id so re-scheduling replaces rather than stacks), `cancelLoanReminder(loanId)`. Fire-and-forget, no-ops on web with a clear reason code (`web`/`denied`/`no-date`/`error`) so ZyncBot can explain instead of silently failing.

### New ZyncBot liability handlers (`src/chat/ChatTab.jsx`)
Added before the existing rate/frequency block, with shared `_findLoan()` / `_fmtDate()` / `_freqWord()` helpers:
- **Excess / extra / prepayment** — "pay an extra 500 on my mortgage", "prepay 2000 on the home loan" → appends an `extraPayment` at the current elapsed period, persists via `onSetLiabilities`, and reports new balance, interest saved, time shaved, new payoff (via `simulatePrepayment`). Excludes recurring phrasing.
- **Recurring extra what-if** — "if I pay an extra 100 every payment when do I close?" → `simulateRecurringExtra` → accelerated close **date**, periods saved, interest saved; offers to log the first one. Non-mutating projection.
- **Next payment date (+ reminder)** — "when is my next mortgage payment?" → date + amount + days-away. If the phrasing includes remind/notify/alert, schedules a real iOS notification (async bubble) and reports success / permission-needed / open-on-phone.
- Imports extended: `nextPaymentDate, simulateRecurringExtra, simulatePrepayment` from debtEngine; `scheduleLoanReminder` from notifications.
- Validated engine math via node harness (25y/5.5% mortgage: correct balance, Jun-1-2026 next payment $2,763, +$100/payment → 16 periods + $22k saved). Build green, `smoke-tabs.mjs` 4/4.

---

## Changelog — v2026.05.31.0530 (ZyncBot Daily Command Playbook + icons/ cleanup)

### ZyncBot daily-driver command reference
- Added `zyncbot_daily_command_playbook.md` — an operator's manual mapping **every manual app action to a natural-language ZyncBot command**, paired with the bot's actual response shape, grounded in the live intent engine in `src/chat/ChatTab.jsx`. Distinct from `zyncbot_possible_usertest.md` (which is a feature-critique log); this is the "do everything by voice" playbook.
- Sections: logging (add/replace/subtract/delete/undo, multi-month, spouse-routing), balance/standing queries, section & category lookups, trends/comparisons/analysis, the full liability amortization engine by voice (rate/frequency edits, payoff, DTI), predictive next-month HeadroomCard, portfolio, category CRUD + limits, agentic system controls (theme/Face ID/sync), conceptual FAQ, goals/tax, small talk, and graceful-failure behaviours.
- Establishes the **"always-on finance LLM" principles**: never break the fourth wall (no "offline"/"can't reach server"), typo-proof, confirm-before-destructive, self-vs-spouse disambiguation, single-turn when possible, always echo resulting state, one-word undo. Guest mode framed as a *mode*, never a failure.
- Appendix A: manual-action → voice-command coverage map (✅ fully agentic / 📖 bot guides to screen). Appendix B: regression-anchor phrase list.
- **Validated** the trickiest claims against the real matchers via a node harness: `tsfa→tfsa` anagram scores 0.88 (routes correctly), `with` is a guarded stop-word (won't misparse as "withdraw"), subtract/replace verb classification, "starting period 13" parse, and the "$400" headroom hypothetical extraction all confirmed.

### Removed unused root `icons/` directory
- Deleted the root `icons/` folder (7 stale green-"Z" `.webp` files: icon-48/72/96/128/192/256/512). They lived outside `public/` so Vite never bundled them; their only reference was the old `public/manifest.json`, already repointed to `/icon-192.png` & `/icon-512.png`. Active icon assets retained: `assets/icon.svg`+`icon.png`, `public/icon-192/512.png`, `ios/.../AppIcon-512@2x.png`. (`android/.../assets/public/manifest.json` still carries stale paths; regenerated by `cap sync android`, harmless on iOS-only.)

---

## Changelog — v2026.05.31.0408 (Cleanup, Branding & Liability Fixes)

### Liability subtract fix
- The category edit sheet only handled amounts **above** the scheduled EMI (prepayment); entering a lower amount or using the `−` key did nothing. Now it records the signed **delta** vs the EMI in either direction: positive → prepayment (shortens loan), negative → an under-payment/correction (engine adds it back to principal). New amber "below scheduled payment" insight, direction-aware Save label + toast (`handlePrepayLiability` renamed param `delta`).

### Generic naming
- Removed all personal-name references (sri/saru/etc.) from `orb.js` (dropped `saru sal`/`sri sal` NAME_KEYWORDS — the generic `salary` keyword still maps), `App.jsx` (ZyncBot tip), and `ChatTab.jsx` comments + user-facing examples (now use the configured `myEx`/`spouseEx` with a generic fallback).

### App icon redesign
- Rewrote `assets/icon.svg`: wider bars (172px), minimal 24px gaps, pushed to fill the canvas (far less whitespace), richer top→bottom **gradients** per bar, deep brand-navy backdrop, larger white `$` badge. Rendered to `assets/icon.png` via sharp and regenerated all iOS app-icon/splash assets with `@capacitor/assets`; refreshed `public/icon-192/512.png`.

### Hero head band
- Now **full-bleed**: removed the rounded bottom corners and pulled up under the topbar (`marginTop:-1`) so the accent colour runs edge-to-edge — fixes the odd white/dark corner notches (most visible in dark mode).
- Light-mode head text changed from harsh black to a deep complementary ink (`#10243a`); added a theme-aware soft text-shadow so the head text stays legible over the accent in both modes.

### Dead-asset cleanup
- Deleted unreferenced `public/icons.svg` (leftover social-media glyphs), `public/favicon.svg`, and `public/seed-personas.html`. Fixed `manifest.json` icons to point at the real `/icon-192.png` & `/icon-512.png` (were pointing at non-existent `../icons/*.webp`).

---

## Changelog — v2026.05.31.0302 (ZyncBot Agentic Upgrade)

Extended the in-place chat pipeline in `src/chat/ChatTab.jsx` (no separate responseEngine.js / Tailwind — those don't exist in this codebase). New props wired from `App.jsx`: `liabilities`, `onSetLiabilities`, `bioEnabled`, `onEnableBio`, `onDisableBio`, `triggerSync`, `isGuest`.

### Async action contract
- `handleSendText` now supports `{ async }` (posts a transient "⏳ Working on it…" bubble, replaced by the resolved outcome) and `{ card }` (rich inline glass bubble) on a handler's result, alongside the existing `{ text, action }`.

### Agentic commands
- **Sync** — "sync my data now / trigger drive backup" → new `triggerSync()` in App.jsx (mirrors the auto-upload effect; handles guest/viewer/error states) with a working spinner bubble + confirmation. Imperative-only regex (excludes "where are tax backups sent?").
- **Face ID** — "enable/disable Face ID / biometric" → runs native `enableBioUnlock`/`disableBioUnlock`; reports back; no-ops gracefully if already in the requested state.
- **Liability rate/frequency edit** — "change mortgage rate to 5.45%", "set car loan to biweekly", "…starting period 12" → locates the loan (by name keyword / class / sole loan), mutates `history`/`paymentFrequency` immutably, re-amortizes via `currentStatus`, and reports new balance/payment/payoff/interest. Persists through `onSetLiabilities`.
- **Predictive headroom** — "next month's projections", "room next month if I add $400" → aggregates projected income (plan → this-month → rolling-3mo), fixed loan EMIs (`liabilityExpensesForMonth`), rolling discretionary spend velocity, and an optional hypothetical cost; renders a `HeadroomCard` glass bubble (dark translucent, 16px radius, no white border, blur 24px) with the breakdown + per-day figure.

### Broadened Q&A
- New conceptual FAQ handler answers the recurring test-doc questions accurately: FX staleness, 24-Hour Dopamine Buffer, family sync/collision (editor-lock + merge), AES-GCM encryption, Face ID 12-hour grace, offline/guest data sovereignty, and tax/CSV export. New suggestion chips for all the agentic commands.

### Data sovereignty
- All parsing/forecasting remains fully on-device; no plain text leaves the app.

---

## Changelog — v2026.05.31.0227 (Native Feel & Motion Sprint)

### Self-hosted Inter font
- Added `@fontsource/inter` (weights 400–900) imported in `main.jsx`; removed the Google Fonts CDN `<link>` from `index.html`. The UI now renders in the correct font offline and inside the native shell with no flash-of-fallback. (~2.9 MB dist; only the latin subset loads at runtime via `unicode-range`.)

### Haptic feedback (`@capacitor/haptics`)
- New `src/utils/haptics.js` — fire-and-forget wrapper (no-ops on web/failure): `tapLight`, `tapMedium`, `selection`, `success`, `warning`, `error`.
- Wired: keypad keys (CalcKeypad + BudgetTab & SaveTab inline numpads) → light tap; Save / Done / prepayment → `success`; bottom-nav tab change → selection tick; ZyncBot fab → medium tap; `Toggle` (INR mirror, Face ID, …) → selection tick; category/investment rows → light tap.

### Motion & transitions
- Added GPU-friendly keyframes + helper classes to `index.css` (`zf-fade`, `zf-rise`, `zf-sheet`, `zf-pop`, `zf-toast`, `zf-backdrop`, `zf-press`), all gated behind `prefers-reduced-motion`.
- Tab content cross-fades on switch (`key={tab}` + `zf-fade`).
- All bottom sheets slide up (`zf-sheet`) with fading backdrops (`zf-backdrop`): CategoryEditSheet, InvestmentEditSheet, AddCatModal, AccentBottomSheet.
- Toast fades/slides in (`zf-toast`, keyed on message).

### UI refinements
- Bottom nav: active tab now has a top indicator pill + a subtle icon lift/scale and color transition.
- Tappable rows use `.zf-press` for an `:active` scale/brightness press state (paired with the light haptic).
- Toast shadow deepened for better separation.

---

## Changelog — v2026.05.31.0015 (Bug-fix & Polish Sprint)

### Native file export (Share + Filesystem)
- Added `@capacitor/share` + `@capacitor/filesystem`. New `src/utils/exportFile.js` `exportTextFile()` writes to the cache dir and opens the iOS share sheet (Save to Files / AirDrop / Mail) — fixes CSV/JSON "Download" doing nothing in the WKWebView. Web build keeps the classic anchor download.
- `handleExportData` (JSON) and `handleExportCSV` are now async and route through the helper.

### CSV period selection
- Backup section gained a **Custom** range (in addition to This-month / This-year / All-time) with `From`/`To` month-year `PeriodSelect` dropdowns. `handleExportCSV` accepts either a string range or `{ fromY, fromM, toY, toM }` and filters in absolute year*12+month space.

### Accent picker contrast
- The accent bottom-sheet is always dark, so its text was switched from theme tokens (`var(--tx)`, invisible in light mode) to fixed light colours.

### Pulse (Overview) currency mirror
- Mirror label and rate line now use `cfg.convCur`/`cfg.baseCur` (e.g. "USD mirror · 1 CAD = … USD") instead of hardcoded INR.
- The net-worth conversion line was moved **inside** the `Hero` (as `children`) so it's no longer clipped by the hero's rounded bottom edge.

### Hero legibility
- `Hero` now resolves its accent CSS var at runtime and computes relative luminance to pick black-vs-white text (and matching gauge ring colour) — fixes white text on light accents.
- `GaugeSVG` inner content is constrained to the ring's open centre (`padding: size*0.18`) so long labels like "Left this month" no longer hide behind the arc.

### Liability calculator (DebtTracker)
- **Rate revision** now takes a calendar **date** (native date picker, defaults to today) converted to a period via new `dateToPeriod()`/`periodToDate()` helpers; history shows "X% from Mon YYYY".
- **Edit / Delete** moved into a top-right `⋯` popup menu on each loan card.
- New **Next 6 payments** preview (dates + principal/interest split bars) via `UpcomingPayments`.

### ZyncBot
- **Spouse attribution fix:** when a spouse is named ("wife salary 5000") and no spouse-owned category exists, the bot now auto-creates an `o:"spouse"` category prefixed with the spouse's name and logs to it — instead of erroring or writing under the user.
- Added **liability** intents (reads `aaFamLiab_<user>`, reports balance/payoff/interest, falls through to the expense-based debt estimate when nothing is tracked) and **Hub/settings how-to** guidance. New suggestion chips for loans, currency, CSV export, accent, Face ID.

### Chat bubble theming
- User bubble switched from green (`--aa-acc-earn`) to new neutral `--aa-bubble`/`--aa-bubble-tx` tokens: grey box in light mode, lighter-grey in dark mode.

---

## Changelog — v2026.05.30.2333 (UX & Liabilities Refinement Sprint)

### Liabilities relocated to the Flow tab
- `DebtTracker` now renders inside `BudgetTab` (Flow), beneath the Dopamine Buffer, instead of the Vault tab (`SaveTab`). Loans live alongside the recurring EMI rows they generate, so debt management and cash-flow are in one place.
- `App.jsx` passes `onSetLiabilities={saveLiabilities}` to `BudgetTab2`; the same prop was removed from the `SaveTab` render, and `liabilities`/`onSetLiabilities` were dropped from `SaveTab`'s signature.

### Per-loan payment-progress chart
- New `PaymentChart` component in `DebtTracker.jsx`, shown when a loan row is expanded. Draws the full amortization balance-decline curve (SVG area + line), a dashed "you are here" marker at the elapsed period, and `#a3e635` dots for each recorded prepayment.
- Stat strip surfaces balance-now, payoff-in, and cumulative interest saved; pulls from `getLiabilityHistory` + `cumulativeLiabilitySavings` (debtEngine).

### Prepayment capture fix
- **Root cause:** `commitEditSheet` was writing the full entered amount into real `data` under a synthetic `liab_<id>` key, which `liabExpMap` immediately overwrote on the next render — so the entry appeared "ignored" and polluted the ledger.
- **Fix:** liability rows now early-return from `commitEditSheet` without writing to `data`. The prepayment surplus is captured solely via `onPrepayLiability` → `recordLiabilityPayment` + `extraPayments`. `handlePrepayLiability` now fires a `showToast("Prepayment of … recorded ✓")` confirmation.

### Pulse (Overview) INR mirror
- `OverviewTab` now receives `fI` and renders INR sub-lines (gated on `showInr && cadInr`) under the net-worth hero, each quick-stat tile, and the portfolio glance via a local `inr(n)` helper.

### Hub (Tools) improvements
- App version footer ("ZyncFin · v<APP_VERSION>") rendered at the bottom of the Hub tile grid; `appVersion` prop threaded from `App.jsx`.
- `AccentBottomSheet` redesigned: each section (Pulse/Flow/Vault/Hub) is a labelled card with a live gradient preview dot and hex readout; swatches are gradient-filled and the active one shows a ✓ check ring. Accent slot labels updated to the current tab names. Added `ACCENT_DEFAULTS` fallback map.

### Floating draggable ZyncBot fab
- The `$` launcher is now drag-repositionable via pointer events (`fabPos` state, persisted to `aaFamFabPos`). A tap (no movement) opens chat; a drag relocates and clamps it within the viewport. `touchAction:"none"` prevents scroll interference.

### CSV export with period selection
- New `handleExportCSV(range)` in `App.jsx` flattens `data` into Year/Month/Section/Category/Amount rows with RFC-4180 quoting. Range selector (This month / This year / All time) added to the Backup settings section; threaded via `onExportCSV`, `MONTHS`, `MONTHS_FULL`, `yr`, `mo` props to `SettingsTab`.

### Settings swipe-to-go-back
- The full-screen settings overlay (Personal Info and all focused tiles) now dismisses on a horizontal swipe (>80px, vertical drift <60px) back to the Hub, via `settingsSwipeRef` pointer tracking.