# ZyncFin — Premium Master Blueprint

A private family finance and cross-border wealth tracking engine for iOS. Log income, expenses, and investments month-by-month, watch your global stock portfolio with live price feeds, and interact with **ZyncBot** using natural language. Everything is end-to-end encrypted, backed up securely via your private Google Drive infrastructure, and shared seamlessly with a spouse.

Built with React 19 + Vite 8 + Capacitor 8. Designed with a custom "Liquid Glass" neo-minimalist visual layout inspired by elite mobile banking and budgeting software (such as Buddy and Copilot), completely bypassing third-party cloud costs through serverless local-first synchronization.

---

## Onboarding & First-Time Launch Experience

ZyncFin implements an automated, high-conversion visual onboarding funnel for first-time launches, explicitly eliminating initial user friction.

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

### 1. The Interactive Carousel Funnel
- **Dynamic Onboarding Sheets**: If no local cache keys are found on app initialization, a smooth horizontal paging card carousel (`src/components/OnboardingCarousel.jsx`) activates with native-feeling momentum scrolling. 
- **The Dual-Action Gateway**: Offers a prominent primary action trigger to link a Google account for cross-device syncing, paired with an explicit, friction-free alternative option button: **"Run Offline Mode"**. This local-first bypass allows the user to immediately initialize local ledger memory stores (`localStorage`) without requiring network connectivity, web configurations, or cloud credential screens.

---

## Architecture & Visual System

ZyncFin features a highly refined, card-centric design framework optimized for haptic scannability, structural consistency, and fluid screen transactions.

```
┌────────────────────────────────────────────────────────┐
│  [Family Workspace ▾]                   [ CAD / INR ]  │ ← Global Workspace & FX Bar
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
│  │ 🛒 Day Care     (●) [██████████░░░░] 65%   $1,400 │  │ ← Circular Emoji & Filled Progress Bar
│  │ ⚡ Hydro Bill   (●) [████░░░░░░░░░░] 32%     $150 │  │
│  └──────────────────────────────────────────────────┘  │
├────────────────────────────────────────────────────────┤
│  [Home]        [Sections]     [Forecast]      [Chat]   │ ← Fixed Tab-Bar Navigation
└────────────────────────────────────────────────────────┘
```

### Advanced UI Subsystems
- **Tactile Grid Panels**: Ledger layout containers utilize rounded corners (`border-radius: 16px`), rich structural drop-shadow boundaries, high-contrast values, and clean borders over a unified dark sheet context.
- **Micro-Icon Category Indicators**: Every finance target row embeds a crisp, circular background emblem housing an emoji indicator or shorthand symbol matching its category identity, improving scanning efficiency during fast screen scrolls.
- **"In My Pocket" Velocity Vector**: Displays an automated, rolling disposable income metric for the current day or week. Computed dynamically on initialization by calculating: `[Total Projected Income] - [Fixed Expenses] - [Target Savings/Investment Allocations]`, providing immediate spending parameters without manual calculations.
- **Embedded Math Keypad (`src/components/CalcKeypad.jsx`)**: Active transactional forms call a smooth, native-feeling calculator overlay panel. Inputs process evaluation expressions locally (`1500+2500`) and pipe the computed totals directly into the underlying category row upon confirmation.
- **Reactive UI Synchronization**: Modifying ledger amounts, logging items via chat, or flipping the global currency slide recalculates all downstream data matrix structures (Net Worth, Profit %, and FX conversion views) immediately in-memory without initiating page or tab re-renders.

---

## ZyncBot Chat Assistant Interface & Visual Design

The chatbot interface is engineered to feel integrated, lightweight, and modern, mirroring premium iOS native interaction modules.

```
┌────────────────────────────────────────────────────────┐
│  ✨ ZyncBot                  ● Online   [April 2026]   │ ← Translucent Header
├────────────────────────────────────────────────────────┤
│                                                        │
│  ┌──────────────────────────────────────────────────┐  │
│  │ Hey Sriram! I'm your financial assistant. 👋     │  │ ← ZyncBot Glass Bubble
│  └──────────────────────────────────────────────────┘  │
│                                                        │
│                    ┌────────────────────────────────┐  │
│                    │ add daycare 1400 for april     │  │ ← User Core Bubble
│                    └────────────────────────────────┘  │
│  ┌──────────────────────────────────────────────────┐  │
│  │ ✅ Done! Added $1,400 to Day Care.               │  │
│  │ Previous: $0 → New: $1,400                       │  │ ← Action State Confirmation
│  └──────────────────────────────────────────────────┘  │
│                                                        │
│  [ How am I doing? ]  [ Show expenses ]  [ Trend ]     │ ← Micro-Action Layout Chips
├────────────────────────────────────────────────────────┤
│  [ Ask anything or log an entry...               ] [▲] │ ← Floating Input Deck
└────────────────────────────────────────────────────────┘
```

