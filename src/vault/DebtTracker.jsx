// DebtTracker — Universal Liability Tracker for the Vault tab. Tracks multiple loans
// independently (mortgage, car, personal lines), each on its own amortization instance,
// handles mid-tenure rate revisions, and includes a live prepayment simulator.

import { useState } from "react";
import { amortize, currentStatus, simulatePrepayment, periodsToLabel, periodsPerYear, getLiabilityHistory, cumulativeLiabilitySavings, nextPaymentDate } from "../utils/debtEngine.js";
import { scheduleLoanReminder, cancelLoanReminder } from "../utils/notifications.js";

// Normalise a stored liability record into the amortization-engine shape (numbers + history).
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

// Schedule (or cancel) the day-before payment reminder for a loan based on its remindMe flag.
async function syncLoanReminder(loan, fC) {
  try {
    if (loan.remindMe === false) { await cancelLoanReminder(loan.id); return; }
    const next = nextPaymentDate(_toEngine(loan));
    if (!next?.date) return;
    await scheduleLoanReminder({
      loanId: loan.id,
      loanName: loan.name || "Loan",
      date: next.date,
      body: `Your ${loan.name || "loan"} payment of ${fC ? fC(next.amount) : next.amount} is due tomorrow.`,
    });
  } catch { /* non-fatal — web / no permission */ }
}

const LOAN_ICONS = { mortgage:"🏠", car_loan:"🚗", personal:"📉", student:"🎓", other:"🏷️" };
const FREQS = [["monthly","Monthly"],["biweekly","Biweekly"],["weekly","Weekly"]];

function blankLoan() {
  return {
    id: "liab_" + Date.now(),
    name: "", loanClass: "mortgage",
    initialPrincipal: "", amortizationYears: "", annualInterestRate: "",
    paymentFrequency: "monthly", startDate: new Date().toISOString().slice(0, 10),
    history: [], extraPayments: [],
    remindMe: true, // payment reminders on by default; user can toggle off in the form
  };
}

// Normalize a stored loan (string fields → numbers, ensure history) for the engine.
function toEngine(l) {
  const rate = parseFloat(l.annualInterestRate) || 0;
  const history = (l.history && l.history.length)
    ? l.history
    : [{ effectiveFromPeriod: 0, annualInterestRate: rate / 100 }];
  return {
    initialPrincipal: parseFloat(l.initialPrincipal) || 0,
    amortizationYears: parseFloat(l.amortizationYears) || 0,
    paymentFrequency: l.paymentFrequency || "monthly",
    startDate: l.startDate,
    history,
    extraPayments: l.extraPayments || [],
  };
}

function Ring({ pct, color, size = 54 }) {
  const r = (size - 8) / 2, c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} style={{ flexShrink:0 }}>
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="var(--bg-3)" strokeWidth="6" />
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth="6" strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, pct / 100))}
        transform={`rotate(-90 ${size/2} ${size/2})`} />
      <text x="50%" y="52%" dominantBaseline="middle" textAnchor="middle" fontSize="11" fontWeight="800" fill="var(--tx)">{Math.round(pct)}%</text>
    </svg>
  );
}

// Date → 0-indexed amortization period, relative to the loan's start date + frequency.
export function dateToPeriod(loan, dateStr) {
  if (!loan?.startDate || !dateStr) return 0;
  const ppy = periodsPerYear(loan.paymentFrequency || "monthly");
  const days = Math.max(0, (new Date(dateStr) - new Date(loan.startDate)) / 86400000);
  return Math.max(0, Math.round(days / (365.25 / ppy)));
}

// 0-indexed period → approximate calendar date (ISO yyyy-mm-dd) for that scheduled payment.
export function periodToDate(loan, period) {
  const start = loan?.startDate ? new Date(loan.startDate) : new Date();
  const ppy = periodsPerYear(loan?.paymentFrequency || "monthly");
  const d = new Date(start.getTime() + period * (365.25 / ppy) * 86400000);
  return d;
}

