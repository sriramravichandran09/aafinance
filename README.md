# ZyncFin

A private family finance tracker for iPhone. Log income, expenses, and investments month-by-month, watch your stock portfolio with live prices, and ask **ZyncBot** about your money in plain English. Everything is encrypted, synced via your Google Drive, and optionally shared with a spouse.

Built with React + Vite + Capacitor. No backend — sync runs through Drive, no server to host or pay for.

---

## What it does

### Tracking
- **Three sections per month**: Earn, Spend, Invest. Each has user-defined categories with optional annual contribution limits (TFSA, RRSP, FHSA, PPF, etc.).
- **12-month and yearly views**: see trends, totals, percentages.
- **Stock portfolio**: add holdings, fetch live prices from Yahoo Finance, P&L tracking in your base currency.
- **Multi-currency**: base currency from your country, convert-display in another (e.g. CAD with INR conversion). Auto-fetched FX rates.

### Security & sync
- **Google Sign-In** — no usernames or passwords, the only auth.
- **Face ID quick-unlock** — after first sign-in, opt in to Face ID; skip Google every launch.
- **Drive backup** — your finance data is auto-uploaded to your Google Drive's hidden `appDataFolder` (invisible to other apps, invisible in your Drive UI). 30-second debounced uploads, 3-attempt retry on transient failures.
- **Snapshot encryption** — family workspace files are AES-GCM encrypted with a passphrase you set. Google can't read them.
- **Token caching** — silent token refresh on app reopen, throttled to once per minute to keep Drive API usage low.

### Family sharing
A spouse / family member can collaborate on a shared workspace with proper editor/viewer roles:

- **One file per family**, lives in the owner's Google Drive (`ZyncFin-Family.json`), shared with members via Drive's native sharing.
- **Soft-lock editor model**: only one person can be the active editor at a time. Others see a read-only view that auto-refreshes every 5 min. Lock auto-expires after 30 min of inactivity so a forgotten lock doesn't block your spouse.
- **Viewer-edits overlay**: if you make local edits while another family member is editing, your changes are kept locally and re-applied on top of the next pull, then committed when you take over as editor.
- **Drive ACL enforcement**: viewers literally can't push (Drive returns 403).
- **End-to-end encrypted**: AES-GCM 256, key derived via PBKDF2 from the passphrase; salt is the Drive fileId.

### Workspace switching
- Top-bar dropdown: "My data" vs "Family · spouse@..." vs "Family · yours".
- Each workspace has its own localStorage slot so switching never clobbers data.

