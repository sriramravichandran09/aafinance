import { useState, useEffect, useRef } from "react";
import { MONTHS, MONTHS_FULL, NOW, ls, fC, fS, getMD, secSum, rrspYearRange, rrspContributed, getEffectiveLim, _getSmartReminders, ZyncBotIcon } from "../App.jsx";
import { scheduleLoanReminder, scheduleReminderAt } from "../utils/notifications.js";
import { createBot } from "./botEngine.js";
import { listenOnce, stopListening, speak, stopSpeaking, speechRecognitionSupported } from "../utils/voice.js";

// Seeded Fisher–Yates shuffle for the suggestion-chip pool (stable per session).
function _shuffleSeeded(arr, seed) {
  const a = [...arr]; let s = seed;
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    const j = Math.abs(s) % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Predictive headroom glass card — rendered inline in the chat when the bot runs a
// next-month forecast. Dark translucent panel, no outer white border, rounded 16px.
function HeadroomCard({ card, fC }) {
  const { monthLabel, projIncome, fixedDebt, discretionary, hypothetical, projExpense, headroom, perDay } = card;
  const pos = headroom >= 0;
  const accent = pos ? "#a3e635" : "#ff5f72";
  const spentPct = projIncome > 0 ? Math.min(100, (projExpense / projIncome) * 100) : 100;
  const Row = ({ label, value, dim, sign }) => (
    <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"5px 0" }}>
      <span style={{ fontSize:12, color:"rgba(255,255,255,.6)" }}>{label}</span>
      <span style={{ fontSize:13, fontWeight:700, fontFamily:"monospace", color: dim ? "rgba(255,255,255,.55)" : "#fff" }}>{sign}{fC(value)}</span>
    </div>
  );
  return (
    <div style={{
      width:"100%", maxWidth:300,
      background:"rgba(255,255,255,.04)",
      backdropFilter:"blur(24px)", WebkitBackdropFilter:"blur(24px)",
      border:`1px solid ${accent}33`, borderRadius:16, padding:"14px 16px",
      boxShadow:"0 8px 28px rgba(0,0,0,.4)",
    }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", marginBottom:10 }}>
        <div style={{ fontSize:10, fontWeight:800, letterSpacing:.8, textTransform:"uppercase", color:"rgba(255,255,255,.5)" }}>Projected headroom</div>
        <div style={{ fontSize:11, fontWeight:700, color:"rgba(255,255,255,.65)" }}>{monthLabel}</div>
      </div>
      <div style={{ fontSize:26, fontWeight:900, color: accent, letterSpacing:"-.5px" }}>{pos ? "" : "−"}{fC(Math.abs(headroom))}</div>
      <div style={{ fontSize:11, color:"rgba(255,255,255,.55)", marginBottom:12 }}>{pos ? `~${fC(perDay)} / day to spend` : "projected shortfall"}</div>

      {/* income-vs-outlay bar */}
      <div style={{ height:7, borderRadius:4, background:"rgba(255,255,255,.10)", overflow:"hidden", marginBottom:12 }}>
        <div style={{ width:`${spentPct}%`, height:"100%", background: spentPct >= 100 ? "#ff5f72" : "linear-gradient(90deg, #4d9fff, #a3e635)" }} />
      </div>

      <div style={{ borderTop:"1px solid rgba(255,255,255,.08)", paddingTop:6 }}>
        <Row label="Projected income" value={projIncome} sign="+" />
        <Row label="Fixed loan outflows" value={fixedDebt} dim sign="−" />
        <Row label="Typical spending" value={discretionary} dim sign="−" />
        {hypothetical > 0 && <Row label="Your added cost" value={hypothetical} dim sign="−" />}
      </div>
      <div style={{ fontSize:9, color:"rgba(255,255,255,.4)", marginTop:8, lineHeight:1.4 }}>
        From projected salary, auto-streamed loan EMIs, and your rolling 3-month spend velocity.
      </div>
    </div>
  );
}

