// Three-way merge helpers for viewer-on-top-of-editor overlay.
//
// Strategy by field:
//   - data, lims: deep nested objects with numeric leaves → per-leaf merge (viewer wins where they wrote).
//   - cfg:        flat object → per-key merge.
//   - cats:       keyed-map diff by item.k — only rows the viewer ADDED/REMOVED/RENAMED are in the diff.
//                 This prevents the "zombie row" bug where DevA deletes a cats row and DevB's amount
//                 update (cats unchanged vs base) would silently re-adopt DevA's empty array.
//   - port:       coarse array diff (order-sensitive, identity unclear without stable IDs).
//
// `pending` is the diff between viewer's current local state and the last remote they pulled.
// Applying pending on top of a fresh remote pull preserves the viewer's local edits.

export function diffPayload(current, base) {
  if (!current) return null;
  return {
    data: diffNested(current.data, base?.data),
    plan: diffNested(current.plan, base?.plan),
    lims: diffNested(current.lims, base?.lims),
    cfg:  diffShallow(current.cfg, base?.cfg),
    cats: diffCats(current.cats, base?.cats),
    port: deepEqual(current.port, base?.port) ? null : current.port,
  };
}

export function applyPending(remotePayload, pending) {
  if (!pending) return remotePayload;
  const out = {
    data: mergeNested(remotePayload?.data, pending.data),
    plan: mergeNested(remotePayload?.plan, pending.plan),
    lims: mergeNested(remotePayload?.lims, pending.lims),
    cfg:  pending.cfg ? { ...(remotePayload?.cfg || {}), ...pending.cfg } : (remotePayload?.cfg || null),
    cats: mergeCats(remotePayload?.cats, pending.cats),
    port: pending.port != null ? pending.port : (remotePayload?.port || null),
    onb:  remotePayload?.onb ?? null,
  };
  return out;
}

export function hasPending(pending) {
  if (!pending) return false;
  return [pending.data, pending.lims, pending.cfg, pending.cats, pending.port].some(v => {
    if (v == null) return false;
    if (Array.isArray(v)) return true; // array diff is coarse — presence means changed
    if (typeof v === "object") return Object.keys(v).length > 0;
    return true;
  });
}

export function countPending(pending) {
  if (!pending) return 0;
  let n = 0;
  n += countLeaves(pending.data);
  n += countLeaves(pending.lims);
  n += pending.cfg ? Object.keys(pending.cfg).length : 0;
  if (pending.cats != null) n += 1;
  if (pending.port != null) n += 1;
  return n;
}

// ── helpers ───────────────────────────────────────────────────────────────────

function diffNested(cur, base) {
  if (!cur || typeof cur !== "object") return null;
  const out = {};
  for (const k of Object.keys(cur)) {
    const cv = cur[k];
    const bv = base?.[k];
    if (cv && typeof cv === "object" && !Array.isArray(cv)) {
      const sub = diffNested(cv, bv);
      if (sub && Object.keys(sub).length) out[k] = sub;
    } else if (!leafEqual(cv, bv)) {
      out[k] = cv;
    }
  }
  return Object.keys(out).length ? out : null;
}

function mergeNested(base, patch) {
  if (!patch) return base || null;
  const out = base ? { ...base } : {};
  for (const k of Object.keys(patch)) {
    const pv = patch[k];
    if (pv && typeof pv === "object" && !Array.isArray(pv)) {
      out[k] = mergeNested(out[k], pv);
    } else {
      out[k] = pv;
    }
  }
  return out;
}

function diffShallow(cur, base) {
  if (!cur) return null;
  const out = {};
  for (const k of Object.keys(cur)) {
    if (!leafEqual(cur[k], (base || {})[k])) out[k] = cur[k];
  }
  return Object.keys(out).length ? out : null;
}

function leafEqual(a, b) {
  if (a === b) return true;
  if (a == null || b == null) return false;
  if (typeof a === "object" || typeof b === "object") return JSON.stringify(a) === JSON.stringify(b);
  return false;
}

function deepEqual(a, b) {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

function countLeaves(o) {
  if (!o || typeof o !== "object") return 0;
  let n = 0;
  for (const k of Object.keys(o)) {
    const v = o[k];
    if (v && typeof v === "object" && !Array.isArray(v)) n += countLeaves(v);
    else n += 1;
  }
  return n;
}

// ── Keyed-map diff for cats[] ─────────────────────────────────────────────────
// Instead of a coarse array replace, compute per-item additions/removals/renames
// using cat.k as the stable identity key. The diff format is:
//   { added: [{k,n,i,...}], removed: ["k1","k2"], changed: [{k,n,i,...}] }
// Returns null when no cats changed (safe to omit from pending).
function diffCats(cur, base) {
  const curArr  = Array.isArray(cur)  ? cur  : [];
  const baseArr = Array.isArray(base) ? base : [];
  const curMap  = Object.fromEntries(curArr.map(c => [c.k, c]));
  const baseMap = Object.fromEntries(baseArr.map(c => [c.k, c]));

  const added   = curArr.filter(c => !baseMap[c.k]);
  const removed = baseArr.filter(c => !curMap[c.k]).map(c => c.k);
  const changed = curArr.filter(c => baseMap[c.k] && !leafEqual(c, baseMap[c.k]));

  if (!added.length && !removed.length && !changed.length) return null;
  return { added, removed, changed };
}

// Apply a keyed cats diff (from diffCats) on top of a remote cats array.
// This correctly handles the case where the remote deleted a row but the viewer's
// pending only contains unrelated changes — the deletion is preserved.
function mergeCats(remoteArr, catsDiff) {
  const base = Array.isArray(remoteArr) ? [...remoteArr] : [];
  if (!catsDiff) return base;

  // Legacy: if the diff is a raw array (old format), fall back to coarse replace
  if (Array.isArray(catsDiff)) return catsDiff;

  const { added = [], removed = [], changed = [] } = catsDiff;

  // Apply removals
  let result = base.filter(c => !removed.includes(c.k));
  // Apply changes (updates to existing rows)
  result = result.map(c => {
    const upd = changed.find(u => u.k === c.k);
    return upd ? { ...c, ...upd } : c;
  });
  // Apply additions (skip if already present — idempotent)
  for (const a of added) {
    if (!result.find(c => c.k === a.k)) result.push(a);
  }
  return result;
}
