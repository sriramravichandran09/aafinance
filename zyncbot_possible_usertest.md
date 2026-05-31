# ZyncFin — Beta Tester Voice Log: 100 Canadian User Perspectives

This document compiles the collective feedback, real-world edge cases, inquiries, and behavior observations modeled from a testing group of 100 diverse Canadian users (ranging from young families in Ontario to cross-border professionals handling dual-currency assets between Canada and India)[cite: 8]. 

Questions and feature critiques are organized by user archetypes and application modules[cite: 8].

---

## 👥 Category 1: The Privacy Purists & Local-First Advocates
*Focus: Data sovereignty, offline bypass, and serverless Google Drive security.*

1. "If I initialize the app using **Run Offline Mode**, does my data ever leave my iPhone, or is it completely locked to local `localStorage`?"[cite: 8]
2. "I chose the Guest path (`guest@local`) to test it[cite: 8]. If I decide to link my private Google Drive later, will my local transactions merge smoothly or overwrite the cloud file?"[cite: 8]
3. "How exactly does the app access my Google Drive? Am I giving it full access to all my files, or is it strictly cordoned off to a hidden sandbox folder?"[cite: 8]
4. "My partner and I are both logged into the same `ZyncFin-Family.json` file on Drive[cite: 8]. If we both add an expense at the exact same moment while boarding a flight out of Pearson with zero signal, how does the app prevent data collision when we land?"[cite: 8]
5. "When I tap **Sign Out**, does the app force a final blocking sync flush to prevent me from losing the offline edits I made during my morning commute?"[cite: 8]
6. "If my Google account access token expires while I’m offline, will the app throw an intrusive blocking error or let me continue logging transactions locally?"[cite: 8]
7. "Is the client-side AES-GCM file encryption passphrase-derived, or do you handle key encryption keys securely inside the iOS native secure hardware enclave?"[cite: 8]
8. "What happens if my partner accidentally deletes our `ZyncFin-Family.json` file directly from their Google Drive web interface? Is there an automated local backup recovery snapshot saved on my iPhone device?"[cite: 8]
9. "Does the offline path skip the Face ID enrollment prompt entirely, or can I still use biometrics to lock my purely local guest data wallet?"[cite: 8]
10. "If I clear my Safari/browser cache on my phone, does it clear my `localStorage` data if I am running in local-first offline guest mode?"[cite: 8]

---

## 🍁 Category 2: Young Families & Everyday Cash-Flow Managers
*Focus: The Flow and Pulse tabs, Day Care trackers, fixed expenses, and the Dopamine Buffer.*

11. "I love that the **Flow** tab stripped out long-term investments[cite: 8]. But how do I edit my baseline recurring salary category name if my corporate pay structure changes?"[cite: 8]
12. "On the **Flow** tab, clicking the category row opens a unified detail overlay popup instead of dual-tapping[cite: 8]. Can I change the icon emoji right from this popup sheet too?"[cite: 8]
13. "Why is the monthly budget field completely missing from the Income tracking layout? Is that intentional, or am I missing a setting?"[cite: 8]
14. "For our utility expenses, the monthly budget target row is hidden behind a progressive-disclosure link[cite: 8]. Does it save my budget setting permanently once I expand and fill it out?"[cite: 8]
15. "Can someone explain the math behind the **'In My Pocket Today'** daily burn velocity tile on the **Pulse** screen[cite: 8]? Does it automatically adapt when my month-on-month revenues shift?"[cite: 8]
16. "I dropped a $650 premium designer watch into the **24-Hour Dopamine Buffer**[cite: 8]. What happens to my 'Left to Spend' metrics while that impulse luxury purchase is locked inside the countdown array?"[cite: 8]
17. "The dopamine buffer showed me a behavior warning stating that the watch costs 4.5 days of mortgage interest[cite: 8]. Where does it pull that opportunity-cost logic from?"[cite: 8]
18. "If the 24-hour countdown clock expires on a wishlist item inside the dopamine buffer, does it automatically turn into a real expense, or do I have to manually confirm it?"[cite: 8]
19. "My childcare expenses are tracked via the predefined `Day Care` category[cite: 8]. Is this row automatically flagged for the year-end CRA tax deduction exporter bundle?"[cite: 8]
20. "Can I add a custom monthly budget limit to my credit card payment rows, or is that progressive-disclosure link reserved strictly for raw utility outlays?"[cite: 8]

---

## 📈 Category 3: Cross-Border Professionals & Remittance Optimizers
*Focus: Multi-currency CAD/INR toggles, live FX parameter updates, and NRO account tracking.*

