// Flow tab — monthly cash-flow: income vs expenses (investments live in the Vault tab).
//
// Unified Category Interaction: tapping ANYWHERE on a category row opens a single
// CategoryEditSheet bottom-sheet. The sheet contains:
//   • A rename text field (hidden for read-only liability rows)
//   • A dedicated in-sheet numpad for the transaction amount
// Both live in the same sheet so the user modifies what they need and taps Save once.
//
// Prepayment Detection: When a liability row receives an amount greater than the
// baseline scheduled payment, the surplus is flagged as a principal prepayment.
// The sheet immediately shows lifetime interest saved + amortization months shaved off,
// and the delta is recorded to localStorage via onPrepayLiability.
//
// The CalcKeypad overlay is reserved for the optional budget-target sub-picker,
// keeping the two pickers non-overlapping.

import { useState, useMemo } from "react";
import Hero from "../components/Hero.jsx";
import DonutSVG from "../components/DonutSVG.jsx";
import CalcKeypad, { evalExpr, keyStyle } from "../components/CalcKeypad.jsx";
import DebtTracker from "../vault/DebtTracker.jsx";
import { ORB_VARS, orbColor } from "../components/orb.js";
import CatIcon from "../components/CatIcon.jsx";
import { simulatePrepayment, periodsPerYear } from "../utils/debtEngine.js";
import { tapLight, success } from "../utils/haptics.js";