// ─── CHATTAB COMPONENT ──────────────────────────────────────────────────────
export default function ChatTab({ data, cats, yr, mo, onSetData, onSetDataFor, cfg, user, lims, onSetLim, onSetYr, onSetMo, messages, onSetMessages, onClose, port, onSetPort, cadInr, onAddCat, onDeleteCat, onSetTheme, liabilities, onSetLiabilities, bioEnabled, onEnableBio, onDisableBio, triggerSync, isGuest }) {
  const displayName  = cfg?.displayName  || (user || "").split("@")[0] || "friend";
  const spouseName   = cfg?.spouseName   || "";
  const [input, setInput] = useState("");
  const [pendingSlot, setPendingSlot] = useState(null);
  const [chipPage, setChipPage] = useState(0);
  const bottomRef = useRef(null);
  const inputRef  = useRef(null);

  // Voice: listening = mic capture in progress; voiceOn = read bot replies aloud (persisted).
  const [listening, setListening] = useState(false);
  const [voiceOn, setVoiceOn] = useState(() => { try { return localStorage.getItem("aaFamVoiceReplies") === "1"; } catch { return false; } });
  const voiceSupported = speechRecognitionSupported();
  // Stop any speech when the chat unmounts/closes.
  useEffect(() => () => { stopSpeaking(); stopListening(); }, []);

  async function handleMic() {
    if (listening) { stopListening(); setListening(false); return; }
    stopSpeaking();
    setListening(true);
    try {
      const text = await listenOnce({ onPartial: (t) => setInput(t) });
      setListening(false);
      if (text && text.trim()) handleSendText(text.trim());
    } catch (e) {
      setListening(false);
      onSetMessages(prev => [...(prev || []), { role: "ai", text: `🎤 ${e?.message || "Couldn't hear that"}. You can also type it.`, ts: Date.now() }]);
    }
  }

  function toggleVoiceReplies() {
    setVoiceOn(v => {
      const next = !v;
      try { localStorage.setItem("aaFamVoiceReplies", next ? "1" : "0"); } catch {}
      if (!next) stopSpeaking();
      return next;
    });
  }

  // Build personalized examples from actual categories
  const myEx     = displayName.toLowerCase().split(" ")[0];
  const spouseEx = spouseName ? spouseName.toLowerCase().split(" ")[0] : null;

  // Ownership helpers — prefer the explicit `o` field on each category;
  // fall back to legacy name-prefix matching for users who saved data before
  // the `o` field existed.
  const _isSpouseCat = (c) => c?.o === "spouse"
    || (c && c.o === undefined && spouseEx && c.k.toLowerCase().startsWith(spouseEx));
  const _isSelfCat   = (c) => c?.o === "self"
    || (c && c.o === undefined && myEx && c.k.toLowerCase().startsWith(myEx));

  // Resolve whose account a query refers to: "spouse"/"self"/null (unspecified).
  // Maps BOTH the literal first name AND generic relation words to an owner, so
  // "spouse tfsa", "wife rrsp", "my tfsa" each isolate one person. Used by the
  // account-balance, limit/room, and set-limit handlers.
  const _ownerIntent = (lower) => {
    const namedSpouse = !!(spouseEx && new RegExp(`\\b${spouseEx}\\b`).test(lower));
    const namedSelf   = !!(myEx && new RegExp(`\\b${myEx}\\b`).test(lower));
    if (namedSpouse) return "spouse";
    if (namedSelf)   return "self";
    if (/\b(spouse|wife|husband|partner|hers|her|his)\b/.test(lower)) return "spouse";
    if (/\b(my|mine|myself|my own)\b/.test(lower)) return "self";
    return null;
  };
  // Filter a list of account categories to the intended owner (no-op when null).
  const _filterByOwner = (list, owner) =>
    owner === "spouse" ? list.filter(_isSpouseCat)
    : owner === "self" ? list.filter(c => _isSelfCat(c) || !_isSpouseCat(c))
    : list;
  const _ownerLabel = (owner) => owner === "spouse" ? (spouseName || "Spouse") : owner === "self" ? displayName : null;

  const _eName = (c) => c ? c.n.toLowerCase().split(/\s+/).filter(w => w.length > 1).slice(-1)[0] || c.k.split("_")[0] : null;
  const earnCats = cats.earn || [], expCats = cats.exp || [], invCats = cats.inv || [];
  const salCat  = earnCats.find(c => /salary|income|pay|wage/i.test(c.n)) || earnCats[0];
  const expCat  = expCats.find(c => /rent|mortgage|grocery|food|utilit/i.test(c.n)) || expCats[0];
  const expCat2 = expCats.find(c => c !== expCat) || expCat;
  const invCat  = invCats[0];
  const salName = _eName(salCat) || "salary";
  const expName = _eName(expCat) || "rent";
  const invName = _eName(invCat) || "invest";
  const salEx = `${salName} 4500`;
  const invEx = `${invName} 1000`;
  // Dynamic account chips from actual investment categories (TFSA, PPF, RRSP, etc.)
  const acctChips = invCats
    .filter(c => /tfsa|rrsp|fhsa|ppf|lic|401k|isa|pension|nps|epf|ulip/i.test(c.n))
    .slice(0, 3)
    .map(c => `${c.n} balance`);

  // Shuffle chip pool once per session using login timestamp as seed
  const shuffledChips = useRef(null);
  if (!shuffledChips.current) {
    const seed = Date.now() & 0xffffff;
    const chipPool = [
      "How am I doing?", "Show expenses", "Income summary", "Spending trend",
      "Add portfolio", "Add category", "Delete category", "What does this app do?",
      "Show investments", "6 month overview", "Yearly summary",
      ...acctChips,
      "Tell me a joke", "Motivate me", "Net worth", "Show savings",
      "How to use this app?", "What can you do?",
      "Quarterly breakdown", "Q1 summary", "Budget health",
      "Who earns more?", "Compare our income", "Daily spending",
      "Investment allocation", "Where is my money invested?",
      "Tax estimate", "How much money do I have?",
      "Can I afford 500?", "Savings goal progress",
      "Rolling 3-month average", "Total debt", "Debt to income ratio",
      "Compare last 2 months", "Monthly average expenses",
      "What should I log?", "Reminders", "Compare March vs April",
      "Show my loans", "Mortgage payoff date", "How much do I owe?",
      "Prepayment savings", "How do I change currency?", "Export to CSV",
      "Change accent color", "How to enable Face ID?",
      "Sync my data now", "Switch to dark mode", "Enable Face ID",
      "Next month's projections", "Room next month if I add $400",
      "Change mortgage rate to 5.5%", "Set car loan to biweekly",
    ];
    shuffledChips.current = _shuffleSeeded(chipPool, seed);
  }
  const CHIPS_PER_PAGE = 3;

  // Tracks the user's most recent data write so "undo" can revert it.
  const lastWriteRef = useRef(null);

  // Wraps a data write so we capture the previous value first — used by every
  // bot action that mutates entries.
  function _commitWrite(yr2, mo2, sec, k, newVal, label) {
    const prev = String(getMD(data, yr2, mo2)?.[sec]?.[k] ?? "");
    lastWriteRef.current = { yr: yr2, mo: mo2, sec, k, prev, label };
    onSetDataFor(yr2, mo2, sec, k, newVal);
  }

  useEffect(() => {
    const greetedKey = `aaFamGreeted_${user}`;
    const alreadyGreeted = ls.get(greetedKey);
    const longText = `Hey ${displayName}! 👋 I'm **ZyncBot**, your ZyncFin assistant.\n\nI can:\n• **Add entries** — "${salEx}" or "${expName} 2300"\n• **Change values** — "change ${expName} to 2360" or "set ${invEx}"\n• **Query** — "how much is ${_eName(expCat2) || expName}?" or "${invName} balance"\n• **Analyze** — "how am I doing?" or "show expenses"\n• **Trends** — "spending trend" or "6 month overview"\n• **Delete** — "clear ${expName}" or "undo ${invName}"\n• **Limits** — ${invCat ? `"${invName} room"` : `"show investments"`}\n• **Undo** — say "undo" to revert your last entry\n• **Just chat** — say hi or ask for a joke 😄`;
    const shortText = `Hey ${displayName} 👋 — what can I help with? Try "${expName} 2300", "how am I doing?", or "undo".`;
    const greeting = { role:"ai", isGreeting:true, text: alreadyGreeted ? shortText : longText, ts: Date.now() };
    onSetMessages(prev => {
      const existing = prev || [];
      if (existing.some(m => m.isGreeting)) return existing; // already greeted in this session
      return [greeting, ...existing];
    });
    if (!alreadyGreeted) ls.set(greetedKey, true);
  }, []);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  // Focus the composer as soon as the chat mounts so the keyboard comes up promptly
  // instead of after the open animation. iOS needs focus on the next frame after layout.
  useEffect(() => {
    const t = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(t);
  }, []);

  function processAndSend(text) {
    const bot = createBot({
      MONTHS, MONTHS_FULL, NOW, ls, fC, fS, getMD, secSum, rrspYearRange, rrspContributed, getEffectiveLim, _getSmartReminders,
      scheduleLoanReminder, scheduleReminderAt,
      data, cats, yr, mo, cfg, user, lims, port, cadInr, liabilities, plan: undefined,
      onSetData, onSetDataFor, onSetLim, onAddCat, onDeleteCat, onSetTheme, onSetLiabilities, onSetPort,
      triggerSync, onEnableBio, onDisableBio, isGuest, bioEnabled,
      pendingSlot, setPendingSlot, lastWriteRef,
    });
    return bot(text);
  }

  function handleSendText(text) {
    if (!text.trim()) return;
    setInput("");
    if (/^(clear|clear chat|clear messages|clear history)$/i.test(text.trim())) {
      onSetMessages([]);
      return;
    }
    const result = processAndSend(text.trim());
    const baseTs = Date.now();
    // The AI message carries an optional `card` payload (predictive headroom, etc.) which the
    // renderer turns into a rich glass bubble; `text` is the spoken summary fallback.
    onSetMessages(prev => [
      ...(prev || []),
      { role: "user", text: text.trim(), ts: baseTs },
      { role: "ai",   text: result.text, card: result.card, ts: baseTs + 1 },
    ]);
    if (voiceOn && result.text) speak(result.text); // read the reply aloud
    if (result.action) result.action();

    // Agentic async commands (sync / Face ID) resolve after a round-trip; append the outcome
    // as a follow-up bot message once the promise settles.
    if (result.async) {
      const pendingTs = baseTs + 2;
      onSetMessages(prev => [...(prev || []), { role: "ai", text: "⏳ Working on it…", ts: pendingTs, transient: true }]);
      Promise.resolve()
        .then(() => result.async())
        .then((followText) => {
          onSetMessages(prev => (prev || []).map(m => m.ts === pendingTs ? { ...m, text: followText || "Done ✓", transient: false } : m));
          if (voiceOn && followText) speak(followText);
        })
        .catch(() => {
          onSetMessages(prev => (prev || []).map(m => m.ts === pendingTs ? { ...m, text: "Hmm, that didn't go through. Please try again.", transient: false } : m));
        });
    }
  }

  const contextChips =
    pendingSlot?.type === "port_ticker"       ? ["AAPL", "RELIANCE", "Exit"] :
    pendingSlot?.type === "port_shares"       ? ["10 shares at 50", "25 shares at 200", "Exit"] :
    pendingSlot?.type === "port_market"       ? (() => {
      const uc = (cfg?.baseCur || "CAD").toUpperCase();
      const all = [["CAD","Canada"],["INR","India"],["USD","US"],["GBP","UK"]];
      const others = all.filter(([c]) => c !== uc).slice(0, 2).map(([,name]) => name);
      return ["Yes", ...others];
    })() :
    pendingSlot?.type === "cat_name"          ? ["Side Hustle", "Gym", "Exit"] :
    pendingSlot?.type === "cat_sec"           ? ["Earn", "Spend", "Invest"] :
    pendingSlot?.type === "disambig"          ? ["Mine", "Spouse", "Cancel"] :
    pendingSlot?.type === "cat_delete_confirm"? ["Yes, delete", "No, keep it"] :
    pendingSlot                               ? ["Replace it", "Add to it", "Cancel"] :
    null;
  const defaultStart = chipPage * CHIPS_PER_PAGE;
  const defaultChips = shuffledChips.current.slice(defaultStart, defaultStart + CHIPS_PER_PAGE);
  const hasMoreChips = !pendingSlot && (defaultStart + CHIPS_PER_PAGE) < shuffledChips.current.length;
  const CHIPS = contextChips || defaultChips;

  function renderText(text) {
    return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
      /^\*\*[^*]+\*\*$/.test(part) ? <strong key={i}>{part.slice(2, -2)}</strong> : part
    );
  }

  const msgs = messages || [];

  return (
    <div style={{ display:"flex", flexDirection:"column", height:"100%" }}>
      {/* Header */}
      <div style={{ padding:"12px 16px 10px", borderBottom:"1px solid var(--aa-border)", flexShrink:0, display:"flex", alignItems:"center", gap:10 }}>
        <div style={{ width:36, height:36, borderRadius:"50%", background:"linear-gradient(135deg, var(--acc-overview), var(--acc-budget))", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
          <ZyncBotIcon size={22} />
        </div>
        <div>
          <div style={{ fontSize:13, fontWeight:700, color:"var(--aa-text)" }}>ZyncBot</div>
          <div style={{ fontSize:10, color:"var(--aa-text3)" }}>Finance assistant</div>
        </div>
        <div style={{ marginLeft:"auto", fontSize:10, color:"var(--aa-text3)" }}>{MONTHS_FULL[mo]} {yr}</div>
        {onClose && (
          <button onClick={onClose} style={{ marginLeft:8, background:"none", border:"none", fontSize:20, color:"var(--aa-text3)", cursor:"pointer", padding:"0 4px", lineHeight:1, fontFamily:"inherit" }}>✕</button>
        )}
      </div>

      {/* Messages */}
      <div style={{ flex:1, overflowY:"auto", padding:"12px 14px 8px", display:"flex", flexDirection:"column", gap:8 }}>
        {msgs.map((m, i) => (
          <div key={i} style={{ display:"flex", justifyContent: m.role==="user" ? "flex-end" : "flex-start", alignItems:"flex-end", gap:7 }}>
            {m.role === "ai" && (
              <div style={{ width:26, height:26, borderRadius:"50%", background:"linear-gradient(135deg, var(--acc-overview), var(--acc-budget))", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0, marginBottom:2 }}>
                <ZyncBotIcon size={16} />
              </div>
            )}
            <div style={{ maxWidth:"82%", display:"flex", flexDirection:"column", gap:8, alignItems: m.role==="user" ? "flex-end" : "flex-start" }}>
              <div style={{
                padding:"9px 13px",
                borderRadius: m.role==="user" ? "16px 16px 3px 16px" : "3px 16px 16px 16px",
                background:   m.role==="user" ? "var(--aa-bubble)" : "var(--aa-card)",
                color:        m.role==="user" ? "var(--aa-bubble-tx)" : "var(--aa-text)",
                fontSize:13, lineHeight:1.65, whiteSpace:"pre-wrap",
                border: m.role==="ai" ? "1px solid var(--aa-border)" : "none",
                wordBreak:"break-word", opacity: m.transient ? .7 : 1,
              }}>
                {renderText(m.text)}
              </div>
              {m.card && m.card.kind === "headroom" && <HeadroomCard card={m.card} fC={fC} />}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Quick chips */}
      <div style={{ display:"flex", gap:6, padding:"6px 14px", overflowX:"auto", scrollbarWidth:"none", flexShrink:0 }}>
        {CHIPS.map(chip => (
          <button key={chip} onClick={() => handleSendText(chip)} style={{ whiteSpace:"nowrap", padding:"5px 11px", borderRadius:20, border:"1px solid var(--aa-border)", background:"var(--aa-card)", color:"var(--aa-text2)", fontSize:11, cursor:"pointer", fontFamily:"inherit", flexShrink:0 }}>
            {chip}
          </button>
        ))}
        {hasMoreChips && (
          <button onClick={() => setChipPage(p => p + 1)} style={{ whiteSpace:"nowrap", padding:"5px 11px", borderRadius:20, border:"1px solid var(--aa-border2)", background:"none", color:"var(--aa-text4)", fontSize:11, cursor:"pointer", fontFamily:"inherit", flexShrink:0 }}>
            More ›
          </button>
        )}
        {!contextChips && chipPage > 0 && (
          <button onClick={() => setChipPage(0)} style={{ whiteSpace:"nowrap", padding:"5px 11px", borderRadius:20, border:"1px solid var(--aa-border2)", background:"none", color:"var(--aa-text4)", fontSize:11, cursor:"pointer", fontFamily:"inherit", flexShrink:0 }}>
            ‹
          </button>
        )}
      </div>

      {/* Input row */}
      <div style={{ display:"flex", gap:8, padding:"8px 14px", paddingBottom:"calc(12px + env(safe-area-inset-bottom, 0px))", borderTop:"1px solid var(--aa-border)", flexShrink:0, alignItems:"center" }}>
        {/* Voice-replies toggle — read bot answers aloud */}
        <button
          onClick={toggleVoiceReplies}
          title={voiceOn ? "Voice replies on" : "Voice replies off"}
          style={{ width:34, height:34, borderRadius:"50%", border:"none", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", fontSize:15, flexShrink:0,
            background: voiceOn ? "color-mix(in srgb, var(--aa-acc-earn) 22%, transparent)" : "transparent",
            color: voiceOn ? "var(--aa-acc-earn)" : "var(--aa-text3)" }}>
          {voiceOn ? "🔊" : "🔇"}
        </button>
        <input
          ref={inputRef}
          type="text"
          placeholder={listening ? "Listening…" : "Ask anything or add an entry…"}
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter" && input.trim()) handleSendText(input); }}
          autoComplete="off" autoCapitalize="none" autoCorrect="off"
          style={{ flex:1, padding:"10px 14px", borderRadius:22, border:`1px solid ${listening ? "var(--aa-acc-earn)" : "var(--aa-border2)"}`, background:"var(--aa-input)", color:"var(--aa-text)", fontSize:13, fontFamily:"inherit", outline:"none" }}
        />
        {/* Mic button — tap to speak; only shown where speech recognition is available.
            When there's typed text, this slot becomes the send arrow instead. */}
        {input.trim() ? (
          <button
            onClick={() => handleSendText(input)}
            style={{ width:38, height:38, borderRadius:"50%", border:"none", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", fontSize:16, flexShrink:0, background:"var(--aa-acc-earn)", color:"#000" }}>
            ↑
          </button>
        ) : voiceSupported ? (
          <button
            onClick={handleMic}
            title={listening ? "Stop" : "Speak to ZyncBot"}
            style={{ width:38, height:38, borderRadius:"50%", border:"none", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", fontSize:16, flexShrink:0, transition:"background .15s, transform .15s",
              background: listening ? "var(--aa-acc-exp)" : "var(--aa-acc-earn)", color:"#000",
              transform: listening ? "scale(1.08)" : "none",
              boxShadow: listening ? "0 0 0 6px color-mix(in srgb, var(--aa-acc-exp) 25%, transparent)" : "none" }}>
            {listening ? "■" : "🎤"}
          </button>
        ) : (
          <button
            onClick={() => { if (input.trim()) handleSendText(input); }}
            style={{ width:38, height:38, borderRadius:"50%", border:"none", cursor:"default", display:"flex", alignItems:"center", justifyContent:"center", fontSize:16, flexShrink:0, background:"var(--aa-border)" }}>
            ↑
          </button>
        )}
      </div>
    </div>
  );
}

// ─── FACE ID UNLOCK SCREEN ────────────────────────────────────────────────────
