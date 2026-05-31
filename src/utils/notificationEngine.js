// notificationEngine.js — the on-open "bank-app style" notification scheduler.
//
// iOS can't run our analysis on a timer in the background. So, like a banking app, we
// (re)compute everything each time the app opens and PRE-SCHEDULE local notifications for
// future moments (payment due dates, the weekly insight). iOS then delivers them at the
// scheduled time even while the app is closed. Re-running on every open keeps the content
// and dates fresh (e.g. after a payment is logged, the next due date moves forward).
//
// All scheduling goes through utils/notifications.js, which no-ops on web / without
// permission, so this module is safe to call unconditionally on boot.

import { scheduleLoanReminder, scheduleReminderAt, cancelLoanReminder } from "./notifications.js";
import { nextPaymentDate, periodsPerYear } from "./debtEngine.js";

const LAST_ANALYSIS_KEY = "aaFamLastAnalysis";   // ts of last weekly-analysis schedule
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function _toEngine(l) {
  const rate = parseFloat(l.annualInterestRate) || 0;
  return {
    initialPrincipal: parseFloat(l.initialPrincipal) || 0,
    amortizationYears: parseFloat(l.amortizationYears) || 0,
    paymentFrequency: l.paymentFrequency || "monthly",
    startDate: l.startDate || null,
    history: l.history?.length ? l.history : [{ effectiveFromPeriod: 0, annualInterestRate: rate / 100 }],
    extraPayments: l.extraPayments || [],
  };
}

// ── 1) Loan EMI reminders ─────────────────────────────────────────────────────
// Reschedule the day-before reminder for every loan whose remindMe !== false.
async function _refreshLoanReminders(liabilities, fC) {
  for (const l of (liabilities || [])) {
    try {
      if (l.remindMe === false) { await cancelLoanReminder(l.id); continue; }
      const next = nextPaymentDate(_toEngine(l));
      if (!next?.date) continue;
      await scheduleLoanReminder({
        loanId: l.id,
        loanName: l.name || "Loan",
        date: next.date,
        body: `Your ${l.name || "loan"} payment of ${fC(next.amount)} is due tomorrow.`,
      });
    } catch { /* skip this loan */ }
  }
}

// ── 2) Recurring bill reminders (rent, hydro, …) ──────────────────────────────
// Detect expense categories that recur ~monthly (logged in ≥2 of the last 3 months) and
// schedule a reminder around the same day next month so the user doesn't forget to pay/log.
function _recurringExpenseCats(data, cats, nowYr, nowMo, getMD) {
  const out = [];
  const expCats = (cats?.exp || []).filter(c => !c._isLiability); // liabilities handled above
  for (const c of expCats) {
    let monthsSeen = 0, lastAmt = 0;
    for (let i = 1; i <= 3; i++) {
      let m = nowMo - i, y = nowYr; if (m < 0) { m += 12; y--; }
      const v = parseFloat(getMD(data, y, m)?.exp?.[c.k] || 0) || 0;
      if (v > 0) { monthsSeen++; if (!lastAmt) lastAmt = v; }
    }
    if (monthsSeen >= 2) out.push({ cat: c, amount: lastAmt });
  }
  return out;
}

async function _refreshRecurringReminders(data, cats, nowYr, nowMo, getMD, fC) {
  const recurring = _recurringExpenseCats(data, cats, nowYr, nowMo, getMD);
  for (const { cat, amount } of recurring) {
    try {
      // Fire on the 1st of next month at 9am — a stable nudge to log/pay the recurring bill.
      let m = nowMo + 1, y = nowYr; if (m > 11) { m = 0; y++; }
      const at = new Date(y, m, 1, 9, 0, 0, 0);
      if (at.getTime() <= Date.now()) continue;
      await scheduleReminderAt({
        title: `${cat.n} due soon`,
        body: `Heads up — ${cat.n} (~${fC(amount)}) is usually due around now. Don't forget to pay & log it.`,
        at,
        tag: `recur_${cat.k}`,
      });
    } catch { /* skip */ }
  }
}