export default function BudgetTab({
  yr, mo, cats, data, plan,
  onSetData, onSetPlan, onAddCat, onRenameCat,
  onSetYr, onSetMo,
  fC, fS, fI, MONTHS, MONTHS_FULL,
  getMD, secSum,
  impulseItems, onSetImpulse,
  showInr, cadInr,
  liabilities, liabBaselineMap, onPrepayLiability, onSetLiabilities,
}) {
  // editSheet: { sec, k, name, amount, accent, isLiability } | null
  const [editSheet, setEditSheet] = useState(null);

  // Per-section collapse state (Income / Expenses), persisted across reloads.
  const [collapsed, setCollapsed] = useState(() => {
    try { return JSON.parse(localStorage.getItem("aaFamFlowCollapsed")) || {}; } catch { return {}; }
  });
  const toggleCollapse = (sec) => setCollapsed(prev => {
    const next = { ...prev, [sec]: !prev[sec] };
    try { localStorage.setItem("aaFamFlowCollapsed", JSON.stringify(next)); } catch {}
    return next;
  });

  const md = getMD(data, yr, mo);
  const mp = (plan?.[yr]?.[mo]) || { earn:{}, exp:{}, inv:{} };
  const income = secSum(data, yr, mo, "earn");
  const spent  = secSum(data, yr, mo, "exp");
  const left   = income - spent;
  const usedPct = income > 0 ? Math.min(100, (spent / income) * 100) : 0;

  const now = new Date();
  const isCurMonth = yr === now.getFullYear() && mo === now.getMonth();
  const daysElapsed = isCurMonth ? Math.max(1, now.getDate()) : new Date(yr, mo + 1, 0).getDate();

  function prevMonth() { if (mo === 0) { onSetMo(11); onSetYr(yr - 1); } else onSetMo(mo - 1); }
  function nextMonth() { if (mo === 11) { onSetMo(0); onSetYr(yr + 1); } else onSetMo(mo + 1); }

  const SECTIONS = [
    { sec:"earn", title:"Income",   accent:"var(--income)"  },
    { sec:"exp",  title:"Expenses", accent:"var(--expense)" },
  ];

  // Top expense categories for the donut. Keep the category key/name so the legend can
  // label each ring segment with the SAME colour the donut draws (they were mismatched
  // before: the donut showed expense categories while the legend listed Income/Spent/Left).
  const expCatList = cats.exp || [];
  const expEntries = Object.entries(md.exp || {})
    .map(([k, v]) => {
      const cat = expCatList.find(c => c.k === k);
      return { k, name: cat?.n || k, value: parseFloat(v) || 0 };
    })
    .filter(x => x.value > 0).sort((a, b) => b.value - a.value).slice(0, 6);

  function openEditSheet(sec, cat, accent) {
    setEditSheet({
      sec,
      k: cat.k,
      name: cat.n,
      // For liabilities prefill the amount ACTUALLY being paid this month (scheduled EMI +
      // any prepayment already recorded for the month) so the field matches the category row.
      // The prepayment delta is recomputed against the stable baseline (liabBaselineMap), which
      // is shown separately in the "Scheduled payment" badge.
      amount: cat._isLiability
        ? String(Math.round(((md?.[sec]?.[cat.k]) ?? liabBaselineMap?.[cat.k] ?? 0) * 100) / 100)
        : String(md?.[sec]?.[cat.k] || ""),
      accent,
      isLiability: !!cat._isLiability,
    });
  }

  function commitEditSheet({ name, amount }) {
    if (!editSheet) return;
    const { sec, k, name: origName } = editSheet;
    // Liability rows are engine-generated read-only EMIs — never write their amount into
    // real `data` (it would be masked by liabExpMap and would pollute the user's ledger).
    // The prepayment surplus is captured separately via onPrepayLiability in handleSave.
    if (editSheet.isLiability) { setEditSheet(null); return; }
    if (name && name.trim() && name.trim() !== origName) {
      onRenameCat(sec, k, name.trim());
    }
    const parsed = evalExpr(amount);
    onSetData(sec, k, Number.isFinite(parsed) ? parsed : 0);
    setEditSheet(null);
  }

  return (
    <div style={{ paddingBottom: 90 }}>
      <Hero
        accentVar="--acc-budget"
        smallTopLabel={`${MONTHS_FULL[mo]} ${yr}`}
        gaugePct={usedPct}
        innerIcon={left >= 0 ? "💰" : "⚠️"}
        bigNumber={fC(Math.abs(left))}
        smallBottomLabel={left >= 0 ? "Left this month" : "Over budget"}
      />

      {/* Month navigator */}
      <div style={{ display:"flex", justifyContent:"center", padding:"16px 16px 4px" }}>
        <div style={{ display:"inline-flex", alignItems:"center", gap:18, background:"var(--bg-1)", borderRadius:"var(--r-pill)", padding:"8px 18px" }}>
          <button onClick={prevMonth} style={navBtn}>‹</button>
          <span style={{ fontSize:15, fontWeight:700, color:"var(--tx)", minWidth:120, textAlign:"center" }}>{MONTHS_FULL[mo]} {yr}</span>
          <button onClick={nextMonth} style={navBtn}>›</button>
        </div>
      </div>

      {/* Breakdown card — the donut shows the spend split by expense category, and the
          legend beside it labels each segment with the SAME colour. Income/Spent/Left is a
          compact summary strip below so the two stop contradicting each other. */}
      <div style={{ padding:"12px 16px 0" }}>
        <div style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", padding:"16px 18px" }}>
          <div style={{ display:"flex", gap:16, alignItems:"center" }}>
            <DonutSVG size={104} thickness={13} segments={expEntries.map((e, i) => ({ value: e.value, color: ORB_VARS[i % 8] }))}>
              <div style={{ fontSize:9, fontWeight:700, letterSpacing:1, color:"var(--tx-mut)", textTransform:"uppercase" }}>Spent</div>
              <div style={{ fontSize:14, fontWeight:800, color:"var(--tx)" }}>{fS(spent)}</div>
            </DonutSVG>
            <div style={{ flex:1, display:"flex", flexDirection:"column", gap:7 }}>
              {expEntries.length === 0 ? (
                <div style={{ fontSize:12, color:"var(--tx-mut)" }}>No expenses logged yet this month.</div>
              ) : expEntries.map((e, i) => (
                <BreakdownRow
                  key={e.k}
                  color={ORB_VARS[i % 8]}
                  label={e.name}
                  value={fC(e.value)}
                  sub={spent > 0 ? `${Math.round((e.value / spent) * 100)}%` : null}
                />
              ))}
            </div>
          </div>

          {/* Income / Spent / Left summary strip */}
          <div style={{ display:"flex", justifyContent:"space-between", gap:8, marginTop:14, paddingTop:14, borderTop:"1px solid var(--bg-3)" }}>
            <SummaryCell color="var(--income)"  label="Income" value={fC(income)} />
            <SummaryCell color="var(--expense)" label="Spent"  value={fC(spent)} />
            <SummaryCell color="var(--balance)" label={left >= 0 ? "Left" : "Over"} value={fC(Math.abs(left))} />
          </div>
        </div>
      </div>

      {/* Section cards */}
      <div style={{ padding:"16px" }}>
        {SECTIONS.map(({ sec, title, accent }) => {
          const list = cats[sec] || [];
          const secTotal = secSum(data, yr, mo, sec);
          const isCollapsed = !!collapsed[sec];
          return (
            <div key={sec} style={{ marginBottom:16 }}>
              <div
                onClick={() => toggleCollapse(sec)}
                style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"4px 4px 8px", cursor:"pointer" }}
              >
                <span style={{ display:"flex", alignItems:"center", gap:6, fontSize:12, fontWeight:800, letterSpacing:1, textTransform:"uppercase", color: accent }}>
                  <span style={{ display:"inline-block", transform: isCollapsed ? "rotate(-90deg)" : "rotate(0deg)", transition:"transform .18s", fontSize:10, opacity:.85 }}>▼</span>
                  {title}
                  {isCollapsed && <span style={{ fontSize:10, fontWeight:600, color:"var(--tx-mut)", letterSpacing:.3, textTransform:"none" }}>· {list.length} item{list.length !== 1 ? "s" : ""}</span>}
                </span>
                <div style={{ textAlign:"right" }}>
                  <span style={{ fontSize:14, fontWeight:800, color:"var(--tx)" }}>{fC(secTotal)}</span>
                  {showInr && cadInr && fI && (
                    <div style={{ fontSize:10, fontFamily:"monospace", color:"var(--tx-mut)", marginTop:1 }}>{fI(secTotal, cadInr)}</div>
                  )}
                </div>
              </div>
              {!isCollapsed && (
              <div style={{ background:"var(--bg-1)", borderRadius:"var(--r-card)", overflow:"hidden" }}>
                {list.map(cat => {
                  const actual  = parseFloat(md?.[sec]?.[cat.k] || 0);
                  const planned = sec === "exp" ? (parseFloat(mp?.exp?.[cat.k] || 0) || null) : null;
                  const pct     = planned ? Math.min(100, (actual / planned) * 100) : null;
                  const over    = planned != null && actual > planned;
                  const color   = orbColor(cat);

                  return (
                    <div
                      key={cat.k}
                      className="zf-press"
                      onClick={() => { tapLight(); openEditSheet(sec, cat, accent); }}
                      style={{ borderBottom:"1px solid var(--bg-3)", padding:"11px 16px", cursor:"pointer" }}
                    >
                      <div style={{ display:"flex", alignItems:"center", gap:12 }}>
                        <div style={{
                          width:34, height:34, borderRadius:"50%",
                          background: color, boxShadow:`0 0 12px ${color}55`,
                          display:"flex", alignItems:"center", justifyContent:"center",
                          fontSize:17, flexShrink:0,
                        }}>
                          <CatIcon cat={cat} size={19} title={cat.n} />
                        </div>

                        <div style={{ flex:1, minWidth:0 }}>
                          <div style={{ fontSize:14, fontWeight:600, color:"var(--tx)", whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>
                            {cat.n}
                          </div>
                          {planned != null && (
                            <div style={{ height:4, background:"var(--bg-3)", borderRadius:2, overflow:"hidden", marginTop:5 }}>
                              <div style={{ width:`${pct}%`, height:"100%", background: over ? "var(--expense)" : accent }} />
                            </div>
                          )}
                        </div>

                        <div style={{ textAlign:"right", flexShrink:0, padding:"2px 0 2px 8px" }}>
                          <div style={{ fontSize:15, fontWeight:800, color: actual > 0 ? "var(--tx)" : "var(--tx-dim)" }}>
                            {fC(actual)}
                          </div>
                          {showInr && cadInr && fI && actual > 0 && (
                            <div style={{ fontSize:9, fontFamily:"monospace", color:"var(--tx-mut)", marginTop:1 }}>{fI(actual, cadInr)}</div>
                          )}
                          {planned != null && (
                            <div style={{ fontSize:10, color: over ? "var(--expense)" : "var(--tx-mut)", fontWeight:600 }}>
                              of {fS(planned)}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div onClick={() => onAddCat(sec)} style={{ padding:"12px 16px", display:"flex", alignItems:"center", gap:10, cursor:"pointer", color:"var(--tx-mut)", fontSize:13, fontWeight:600 }}>
                  <span style={{ fontSize:18, lineHeight:1 }}>＋</span> Add category
                </div>
              </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Liabilities — loans live in the Flow tab alongside the recurring payments they generate */}
      {onSetLiabilities && (
        <DebtTracker liabilities={liabilities || []} onSetLiabilities={onSetLiabilities} fC={fC} />
      )}

      {/* Unified category edit sheet */}
      {editSheet && (
        <CategoryEditSheet
          sheet={editSheet}
          mo={mo}
          ymKey={`${yr}-${mo}`}
          MONTHS={MONTHS}
          fC={fC}
          fI={fI}
          cadInr={cadInr}
          showInr={showInr}
          onConfirm={commitEditSheet}
          onClose={() => setEditSheet(null)}
          onSetBudget={(k, val) => { onSetPlan("exp", k, val); }}
          budgetValue={editSheet.sec === "exp" ? String(mp?.exp?.[editSheet.k] || "") : null}
          liabilities={liabilities}
          liabBaselineMap={liabBaselineMap}
          onPrepayLiability={onPrepayLiability}
        />
      )}
    </div>
  );
}

// ── Inline numpad keys ────────────────────────────────────────────────────────
const INLINE_KEYS = [
  ["7","8","9","÷"],
  ["4","5","6","×"],
  ["1","2","3","−"],
  [".","0","⌫","+"],
];

// ── Derive engine-compatible loan object from raw liability record ─────────────
function toLoanEngine(l) {
  if (!l) return null;
  const rate = parseFloat(l.annualInterestRate) || 0;
  return {
    initialPrincipal: parseFloat(l.initialPrincipal) || 0,
    amortizationYears: parseFloat(l.amortizationYears) || 0,
    paymentFrequency: l.paymentFrequency || "monthly",
    startDate: l.startDate || null,
    history: l.history?.length
      ? l.history
      : [{ effectiveFromPeriod: 0, annualInterestRate: rate / 100 }],
    extraPayments: l.extraPayments || [],
  };
}

// Period index for the loan as of a specific calendar month (the one being edited), NOT "now".
// Using the edited month is essential: a prepayment logged on the May row must land on May's
// period, and June's on June's — otherwise both collapse onto today's period and overwrite each
// other. `asOf` is a Date at the first of the edited month; falls back to now if absent.
function elapsedPeriod(l, asOf) {
  if (!l?.startDate) return 0;
  const ppy = periodsPerYear(l.paymentFrequency || "monthly");
  const start = new Date(l.startDate);
  const ref = asOf instanceof Date ? asOf.getTime() : Date.now();
  const days = Math.max(0, (ref - start.getTime()) / 86400000);
  return Math.floor(days / (365.25 / ppy));
}

// ── Unified edit sheet ────────────────────────────────────────────────────────
function CategoryEditSheet({
  sheet, mo, ymKey, MONTHS, fC, fI, cadInr, showInr,
  onConfirm, onClose, onSetBudget, budgetValue,
  liabilities, liabBaselineMap, onPrepayLiability,
}) {
  const [name,   setName]   = useState(sheet.name || "");
  const [expr,   setExpr]   = useState(sheet.amount || "");
  const [activeKey, setActiveKey] = useState(null);
  const [showBudgetKeypad, setShowBudgetKeypad] = useState(false);

  const live = evalExpr(expr);
  const showLive = Number.isFinite(live) && /[+\-×÷]/.test(expr.slice(1));

  // Swipe-down to dismiss
  const [touchStartY, setTouchStartY] = useState(null);
  function handleTouchStart(e) { setTouchStartY(e.touches[0].clientY); }
  function handleTouchMove(e) {
    if (touchStartY === null) return;
    if (e.touches[0].clientY - touchStartY > 70) onClose();
  }
  function handleTouchEnd() { setTouchStartY(null); }

  function pressKey(k) {
    if (k === "⌫") { setExpr(e => e.slice(0, -1)); return; }
    if ("÷×−+".includes(k) && /[+\-×÷]$/.test(expr)) { setExpr(e => e.slice(0, -1) + k); return; }
    setExpr(e => e + k);
  }

  // ── Prepayment detection ────────────────────────────────────────────────────
  const loanId = sheet.isLiability ? sheet.k.replace("liab_", "") : null;
  const rawLoan = loanId ? (liabilities || []).find(l => l.id === loanId) : null;
  const engineLoan = useMemo(() => toLoanEngine(rawLoan), [rawLoan]);
  const baseline = sheet.isLiability ? (liabBaselineMap?.[sheet.k] || 0) : 0;

  const enteredAmt = Number.isFinite(live) ? live : (parseFloat(expr) || 0);
  // `delta` is the difference between what the user entered and the scheduled EMI for this
  // liability. Positive = extra principal prepayment (shortens the loan); negative = an
  // under-payment / correction (the engine adds it back to the balance). Both are valid and
  // recorded as an extra payment of `delta` for the current period.
  const hasEntry = expr.trim() !== "" && enteredAmt > 0;
  const delta = sheet.isLiability && hasEntry && Math.abs(enteredAmt - baseline) > 0.5 ? (enteredAmt - baseline) : 0;
  const surplus = delta > 0 ? delta : 0; // kept for the existing positive-prepayment insight UI

  // Date at the first of the edited month (ymKey = "<year>-<monthIndex>"), so the prepayment
  // period maps to the month being edited rather than today.
  const editedAsOf = useMemo(() => {
    const [y, m] = String(ymKey || "").split("-").map(Number);
    return Number.isFinite(y) && Number.isFinite(m) ? new Date(y, m, 1) : new Date();
  }, [ymKey]);

  // Compute prepayment savings (memoised — only re-runs when surplus or loan changes)
  const prepayResult = useMemo(() => {
    if (!engineLoan || surplus < 0.5) return null;
    try {
      const period = elapsedPeriod(rawLoan, editedAsOf);
      return simulatePrepayment(engineLoan, { period, amount: surplus });
    } catch { return null; }
  }, [engineLoan, surplus, rawLoan, editedAsOf]);

  function handleSave() {
    success();
    // Persist the payment delta (either direction) to history + the loan's extraPayments.
    if (sheet.isLiability && engineLoan && Math.abs(delta) > 0.5 && onPrepayLiability) {
      const period = elapsedPeriod(rawLoan, editedAsOf);
      onPrepayLiability(loanId, delta, engineLoan, period, ymKey);
    }
    onConfirm({ name, amount: expr });
    onClose();
  }

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="zf-backdrop"
        style={{ position:"fixed", inset:0, zIndex:500, background:"rgba(0,0,0,.55)" }}
      />

      {/* Sheet panel */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="zf-sheet"
        style={{
          position:"fixed", left:0, right:0, bottom:0, zIndex:501,
          background:"rgba(13,15,28,.97)",
          backdropFilter:"blur(24px)",
          WebkitBackdropFilter:"blur(24px)",
          borderRadius:"24px 24px 0 0",
          border:"1px solid rgba(255,255,255,.08)",
          borderBottom:"none",
          paddingBottom:"calc(16px + env(safe-area-inset-bottom, 0px))",
          boxShadow:"0 -8px 40px rgba(0,0,0,.55)",
          maxHeight:"90vh",
          overflowY:"auto",
        }}
      >
        {/* Drag handle */}
        <div style={{ display:"flex", justifyContent:"center", padding:"12px 0 4px" }}>
          <div style={{ width:36, height:4, borderRadius:2, background:"rgba(255,255,255,.2)" }} />
        </div>

        {/* Header — section · month label, then the category name as a directly-editable
            title (read-only for liability rows). No separate "Category name" field. */}
        <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", padding:"6px 18px 12px", gap:12 }}>
          <div style={{ flex:1, minWidth:0 }}>
            <div style={{ fontSize:11, fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", color: sheet.accent, marginBottom:4 }}>
              {sheet.sec === "earn" ? "Income" : "Expense"} · {MONTHS[mo]}
            </div>
            {sheet.isLiability ? (
              <div style={{ fontSize:18, fontWeight:800, color:"#fff" }}>{sheet.name}</div>
            ) : (
              <input
                value={name}
                onChange={e => setName(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") e.target.blur(); }}
                placeholder="Category name"
                aria-label="Category name"
                style={{
                  width:"100%", padding:"4px 0",
                  background:"transparent", border:"none",
                  borderBottom:"1px solid rgba(255,255,255,.18)",
                  color:"#fff", fontFamily:"inherit", fontSize:18, fontWeight:800,
                  outline:"none", boxSizing:"border-box",
                }}
              />
            )}
          </div>
          <button onClick={onClose} style={{
            background:"rgba(255,255,255,.08)", border:"none", borderRadius:20,
            width:34, height:34, cursor:"pointer", color:"rgba(255,255,255,.6)", fontSize:16,
            display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0,
          }}>✕</button>
        </div>

        <div style={{ padding:"0 16px" }}>

          {/* Baseline payment badge for liabilities */}
          {sheet.isLiability && baseline > 0 && (
            <div style={{ marginBottom:10, display:"flex", alignItems:"center", gap:8 }}>
              <div style={{ fontSize:10, fontWeight:700, letterSpacing:.8, textTransform:"uppercase", color:"rgba(255,255,255,.4)" }}>
                Scheduled payment
              </div>
              <div style={{
                background:"rgba(255,255,255,.06)", border:"1px solid rgba(255,255,255,.10)",
                borderRadius:8, padding:"3px 10px",
                fontSize:12, fontWeight:700, color:"rgba(255,255,255,.7)", fontFamily:"monospace",
              }}>
                {fC(baseline)}
              </div>
            </div>
          )}

          {/* Amount display */}
          <div style={{
            background:"rgba(255,255,255,.05)",
            border:`1px solid ${sheet.accent}55`,
            borderRadius:14, padding:"10px 14px",
            marginBottom:10, minHeight:52,
            display:"flex", flexDirection:"column", justifyContent:"center",
          }}>
            <div style={{ fontSize:26, fontWeight:800, color:"#fff", textAlign:"right", wordBreak:"break-all", fontFamily:"'Inter',system-ui,sans-serif" }}>
              {expr || "0"}
            </div>
            {showLive && (
              <div style={{ fontSize:12, color:"rgba(255,255,255,.5)", fontWeight:600, textAlign:"right", marginTop:2 }}>
                = {Math.round(live * 100) / 100}
              </div>
            )}
            {showInr && cadInr && fI && enteredAmt > 0 && (
              <div style={{ fontSize:11, fontFamily:"monospace", color:"rgba(255,255,255,.45)", textAlign:"right", marginTop:2 }}>
                {fI(enteredAmt, cadInr)}
              </div>
            )}
          </div>

          {/* Prepayment insight — shown when entered amount exceeds baseline EMI */}
          {prepayResult && surplus > 0.5 && (
            <div style={{
              background:"rgba(163,230,53,.08)",
              border:"1px solid rgba(163,230,53,.22)",
              borderRadius:12, padding:"10px 14px",
              marginBottom:10,
            }}>
              <div style={{ fontSize:11, fontWeight:800, color:"#a3e635", letterSpacing:.5, textTransform:"uppercase", marginBottom:5 }}>
                🚀 Prepayment detected — {fC(surplus)} extra
              </div>
              <div style={{ fontSize:12, color:"rgba(255,255,255,.75)", lineHeight:1.6 }}>
                This lump-sum saves{" "}
                <span style={{ color:"#a3e635", fontWeight:700 }}>{fC(prepayResult.interestSaved)}</span> in interest
                {prepayResult.periodsSaved > 0 && (
                  <> and cuts{" "}
                    <span style={{ color:"#a3e635", fontWeight:700 }}>
                      {prepayResult.periodsSaved} payment period{prepayResult.periodsSaved !== 1 ? "s" : ""}
                    </span> off your loan lifecycle</>
                )}.
              </div>
            </div>
          )}

          {/* Reduced-payment insight — shown when entered amount is below the scheduled EMI */}
          {sheet.isLiability && delta < -0.5 && (
            <div style={{
              background:"rgba(255,184,77,.08)",
              border:"1px solid rgba(255,184,77,.24)",
              borderRadius:12, padding:"10px 14px",
              marginBottom:10,
            }}>
              <div style={{ fontSize:11, fontWeight:800, color:"#ffb84d", letterSpacing:.5, textTransform:"uppercase", marginBottom:5 }}>
                ⚠️ Below scheduled payment — {fC(Math.abs(delta))} less
              </div>
              <div style={{ fontSize:12, color:"rgba(255,255,255,.75)", lineHeight:1.6 }}>
                You're paying <span style={{ color:"#ffb84d", fontWeight:700 }}>{fC(Math.abs(delta))}</span> below the {fC(baseline)} EMI this period. This is recorded as a balance adjustment — your outstanding principal will be slightly higher.
              </div>
            </div>
          )}

          {/* Inline numpad — high-contrast slate palette */}
          <div style={{ display:"grid", gridTemplateColumns:"repeat(4, 1fr)", gap:6, marginBottom:12 }}>
            {INLINE_KEYS.flat().map(k => (
              <button
                key={k}
                onPointerDown={() => { setActiveKey(k); tapLight(); }}
                onPointerUp={() => { setActiveKey(null); pressKey(k); }}
                onPointerLeave={() => setActiveKey(null)}
                onPointerCancel={() => setActiveKey(null)}
                style={keyStyle({ k, accent: sheet.accent, isActive: activeKey === k })}
              >
                {k}
              </button>
            ))}
          </div>

          {/* Budget target (expense-only, non-liability) */}
          {sheet.sec === "exp" && !sheet.isLiability && (
            <div
              onClick={() => setShowBudgetKeypad(true)}
              style={{
                marginBottom:12, padding:"9px 12px",
                background:"rgba(255,255,255,.04)",
                border:"1px solid rgba(255,255,255,.07)",
                borderRadius:12, cursor:"pointer",
                display:"flex", justifyContent:"space-between", alignItems:"center",
              }}
            >
              <div style={{ fontSize:11, fontWeight:700, letterSpacing:1, textTransform:"uppercase", color:"rgba(255,255,255,.4)" }}>Budget target</div>
              <div style={{ fontSize:13, fontWeight:700, color: budgetValue ? "#fff" : "rgba(255,255,255,.28)", fontFamily:"monospace" }}>
                {budgetValue ? `$${budgetValue}` : "＋ Set"}
              </div>
            </div>
          )}

          {/* Save button */}
          <button
            onClick={handleSave}
            style={{
              width:"100%", padding:"14px 0",
              borderRadius:16, border:"none",
              background:`linear-gradient(135deg, ${sheet.accent}, color-mix(in srgb, ${sheet.accent} 70%, #000))`,
              color:"#fff", fontSize:15, fontWeight:800,
              cursor:"pointer", fontFamily:"inherit",
              boxShadow:`0 6px 20px ${sheet.accent}44`,
            }}
          >
            {surplus > 0.5 ? "Save + Record Prepayment" : delta < -0.5 ? "Save Adjusted Payment" : "Save"}
          </button>
        </div>
      </div>

      {/* Budget target keypad — renders above the sheet's z-index */}
      <CalcKeypad
        open={showBudgetKeypad}
        value={budgetValue || ""}
        label={`Monthly budget — ${sheet.name}`}
        accent="rgba(255,255,255,.6)"
        onConfirm={val => { onSetBudget(sheet.k, val); setShowBudgetKeypad(false); }}
        onClose={() => setShowBudgetKeypad(false)}
      />
    </>
  );
}

const navBtn = {
  background:"none", border:"none", color:"var(--tx)", fontSize:22,
  fontWeight:700, cursor:"pointer", lineHeight:1, padding:"0 4px", fontFamily:"inherit",
};

function BreakdownRow({ color, label, value, bold, sub }) {
  return (
    <div style={{ display:"flex", alignItems:"center", gap:8 }}>
      <div style={{ width:10, height:10, borderRadius:3, background:color, flexShrink:0 }} />
      <div style={{ flex:1, fontSize:12, color:"var(--tx-mut)", fontWeight: bold ? 700 : 500, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{label}</div>
      {sub && <div style={{ fontSize:10, fontWeight:600, color:"var(--tx-mut)", opacity:.75 }}>{sub}</div>}
      <div style={{ fontSize:13, fontWeight: bold ? 800 : 700, color:"var(--tx)" }}>{value}</div>
    </div>
  );
}

// Compact Income / Spent / Left cell for the summary strip under the donut.
function SummaryCell({ color, label, value }) {
  return (
    <div style={{ flex:1, textAlign:"center" }}>
      <div style={{ fontSize:9.5, fontWeight:700, letterSpacing:.6, textTransform:"uppercase", color:"var(--tx-mut)", marginBottom:3 }}>{label}</div>
      <div style={{ fontSize:14, fontWeight:800, color }}>{value}</div>
    </div>
  );
}
