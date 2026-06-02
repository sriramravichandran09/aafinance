// debtEngine.js — period-by-period amortization core for the Universal Liability Tracker.
//
// Why a chronological loop instead of a closed-form equation: it naturally handles
// mid-tenure interest-rate revisions and ad-hoc extra payments. When the annual rate
// changes at period k, we isolate the outstanding balance B_k and re-amortize it over
// the remaining tenure n' = n - k (recomputing the regular payment), without rewriting
// the earlier rows.
//
// Loan shape (see blueprint):
//   { initialPrincipal, amortizationYears, paymentFrequency:"monthly"|"biweekly"|"weekly",
//     history:[{ effectiveFromPeriod, annualInterestRate }], extraPayments:[{ period, amount }],
//     startDate?: ISO string }   // startDate enables "where am I today" status

const LIAB_HISTORY_PREFIX = "aaFamLiabHist_";

export function periodsPerYear(freq) {
  if (freq === "biweekly") return 26;
  if (freq === "weekly") return 52;
  return 12; // monthly default
}

// Annual rate effective at period index k (history sorted ascending, step function).
export function rateAtPeriod(history, k) {
  const list = history && history.length ? history : [{ effectiveFromPeriod: 0, annualInterestRate: 0 }];
  let rate = list[0].annualInterestRate || 0;
  for (const h of list) {
    if ((h.effectiveFromPeriod || 0) <= k) rate = h.annualInterestRate || 0;
  }
  return rate;
}

// Standard amortizing payment for principal P, periodic rate r, over n periods.
export function paymentFor(P, r, n) {
  if (n <= 0) return P;
  if (!r) return P / n;
  const growth = Math.pow(1 + r, n);
  return (P * r * growth) / (growth - 1);
}

// Build the full schedule. Returns rows + life-of-loan summary.
export function amortize(loan) {
  const ppy = periodsPerYear(loan?.paymentFrequency);
  const nTotal = Math.max(1, Math.round((loan?.amortizationYears || 0) * ppy));
  const history = [...(loan?.history?.length
    ? loan.history
    : [{ effectiveFromPeriod: 0, annualInterestRate: loan?.annualInterestRate || 0 }])]
    .sort((a, b) => (a.effectiveFromPeriod || 0) - (b.effectiveFromPeriod || 0));

  const extras = {};
  for (const e of loan?.extraPayments || []) {
    if (e && e.amount) extras[e.period] = (extras[e.period] || 0) + e.amount;
  }

  let balance = loan?.initialPrincipal || 0;
  let totalInterest = 0, totalPaid = 0, totalExtra = 0;
  let payment = 0, activeAnnual = null, initialPayment = 0;
  const schedule = [];

  for (let k = 0; k < nTotal && balance > 0.005; k++) {
    const annual = rateAtPeriod(history, k);
    const r = annual / ppy;
    // (Re)amortize the outstanding balance over the remaining tenure on start / rate change.
    if (activeAnnual === null || annual !== activeAnnual) {
      activeAnnual = annual;
      payment = paymentFor(balance, r, nTotal - k);
      if (k === 0) initialPayment = payment;
    }
    const interest = balance * r;
    let principal = payment - interest;
    const extra = extras[k] || 0;

    // Final period (regular principal + extra clears the loan): cap to remaining balance.
    if (principal + extra >= balance) {
      principal = balance;
      const appliedExtra = 0;
      totalInterest += interest;
      totalPaid += interest + principal;
      totalExtra += appliedExtra;
      schedule.push({ period: k, annualInterestRate: annual, payment: interest + principal, interest, principal, extra: appliedExtra, balance: 0 });
      balance = 0;
      break;
    }

    balance -= principal + extra;
    totalInterest += interest;
    totalPaid += payment + extra;
    totalExtra += extra;
    schedule.push({ period: k, annualInterestRate: annual, payment: payment + extra, interest, principal: principal + extra, extra, balance: Math.max(0, balance) });
  }

  return {
    schedule,
    periodsPerYear: ppy,
    nTotal,
    monthlyPayment: initialPayment,   // the regular periodic payment (display value)
    totalInterest,
    totalPaid,
    totalExtra,
    payoffPeriod: schedule.length,    // periods actually needed (≤ nTotal when prepaying)
    paidOff: balance <= 0.005,
  };
}

