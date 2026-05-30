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
  const row = result.schedule[Math.max(0, elapsed - 1)];
  const balanceNow = elapsed > 0 ? (row ? row.balance : 0) : (loan?.initialPrincipal || 0);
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

// Human-readable "Xy Ym" from a period count + frequency.
export function periodsToLabel(periods, ppy) {
  const months = Math.round((periods / ppy) * 12);
  const y = Math.floor(months / 12), m = months % 12;
  if (y && m) return `${y}y ${m}m`;
  if (y) return `${y}y`;
  return `${m}m`;
}
