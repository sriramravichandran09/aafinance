# ZyncBot — Daily Command Playbook

> **Purpose.** This is the *operator's manual* for ZyncBot from the perspective of someone who lives in ZyncFin every day. Everything you can do by tapping around the app — logging, editing, deleting, querying, forecasting, changing settings — you can also just *say* to ZyncBot. Each entry below pairs a **natural-language command** (`▸ user`) with the **actual response shape** ZyncBot returns (`◂ bot`), grounded in the real on-device intent engine in `src/chat/ChatTab.jsx`.
>
> **Design intent.** ZyncBot should feel like a finance LLM that *handles everything*. It never says "I can't do that on-device" or "I'm not connected." All parsing, math, forecasting, and FX live locally — the only thing the network touches is the optional Google Drive snapshot sync and live stock/FX quotes, and even those degrade gracefully. The user should never feel a seam.
>
> **How to read responses.** `{…}` marks values filled from the user's real data. `**bold**` is how the bot emphasises numbers. Money is rendered through `fC`/`fS` in the user's base currency. Months resolve relative to the app's "today."

---

## 0. Conversation principles (the "always-on LLM" feel)

These are not commands — they're behaviours the bot must keep consistent so it reads like a single intelligent model, not a rule list.

| Principle | What it means in practice |
|---|---|
| **Never break the fourth wall** | No "I'm offline", "I can't reach the server", "as an AI". If a live quote/FX is stale, say *"using the last rate I have (⚠ from {date})"* — never *"no internet"*. |
| **Typo-proof** | Levenshtein + anagram + stem fuzzy matching. "stahsed 5k in tsfa", "grocey 120", "morgage balance" all resolve. |
| **Confirm before destructive/ambiguous writes** | Low-confidence category match (<3 score) → *"Did you mean **{cat}**? yes/no"*. Deletes always confirm. |
| **Disambiguate self vs spouse** | If both you and your spouse have a matching category and you didn't name anyone → *"Whose {cat} — {you} or {spouse}?"* |
| **Single-turn when possible** | If name + amount + section are all in one message, do it in one shot. Only fall into slot-filling when something's missing. |
| **Always echo the resulting state** | Every write replies with the new value *and* the new section total, so the user never re-asks "did it save?" |
| **Undo is one word** | "undo" reverts the last write to its prior value. |

---

## 1. Logging entries (the #1 daily action)

Replaces: tapping Earn / Spend / Invest tab → category row → keypad.

| ▸ user says | ◂ bot does | notes |
|---|---|---|
| `salary 5800` | Adds 5800 to your Salary category → echoes new Income total | bare "name amount" with no verb still works |
| `add groceries 240` | `✅ Done! **Groceries** → **{240}** \n\n {Month} Expenses: **{total}**` | |
| `paid rent 2300` | logs Rent 2300, shows running Expenses total | |
| `spent 60 on coffee` | matches Coffee/Dining category, logs 60 | |
| `got 1200 freelance` | adds to Freelance income | |
| `invest 1000 rrsp` | logs to RRSP, shows annual-limit room remaining | |
| `change rent to 2360` | **replaces** Rent (set, not add): `{2300} → {2360}` | "change/set/update/is/was" = replace |
| `set tfsa 7000` | replaces TFSA value with 7000 | |
| `rent is 2400` | replace via "is" | |
| `add coffee 12` then `coffee 8` | second one **accumulates** if it's an "add" verb; if ambiguous, asks *"replace or add?"* | |
| `maxed out my rrsp with 16500` | replace, flags if over annual limit | "with" is a stop-word so it won't be misread as a category |
| `reduce 500 from rent` | **subtracts**: `Rent − 500 → {new}` | |
| `minus 200 groceries` | subtracts 200 | |
| `clear rent` / `undo salary` / `reset misc to 0` | zeroes the category for the month (after the value echo) | pure delete |
| `delete that` / `undo` | reverts the **last write** to its previous value | |
| `add daycare 1100 in march` | logs to a **specific month** | named months, "last month", "this year" all parse |
| `rent 2300 jan to april` | **multi-month batch** — writes 2300 to Rent for Jan, Feb, Mar, Apr; lists each | |
| `spouse salary 4500` | routes to a **spouse-owned** income category; auto-creates "{Spouse} Salary" if none exists, owned by spouse | fixes the old "added under my name" bug |
| `my salary 5800` | routes explicitly to your own category | |
| `wife daycare 600` | "wife/husband/partner" → spouse's category | |