### 1. Color System Tokens (Dark Palette)
The chat interface targets a deep, balanced dark spectrum mixed with neon status anchors:

| UI Token Element | Color Assignment (HEX / RGBA) | Functional Intent |
|---|---|---|
| **App Canvas Background** | `#0B0E14` | Deep pitch base eliminating screen bleed on OLED viewports |
| **Glass Card Fill** | `rgba(255, 255, 255, 0.04)` | Semi-transparent pane base for conversational tracks |
| **Glass Boundary Stroke**| `rgba(255, 255, 255, 0.08)` | Razor-thin border defining content container margins |
| **User Message Bubble** | `linear-gradient(135deg, #1E293B, #0F172A)` | Muted structural tone containing user message arrays |
| **ZyncBot Primary Glow** | `linear-gradient(135deg, #00C878, #3B8BF0)` | Ambient signature gradient accent denoting active intelligence |
| **Emerald Neon (State)** | `#00C878` | Applied to positive updates, income logs, and safe spending boundaries |
| **Warm Amber (State)** | `#F59E0B` | Triggers whenever category tracking lines scale past 80% capacity |
| **Pulsing Coral (State)**| `#EF4444` | Enforced when budget ceilings are violated or metrics fall out of bounds |

### 2. Layout & Typography Matrix
- **Overlay Transition Sheet**: The chat context materializes via a smooth bottom slide-up overlay sheet (`translate-y`), taking up 100% of the native view frame. It applies an isolated background filter (`backdrop-filter: blur(24px)`) to keep layers legible.
- **Asymmetrical Message Bubbles**:
  * **User Element**: Pushed to the right flank. Sharp bottom-right edge tracing (`border-radius: 16px 16px 4px 16px`), using white high-contrast text (`#FFFFFF`) to pop against the slate base.
  * **ZyncBot Element**: Anchored to the left flank. Sharp bottom-left edge tracing (`border-radius: 4px 16px 16px 16px`). Content uses structural line-height configuration (`line-height: 1.65`) and thin inner card spacing rules (`padding: 10px 14px`).
- **Dynamic Context Pill Track**: Horizontal swipe-scrolling micro-action chips sit right above the input deck. These pills use a completely borderless glass token structure (`rgba(255,255,255,0.03)`) and use clear typography labels (`font-size: 11px; color: #94A3B8`). Tapping a chip immediately passes its string statement directly into the processing engine stack.
- **The Floating Input Deck**: Fixed strictly to the bottom viewport safe-area boundaries to prevent keyboard overlay collisions. Incorporates an inline text container with borderless dimensions and houses a circular execution trigger button (`width: 38px; height: 38px`). The button changes color dynamically—shifting from neutral gray to vibrant **Emerald Neon** the microsecond text is registered in the field.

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

- **`id`**: Cryptographically secure local UUID-v4 identifier. Prevents row key collisions globally.
- **`updatedAt`**: High-precision ISO sub-millisecond timestamp documenting the exact moment of user save.
- **`deleted`**: Soft delete boolean flag. When a row is cleared, this switches to `true`, ensuring deletion metrics propagate smoothly to your spouse's device instead of re-pulling old file records.

### 2. Serverless Coordination Layer (Google Drive REST API)
- **The Core File Location**: The primary wallet manager generates an hidden file asset named `ZyncFin-Family.json` inside their root space via the native `drive.file` scope.
- **Instant Spouse Invitation Protocol**: Inviting a family member bypasses verification systems entirely. The app initiates a direct background `POST` request to the Google Access Control List (ACL) endpoint:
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
- **Spouse Side Onboarding**: When your spouse signs in, the app queries Drive under the parameter query string `name = 'ZyncFin-Family.json' and sharedWithMe = true`. Once localized, both applications are automatically pinned to the exact same file infrastructure.

### 3. Conflict Reconciliation Routine (Last-Write-Wins Element Set)
Because your data models exist as atomic elements with explicit timestamps, synchronization conflicts are logically impossible. If edits happen concurrently or while completely disconnected, the system automatically resolves the records on network reconnect using a localized merge function:

