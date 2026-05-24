const SK   = (email) => `aaFam6_${email}`;
const CATK = (email) => `aaFamCats6_${email}`;
const PK   = (email) => `aaFamPort6_${email}`;
const LIMK = (email) => `aaFamLims6_${email}`;
const CK   = (email) => `aaFamCfg6_${email}`;
const ONBK = (email) => `aaFamOnb_${email}`;

function lsGet(k)   { try { return JSON.parse(localStorage.getItem(k)) ?? null; } catch { return null; } }
function lsSet(k,v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }

export const SNAPSHOT_VERSION = 1;

export function gatherSnapshot(email, extras = {}) {
  return {
    schema: SNAPSHOT_VERSION,
    email,
    lastModifiedAt: Date.now(),
    payload: {
      data: lsGet(SK(email)),
      cats: lsGet(CATK(email)),
      port: lsGet(PK(email)),
      lims: lsGet(LIMK(email)),
      cfg:  lsGet(CK(email)),
      onb:  lsGet(ONBK(email)),
    },
    ...extras,
  };
}

export function applySnapshot(email, snapshot) {
  if (!snapshot || !snapshot.payload) return;
  const p = snapshot.payload;
  if (p.data !== null && p.data !== undefined) lsSet(SK(email),   p.data);
  if (p.cats !== null && p.cats !== undefined) lsSet(CATK(email), p.cats);
  if (p.port !== null && p.port !== undefined) lsSet(PK(email),   p.port);
  if (p.lims !== null && p.lims !== undefined) lsSet(LIMK(email), p.lims);
  if (p.cfg  !== null && p.cfg  !== undefined) lsSet(CK(email),   p.cfg);
  if (p.onb  !== null && p.onb  !== undefined) lsSet(ONBK(email), p.onb);
}

export function hasLocalData(email) {
  return [SK, CATK, PK, LIMK, CK].some(fn => {
    const v = lsGet(fn(email));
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