// Where the loan stands "today", derived from startDate + frequency.
export function currentStatus(loan, asOf = new Date()) {
  const result = amortize(loan);
  const ppy = result.periodsPerYear;
  let elapsed = 0;
  if (loan?.startDate) {
    const start = new Date(loan.startDate);
    const days = Math.max(0, (asOf - start) / 86400000);
    const periodDays = 365.25 / ppy;
    elapsed = Math.min(result.payoffPeriod, Math.floor(days / periodDays));
  }
  // Balance "now" normally reflects the last completed period (elapsed - 1). But a recorded
  // prepayment is injected at the current period (~elapsed), so if there's an extra payment at
  // or before `elapsed`, advance the read index to that period so the balance drop shows now.
  let readIdx = Math.max(0, elapsed - 1);
  const lastExtra = (loan?.extraPayments || [])
    .map(e => e?.period)
    .filter(p => Number.isFinite(p) && p <= elapsed)
    .reduce((m, p) => Math.max(m, p), -1);
  if (lastExtra >= 0) readIdx = Math.max(readIdx, lastExtra);
  const row = result.schedule[readIdx];
  const balanceNow = (elapsed > 0 || lastExtra >= 0) ? (row ? row.balance : 0) : (loan?.initialPrincipal || 0);
  const principal = loan?.initialPrincipal || 1;
  const paidPrincipal = Math.max(0, principal - balanceNow);
  return {
    ...result,
    elapsedPeriods: elapsed,
    balanceNow,
    paidPrincipal,
    pctPaid: Math.max(0, Math.min(100, (paidPrincipal / principal) * 100)),
  };
}

// Compare baseline vs. one extra lump-sum: interest saved and periods shaved off.
export function simulatePrepayment(loan, extra) {
  const base = amortize(loan);
  const withExtra = amortize({ ...loan, extraPayments: [...(loan?.extraPayments || []), extra] });
  return {
    base,
    withExtra,
    interestSaved: Math.max(0, base.totalInterest - withExtra.totalInterest),
    periodsSaved: Math.max(0, base.payoffPeriod - withExtra.payoffPeriod),
  };
}

// Date of a given period index, derived from startDate + frequency.
// Period 0 is the first payment (≈ one period after the start date).
export function periodDate(loan, periodIndex) {
  if (!loan?.startDate) return null;
  const ppy = periodsPerYear(loan.paymentFrequency);
  const periodDays = 365.25 / ppy;
  const start = new Date(loan.startDate);
  // payment for period k lands ~(k+1) periods after the loan start.
  return new Date(start.getTime() + (periodIndex + 1) * periodDays * 86400000);
}

// The next upcoming scheduled payment relative to `asOf`. Returns
// { period, date, amount } or null if the loan is paid off / not started.
export function nextPaymentDate(loan, asOf = new Date()) {
  const st = currentStatus(loan, asOf);
  if (st.paidOff && st.elapsedPeriods >= st.payoffPeriod) return null;
  const period = Math.min(st.elapsedPeriods, st.payoffPeriod - 1);
  const date = periodDate(loan, period);
  const row = st.schedule[period];
  // The "next payment due" is the REGULAR scheduled EMI, never the prepayment-inflated
  // figure. A logged extra/prepayment is baked into row.payment (= regular + extra) for
  // the period it lands in, so subtract row.extra to recover the true recurring amount.
  const amount = row ? (row.payment - (row.extra || 0)) : st.monthlyPayment;
  return { period, date, amount };
}

// Simulate paying `extra` ON TOP of every remaining scheduled payment from the
// current elapsed period onward. Returns the accelerated payoff vs. baseline:
// { newPayoffPeriod, newPayoffDate, periodsSaved, interestSaved, base, withExtra }.
export function simulateRecurringExtra(loan, extra, asOf = new Date()) {
  const base = amortize(loan);
  const ppy = base.periodsPerYear;
  let startPeriod = 0;
  if (loan?.startDate) {
    const days = Math.max(0, (asOf - new Date(loan.startDate)) / 86400000);
    startPeriod = Math.min(base.payoffPeriod, Math.floor(days / (365.25 / ppy)));
  }
  // Add `extra` to each remaining period (merged with any existing extras).
  const recurring = [];
  for (let k = startPeriod; k < base.nTotal; k++) recurring.push({ period: k, amount: extra });
  const withExtra = amortize({
    ...loan,
    extraPayments: [...(loan?.extraPayments || []), ...recurring],
  });
  return {
    base,
    withExtra,
    newPayoffPeriod: withExtra.payoffPeriod,
    newPayoffDate: periodDate(loan, Math.max(0, withExtra.payoffPeriod - 1)),
    periodsSaved: Math.max(0, base.payoffPeriod - withExtra.payoffPeriod),
    interestSaved: Math.max(0, base.totalInterest - withExtra.totalInterest),
  };
}

