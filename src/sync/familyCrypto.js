// Client-side encryption for the family Drive file.
//
// Threat model: Google (or anyone with file-level Drive access who isn't the family) cannot read
// the financial data. Anyone holding the shared secret CAN.
//
// Key derivation: the owner picks a passphrase once when they enable sharing.
// We derive an AES-GCM 256-bit key via PBKDF2 (200k iterations, fixed salt = family file ID).
// The owner shares the passphrase with the spouse out-of-band (text/iMessage/in-person).
//
// Wire format on Drive (still JSON, so we can keep the same Drive APIs):
//   { v: 1, enc: true, iv: <b64>, ct: <b64>, lock: {...}, lastModifiedAt: <ts> }
// `lock` and `lastModifiedAt` are kept OUTSIDE the ciphertext so all family members can read the
// lock state and refresh timestamp without decrypting. Only `payload` is encrypted.

const PBKDF_ITERS = 200_000;
const PBKDF_HASH  = "SHA-256";
const KEY_NAME    = (fileId) => `aaFamFamKey_${fileId}`; // local-only, never uploaded

function b64encode(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}
function b64decode(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

async function deriveKey(passphrase, salt) {
  const baseKey = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(passphrase),
    { name: "PBKDF2" }, false, ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: new TextEncoder().encode(salt), iterations: PBKDF_ITERS, hash: PBKDF_HASH },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export function getSavedPassphrase(fileId) {
  try { return localStorage.getItem(KEY_NAME(fileId)) || null; } catch { return null; }
}
export function savePassphrase(fileId, pass) {
  try { localStorage.setItem(KEY_NAME(fileId), pass); } catch {}
}
export function clearSavedPassphrase(fileId) {
  try { localStorage.removeItem(KEY_NAME(fileId)); } catch {}
}

export async function encryptSnapshot(snapshot, passphrase, fileId) {
  if (!passphrase) return snapshot; // unencrypted fallback (shouldn't happen in practice)
  const key = await deriveKey(passphrase, fileId);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = new TextEncoder().encode(JSON.stringify(snapshot.payload || {}));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext));
  return {
    v: 1,
    enc: true,
    iv: b64encode(iv),
    ct: b64encode(ct),
    lock: snapshot.lock || null,
    lastModifiedAt: snapshot.lastModifiedAt || Date.now(),
    schema: snapshot.schema || 1,
    email: snapshot.email || null,
  };
}

export async function decryptSnapshot(wire, passphrase, fileId) {
  if (!wire) return null;
  // Backward-compat: file that predates encryption — just return as-is.
  if (!wire.enc) return wire;
  if (!passphrase) {
    const err = new Error("This family workspace is encrypted. Enter the passphrase to unlock.");
    err.code = "NEED_PASSPHRASE";
    throw err;
  }
  const key = await deriveKey(passphrase, fileId);
  const iv = b64decode(wire.iv);
  const ct = b64decode(wire.ct);
  let payload;
  try {
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ct);
    payload = JSON.parse(new TextDecoder().decode(pt));
  } catch {
    const err = new Error("Wrong passphrase — couldn't decrypt the family workspace.");
    err.code = "BAD_PASSPHRASE";
    throw err;
  }
  return {
    schema: wire.schema || 1,
    email: wire.email || null,
    lastModifiedAt: wire.lastModifiedAt || Date.now(),
    payload,
    lock: wire.lock || null,
  };
}

export function isEncryptedWire(wire) {
  return !!(wire && wire.enc);
}
