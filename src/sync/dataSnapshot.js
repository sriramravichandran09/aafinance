function wsSuf(ws) { return ws && ws.kind === "family" && ws.ownerEmail ? `_fam_${ws.ownerEmail}` : ""; }
const SK    = (email, ws) => `aaFam6_${email}${wsSuf(ws)}`;
const CATK  = (email, ws) => `aaFamCats6_${email}${wsSuf(ws)}`;
const PK    = (email, ws) => `aaFamPort6_${email}${wsSuf(ws)}`;
const LIMK  = (email, ws) => `aaFamLims6_${email}${wsSuf(ws)}`;
const CK    = (email, ws) => `aaFamCfg6_${email}${wsSuf(ws)}`;
const PLANK = (email, ws) => `aaFamPlan6_${email}${wsSuf(ws)}`;
const ONBK  = (email) => `aaFamOnb_${email}`; // onboarding flag is per-user, not per-workspace

function lsGet(k)   { try { return JSON.parse(localStorage.getItem(k)) ?? null; } catch { return null; } }
function lsSet(k,v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }

export const SNAPSHOT_VERSION = 1;

export function gatherSnapshot(email, ws = null, extras = {}) {
  return {
    schema: SNAPSHOT_VERSION,
    email,
    lastModifiedAt: Date.now(),
    payload: {
      data: lsGet(SK(email, ws)),
      cats: lsGet(CATK(email, ws)),
      port: lsGet(PK(email, ws)),
      lims: lsGet(LIMK(email, ws)),
      cfg:  lsGet(CK(email, ws)),
      plan: lsGet(PLANK(email, ws)),
      onb:  lsGet(ONBK(email)),
    },
    ...extras,
  };
}

export function applySnapshot(email, snapshot, ws = null) {
  if (!snapshot || !snapshot.payload) return;
  const p = snapshot.payload;
  if (p.data !== null && p.data !== undefined) lsSet(SK(email, ws),    p.data);
  if (p.cats !== null && p.cats !== undefined) lsSet(CATK(email, ws),  p.cats);
  if (p.port !== null && p.port !== undefined) lsSet(PK(email, ws),    p.port);
  if (p.lims !== null && p.lims !== undefined) lsSet(LIMK(email, ws),  p.lims);
  if (p.cfg  !== null && p.cfg  !== undefined) lsSet(CK(email, ws),    p.cfg);
  if (p.plan !== null && p.plan !== undefined) lsSet(PLANK(email, ws), p.plan);
  if (p.onb  !== null && p.onb  !== undefined) lsSet(ONBK(email),      p.onb);
}

export function hasLocalData(email, ws = null) {
  return [SK, CATK, PK, LIMK, CK].some(fn => {
    const v = lsGet(fn(email, ws));
    if (v === null || v === undefined) return false;
    if (Array.isArray(v)) return v.length > 0;
    if (typeof v === "object") return Object.keys(v).length > 0;
    return true;
  });
}

export function snapshotFingerprint(snapshot) {
  if (!snapshot?.payload) return "";
  try { return JSON.stringify(snapshot.payload); } catch { return ""; }
}
