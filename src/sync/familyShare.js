// Family sharing — built on Drive's normal file scope (drive.file).
//
// Design:
//   - Each "owner" maintains ONE shared file in their Drive named "ZyncFin-Family.json".
//   - We tag the file with appProperties.zyncfinKind = "family" so the recipient can
//     discriminate it from other shared files.
//   - Sharing is done with Drive's permissions API: role "writer" = editor, "reader" = viewer.
//   - Recipients see the file in their Drive UI under "Shared with me" and can also access
//     it programmatically via files.list with the corpora=allDrives + sharedWithMe filter.

import { encryptSnapshot, decryptSnapshot, isEncryptedWire } from "./familyCrypto";

const DRIVE_API    = "https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
const FAMILY_FILENAME = "ZyncFin-Family.json";
const ZYNCFIN_KIND_FAMILY = "family";

// Editor lock — if the editor's heartbeat is older than this, any viewer can take over.
export const LOCK_STALE_MS = 30 * 60 * 1000;

export function isLockHeldBy(snapshot, email) {
  return snapshot?.lock?.editor && snapshot.lock.editor.toLowerCase() === (email || "").toLowerCase();
}

export function isLockStale(snapshot, now = Date.now()) {
  if (!snapshot?.lock?.editor) return true;
  const hb = snapshot.lock.heartbeatAt || snapshot.lock.acquiredAt || 0;
  return (now - hb) > LOCK_STALE_MS;
}

export function withLock(snapshot, lock) {
  return { ...snapshot, lock };
}

async function driveFetch(url, token, init = {}, attempts = 3) {
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, {
        ...init,
        headers: { Authorization: `Bearer ${token}`, ...(init.headers || {}) },
      });
      if (res.ok) return res;
      const body = await res.text().catch(() => "");
      const err = new Error(`Drive API ${res.status}: ${body.slice(0, 300)}`);
      err.status = res.status;
      const transient = res.status >= 500 || res.status === 429;
      if (!transient) throw err;
      lastErr = err;
    } catch (e) {
      lastErr = e;
      if (e?.status && e.status < 500 && e.status !== 429) throw e;
    }
    if (i < attempts - 1) await new Promise(r => setTimeout(r, 500 * Math.pow(2, i)));
  }
  throw lastErr;
}

// Find the family file that the current user OWNS (created earlier by inviteFamilyMember).
async function findOwnedFamilyFileId(token) {
  const q = encodeURIComponent(
    `name='${FAMILY_FILENAME}' and 'me' in owners and trashed=false and appProperties has { key='zyncfinKind' and value='${ZYNCFIN_KIND_FAMILY}' }`
  );
  const url = `${DRIVE_API}/files?q=${q}&fields=files(id,name,owners,permissions(id,emailAddress,role),modifiedTime)`;
  const res = await driveFetch(url, token);
  const json = await res.json();
  return json.files?.[0] || null;
}

// List family files that have been SHARED WITH the current user (not owned by them).
export async function listIncomingFamilyShares(token) {
  const q = encodeURIComponent(
    `name='${FAMILY_FILENAME}' and sharedWithMe and trashed=false and appProperties has { key='zyncfinKind' and value='${ZYNCFIN_KIND_FAMILY}' }`
  );
  const url = `${DRIVE_API}/files?q=${q}&fields=files(id,name,owners(emailAddress,displayName),modifiedTime,capabilities(canEdit))`;
  const res = await driveFetch(url, token);
  const json = await res.json();
  return (json.files || []).map(f => ({
    fileId: f.id,
    ownerEmail: f.owners?.[0]?.emailAddress || null,
    ownerName:  f.owners?.[0]?.displayName  || null,
    modifiedTime: f.modifiedTime || null,
    canEdit: !!f.capabilities?.canEdit,
  }));
}

// Owner-side: upload a snapshot to the family file (creates it if not present),
// then grant access to the recipient email.
//
// role: "editor" or "viewer"  →  Drive: "writer" or "reader"
// sendNotificationEmail: true so Drive emails the recipient an invitation link.
export async function inviteFamilyMember(token, snapshot, recipientEmail, role = "editor", passphrase = null) {
  let file = await findOwnedFamilyFileId(token);
  // For first-time creation we need the fileId BEFORE encrypting (since fileId is the salt).
  // So create with a minimal placeholder, then PATCH with the real encrypted payload.
  const fileId = file?.id || await createFamilyFile(token, { schema: 1, payload: {}, lastModifiedAt: Date.now() });
  if (!file) file = { id: fileId };

  // Encrypt now that we have a stable fileId for the KDF salt
  const wire = passphrase ? await encryptSnapshot(snapshot, passphrase, fileId) : snapshot;
  await updateFamilyFile(token, fileId, wire);

  // Add the recipient as writer or reader. Use sendNotificationEmail so Drive emails them.
  const driveRole = role === "viewer" ? "reader" : "writer";
  const url = `${DRIVE_API}/files/${fileId}/permissions?sendNotificationEmail=true&fields=id,emailAddress,role`;
  const res = await driveFetch(url, token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: "user",
      role: driveRole,
      emailAddress: recipientEmail,
    }),
  });
  const perm = await res.json();
  return { fileId, permission: perm };
}