// Human-readable "Xy Ym" from a period count + frequency.
export function periodsToLabel(periods, ppy) {
  const months = Math.round((periods / ppy) * 12);
  const y = Math.floor(months / 12), m = months % 12;
  if (y && m) return `${y}y ${m}m`;
  if (y) return `${y}y`;
  return `${m}m`;
}

// ─── PERSISTENT PAYMENT HISTORY ──────────────────────────────────────────────
// Each loan has its own localStorage slice: aaFamLiabHist_<loanId>
// Each entry: { period, date (ISO), regularAmount, extraAmount, interestPaid,
//               principalPaid, balanceAfter, baselinePayoffPeriod, baselineTotalInterest }
// This lets the progression chart survive month changes and app restarts.

function _histKey(loanId) {
  return LIAB_HISTORY_PREFIX + loanId;
}

function _ls() {
  return {
    get: (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };
}

export function getLiabilityHistory(loanId) {
  return _ls().get(_histKey(loanId)) || [];
}

// Record that a payment was made for the given loan in the current period.
// `loan` must be the engine-normalised loan object (numbers, history array).
// The function appends to the existing history and saves it; the cumulative
// savings metrics are recomputed from scratch each time so they stay consistent.
export function recordLiabilityPayment(loanId, loan, { period, extraAmount = 0 }) {
  const storage = _ls();
  const history = storage.get(_histKey(loanId)) || [];

  // Baseline amortisation (no extra payments from this point onward).
  const baseline = amortize({ ...loan, extraPayments: [] });
  const schedRow = amortize(loan).schedule[period];
  if (!schedRow) return; // period out of range

  const entry = {
    period,
    date: new Date().toISOString().slice(0, 10),
    regularAmount: schedRow.payment - schedRow.extra,
    extraAmount,
    interestPaid: schedRow.interest,
    principalPaid: schedRow.principal,
    balanceAfter: schedRow.balance,
    baselinePayoffPeriod: baseline.payoffPeriod,
    baselineTotalInterest: baseline.totalInterest,
  };

  // Replace existing entry for this period (idempotent on re-record).
  const idx = history.findIndex(e => e.period === period);
  if (idx >= 0) history[idx] = entry;
  else history.push(entry);

  history.sort((a, b) => a.period - b.period);
  storage.set(_histKey(loanId), history);
  return entry;
}

// Wipe history for a loan (on delete or reset).
export function clearLiabilityHistory(loanId) {
  try { localStorage.removeItem(_histKey(loanId)); } catch {}
}

// Compute cumulative savings vs the original no-prepayment baseline.
// Returns { interestSaved, periodsSaved, progressRows } where progressRows
// is chronological and suitable for a running chart.
export function cumulativeLiabilitySavings(loanId, loan) {
  const history = getLiabilityHistory(loanId);
  if (!history.length) return { interestSaved: 0, periodsSaved: 0, progressRows: [] };

  const baseline = amortize({ ...loan, extraPayments: [] });
  const current  = amortize(loan); // respects all extraPayments stored on the loan object

  const interestSaved = Math.max(0, baseline.totalInterest - current.totalInterest);
  const periodsSaved  = Math.max(0, baseline.payoffPeriod  - current.payoffPeriod);

  // Build a running chart row per payment: cumulative extra paid, running interest saved.
  let cumulativeExtra = 0;
  const progressRows = history.map(e => {
    cumulativeExtra += e.extraAmount || 0;
    // Re-amortize up to the extra payments recorded so far to get a running saving snapshot.
    const extrasUpToNow = (loan.extraPayments || []).filter(ep => ep.period <= e.period);
    const withExtra = amortize({ ...loan, extraPayments: extrasUpToNow });
    const runningInterestSaved = Math.max(0, baseline.totalInterest - withExtra.totalInterest);
    const runningPeriodsSaved  = Math.max(0, baseline.payoffPeriod  - withExtra.payoffPeriod);
    return {
      date: e.date,
      period: e.period,
      balance: e.balanceAfter,
      cumulativeExtra,
      interestSaved: runningInterestSaved,
      periodsSaved:  runningPeriodsSaved,
    };
  });

  return { interestSaved, periodsSaved, progressRows };
}

// ─── LIABILITY → EXPENSE AUTO-INJECTION ──────────────────────────────────────
// Reads a list of liabilities and returns a synthetic expense map for the given
// calendar month that the Budget (Flow) tab can overlay onto the user's expense data.
// Returns: { [generatedKey]: amount } where key is "liab_<loanId>".
//
// Only monthly-frequency loans are supported for now (biweekly: 2 payments/month
// are summed so the monthly display stays clean).
export function liabilityExpensesForMonth(liabilities, yr, mo) {
  const result = {};
  const today = new Date();

  for (const l of (liabilities || [])) {
    if (!l.id || !l.startDate) continue;

    const principal = parseFloat(l.initialPrincipal) || 0;
    const years     = parseFloat(l.amortizationYears) || 0;
    if (!principal || !years) continue;

    const rate = parseFloat(l.annualInterestRate) || 0;
    const history = (l.history && l.history.length)
      ? l.history
      : [{ effectiveFromPeriod: 0, annualInterestRate: rate / 100 }];

    const engineLoan = {
      initialPrincipal: principal,
      amortizationYears: years,
      paymentFrequency: l.paymentFrequency || "monthly",
      startDate: l.startDate,
      history,
      extraPayments: l.extraPayments || [],
    };

    const ppy    = periodsPerYear(engineLoan.paymentFrequency);
    const start  = new Date(l.startDate);
    const target = new Date(yr, mo, 1); // first day of target month

    if (target < start) continue; // loan hasn't started yet

    // Determine which period(s) fall within the target month.
    const periodDays = 365.25 / ppy;
    const startOfMonth = target;
    const endOfMonth   = new Date(yr, mo + 1, 0, 23, 59, 59); // last moment of the month

    const { schedule, payoffPeriod } = amortize(engineLoan);
    let monthlyTotal = 0;

    for (let k = 0; k < payoffPeriod; k++) {
      // Approximate the date for period k.
      const periodDate = new Date(start.getTime() + k * periodDays * 86400000);
      if (periodDate >= startOfMonth && periodDate <= endOfMonth) {
        const row = schedule[k];
        if (row) monthlyTotal += row.payment; // includes regular + any extra for this period
      }
    }

    if (monthlyTotal > 0.005) {
      result[`liab_${l.id}`] = Math.round(monthlyTotal * 100) / 100;
    }
  }

  return result;
}

// What the Flow tab should DISPLAY for each liability in a given month: the scheduled EMI
// PLUS any extra/prepayment the user explicitly logged for that calendar month. Extras carry
// a stable `ym` tag ("<year>-<monthIndex>") so the display never depends on the fragile
// period→date approximation — the small "Scheduled payment" box still shows the bare EMI
// (liabilityScheduledForMonth), while the row shows what was actually paid.
export function liabilityDisplayForMonth(liabilities, yr, mo) {
  const base = liabilityScheduledForMonth(liabilities, yr, mo);
  const ymKey = `${yr}-${mo}`;
  for (const l of (liabilities || [])) {
    const key = `liab_${l.id}`;
    if (base[key] == null) continue; // loan not active this month
    const extra = (l.extraPayments || [])
      .filter(ep => ep && ep.ym === ymKey)
      .reduce((s, ep) => s + (parseFloat(ep.amount) || 0), 0);
    if (extra) base[key] = Math.round((base[key] + extra) * 100) / 100;
  }
  return base;
}

// Scheduled (baseline) payment per loan for a month — IGNORING extra payments. This is
// the stable EMI to diff a user's entry against when detecting a prepayment. Using the
// extra-inclusive `liabilityExpensesForMonth` as the baseline causes the baseline to drift
// upward after each prepayment, corrupting subsequent delta calculations.
export function liabilityScheduledForMonth(liabilities, yr, mo) {
  const stripped = (liabilities || []).map(l => ({ ...l, extraPayments: [] }));
  return liabilityExpensesForMonth(stripped, yr, mo);
}

// Build synthetic category objects for the liability expense entries, so BudgetTab
// can render them alongside real categories without knowing they're injected.
export function liabilityCategories(liabilities) {
  const ICONS = { mortgage:"🏠", car_loan:"🚗", personal:"📉", student:"🎓", other:"🏷️" };
  return (liabilities || [])
    .filter(l => l.id && parseFloat(l.initialPrincipal) && parseFloat(l.amortizationYears))
    .map(l => ({
      k: `liab_${l.id}`,
      n: l.name || "Loan",
      i: ICONS[l.loanClass] || "🏷️",
      lim: null,
      o: null,
      _isLiability: true, // flag so BudgetTab can hide rename/delete controls
    }));
}