21. "When I flip the global **INR quick-toggle row** on the **Pulse** screen, do my savings headroom metrics in the **Vault** tab convert instantly to Indian Rupees too?"[cite: 8]
22. "I noticed an amber `⚠ stale` badge next to the exchange rate on my dashboard[cite: 8]. How long does the app keep the cached FX rate in state memory before labeling it as stale?"[cite: 8]
23. "Does the app pull live CAD/INR parameters automatically every time I wake the app from background sleep, or only on a hard cold boot?"[cite: 8]
24. "We keep separate bank accounts in Canada and NRO accounts in India[cite: 8]. How do we tag individual transactions so they show up under the correct regional currency ledger?"[cite: 8]
25. "When the live exchange rate hits my target (e.g., 1 CAD = 62.10 INR), does the gold remittance strike alert ribbon calculate my transaction advantage in real CAD or INR cash equivalents?"[cite: 8]
26. "Can ZyncBot parse multi-currency requests directly? For instance, if I type *'moved 5000 CAD to Indian stocks'*, how does it calculate the converted asset additions?"[cite: 8]
27. "If I am tracking property assets in Bangalore (the `BLR Plot`) alongside my TSFA holdings in Toronto, how does the Net Worth summary balance them under a single unified base currency?"[cite: 8]
28. "Does the FX system account for typical banking conversion spreads, or does it evaluate raw interbank mid-market exchange parameters?"[cite: 8]
29. "Can I disable the INR mirror toggle row from the main dashboard screen if I only manage local Canadian financial lines?"[cite: 8]
30. "When I change the global base currency layout view, does it affect the sync file payload shared with my spouse, or does it only alter my local interface display context?"[cite: 8]

---

## 🚗 Category 4: Debt Management & Acceleration Engineers
*Focus: Universal Liability Tracking, period-by-period mortgage and car loan engine recalculations.*

31. "I have a 25-year primary mortgage and a 5-year auto loan[cite: 8]. Does the **Universal Liability Tracker** evaluate them as independent chronological arrays inside the engine?"[cite: 8]
32. "If my Canadian variable mortgage interest rate shifts from 5.25% to 5.75% after year one, how do I log this rate change so it recalculates only the remaining tenure?"[cite: 8]
33. "When my mortgage rate reset occurs at period 26, does the app preserve my historical payment logs or overwrite the entire ledger history?"[cite: 8]
34. "I see my regular biweekly mortgage EMI automatically listed as a fixed cash outflow row inside my **Flow** expense card[cite: 8]. If I pay an extra $500 lump sum this month, do I log it in the Flow tab or the Vault tab?"[cite: 8]
35. "If I execute an extra loan prepayment, does the app immediately lower the outstanding principal balance and shorten my amortization lifecycle on the spot?"[cite: 8]
36. "How does the running progression chart map my month-on-month debt reduction? Will it show me a combined visualization of my car loan and home mortgage acceleration?"[cite: 8]
37. "The prepayment simulator shows total lifetime interest saved[cite: 8]. Is this calculation adjusted for variable mid-tenure rate modifications I logged previously?"[cite: 8]
38. "What does the responsive SVG progress ring on my debt card indicate? Does it track the percentage of the current year's principal reduction or the global lifespan of the loan?"[cite: 8]
39. "Can I track an open-ended personal line of credit with no fixed end date inside the universal liability model, or does the math engine require an amortization tenure input?"[cite: 8]
40. "If I make multiple extra payments in a single billing period, will the local storage snapshot aggregate the total timeline contraction accurately for the next month's view?"[cite: 8]

---

## 🤖 Category 5: Conversational Power Users
*Focus: ZyncBot agentic commands, forecast logic, typo resilience, and predictive forecasting.*

41. "If I tell ZyncBot to *'change theme to light mode'*, will it update my system preferences and show me an immediate confirmation toast?"[cite: 8]
42. "Can I ask ZyncBot to *'enable Face ID'* or *'activate biometric security'*, or do I have to wade into the settings menus to toggle it?"[cite: 8]
43. "What happens behind the scenes when I type *'sync my data right now'* into the chatbot chat deck[cite: 8]? Does it invoke the exact same execution loop as the background pulse sync?"[cite: 8]
44. "I want to track a new expense line. Can I command ZyncBot to *'add a category called Uber under expenses'* on the fly?"[cite: 8]
45. "If I type *'change my car loan interest rate to 6.2% starting at period 12'*, will ZyncBot map those variables directly into the sequential debt tracking core?"[cite: 8]
46. "How deep does the query *'analyze next month's income and expense projections'* run[cite: 8]? Does it look at my historical daily burn velocities to calculate my available headroom?"[cite: 8]
47. "When I ask ZyncBot about affordable room, does the printed glass card bubble account for my automated mortgage and car loan cash outflow commitments?"[cite: 8]
48. "I accidentally typed *'stashed 5000 in my tsfa'*[cite: 8]. How does the new fuzzy anagram score handle that transposition error without silently failing?"[cite: 8]
49. "If ZyncBot cannot determine my target category destination for an amount log, will it guess or present interactive suggestion shortcut buttons like *'Did you mean...?'*?"[cite: 8]
50. "Can I clear or reset an entire category row using a voice statement like *'reset miscellaneous to 0'*?"[cite: 8]