**Validated reply example (single add):**
```
▸ add groceries 240
◂ ✅ Saved! **Groceries** **+₹240** → **₹740**

   May 2026 Expenses: **₹4,860**
```

**Validated reply example (spouse auto-create):**
```
▸ priya salary 4500
◂ ✅ Created **Priya Salary** under **Income** (owned by Priya) and logged **$4,500** for May 2026.
```

---

## 2. Quick balance & "where do I stand" questions

Replaces: glancing at Pulse / Overview tiles.

| ▸ user says | ◂ bot returns |
|---|---|
| `how am I doing?` | 📊 month snapshot — income/expenses/invested/cash-left, savings rate %, investment rate %, top expense, + age-based retirement milestone if DOB set |
| `how much money do I have?` / `what's left?` | 💵 Cash Balance = income − expenses − invested for the month |
| `cash balance this year` | YTD income − expenses − invested |
| `savings rate` | folds into the snapshot (savings % of income) |
| `budget health` | 🏦 per-category limit status: 🚨 over / ⚠️ near (≥80%) / ✅ on-track, with $ left on each |
| `net worth` | 💎 portfolio MV + YTD invested − YTD loan/credit flow, labelled a rough indicator |
| `can I afford 500?` | 💰 cash available, after-purchase balance, ✅/⚠️ verdict + buffer warning |
| `do I have room for a 1200 trip?` | same affordability engine with 1200 |

**Validated reply example:**
```
▸ how am I doing?
◂ 📊 **May 2026 Snapshot**

   💰 Income:    $8,300 ↑4%
   🛒 Expenses:  $4,860 ↓6%
   📈 Invested:  $1,500
   💵 Cash left: $1,940

   🎯 Savings rate: **41%** — excellent! 🏆
   📦 Investment rate: **18%**

   🔍 Top expense: **Mortgage** ($2,100)
```

---

## 3. Section & category lookups

Replaces: scrolling a tab to read a number.

