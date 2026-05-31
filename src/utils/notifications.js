// Thin wrapper around @capacitor/local-notifications for scheduling loan-payment
// reminders. Like haptics.js, calls fail silently on web / where the plugin is
// unavailable so callers don't need to guard. On web we no-op and report a clear
// reason so ZyncBot can tell the user to use the app on their phone.

import { Capacitor } from "@capacitor/core";

const ON = Capacitor.isNativePlatform();

// Lazy import so the web bundle doesn't choke if the plugin isn't present.
async function _plugin() {
  const mod = await import("@capacitor/local-notifications");
  return mod.LocalNotifications;
}

// Ask for permission once. Returns true if granted.
export async function ensureNotificationPermission() {
  if (!ON) return false;
  try {
    const LN = await _plugin();
    const cur = await LN.checkPermissions();
    if (cur.display === "granted") return true;
    const req = await LN.requestPermissions();
    return req.display === "granted";
  } catch {
    return false;
  }
}

// Stable numeric id derived from a loan id + tag, so re-scheduling replaces the
// previous reminder instead of stacking duplicates.
function _notifId(loanId, tag = "pay") {
  const s = `${tag}_${loanId}`;
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) & 0x7fffffff;
  return (h % 2000000) + 1000; // keep it well inside int range, avoid 0
}

// Schedule a reminder for a loan payment.
//   { loanId, loanName, date (Date), amount, currencyFmt(fn) }
// Fires at 9am on the payment date (or immediately-future if the date is past).
// Returns { ok, reason?, id?, at? }.
export async function scheduleLoanReminder({ loanId, loanName, date, body, leadDays = 1 }) {
  if (!ON) return { ok: false, reason: "web" };
  if (!(date instanceof Date) || isNaN(date)) return { ok: false, reason: "no-date" };
  try {
    const granted = await ensureNotificationPermission();
    if (!granted) return { ok: false, reason: "denied" };
    const LN = await _plugin();

    // Fire `leadDays` before the payment, at 9:00 local time.
    const at = new Date(date);
    at.setDate(at.getDate() - leadDays);
    at.setHours(9, 0, 0, 0);
    // If that moment is already in the past, nudge to one minute from now so the
    // user still gets a confirmation buzz they can see.
    const when = at.getTime() > Date.now() ? at : new Date(Date.now() + 60000);

    const id = _notifId(loanId);
    await LN.schedule({
      notifications: [{
        id,
        title: `${loanName || "Loan"} payment due`,
        body: body || `Your ${loanName || "loan"} payment is coming up.`,
        schedule: { at: when, allowWhileIdle: true },
        smallIcon: "ic_stat_icon_config_sample",
      }],
    });
    return { ok: true, id, at: when };
  } catch (e) {
    return { ok: false, reason: "error" };
  }
}

// Schedule a one-off reminder at an arbitrary future moment (e.g. "in 10 minutes").
//   { title, body, at (Date), tag? } — tag keeps the id stable so re-asking replaces it.
// Returns { ok, reason?, id?, at? }.
export async function scheduleReminderAt({ title, body, at, tag = "adhoc" }) {
  if (!ON) return { ok: false, reason: "web" };
  if (!(at instanceof Date) || isNaN(at)) return { ok: false, reason: "no-date" };
  try {
    const granted = await ensureNotificationPermission();
    if (!granted) return { ok: false, reason: "denied" };
    const LN = await _plugin();
    const when = at.getTime() > Date.now() ? at : new Date(Date.now() + 60000);
    const id = _notifId(`${tag}_${when.getTime()}`, "at");
    await LN.schedule({
      notifications: [{
        id,
        title: title || "Reminder",
        body: body || "You asked me to remind you.",
        schedule: { at: when, allowWhileIdle: true },
        smallIcon: "ic_stat_icon_config_sample",
      }],
    });
    return { ok: true, id, at: when };
  } catch {
    return { ok: false, reason: "error" };
  }
}

// Cancel a previously scheduled loan reminder.
export async function cancelLoanReminder(loanId) {
  if (!ON) return false;
  try {
    const LN = await _plugin();
    await LN.cancel({ notifications: [{ id: _notifId(loanId) }] });
    return true;
  } catch {
    return false;
  }
}
