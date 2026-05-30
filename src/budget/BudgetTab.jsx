// Orchestrates the Budget tab — Plan / Remaining / Insights pill toggle.

import { useState } from "react";
import PlanView from "./PlanView.jsx";
import RemainingView from "./RemainingView.jsx";
import InsightsView from "./InsightsView.jsx";

export default function BudgetTab(props) {
  const [lens, setLens] = useState("remaining");
  const LENSES = [
    ["plan",      "Plan"],
    ["remaining", "Remaining"],
    ["insights",  "Insights"],
  ];

  return (
    <div>
      {/* Lens pill toggle */}
      <div style={{ display:"flex", justifyContent:"center", padding:"14px 16px 0" }}>
        <div style={{ display:"inline-flex", background:"var(--bg-1)", borderRadius:"var(--r-pill)", padding:4, gap:2 }}>
          {LENSES.map(([k, label]) => (
            <button key={k} onClick={() => setLens(k)}
              style={{
                padding:"7px 16px", borderRadius:"var(--r-pill)", border:"none", cursor:"pointer",
                fontSize:12, fontWeight:700, letterSpacing:.5, textTransform:"uppercase",
                background: lens === k ? "var(--acc-budget)" : "transparent",
                color: lens === k ? "#fff" : "var(--tx-mut)",
                fontFamily:"inherit",
              }}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {lens === "plan"      && <PlanView {...props} />}
      {lens === "remaining" && <RemainingView {...props} />}
      {lens === "insights"  && <InsightsView {...props} />}
    </div>
  );
}