| ▸ user says | ◂ bot returns |
|---|---|
| `show expenses` | 🛒 every expense category for the month, sorted, with % of total |
| `income summary` / `show income` | 💰 income breakdown |
| `show investments` | 📈 investment breakdown |
| `how much is rent?` | 📌 Rent current value + limit % if set |
| `what did I spend on groceries?` | groceries value for the month |
| `groceries this year` | YTD total for that one category |
| `tfsa balance` | 📌 TFSA balance + annual room left (all owners if you don't say whose) |
| `spouse rrsp` / `my rrsp` / `priya tfsa` | isolates **one owner** — by name *or* relation word (spouse/wife/husband/partner, my/mine) |
| `rrsp room` / `how much more can I put in tfsa?` | 📊 contributed / limit / **room left** (owner-filtered same as above) |
| `what % goes to rent?` | 📊 Rent as % of income **and** % of expenses |
| `rent + groceries total` | 📊 combined sum of two categories + % of income |
| `room in daycare` | category limit, spent, room, status badge |
| `portfolio` | 📈 total value, P&L, return %, per-holding lines |
| `how much is the BLR plot worth?` | fuzzy-matches a portfolio holding by name → value + P&L |

---

## 4. Trends, comparisons & analysis (the "memory" payoff)

Replaces: there is no manual screen for most of these — this is bot-only power.

| ▸ user says | ◂ bot returns |
|---|---|
| `spending trend` / `6 month overview` | 📈 last 6 months in/out/invested + up/down verdict |
| `rent trend` | 📈 6-month bar history for one category + MoM % + 6-mo avg |
| `compare march vs april` | 📊 side-by-side income/exp/inv/cash with ↑↓% |
| `compare last 2 months` | auto-picks previous + current month |
| `Q1 summary` / `second quarter income` | 📅 quarter totals + savings rate |
| `quarterly breakdown` | 📅 all completed quarters this year |
| `yearly summary` / `YTD` | 📅 Jan→current totals + savings/investment rate |
| `rolling 3-month average` | 📊 last 3 months listed + average/month |
| `6 month average groceries` | rolling average for one category |
| `daily spending` / `burn rate` | 📊 daily avg, weekly avg, projected month-end vs income |
| `what changed?` / `why did expenses go up?` | 📈 biggest movers up & down vs last month |
| `top 3 expenses` / `where is my money going?` | 🛒 ranked top-N with % |
| `investment allocation` / `where is my money invested?` | 📈 per-account split with % bars |
| `who earns more?` / `compare our income` | 💰 you vs spouse with %, names the leader |
| `combined income` / `family income` | 💰 household total + per-earner breakdown + cash after outflows |
| `what should I log?` / `reminders` | 📋 recurring categories that look missing this month, with typical amounts |

---

## 5. Liabilities / loans (full amortization engine, by voice)

Replaces: Flow → Liabilities calculator. **This is what makes it feel like a real finance model.**

| ▸ user says | ◂ bot does |
|---|---|
| `how much do I owe?` / `total debt` / `show my loans` | 🏦 each loan: live balance, payment/period, payoff-in label; plus total outstanding + projected interest |
| `mortgage balance` | targets the named loan, shows its current amortized balance |
| `mortgage payoff date` | payoff-in label from the engine |
| `prepayment savings` | reads the loan's recorded extra payments → interest saved |
| `change mortgage rate to 5.5%` | mutates rate history immutably, **re-amortizes**, replies with new balance/payment/payoff/interest |
| `set car loan rate to 6.2% starting period 12` | rate change effective from period 12 only (preserves prior history) |
| `switch the mortgage to biweekly` | changes payment frequency, re-amortizes |
| `pay an extra 500 on my mortgage` | logs a one-time **prepayment** at the current period → new balance, interest saved, time shaved, new payoff |
| `prepay 2000 on the home loan` | same lump-sum prepayment flow |
| `when is my next mortgage payment?` | 🗓 next payment **date** + amount + days-away |
| `remind me about the mortgage payment` | schedules a **real iOS notification** the day before (handles permission / web gracefully) |
| `if I pay an extra 100 every payment, when do I close?` | 🔮 recurring-extra what-if → accelerated **close date**, periods saved, total interest saved |
| `debt to income ratio` | 💳 debt-payment categories vs income, DTI % with health verdict |

**Validated reply example (rate change):**
```
▸ change my mortgage rate to 5.5% starting period 13
◂ 🏦 Updated **Home Mortgage** — rate → **5.5%** from period 13.

   Re-amortized: balance **$412,300**, payment **$2,640**/mo,
   payoff in **22 yrs 3 mos**, projected interest **$198,540**.
```

> **Logging a prepayment** is done from the Flow tab (enter more than the scheduled EMI) — the bot explains this when asked, rather than silently failing: *"In the Flow tab, enter more than the scheduled payment on a loan to log a prepayment and see interest saved."*

---

## 6. Predictive headroom forecast (next-month, glass card)

Replaces: nothing manual — this is the flagship "LLM that thinks ahead" feature.

| ▸ user says | ◂ bot returns |
|---|---|
| `next month's projections` | 🔮 a **HeadroomCard** glass bubble: projected income, fixed loan outflows, typical (rolling-3mo) discretionary spend, projected headroom, ~$/day to spend |
| `how much room next month if I add a $400 expense?` | same card with the $400 hypothetical subtracted, and a verdict line |
| `can I afford a new $250/mo cost next month?` | forecast with the hypothetical folded in; ⚠️ shortfall warning if it goes negative |

**Validated reply (card fields are real):** projected income = next-month plan → else this month actual → else rolling-3mo earnings; fixed debt = `liabilityExpensesForMonth`; discretionary = rolling-3mo non-liability expenses; headroom = income − (fixed + discretionary + hypothetical).

```
▸ room next month if I add $400
◂ 🔮 **June 2026 projection** after the extra $400 you mentioned,

   You're projected to have **$1,510** of headroom next month (~$50/day).
   [glass card: +Income $8,300 · −Loans $2,640 · −Typical $3,750 · −Added $400]
```

---

## 7. Portfolio / stock management

Replaces: Vault → Portfolio add flow.

| ▸ user says | ◂ bot does |
|---|---|
| `add portfolio` | starts the guided flow: ticker → shares+price → market/currency |
| `add AAPL 25 shares at 180` | parses ticker/qty/price in one shot, then just asks market |
| `buy 100 RELIANCE at 2900` | same, defaults toward your base-currency market |
| (reply) `india` / `canada` / `us` / `yes` | sets market+currency, appends the holding, points to Portfolio tab |
| `portfolio` / `show portfolio` | total value, P&L, return %, per-holding |
| `how much is AAPL worth?` | single-holding value + P&L + shares @ price |

---

## 8. Categories (create / delete by voice)

Replaces: Hub → Categories management.

| ▸ user says | ◂ bot does |
|---|---|
| `add category Gym in expenses` | one-shot create under Expenses |
| `add a category called Uber under expenses` | one-shot create |
| `add category` | guided: asks name → asks section (earn/spend/invest) |
| `new income source Side Hustle` | creates under Income |
| `delete category gym` | confirms → deletes (entries preserved in data) |
| `remove the rent category` | confirm → delete |
| `set tfsa limit 7000` | sets the **annual limit** on TFSA for the contribution year |
| `set spouse fhsa limit 8000` | sets the **spouse's** account limit (resolved by name *or* the word "spouse/wife/husband") |

---

## 9. App control / settings (agentic system commands)

Replaces: digging through Hub menus.

| ▸ user says | ◂ bot does |
|---|---|
| `switch to dark mode` / `change theme to light` / `auto mode` | 🎨 flips theme immediately, confirms |
| `enable Face ID` / `activate biometric security` | 🛡️ launches enrollment async; confirms when approved (already-on/off handled) |
| `turn off Face ID` | 🔓 disables quick-unlock |
| `sync my data now` / `back up to drive now` | ☁️ flushes latest changes to Google Drive, returns success/why-not |
| `how do I change currency?` | ⚙️ Hub quick-guide (currency, accent, theme, backup, family) |
| `export to csv` / `tax export` | 📑 explains Hub → Backup → Export CSV with period/range; works for guests locally |
| `change accent color` | guides to the Hub accent tile (per-section colour) |

> **Guest mode is handled gracefully, never as an error:** `sync now` for a guest → *"You're in offline/guest mode 🔒 — everything's saved locally on this device. Sign in with Google to enable cloud sync."* This is framed as a *mode*, not a failure.

---

## 10. Conceptual "how does this work?" (so it reads like a domain expert)

Replaces: a help doc the user would never open. These make the bot feel knowledgeable, not scripted.

| ▸ user asks | ◂ bot explains (accurately) |
|---|---|
| `how stale is the FX rate?` | cached in state, tagged ⚠ stale once not fetched today; interbank mid-market, no bank spread |
| `what's the 24-hour dopamine buffer?` | 24h hold; not subtracted from "Left to spend" until confirmed; opportunity-cost note from logged loan interest |
| `what happens if my spouse and I edit at the same time?` | per-device local edits, editor-lock on the shared Drive file, **merge** not overwrite |
| `is my data encrypted?` | AES-GCM client-side, passphrase-derived key, credentials in iOS secure storage |
| `how long is the Face ID grace window?` | 12 hours of activity before re-challenge |
| `is my offline data private?` | guest data lives only in on-device `localStorage`; later sign-in **merges** rather than wipes |
| `where do tax exports go?` | Hub → Backup → Export CSV; guests export locally; deductible tagging on roadmap |
| `what does this app do?` | tailored overview that detects your region from accounts (RRSP/TFSA → CA, PPF/LIC → IN, 401k → US) |

---

## 11. Goals & planning

| ▸ user says | ◂ bot returns |
|---|---|
| `save 50k by December` | 🎯 monthly savings rate → months needed → on-track / short-by + extra/month required |
| `savings goal` (no amount) | current monthly savings, rate %, annualized |
| `goal of 20000` | months-to-reach at current pace |
| `tax estimate` / `how much tax this year?` | 📑 region-aware bracket estimate (CA/IN/US/generic) + effective rate + monthly equivalent, with a "verify current rates" caveat |

---

## 12. Small talk & meta (keeps it human)

| ▸ user says | ◂ bot returns |
|---|---|
| `hi` / `good morning` | rotating friendly greeting |
| `thanks` | rotating acknowledgement |
| `tell me a joke` / `motivate me` | rotating finance quote |
| `what day is it?` / `date` | 📅 today's full date |
| `cad to inr rate` / `fx` | 💱 1 base = rate conv, with 100× and 1000× examples |
| `what's my name?` / `who am I?` | your display name |
| `what's my spouse's name?` | spouse name on file |
| `help` / `what can you do?` | personalized command cheat-sheet built from the user's real categories |

---

## 13. Graceful failure (never a dead end)

The bot must always offer a next step, never just "I don't understand."

| situation | ◂ bot response |
|---|---|
| Category not found, low confidence | *"Did you mean **{closest}**? yes/no"* |
| No category match at all | rotating fallback with **real examples from the user's own categories**: *"Try '{theirSalaryCat} 2500', '{theirExpenseCat} 1500', or 'how am I doing?'"* |
| Amount but no category | *"Got **{amt}** — which category?"* |
| Spouse named but no spouse category | auto-creates it (for adds) or tells the user how |
| Empty portfolio asked about | *"📈 Your portfolio is empty. Say 'add portfolio' to start!"* |
| No loans tracked but asked | points to Flow → Liabilities → ＋ Add loan |

---

## Appendix A — Coverage map: manual action → voice command

Every manual surface has at least one bot equivalent. ✅ = fully agentic by voice, 📖 = bot guides you to the screen (action lives outside chat).

| Manual action (tab) | Voice equivalent | Status |
|---|---|---|
| Log/edit/delete a category value (Earn/Spend/Invest) | "rent 2300", "change rent to X", "clear rent", "undo" | ✅ |
| Multi-month entry | "rent 2300 jan to april" | ✅ |
| Set an annual limit | "set tfsa limit 7000" | ✅ |
| Add/delete a category | "add category X in expenses", "delete category X" | ✅ |
| Add a portfolio holding | "add AAPL 25 at 180" | ✅ |
| Change theme | "switch to dark mode" | ✅ |
| Toggle Face ID | "enable Face ID" | ✅ |
| Trigger Drive sync | "sync now" | ✅ |
| Change liability rate / frequency | "change mortgage rate to 5.5%", "set car loan biweekly" | ✅ |
| Log a loan prepayment / excess payment | "pay an extra 500 on my mortgage" | ✅ |
| Next payment date | "when is my next mortgage payment?" | ✅ |
| Reminder for next payment (real iOS notification) | "remind me about the mortgage payment" | ✅ |
| Recurring-extra payoff what-if | "if I pay an extra 100 every payment, when do I close?" | ✅ (bot-only) |
| Export CSV / tax bundle | "export to csv" | 📖 (bot opens path) |
| Change currency / accent color | "how do I change currency?" | 📖 (bot guides) |
| Edit personal info / spouse name | "how do I set my spouse name?" | 📖 (bot guides) |
| Read any tile (Pulse/Overview) | "how am I doing?", "net worth", "cash balance" | ✅ |
| Forecasting (no manual screen) | "next month's projections" | ✅ (bot-only) |

## Appendix B — Phrases that must keep working (regression anchors)

These are exact strings verified against the live regex/fuzzy engine. Treat as a smoke list whenever `ChatTab.jsx` changes.

```
salary 5800
add groceries 240
paid rent 2300
change rent to 2360
reduce 500 from rent
clear rent
undo
rent 2300 jan to april
spouse salary 4500
maxed out my rrsp with 16500
stashed 5000 in my tsfa            (anagram tsfa→tfsa)
how am I doing?
net worth
can I afford 500?
budget health
top 3 expenses
compare march vs april
rolling 3-month average
daily spending
investment allocation
who earns more?
combined income
tfsa balance
rrsp room
what % goes to rent?
rent + groceries total
total debt
mortgage payoff date
change mortgage rate to 5.5% starting period 13
switch the mortgage to biweekly
next month's projections
room next month if I add $400
add AAPL 25 shares at 180
add category Gym in expenses
delete category gym
set tfsa limit 7000
switch to dark mode
enable Face ID
sync my data now
how stale is the FX rate?
what's the dopamine buffer?
save 50k by December
tax estimate
cad to inr rate
what day is it?
help
```