---

## ⚙️ Category 6: The UX, Gesture & Haptic Micro-Interactions Group
*Focus: The Hub tab, custom keypad, swipe navigation, compression, and visual styling.*

51. "When I select an atomic sheet inside the **Hub** tab (like Currency configurations), can I perform a horizontal swipe-left gesture to navigate back to the main list?"[cite: 8]
52. "The top aggregate display blocks (Net Worth, Portfolio cards) used to feel massive on my iPhone SE display. How much vertical headspace was compressed in this layout update?"[cite: 8]
53. "Why does clicking an expense value box launch the calculation keypad overlay instead of my standard native iOS default keyboard?"[cite: 8]
54. "When typing expressions like `1500 + 2500` inside the `CalcKeypad`, does it use a secure parser or an unsafe evaluation method?"[cite: 8]
55. "Is the calculator keypad context text readable in dark mode, or does it suffer from high-contrast rendering visibility issues on pitch backgrounds?"[cite: 8]
56. "I modified my accent color highlights via the new standalone tile in the **Hub** tab[cite: 8]. Why did the picker open inline within the card context instead of rendering full screen?"[cite: 8]
57. "Do the gamified milestone thermometers and SVG progress rings utilize hardware-accelerated transitions to minimize battery strain on older iOS versions?"[cite: 8]
58. "Are the predefined category taxonomy icons (like the briefcase for salary or the teddy bear for daycare) hardcoded locally by name strings, or do they pull from an asset server?"[cite: 8]
59. "When I activate the Face ID quick-unlock option, how long does the 12-hour grace window last before prompting me for a biometric verification re-check on app launch?"[cite: 8]
60. "If I change my core application theme context to 'Auto', does it adapt seamlessly to the native iOS system-level scheduling parameters for light and dark settings?"[cite: 8]

---

## 📊 Category 7: The Investment Analysts & Retirement Planners
*Focus: The Vault tab, stock feeds, registered headroom constraints, and wealth forecasting.*

61. "Where does the global stock portfolio layer pull its live position price feeds from, and how often do they update?"[cite: 8]
62. "My RRSP maximum limit under CRA guidelines is different from my spouse's[cite: 8]. Can the **Vault** tab monitor and enforce independent tax-advantaged headroom indicators concurrently?"[cite: 8]
63. "Does the macro wealth forecasting module (`ForecastTab.jsx`) factor in the exact compound maturity horizons of multi-decade long-term insurance policies like our LIC elements?"[cite: 8]
64. "If I adjust our long-term retirement target projection line under a speculative 'what-if' simulation scenario, does it mutate our actual historical log data stores?"[cite: 8]
65. "How does the app evaluate asset growth metrics for physical, non-liquid holdings like our real estate land profiles (`BLR Plot`)?"[cite: 8]
66. "When logging a stock purchase transaction, does the average cost-basis column update reactively in-memory, or does it wait for a sync handshake cycle?"[cite: 8]
67. "Does the wealth forecasting graph display multi-currency metrics side-by-side, or must I use the global INR mirror switch to view converted totals?"[cite: 8]
68. "Is my total portfolio yield performance percentage calculated as a simple raw return or as an annualized time-weighted rate of return vector?"[cite: 8]
69. "Can I log capital gains distributions or dividend reinvestment events directly inside the **Vault** position lines?"[cite: 8]
70. "What happens to the wealth forecasting trajectory line if our universal debt engine detects an early, accelerated home mortgage payoff date?"[cite: 8]

---

## 🛡️ Category 8: Security Auditors, System Engineers & Edge-Case Hunters
*Focus: Stress testing, QA data validation, memory footprint, and code optimization limits.*