export default function DebtTracker({ liabilities = [], onSetLiabilities, fC }) {
  const [openId, setOpenId] = useState(null);
  const [menuId, setMenuId] = useState(null); // which loan's ⋯ action menu is open
  const [editing, setEditing] = useState(null); // loan being added/edited (form object)
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem("aaFamLiabCollapsed") === "true"; } catch { return false; }
  });
  const toggleCollapsed = () => setCollapsed(v => {
    try { localStorage.setItem("aaFamLiabCollapsed", String(!v)); } catch {}
    return !v;
  });

  function save(form) {
    const exists = liabilities.some(l => l.id === form.id);
    onSetLiabilities(exists ? liabilities.map(l => l.id === form.id ? form : l) : [...liabilities, form]);
    setEditing(null); setOpenId(form.id);
    // Schedule (or cancel) the day-before payment reminder per the form's toggle.
    syncLoanReminder(form, fC);
  }
  function remove(id) { onSetLiabilities(liabilities.filter(l => l.id !== id)); setOpenId(null); }
  function patch(id, patchObj) { onSetLiabilities(liabilities.map(l => l.id === id ? { ...l, ...patchObj } : l)); }

  return (
    <div style={{ padding:"16px 16px 0" }}>
      <div onClick={toggleCollapsed} style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"4px 4px 8px", cursor:"pointer" }}>
        <span style={{ display:"flex", alignItems:"center", gap:6, fontSize:12, fontWeight:800, letterSpacing:1, textTransform:"uppercase", color:"var(--tx-mut)" }}>
          <span style={{ display:"inline-block", transform: collapsed ? "rotate(-90deg)" : "rotate(0deg)", transition:"transform .18s", fontSize:10, opacity:.85 }}>▼</span>
          Liabilities
          {collapsed && liabilities.length > 0 && <span style={{ fontSize:10, fontWeight:600, color:"var(--tx-mut)", letterSpacing:.3, textTransform:"none" }}>· {liabilities.length} loan{liabilities.length !== 1 ? "s" : ""}</span>}
        </span>
        <button onClick={(e) => { e.stopPropagation(); setEditing(blankLoan()); }} style={{ background:"none", border:"none", color:"var(--acc-save)", fontSize:13, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>＋ Add loan</button>
      </div>

      {!collapsed && liabilities.length === 0 && !editing && (
        <div style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", padding:"16px", fontSize:12, color:"var(--tx-mut)", lineHeight:1.6 }}>
          Track mortgages, car loans and personal lines here. Each runs its own amortization with mid-term rate changes and a prepayment simulator.
        </div>
      )}

      {!collapsed && (
      <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
        {liabilities.map(l => {
          const eng = toEngine(l);
          const status = currentStatus(eng);
          const open = openId === l.id;
          return (
            <div key={l.id} style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", overflow:"hidden", position:"relative" }}>
              {/* Top-right action menu (⋯) — Edit details / Delete */}
              <div style={{ position:"absolute", top:10, right:10, zIndex:2 }}>
                <button
                  onClick={(e) => { e.stopPropagation(); setMenuId(menuId === l.id ? null : l.id); }}
                  style={{ width:30, height:30, borderRadius:8, border:"none", background:"var(--bg-2)", color:"var(--tx-mut)", fontSize:18, fontWeight:800, cursor:"pointer", lineHeight:1, display:"flex", alignItems:"center", justifyContent:"center" }}
                  aria-label="Loan actions"
                >⋯</button>
                {menuId === l.id && (
                  <>
                    <div onClick={() => setMenuId(null)} style={{ position:"fixed", inset:0, zIndex:1 }} />
                    <div style={{
                      position:"absolute", top:34, right:0, zIndex:3, minWidth:150,
                      background:"var(--bg-2)", border:"1px solid var(--bg-3)", borderRadius:12,
                      boxShadow:"0 8px 28px rgba(0,0,0,.4)", overflow:"hidden",
                    }}>
                      <button onClick={() => { setMenuId(null); setEditing({ ...l }); }}
                        style={menuItem}>✏️ Edit details</button>
                      <button onClick={() => { setMenuId(null); if (confirm(`Delete "${l.name}"?`)) remove(l.id); }}
                        style={{ ...menuItem, color:"var(--expense)", borderTop:"1px solid var(--bg-3)" }}>🗑️ Delete</button>
                    </div>
                  </>
                )}
              </div>

              <div onClick={() => setOpenId(open ? null : l.id)} style={{ padding:"14px 44px 14px 16px", cursor:"pointer", display:"flex", alignItems:"center", gap:14 }}>
                <Ring pct={status.pctPaid} color="var(--acc-save)" />
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontSize:15, fontWeight:700, color:"var(--tx)" }}>{LOAN_ICONS[l.loanClass] || "🏷️"} {l.name || "Untitled loan"}</div>
                  <div style={{ fontSize:11, color:"var(--tx-mut)", marginTop:3 }}>
                    Balance {fC(status.balanceNow)} · {fC(status.monthlyPayment)}/{(l.paymentFrequency || "monthly").slice(0,2)}
                  </div>
                  <div style={{ fontSize:11, color:"var(--tx-mut)", marginTop:1 }}>
                    Payoff in {periodsToLabel(status.payoffPeriod - status.elapsedPeriods, status.periodsPerYear)} · interest {fC(status.totalInterest)}
                  </div>
                </div>
              </div>

              {open && (
                <div style={{ padding:"0 16px 16px", display:"flex", flexDirection:"column", gap:14 }}>
                  <PaymentChart loanId={l.id} loan={eng} fC={fC} ppy={status.periodsPerYear} status={status} />
                  <UpcomingPayments loan={eng} rawLoan={l} fC={fC} status={status} />
                  <PrepaymentSim loan={eng} fC={fC} ppy={status.periodsPerYear} />
                  <RateRevision loan={l} onAdd={(rev) => patch(l.id, { history: [...(l.history || (l.annualInterestRate ? [{ effectiveFromPeriod:0, annualInterestRate: parseFloat(l.annualInterestRate)/100 }] : [])), rev].sort((a,b)=>a.effectiveFromPeriod-b.effectiveFromPeriod) })} ppy={status.periodsPerYear} />
                </div>
              )}
            </div>
          );
        })}
      </div>
      )}

      {editing && <LoanForm form={editing} onChange={setEditing} onSave={save} onCancel={() => setEditing(null)} />}
    </div>
  );
}