### ZyncBot
A natural-language chat assistant that lives behind a floating button. Supports ~30 intent types across logging, querying, analyzing, and chitchat. See [ZyncBot details](#zyncbot-natural-language-assistant) below.

---

## Tech stack

| Layer | Choice |
|---|---|
| UI | React 19 + Vite 8 |
| Native shell | Capacitor 8 (iOS only for now; Android scaffolded) |
| Auth | `@capgo/capacitor-social-login` (native Google Sign-In on iOS) |
| Biometric | `@aparajita/capacitor-biometric-auth` |
| Keyboard control | `@capacitor/keyboard` |
| Storage (KV / Keychain) | `@capacitor/preferences` |
| Charts | Hand-rolled SVG (`src/components/BarChartSVG.jsx`) — no `recharts` in the bundle |
| Crypto | Web Crypto API (AES-GCM + PBKDF2) — no extra libs |
| Backup | Google Drive REST API (`appDataFolder` for solo, regular `drive.file` for family) |

Initial JS bundle: ~350 KB minified / ~100 KB gzipped (after lazy-loading the chat module).

---

## Project layout

```
src/
  App.jsx                  # Main app — routing, tabs, state, Drive sync, theme
  main.jsx                 # Entrypoint + ErrorBoundary
  chat/
    ChatTab.jsx            # ZyncBot — lazy-loaded (~85 KB chunk)
  auth/
    googleAuth.js          # Google sign-in wrapper, token cache
  sync/
    dataSnapshot.js        # gather/apply per-user storage as a single payload
    driveSync.js           # Drive appData REST (solo workspace)
    familyShare.js         # Drive shared-file REST + lock semantics
    familyCrypto.js        # AES-GCM passphrase encryption
    mergeSnapshot.js       # Viewer-edits overlay (diff/apply)
  components/
    BarChartSVG.jsx        # Lightweight chart replacement for recharts
scripts/
  bump-sw.mjs              # PWA service-worker version bump (prebuild)
  render-icon.mjs          # SVG → PNG icon generator
  generate-bot-dataset.mjs # Generates ~5,200 utterance/intent training pairs
  audit-bot.mjs            # Measures bot coverage against the dataset
ios/                       # Capacitor iOS shell
public/
  bot-dataset.json         # Generated training corpus (committed)
  sw.js                    # PWA service worker (web only)
assets/
  icon.svg                 # Source for app icon
```

---

## Local development

```bash
npm install
npm run dev                    # Vite dev server at http://localhost:5173
npm run build                  # Production build → dist/
npm run lint
```

For native iOS:
```bash
npx cap sync ios               # After every web build
npx cap open ios               # Opens ios/App/App.xcworkspace in Xcode
```

### Config

Create a `.env` file (gitignored) with your Google OAuth client IDs:

```env
VITE_GOOGLE_IOS_CLIENT_ID=NNNNNN-XXXX.apps.googleusercontent.com
VITE_GOOGLE_WEB_CLIENT_ID=NNNNNN-YYYY.apps.googleusercontent.com
```

The iOS client ID's reversed-form URL scheme is also hardcoded into [ios/App/App/Info.plist](ios/App/App/Info.plist) (`CFBundleURLTypes`). If you change client IDs, update both.

### Google Cloud Console setup (one-time per project)

1. Create a Google Cloud project.
2. **APIs & Services → Library → enable Google Drive API.**
3. **OAuth consent screen**:
   - User type: External, status: Testing
   - Scopes: `openid`, `email`, `profile`, `https://www.googleapis.com/auth/drive.appdata`, `https://www.googleapis.com/auth/drive.file`
   - Add Test Users (emails that will sign in — max 100 in Testing mode)
4. **Credentials → Create OAuth client ID**:
   - **iOS** client with Bundle ID `com.zyncfin.app` (or your changed bundle ID)
   - **Web** client (used as the server client ID for the iOS native flow)
5. Drop the two client IDs into `.env`.

Going past 100 users requires Google's app verification process (~4-6 weeks, free for individuals) because of the restricted Drive scopes.

---

## Installing on your iPhone (no App Store)

You need a Mac, Xcode, and a free Apple ID — no paid developer account.

1. Plug the iPhone into the Mac, trust the computer.
2. `npx cap open ios`
3. In Xcode: pick **App** target → **Signing & Capabilities** → set your **Team** (Personal Team from your Apple ID).
4. If the bundle ID `com.zyncfin.app` is taken, change it to something unique (e.g. `com.yourname.zyncfin`) AND update [capacitor.config.ts](capacitor.config.ts) AND your Google iOS OAuth client.
5. Select your iPhone in the device dropdown.
6. Cmd+R to build, sign, install.
7. First launch: iPhone → **Settings → General → VPN & Device Management** → tap your Apple ID → **Trust**.

Free signing profiles expire every 7 days. Just plug in and Cmd+R again to refresh.

---

## ZyncBot — natural-language assistant

Tap the floating bot icon (bottom-right) to open. ZyncBot understands free-form English (plus typos and casual phrasing) and routes queries to one of ~30 intent handlers.

### What it can do

| Intent | Examples |
|---|---|
| **Log income** | `add 5800 salary`, `sri salary 5800`, `received 1200 in other income`, `paid cra refund 320`, `transferred 50000 rupees to ppf` |
| **Log expense** | `rent 2300`, `add 145 hydro bill`, `spent 4.50 on coffee`, `paid daycare 1400 in april`, `slapped an extra 500 on car emi` |
| **Log investment** | `put 7000 into tfsa`, `add 200 to captain chitti`, `2 lakh saru ppf`, `stashed 500 in gold` |
| **Change / replace** | `change rent to 2400`, `set rrsp to 16500`, `update tfsa = 200` |
| **Add to existing** | `add 100 to groceries`, `tfsa +200` |
| **Subtract** | `reduce rent by 100`, `minus 500 from tfsa`, `adjust salary down by 400` |
| **Delete / clear** | `clear daycare`, `undo`, `reset miscellaneous`, `wipe loan entry` |
| **Range queries** | `rent feb to may`, `daycare march and april`, `tfsa jan through june` |
| **Multi-month log** | `add rent 2300 jan to april` |
| **Category query** | `how much rent did we pay this year`, `my tfsa balance`, `daycare ytd` |
| **Limit / room** | `how much room left in rrsp`, `is tfsa maxed`, `fhsa capacity` |
| **Max out** | `max out my rrsp`, `fill tfsa`, `top up fhsa` — auto-fills to the annual contribution limit |
| **Summary** | `how am I doing`, `net worth`, `financial dashboard`, `overall summary`, `wealth check` |
| **Saving health** | `am I saving enough`, `saving rate` — compares to the 20% rule |
| **Budget** | `budget health`, `over budget?`, `what's overspent` |
| **Spending trend** | `spending trend`, `6 month overview`, `spending pattern last 6 months` |
| **Comparison** | `who earns more this year`, `whose tfsa is bigger`, `compare credit cards` |
| **Affordability** | `can I afford 500`, `do we have room for a 2000 vacation` |
| **FX / currency** | `cad to inr rate`, `convert 1000 cad to inr`, `dollar to rupee rate` |
| **Portfolio** | `portfolio status`, `add KILO 25 shares at 60`, `worth of TSLA` |
| **Reminders** | `what should I log`, `reminders`, `pending entries` — flags categories you usually log but haven't this month |
| **Daily / weekly burn** | `daily spending`, `burn rate`, `per day expense` |
| **Quarterly** | `q1 summary`, `quarterly breakdown` |
| **Combined / household** | `combined income`, `joint spending`, `total family income` |
| **Tax estimate** | `tax estimate`, `how much tax this year` — rough estimate based on YTD income |
| **Goals** | `savings goal of 50000 by december`, `goal progress` |
| **Add / delete categories** | `add a new expense category`, `delete daycare` (multi-turn dialog) |
| **App / spouse name / joke / help** | `what does this app do`, `who's my spouse`, `tell me a joke`, `help` |
| **Date / time** | `what's today's date`, `current time` |
| **Chitchat** | `hi`, `thanks bot`, `good night` |

### How it works

ZyncBot is **rule-based, not ML**. The parser pipeline:

1. **Fuzzy normalizer** — corrects typos in finance keywords (`tsfa` → `tfsa`, `groseries` → `groceries`) with a stop-word list that prevents over-correction (`with` doesn't become `withdraw`).
2. **Greeting/thanks short-circuit** — only fires if the whole message is a greeting.
3. **~30 top-level regex handlers** for distinct intents (FX, net worth, max-out, range query, etc.).
4. **Entry intent parser** for "log X amount" patterns — extracts verb (add/replace/subtract), amount (with `k/l/m/cr/lakh/crore` suffixes), and category hint.
5. **Short-form inference** — if the input is `<words> <number>` with no verb, but the words match a known category, infer ADD.
6. **Fuzzy category matching** with plural stemming (`grocery` ↔ `groceries`).
7. **Multi-turn pending-slot dialogs** for portfolio add, category add, category delete, and disambiguation.
8. **Smart fallback** — if no handler matches, the bot echoes what it saw and offers up to 3 closest-matching categories as "Did you mean…?"

### Coverage

Measured against [public/bot-dataset.json](public/bot-dataset.json), a 5,200-utterance corpus across 10 user archetypes (cross-border immigrant, tech professional, busy parent, casual mobile typer, debt crusher, freelancer, dictator, polite verbose, analytical investor, micro-budget minimalist):

| Sample size | Coverage |
|---|---|
| 53 representative queries from each archetype | **100%** (all detected) |
| 103-query stress-test set including edge cases | **98.1%** |

The 2 failure cases are pathological abbreviations (`sl` for salary, `cc1` for credit-card-key) that no rule-based parser can reasonably classify.

### Generating training data

```bash
node scripts/generate-bot-dataset.mjs --me sri --spouse saru
# → public/bot-dataset.json (~684 KB, 5,200 utterance/intent pairs)
```

Defaults to generic names if no flags are passed. The corpus is parameterised on the user's name and spouse's name so categories like "sri tfsa" / "saru ppf" reflect the actual user.

### Auditing the bot

```bash
node scripts/audit-bot.mjs
```

Runs the parser logic against a built-in test corpus and prints per-query outcomes (matched intent or MISS) and a coverage summary. Used to verify regressions when changing parser logic.

---

## How sync works (under the hood)

### Solo mode
- Per-user finance data is kept in `localStorage` under per-user keys (`aaFam6_<email>`, `aaFamCats6_<email>`, …).
- Changes trigger a 30-second debounced upload to your Drive's `appDataFolder` as `zyncfin-snapshot.json`.
- On login, the app pulls the remote and compares to local; if both have data and differ, a conflict modal asks "Use Drive backup" or "Keep this device's data".

### Family mode
- Workspace state is `{ kind: "family", ownerEmail, fileId }`.
- Storage keys gain a `_fam_<ownerEmail>` suffix so each workspace has its own slot.
- Drive operations go through `src/sync/familyShare.js`:
  - Owner runs **invite** → creates `ZyncFin-Family.json` in their Drive → calls `drive.permissions.create` to grant member access.
  - Members see the file under "Shared with me" in their Drive.
  - On each pull/push, the snapshot is encrypted via `familyCrypto.js` (AES-GCM, key from PBKDF2 with fileId as salt).
  - The `lock` field (editor identity + heartbeat) stays *outside* the ciphertext so all members can read it without the passphrase.
- Auto-pull every 5 min while in family mode. Auto-push every 10s when you hold the editor lock.

### Viewer-edits overlay
- When you're a viewer, your local edits are tracked vs the last clean pull (`familyBase`).
- Next pull: app downloads the editor's new snapshot, computes your `pending = diff(current, familyBase)`, overlays pending on top of the new editor data.
- When you take over as editor, your pending edits are baked into the file on push.
- Per-field merge strategy: numeric leaves (`data`, `lims`) merge per-leaf, `cfg` per-key, `cats` and `port` arrays use "viewer-wins-if-touched".

---

## Notable architectural choices

- **No backend**: trivially scales to N users because each user is independent. The only shared cost is Drive API quota, well within Google's free tier for spouse-pair usage.
- **WKWebView limits**: app size ~25 MB installed, well under iOS's safe limits. Bundle was deliberately kept small (no recharts, lazy ChatTab) so cold-start on older devices stays smooth.
- **CSS-vars-driven theming**: `THEME_CSS` injected at runtime; html/body use the same CSS vars so safe-area regions don't show through with the wrong color when you switch themes.
- **iOS chrome forced to Dark** (`UIUserInterfaceStyle = Dark` in Info.plist) so the iOS-level toolbar/keyboard accessory always matches the app theme regardless of system setting.
- **Lazy ChatTab + custom comparators on `React.memo`** for the heavy tabs (Home, Section, Yearly, Portfolio) — skip re-renders when callbacks change identity but data hasn't.

---

## Scripts reference

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server with HMR |
| `npm run build` | Production build → `dist/` |
| `npm run lint` | ESLint |
| `npm run preview` | Serve the production build locally |
| `npx cap sync ios` | Copy web build into the iOS shell |
| `npx cap open ios` | Open Xcode workspace |
| `node scripts/render-icon.mjs` | Re-rasterize the app icon from SVG |
| `node scripts/generate-bot-dataset.mjs --me X --spouse Y` | Regenerate the bot training corpus |
| `node scripts/audit-bot.mjs` | Measure bot intent coverage |

---

## Roadmap

- **MiniLM-based intent classifier**: deferred for now (would add ~22 MB to the iOS app). Plan documented in conversation history; bring it in when paraphrase coverage matters more than install size.
- **Android build**: scaffolded but not signed / tested end-to-end.
- **Web deployment**: app builds for web; OAuth client just needs a hosted origin added. No backend changes required.
