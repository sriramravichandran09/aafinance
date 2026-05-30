// REMAINING lens — glanceable view: pendant orbs with "$ left" per category.
// Uses the gradient hero with a circular gauge showing % of expense budget consumed.

import Hero from "../components/Hero.jsx";
import { Pendant } from "../components/Pendant.jsx";

export default function RemainingView({ yr, mo, cats, data, plan, fC, MONTHS_FULL }) {
  const md = data?.[yr]?.[mo] || { earn:{}, exp:{}, inv:{} };
  const mp = plan?.[yr]?.[mo] || { earn:{}, exp:{}, inv:{} };
  const sum = (obj) => Object.values(obj || {}).reduce((s, v) => s + (parseFloat(v) || 0), 0);
  const planExp = sum(mp.exp);
  const actExp  = sum(md.exp);
  const pctSpent = planExp > 0 ? Math.min(100, (actExp / planExp) * 100) : 0;
  const leftToSpend = planExp - actExp;

  const SEC = [
    ["earn", "Income"],
    ["exp",  "Expenses"],
    ["inv",  "Investments"],
  ];

  return (
    <div style={{ paddingBottom:80 }}>
      <Hero
        accentVar="--acc-budget"
        smallTopLabel={`${MONTHS_FULL[mo]} ${yr}`}
        gaugePct={pctSpent}
        innerIcon="🏠"
        bigNumber={fC(Math.max(0, leftToSpend))}
        smallBottomLabel={leftToSpend >= 0 ? "Left to spend" : "Over budget"}
      />

      <div style={{ padding:"24px 16px 0" }}>
        {SEC.map(([sec, title]) => {
          const items = (cats[sec] || []).map(cat => {
            const actual  = parseFloat(md[sec]?.[cat.k] || 0);
            const planned = parseFloat(mp[sec]?.[cat.k] || 0);
            const left    = planned - actual;
            return { cat, actual, planned, left };
          }).filter(x => x.planned > 0 || x.actual > 0);

          if (items.length === 0) return null;
          return (
            <div key={sec} style={{ marginBottom:22 }}>
              <div style={{ fontSize:11, fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", color:"var(--tx-mut)", padding:"0 4px 12px" }}>
                {title}
              </div>
              <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(76px, 1fr))", gap:14 }}>
                {items.map(({ cat, actual, planned, left }) => {
                  const color = sec === "exp" && actual > planned
                    ? "var(--expense)"
                    : sec === "earn"
                    ? "var(--income)"
                    : sec === "inv"
                    ? "var(--invest)"
                    : undefined;
                  return (
                    <Pendant
                      key={cat.k}
                      cat={cat}
                      hue={color}
                      label={cat.n}
                      value={planned > 0 ? fC(left) : fC(actual)}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