// PaymentChart — visual amortization story for one loan. Draws the full balance-decline
// curve, marks where the user has actually recorded payments / prepayments, and surfaces
// cumulative interest + time saved vs the original no-prepayment baseline.
function PaymentChart({ loanId, loan, fC, ppy, status }) {
  const sched = amortize(loan).schedule;
  const history = getLiabilityHistory(loanId);
  const savings = cumulativeLiabilitySavings(loanId, loan);
  if (!sched.length) return null;

  const W = 280, H = 80, pad = 4;
  const n = sched.length;
  const maxBal = sched[0]?.balance || loan.initialPrincipal || 1;
  const x = (i) => pad + (i / Math.max(1, n - 1)) * (W - pad * 2);
  const y = (bal) => pad + (1 - bal / maxBal) * (H - pad * 2);

  // Balance curve path
  const path = sched.map((r, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(r.balance).toFixed(1)}`).join(" ");
  const elapsed = status.elapsedPeriods || 0;
  const elapsedX = x(Math.min(elapsed, n - 1));

  return (
    <div style={{ background:"var(--bg-2)", borderRadius:14, padding:"12px 14px" }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:8 }}>
        <div style={{ fontSize:11, fontWeight:800, letterSpacing:.6, textTransform:"uppercase", color:"var(--tx-mut)" }}>Payment progress</div>
        <div style={{ fontSize:11, fontWeight:700, color:"var(--tx-mut)" }}>{Math.round(status.pctPaid)}% paid</div>
      </div>

      <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display:"block" }}>
        {/* Area fill under the curve */}
        <defs>
          <linearGradient id={`grad-${loanId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--acc-save)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--acc-save)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${path} L${x(n-1).toFixed(1)},${H-pad} L${pad},${H-pad} Z`} fill={`url(#grad-${loanId})`} />
        <path d={path} fill="none" stroke="var(--acc-save)" strokeWidth="2" strokeLinecap="round" />

        {/* "You are here" marker */}
        <line x1={elapsedX} y1={pad} x2={elapsedX} y2={H-pad} stroke="var(--tx-mut)" strokeWidth="1" strokeDasharray="3 3" opacity="0.5" />
        <circle cx={elapsedX} cy={y(sched[Math.min(elapsed, n-1)]?.balance || 0)} r="3.5" fill="var(--tx)" />

        {/* Prepayment markers */}
        {(loan.extraPayments || []).map((ep, i) => {
          const px = x(Math.min(ep.period, n - 1));
          const py = y(sched[Math.min(ep.period, n - 1)]?.balance || 0);
          return <circle key={i} cx={px} cy={py} r="4" fill="#a3e635" stroke="var(--bg-2)" strokeWidth="1.5" />;
        })}
      </svg>

      {/* Stat strip */}
      <div style={{ display:"flex", gap:10, marginTop:10 }}>
        <div style={{ flex:1 }}>
          <div style={{ fontSize:9, fontWeight:700, textTransform:"uppercase", color:"var(--tx-mut)" }}>Balance now</div>
          <div style={{ fontSize:14, fontWeight:800, color:"var(--tx)" }}>{fC(status.balanceNow)}</div>
        </div>
        <div style={{ flex:1 }}>
          <div style={{ fontSize:9, fontWeight:700, textTransform:"uppercase", color:"var(--tx-mut)" }}>Payoff in</div>
          <div style={{ fontSize:14, fontWeight:800, color:"var(--tx)" }}>{periodsToLabel(Math.max(0, status.payoffPeriod - elapsed), ppy)}</div>
        </div>
        {savings.interestSaved > 0.5 && (
          <div style={{ flex:1 }}>
            <div style={{ fontSize:9, fontWeight:700, textTransform:"uppercase", color:"#a3e635" }}>Saved</div>
            <div style={{ fontSize:14, fontWeight:800, color:"#a3e635" }}>{fC(savings.interestSaved)}</div>
          </div>
        )}
      </div>

      {history.length > 0 && (
        <div style={{ fontSize:10, color:"var(--tx-mut)", marginTop:8, lineHeight:1.5 }}>
          {history.length} payment{history.length !== 1 ? "s" : ""} recorded
          {savings.periodsSaved > 0 && ` · ${periodsToLabel(savings.periodsSaved, ppy)} shaved off`}
        </div>
      )}
    </div>
  );
}