// ── 3) Weekly analysis insight ────────────────────────────────────────────────
// Build up to a few actionable insights and schedule ONE notification ~a minute out
// (so it surfaces this session) — but only once per 7 days. Returns the insight text
// (or null) so the caller can also show it in-app if desired.
function buildWeeklyInsights(ctx) {
  const { data, cats, liabilities, nowYr, nowMo, getMD, secSum, rrspContributed, rrspYearRange, getEffectiveLim, lims, fC } = ctx;
  const insights = [];

  // a) Idle cash above the 3-month average → suggest a prepayment on the highest-rate loan.
  //    "hand cash" = this month's surplus (income − expense). If notably above average, and a
  //    loan exists, estimate the interest saved by prepaying the surplus.
  const surplus = (m, y) => secSum(data, y, m, "earn") - secSum(data, y, m, "exp");
  const thisSurplus = surplus(nowMo, nowYr);
  let avgSurplus = 0, n = 0;
  for (let i = 1; i <= 3; i++) { let m = nowMo - i, y = nowYr; if (m < 0) { m += 12; y--; } const s = surplus(m, y); if (s !== 0) { avgSurplus += s; n++; } }
  avgSurplus = n ? avgSurplus / n : 0;
  if (thisSurplus > 0 && avgSurplus > 0 && thisSurplus > avgSurplus * 1.2 && (liabilities || []).length) {
    const extra = Math.round(thisSurplus - avgSurplus);
    // Pick the highest-rate loan for the biggest interest saving.
    const top = [...liabilities].sort((a, b) => (parseFloat(b.annualInterestRate) || 0) - (parseFloat(a.annualInterestRate) || 0))[0];
    if (extra >= 100 && top) {
      const rate = (parseFloat(top.annualInterestRate) || 0) / 100;
      const ppy = periodsPerYear(top.paymentFrequency);
      // Rough interest saved ≈ extra × rate × remaining years (upper-bound heuristic for the nudge).
      const yearsLeft = Math.max(1, (parseFloat(top.amortizationYears) || 5));
      const approxSaved = Math.round(extra * rate * Math.min(yearsLeft, 10));
      insights.push(`💰 You have ~${fC(extra)} idle this month vs. usual. Prepaying it on ${top.name || "your loan"} could save ~${fC(approxSaved)} in interest.`);
    }
  }

  // b) Credit-card / expense up vs average → flag and suggest matching it with savings.
  const expThis = secSum(data, nowYr, nowMo, "exp");
  let avgExp = 0, en = 0;
  for (let i = 1; i <= 3; i++) { let m = nowMo - i, y = nowYr; if (m < 0) { m += 12; y--; } const e = secSum(data, y, m, "exp"); if (e > 0) { avgExp += e; en++; } }
  avgExp = en ? avgExp / en : 0;
  if (avgExp > 0 && expThis > avgExp * 1.15) {
    const up = Math.round(expThis - avgExp);
    insights.push(`📈 Your spending is up ~${fC(up)} vs. your 3-month average. Try to set aside the same amount in savings to balance it out.`);
  }

  // c) RRSP not contributed this month → nudge.
  const rrspCat = (cats?.inv || []).find(c => /rrsp/i.test(c.k) || /rrsp/i.test(c.n || ""));
  if (rrspCat) {
    const thisMonthRrsp = parseFloat(getMD(data, nowYr, nowMo)?.inv?.[rrspCat.k] || 0) || 0;
    if (thisMonthRrsp <= 0) {
      const lim = getEffectiveLim ? getEffectiveLim(rrspCat, nowYr, nowMo, lims) : null;
      const contributed = rrspContributed ? rrspContributed(data, nowYr, nowMo, "inv", rrspCat.k) : 0;
      const room = lim != null ? Math.max(0, lim - contributed) : null;
      insights.push(room != null && room > 0
        ? `🎯 No RRSP contribution logged this month — you still have ${fC(room)} of room. Investing now grows tax-deferred.`
        : `🎯 No RRSP contribution logged this month yet. Even a small amount keeps the habit going.`);
    }
  }

  return insights.length ? insights : null;
}

async function _maybeScheduleWeeklyInsight(ctx) {
  try {
    let last = 0;
    try { last = parseInt(localStorage.getItem(LAST_ANALYSIS_KEY) || "0", 10) || 0; } catch {}
    if (Date.now() - last < WEEK_MS) return null; // throttled to once a week

    const insights = buildWeeklyInsights(ctx);
    if (!insights) { try { localStorage.setItem(LAST_ANALYSIS_KEY, String(Date.now())); } catch {} return null; }

    const body = insights.join("\n");
    // Surface shortly after open (60s) so it reads as a fresh weekly check-in.
    const at = new Date(Date.now() + 60 * 1000);
    await scheduleReminderAt({ title: "Your weekly money check-in 📊", body, at, tag: "weekly_analysis" });
    try { localStorage.setItem(LAST_ANALYSIS_KEY, String(Date.now())); } catch {}
    return body;
  } catch { return null; }
}

// Public entry: call once on app boot (after data + liabilities are loaded).
// Returns { weeklyInsight } so the app can optionally also show it in-app.
export async function refreshAllNotifications(ctx) {
  const { liabilities, data, cats, nowYr, nowMo, getMD, fC } = ctx;
  await _refreshLoanReminders(liabilities, fC);
  await _refreshRecurringReminders(data, cats, nowYr, nowMo, getMD, fC);
  const weeklyInsight = await _maybeScheduleWeeklyInsight(ctx);
  return { weeklyInsight };
}
