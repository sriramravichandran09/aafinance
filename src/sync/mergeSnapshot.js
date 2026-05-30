// Three-way merge helpers for viewer-on-top-of-editor overlay.
//
// Strategy by field:
//   - data, lims: deep nested objects with numeric leaves → per-leaf merge (viewer wins where they wrote).
//   - cfg:        flat object → per-key merge.
//   - cats, port: arrays whose item identity is non-trivial → coarse "all-or-nothing" (viewer's array wins
//                 if they touched it, otherwise editor's). Acceptable for first pass.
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
    cats: deepEqual(current.cats, base?.cats) ? null : current.cats,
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
    cats: pending.cats != null ? pending.cats : (remotePayload?.cats || null),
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