// UpcomingPayments — the next 6 scheduled payments from "now" (the elapsed period),
// each with its approximate calendar date and the principal/interest split.
function UpcomingPayments({ loan, rawLoan, fC, status }) {
  const sched = amortize(loan).schedule;
  const start = Math.max(0, status.elapsedPeriods || 0);
  const rows = sched.slice(start, start + 6);
  if (!rows.length) return (
    <div style={{ background:"var(--bg-2)", borderRadius:14, padding:"12px 14px", fontSize:12, color:"var(--tx-mut)" }}>
      Loan is fully paid — no upcoming payments. 🎉
    </div>
  );
  const fmtDate = (d) => d.toLocaleDateString(undefined, { month:"short", year:"numeric" });
  return (
    <div style={{ background:"var(--bg-2)", borderRadius:14, padding:"12px 14px" }}>
      <div style={{ fontSize:11, fontWeight:800, letterSpacing:.6, textTransform:"uppercase", color:"var(--tx-mut)", marginBottom:10 }}>Next 6 payments</div>
      <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
        {rows.map((r) => (
          <div key={r.period} style={{ display:"flex", alignItems:"center", gap:10 }}>
            <div style={{ width:64, fontSize:12, fontWeight:700, color:"var(--tx)" }}>{fmtDate(periodToDate(rawLoan, r.period))}</div>
            <div style={{ flex:1, minWidth:0 }}>
              <div style={{ height:6, background:"var(--bg-3)", borderRadius:3, overflow:"hidden", display:"flex" }}>
                <div style={{ width:`${Math.round((r.principal / r.payment) * 100)}%`, background:"var(--acc-save)" }} />
                <div style={{ flex:1, background:"color-mix(in srgb, var(--expense) 60%, transparent)" }} />
              </div>
            </div>
            <div style={{ textAlign:"right", width:78 }}>
              <div style={{ fontSize:13, fontWeight:800, color:"var(--tx)" }}>{fC(r.payment)}</div>
              <div style={{ fontSize:9, color:"var(--tx-mut)" }}>int {fC(r.interest)}</div>
            </div>
          </div>
        ))}
      </div>
      <div style={{ display:"flex", gap:12, marginTop:10, fontSize:9, color:"var(--tx-mut)" }}>
        <span style={{ display:"flex", alignItems:"center", gap:4 }}><span style={{ width:8, height:8, borderRadius:2, background:"var(--acc-save)" }} /> Principal</span>
        <span style={{ display:"flex", alignItems:"center", gap:4 }}><span style={{ width:8, height:8, borderRadius:2, background:"color-mix(in srgb, var(--expense) 60%, transparent)" }} /> Interest</span>
      </div>
    </div>
  );
}