async function createFamilyFile(token, snapshot) {
  const metadata = {
    name: FAMILY_FILENAME,
    mimeType: "application/json",
    appProperties: { zyncfinKind: ZYNCFIN_KIND_FAMILY },
  };
  const body = multipartBody(metadata, snapshot);
  const url = `${DRIVE_UPLOAD}?uploadType=multipart&fields=id`;
  const res = await driveFetch(url, token, {
    method: "POST",
    headers: { "Content-Type": "multipart/related; boundary=zfsep" },
    body,
  });
  const json = await res.json();
  return json.id;
}

export async function updateFamilyFile(token, fileId, snapshot) {
  const body = multipartBody({}, snapshot);
  const url = `${DRIVE_UPLOAD}/${fileId}?uploadType=multipart`;
  await driveFetch(url, token, {
    method: "PATCH",
    headers: { "Content-Type": "multipart/related; boundary=zfsep" },
    body,
  });
}

// Download + (transparently) decrypt the family file. If the file is encrypted and no passphrase
// is given, throws an error with code "NEED_PASSPHRASE" so the UI can prompt.
export async function downloadFamilyFile(token, fileId, passphrase = null) {
  const res = await driveFetch(`${DRIVE_API}/files/${fileId}?alt=media`, token);
  let wire;
  try { wire = await res.json(); } catch { return null; }
  if (!wire) return null;
  if (isEncryptedWire(wire)) return decryptSnapshot(wire, passphrase, fileId);
  return wire;
}

// Lightweight existence/lock check without decrypting. Returns { exists, encrypted, lock, lastModifiedAt }.
export async function peekFamilyFile(token, fileId) {
  try {
    const res = await driveFetch(`${DRIVE_API}/files/${fileId}?alt=media`, token);
    const wire = await res.json();
    return {
      exists: true,
      encrypted: isEncryptedWire(wire),
      lock: wire?.lock || null,
      lastModifiedAt: wire?.lastModifiedAt || null,
    };
  } catch { return { exists: false, encrypted: false, lock: null, lastModifiedAt: null }; }
}

// Lock-aware push: only updates the file if the caller currently holds the lock
// (or if no lock exists and acquireIfFree is set). Returns the snapshot that was written
// (with the latest lock metadata) so callers can refresh their local view.
// `opts.passphrase`: if set, encrypts the payload before upload.
export async function pushFamilyFile(token, fileId, snapshot, opts = {}) {
  const { email, acquireIfFree = false, passphrase = null } = opts;
  const latest = await downloadFamilyFile(token, fileId, passphrase);
  if (latest && latest.lock?.editor && !isLockHeldBy(latest, email) && !isLockStale(latest)) {
    const err = new Error("Lock is held by another editor");
    err.code = "LOCK_HELD";
    err.heldBy = latest.lock.editor;
    throw err;
  }
  const lock = isLockHeldBy(latest, email) || (acquireIfFree && (!latest?.lock?.editor || isLockStale(latest)))
    ? { editor: email, acquiredAt: latest?.lock?.acquiredAt && isLockHeldBy(latest, email) ? latest.lock.acquiredAt : Date.now(), heartbeatAt: Date.now() }
    : (latest?.lock || null);
  const merged = withLock(snapshot, lock);
  const wire = passphrase ? await encryptSnapshot(merged, passphrase, fileId) : merged;
  await updateFamilyFile(token, fileId, wire);
  return merged;
}

export async function releaseFamilyLock(token, fileId, email, passphrase = null) {
  const latest = await downloadFamilyFile(token, fileId, passphrase);
  if (!latest || !isLockHeldBy(latest, email)) return latest;
  const cleared = { ...latest, lock: null };
  const wire = passphrase ? await encryptSnapshot(cleared, passphrase, fileId) : cleared;
  await updateFamilyFile(token, fileId, wire);
  return cleared;
}

export async function listOwnedFamilyMembers(token) {
  const file = await findOwnedFamilyFileId(token);
  if (!file) return { fileId: null, members: [] };
  const url = `${DRIVE_API}/files/${file.id}/permissions?fields=permissions(id,emailAddress,role,displayName)`;
  const res = await driveFetch(url, token);
  const json = await res.json();
  const members = (json.permissions || [])
    .filter(p => p.role !== "owner")
    .map(p => ({ id: p.id, email: p.emailAddress, role: p.role, name: p.displayName }));
  return { fileId: file.id, members };
}

export async function removeFamilyMember(token, fileId, permissionId) {
  await driveFetch(`${DRIVE_API}/files/${fileId}/permissions/${permissionId}`, token, {
    method: "DELETE",
  });
}

function multipartBody(metadata, jsonPayload) {
  return new Blob(
    [
      "--zfsep\r\n",
      "Content-Type: application/json; charset=UTF-8\r\n\r\n",
      JSON.stringify(metadata),
      "\r\n--zfsep\r\n",
      "Content-Type: application/json\r\n\r\n",
      JSON.stringify(jsonPayload),
      "\r\n--zfsep--",
    ],
    { type: "multipart/related; boundary=zfsep" }
  );
}