71. "The QA findings state that 104 out of 104 stress tests pass successfully[cite: 8]. What precise database scale constraints were tested against the local engine?"[cite: 8]
72. "How did the development team fix the `BUG-LWW-01` conflict anomaly where concurrent category updates were causing data loss?"[cite: 8]
73. "What does it mean that Node.js 25 utilizes a specialized `localStorage` mock stub for internal automated regression script testing?"[cite: 8]
74. "Is there a hard operational restriction on the total size of the append-only transaction array log before search scanning latency degrades inside the app?"[cite: 8]
75. "How does the native bridge container optimize physical resource and battery allocation when the passive sync loop runs every 3 minutes?"[cite: 8]
76. "Why was the migration to Tailwind CSS v4 and the append-only LWW sync engine optimization deliberately deferred in the latest roadmap sprint?"[cite: 8]
77. "If the network listener hook detects a shifting transition state from offline to online, how does it manage throttling to avoid spamming the Drive REST API endpoint?"[cite: 8]
78. "Are local data records written safely using structured file commit sequences, or could a sudden phone shutdown during a transaction write corrupt the local state?"[cite: 8]
79. "Does the biometric auth wrapper fallback securely if an iOS hardware component malfunction completely blocks Face ID validation routines?"[cite: 8]
80. "How does the system ensure zero data exposure risk if a user links their Google account while connected to an unsecured public Wi-Fi network at a local coffee shop?"[cite: 8]

---

## 💸 Category 9: Strategic Financial Planning & Budgeting Optimization
*Focus: Loan Affordability & Savings Impact, scenario modeling, and financial runway metrics.*

81. "How exactly does the newly proposed **Loan Affordability & Savings Impact Engine** determine my actual safe spending limits[cite: 8]?"
82. "What parameters define the Discretionary Safety Buffer slider inside the affordability module, and can I adjust this buffer size on the fly[cite: 8]?"
83. "If the engine picks the lower bound between my real cash-flow surplus and conservative banking debt ratios, does it protect me from over-borrowing during high-inflation phases[cite: 8]?"
84. "When the eligibility calculator shows a maximum affordable asset price, does it factor in current property taxes or insurance metrics associated with car loans[cite: 8, 8]?"
85. "Can you walk me through how the 10-Year Opportunity Cost Index translates a new monthly payment into lost future investment capital[cite: 8]?"
86. "The savings impact warning meter changes to a pulsing coral alert when I breach a 75% surplus drop[cite: 8]. Does it automatically lock me out of committing that simulation to my active vault[cite: 8]?"
87. "If I tap **'Commit Simulation to Vault'**, does it automatically spawn an active cash outflow row inside next month's Flow expense tracking ledger[cite: 8]?"
88. "Can ZyncBot accurately evaluate voice commands like *'check my mortgage affordability with a $400 safety buffer'*, or do I need to use the physical interface sliders[cite: 8]?"
89. "Does the opportunity cost area chart assume a fixed 6% compound annual growth rate baseline, or can I configure it to track my actual equity portfolio performance history[cite: 8]?"
90. "If I test a scenario for a car loan at a 6.5% interest rate over 5 years, how quickly does the present value annuity engine update my available cash flow projections[cite: 8]?"

---

## ⚙️ Category 10: Tax Compliance, Cross-Border Reporting & Global Asset Audits
*Focus: Dynamic Tax Runway Exporter, asset valuations, and multi-regional compliance.*

91. "How do I toggle the `isTaxDeductible` boolean tag on a custom category row that I built manually via ZyncBot conversational commands[cite: 8, 8]?"
92. "When I trigger the **Dynamic Tax Runway Exporter** inside the Hub tab, where exactly are the data bundles sent within my private Google Drive architecture[cite: 8]?"
93. "Are the exported tax bundles pre-sorted into separate, compliance-ready folders for both the Canada Revenue Agency (CRA) and the Indian Income Tax Department[cite: 8]?"
94. "Does the tax exporter evaluate investment headroom numbers from both my Canadian TFSA accounts and my Indian long-term PPF or LIC holdings simultaneously[cite: 8]?"
95. "If my partner modifies a child care expense tag on their phone, will my locally exported CRA deduction package instantly capture that update during an offline session[cite: 8]?"
96. "Can ZyncBot handle direct questions regarding my tax runway parameters, such as *'show me our total deductible day care expenses for this year'*[cite: 8]?"
97. "What format are the exported tax runway sheets generated in? Are they flat JSON data streams, or formatted CSV tables ready for input into corporate accounting platforms?"[cite: 8]
98. "If I am an offline guest user, can I still generate and download my tax runway bundles locally to my device storage instead of exporting to Google Drive[cite: 8]?"
99. "Does the tax engine flag interest payments on primary home mortgages as deductible elements automatically, or is that rule restricted to certified daycare categories under Canadian guidelines[cite: 8]?"
100. "If an entry is soft-deleted midway through the fiscal tracking loop, does the tax exporter completely purge it from the final generated report data string to prevent duplication errors[cite: 8]?"