function PrepaymentSim({ loan, fC, ppy }) {
  const [amount, setAmount] = useState("");
  const [period, setPeriod] = useState("1");
  const amt = parseFloat(amount) || 0;
  const sim = amt > 0 ? simulatePrepayment(loan, { period: Math.max(0, (parseInt(period) || 1) - 1), amount: amt }) : null;
  return (
    <div style={{ background:"var(--bg-2)", borderRadius:14, padding:"12px 14px" }}>
      <div style={{ fontSize:11, fontWeight:800, letterSpacing:.6, textTransform:"uppercase", color:"var(--tx-mut)", marginBottom:8 }}>Prepayment simulator</div>
      <div style={{ display:"flex", gap:8 }}>
        <input value={amount} onChange={e => setAmount(e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" placeholder="Extra lump sum"
          style={{ ...inp, flex:1 }} />
        <input value={period} onChange={e => setPeriod(e.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" placeholder="At period #"
          style={{ ...inp, width:96 }} />
      </div>
      {sim && (
        <div style={{ display:"flex", gap:10, marginTop:10 }}>
          <div style={{ flex:1, background:"color-mix(in srgb, var(--balance) 14%, transparent)", borderRadius:12, padding:"10px 12px" }}>
            <div style={{ fontSize:10, fontWeight:700, textTransform:"uppercase", color:"var(--tx-mut)" }}>Interest saved</div>
            <div style={{ fontSize:17, fontWeight:900, color:"var(--balance)" }}>{fC(sim.interestSaved)}</div>
          </div>
          <div style={{ flex:1, background:"var(--bg-1)", borderRadius:12, padding:"10px 12px" }}>
            <div style={{ fontSize:10, fontWeight:700, textTransform:"uppercase", color:"var(--tx-mut)" }}>Time saved</div>
            <div style={{ fontSize:17, fontWeight:900, color:"var(--tx)" }}>{periodsToLabel(sim.periodsSaved, ppy)}</div>
          </div>
        </div>
      )}
    </div>
  );
}

function RateRevision({ loan, onAdd, ppy }) {
  const [rate, setRate] = useState("");
  // Default the effective date to today so the native date picker always shows a value.
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  function add() {
    const r = parseFloat(rate);
    if (!Number.isFinite(r) || !date) return;
    const period = dateToPeriod(loan, date);
    onAdd({ effectiveFromPeriod: Math.max(0, period), annualInterestRate: r / 100 });
    setRate("");
  }
  const fmtRevDate = (h) => {
    const d = periodToDate(loan, h.effectiveFromPeriod);
    return d.toLocaleDateString(undefined, { month: "short", year: "numeric" });
  };
  return (
    <div style={{ background:"var(--bg-2)", borderRadius:14, padding:"12px 14px" }}>
      <div style={{ fontSize:11, fontWeight:800, letterSpacing:.6, textTransform:"uppercase", color:"var(--tx-mut)", marginBottom:8 }}>Add rate revision</div>
      <div style={{ display:"flex", gap:8, alignItems:"center" }}>
        <input value={rate} onChange={e => setRate(e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" placeholder="New rate %" style={{ ...inp, flex:1 }} />
        <input type="date" value={date} onChange={e => setDate(e.target.value)} style={{ ...inp, width:148 }} />
        <button onClick={add} style={{ padding:"0 14px", borderRadius:12, border:"none", background:"var(--acc-save)", color:"#fff", fontSize:13, fontWeight:800, cursor:"pointer", fontFamily:"inherit", flexShrink:0 }}>Add</button>
      </div>
      <div style={{ fontSize:10, color:"var(--tx-mut)", marginTop:6 }}>
        Effective from {new Date(date).toLocaleDateString(undefined, { month:"short", year:"numeric" })}
      </div>
      {(loan.history || []).length > 1 && (
        <div style={{ fontSize:10, color:"var(--tx-mut)", marginTop:6 }}>
          {loan.history.map((h, i) => `${(h.annualInterestRate * 100).toFixed(2)}% from ${fmtRevDate(h)}`).join("  •  ")}
        </div>
      )}
    </div>
  );
}

function LoanForm({ form, onChange, onSave, onCancel }) {
  const set = (k, v) => onChange({ ...form, [k]: v });
  const valid = form.name.trim() && parseFloat(form.initialPrincipal) > 0 && parseFloat(form.amortizationYears) > 0;
  return (
    <div onClick={onCancel} style={{ position:"fixed", inset:0, zIndex:420, background:"rgba(0,0,0,.7)", display:"flex", alignItems:"flex-end" }}>
      <div onClick={e => e.stopPropagation()} style={{ width:"100%", background:"var(--bg-1)", borderRadius:"22px 22px 0 0", padding:"18px 18px calc(24px + env(safe-area-inset-bottom,0px))", maxHeight:"88vh", overflowY:"auto" }}>
        <div style={{ width:34, height:4, background:"var(--bg-3)", borderRadius:2, margin:"0 auto 14px" }} />
        <div style={{ fontSize:16, fontWeight:800, color:"var(--tx)", marginBottom:14 }}>{form.name ? "Edit loan" : "New loan"}</div>

        <Field label="Name"><input value={form.name} onChange={e => set("name", e.target.value)} placeholder="Main Home Mortgage" style={inp} /></Field>
        <Field label="Type">
          <div style={{ display:"flex", gap:6, flexWrap:"wrap" }}>
            {Object.entries(LOAN_ICONS).map(([k, ic]) => (
              <button key={k} onClick={() => set("loanClass", k)} style={{ padding:"8px 12px", borderRadius:10, border:`1px solid ${form.loanClass===k?"var(--acc-save)":"var(--bg-3)"}`, background: form.loanClass===k?"color-mix(in srgb, var(--acc-save) 16%, transparent)":"transparent", color:"var(--tx)", fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:"inherit" }}>{ic} {k.replace("_"," ")}</button>
            ))}
          </div>
        </Field>
        <div style={{ display:"flex", gap:10 }}>
          <Field label="Principal" style={{ flex:1 }}><input value={form.initialPrincipal} onChange={e => set("initialPrincipal", e.target.value.replace(/[^\d.]/g,""))} inputMode="decimal" placeholder="45000" style={inp} /></Field>
          <Field label="Years" style={{ flex:1 }}><input value={form.amortizationYears} onChange={e => set("amortizationYears", e.target.value.replace(/[^\d.]/g,""))} inputMode="decimal" placeholder="5" style={inp} /></Field>
        </div>
        <div style={{ display:"flex", gap:10 }}>
          <Field label="Interest rate %" style={{ flex:1 }}><input value={form.annualInterestRate} onChange={e => set("annualInterestRate", e.target.value.replace(/[^\d.]/g,""))} inputMode="decimal" placeholder="6.49" style={inp} /></Field>
          <Field label="Start date" style={{ flex:1 }}><input type="date" value={form.startDate} onChange={e => set("startDate", e.target.value)} style={inp} /></Field>
        </div>
        <Field label="Payment frequency">
          <div style={{ display:"flex", gap:6 }}>
            {FREQS.map(([k, lbl]) => (
              <button key={k} onClick={() => set("paymentFrequency", k)} style={{ flex:1, padding:"9px 0", borderRadius:10, border:`1px solid ${form.paymentFrequency===k?"var(--acc-save)":"var(--bg-3)"}`, background: form.paymentFrequency===k?"color-mix(in srgb, var(--acc-save) 16%, transparent)":"transparent", color:"var(--tx)", fontSize:12, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>{lbl}</button>
            ))}
          </div>
        </Field>

        {/* Payment reminder opt-in. When on, the app schedules a local notification the day
            before each payment (and re-schedules on every app open so it stays current). */}
        <div
          onClick={() => set("remindMe", form.remindMe === false ? true : false)}
          style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:10, padding:"12px 14px", marginBottom:12, borderRadius:12, border:"1px solid var(--bg-3)", background:"var(--bg-2)", cursor:"pointer" }}
        >
          <div>
            <div style={{ fontSize:14, fontWeight:700, color:"var(--tx)" }}>🔔 Payment reminders</div>
            <div style={{ fontSize:11.5, color:"var(--tx-mut)", marginTop:2 }}>Notify me the day before each payment is due</div>
          </div>
          <div style={{ width:44, height:26, borderRadius:13, background: form.remindMe !== false ? "var(--acc-save)" : "var(--bg-3)", position:"relative", transition:"background .18s", flexShrink:0 }}>
            <div style={{ position:"absolute", top:3, left: form.remindMe !== false ? 21 : 3, width:20, height:20, borderRadius:"50%", background:"#fff", transition:"left .18s", boxShadow:"0 1px 3px rgba(0,0,0,.3)" }} />
          </div>
        </div>

        <div style={{ display:"flex", gap:8, marginTop:6 }}>
          <button onClick={onCancel} style={{ ...btnGhost, flex:"0 0 30%" }}>Cancel</button>
          <button onClick={() => valid && onSave(form)} disabled={!valid} style={{ flex:1, padding:"13px 0", borderRadius:12, border:"none", background:"var(--acc-save)", color:"#fff", fontSize:15, fontWeight:800, cursor: valid?"pointer":"default", opacity: valid?1:.5, fontFamily:"inherit" }}>Save loan</button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children, style }) {
  return (
    <div style={{ marginBottom:12, ...style }}>
      <div style={{ fontSize:10, fontWeight:700, letterSpacing:.6, textTransform:"uppercase", color:"var(--tx-mut)", marginBottom:5 }}>{label}</div>
      {children}
    </div>
  );
}

const inp = { width:"100%", padding:"10px 12px", background:"var(--bg-2)", border:"1px solid var(--bg-3)", borderRadius:12, color:"var(--tx)", fontFamily:"inherit", fontSize:14, outline:"none", boxSizing:"border-box" };
const btnGhost = { flex:1, padding:"11px 0", borderRadius:12, border:"1px solid var(--bg-3)", background:"transparent", color:"var(--tx)", fontSize:13, fontWeight:700, cursor:"pointer", fontFamily:"inherit" };
const menuItem = { display:"block", width:"100%", textAlign:"left", padding:"12px 14px", border:"none", background:"transparent", color:"var(--tx)", fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:"inherit" };