```javascript
export function reconcileLogs(localLog, remoteLog) {
  const masterLogMap = new Map();

  // 1. Map down the incoming cloud dataset state
  remoteLog.forEach(record => masterLogMap.set(record.id, record));

  // 2. Overlay local ledger mutations against timestamps
  localLog.forEach(localRecord => {
    const remoteRecord = masterLogMap.get(localRecord.id);
    
    if (!remoteRecord) {
      // Unseen transaction event on this device, retain it
      masterLogMap.set(localRecord.id, localRecord);
    } else if (new Date(localRecord.updatedAt) > new Date(remoteRecord.updatedAt)) {
      // Local transaction contains a newer modification timestamp, overwrite cloud entry
      masterLogMap.set(localRecord.id, localRecord);
    }
    // Else: Remote cloud record is strictly newer or identical, discard local stale node
  });

  return Array.from(masterLogMap.values());
}
```

### 4. Background Execution Lifecycle Plan
1. **Local Isolation Interceptor**: When entries are added, deleted, or edited, update your `localStorage` arrays immediately. The UI layer always reads directly from local memory frames, guaranteeing a 100% functional experience with zero interface lag even while offline.
2. **Network Listener Hook**: Integrates the native `@capacitor/network` monitoring plug. The second a state shift changes from `offline` to `online`, it invokes a background execution pass of `triggerSync()`.
3. **The Sync Execution Loop**:
   - **PULL**: Performs a single non-blocking stream read from the shared cloud file ID.
   - **RECONCILE**: Feeds arrays into `reconcileLogs(local, remote)`.
   - **COMMIT**: Commits the deduplicated array cleanly back into local device cache storage.
   - **PUSH**: Executes a single non-blocking upload pass of the unified file log array upward into the Google Drive node.
4. **Passive Synchronization Heartbeat**: Configures a non-obtrusive background loop worker via a basic interval script (`setInterval`), triggering a background **Pull & Reconcile** pass every 3 to 5 minutes while the app is active to absorb new data logged concurrently by your spouse.

---

## Core Feature Set

### 1. Cross-Border Wealth & Forecasting Engine
- **Unified Section Ledgers**: Manages entries across Earn, Spend, and Invest parameters. Individual row entries map dynamically to master lists with deep structural validation.
- **Tax-Advantaged Headroom Gauges**: Automatically tracks and enforces maximum annual contribution limits across registered products (Sri RRSP: `$16,500.00`, Saru RRSP: `$17,000.00`, TFSA, FHSA, and maturity horizons like PPF `Year: 2034`).
- **Deep Portfolio Layout (`portfolio_data`)**: Parses transactional assets against structural indices: `Name`, `CURRENCY`, `AccountShare`, `NameInstrument`, `Position`, `Avg Price`, `Current price`, `Change %`, `BuyValue`, `MarketValue`, `CAD MarketValue`, `Profit %`, `P&L - Base CUR`, `CADINR`.
- **Macro Wealth Forecasting (`src/components/ForecastTab.jsx`)**: A calculation tab that evaluates historical monthly cash flows, compounding interest velocities, investment run-rates, and multi-currency property assets (e.g., the BLR Plot) to forecast long-term multi-year retirement outcomes and milestone trajectories under customizable "what-if" models.

### 2. Privacy & Drive Infrastructure
- **Biometric Lockout**: Integrates Face ID/Touch ID verification chains directly over the application state, encrypting and isolating local client data stores (`localStorage`).
- **Hidden AppData Sandbox**: Backup operations route natively through Google Drive's hidden `appDataFolder` scope, separating core data storage layers from accidental user deletion or modification.
- **Passphrase-Derived AES-GCM Envelope**: Sync data strings are fully encrypted locally via the Web Crypto API using keys derived from user passphrases before network flight.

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
scripts/
  generate-bot-dataset.mjs # Produces ~5,200 testing utterances parameterized for shared names
  audit-bot.mjs            # Runs local verification checks to monitor intent processing margins
ios/                       # Core native Xcode project structure mappings
public/
  bot-dataset.json         # Master testing dataset array compiled for local classification verification
```

---

## ZyncBot: Proactive Financial Intelligence

ZyncBot operates out of an intuitive overlay panel, utilizing on-device token extraction engines to parse and evaluate transactional data streams without requiring network access.

### Model Context Protocol (MCP) Integration
ZyncFin incorporates a built-in **MCP Server Layer** (`src/chat/mcpAdapter.js`). This standardizes your encrypted financial data schema into a uniform, readable context format. When exploring deep data correlations, you can connect your local workspace securely to advanced developer configurations (such as Claude Desktop or custom script sandboxes), enabling complex data parsing without sharing your cloud credentials or exposed keys.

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