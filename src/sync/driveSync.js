const FILENAME = "zyncfin-snapshot.json";
const DRIVE_API = "https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";

// Retry transient failures (network errors + 5xx + 429 rate limit) with exponential backoff.
// 4xx errors other than 429 are permanent (auth/quota/bad request) — fail fast.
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
      const err = new Error(`Drive API ${res.status}: ${body.slice(0, 200)}`);
      err.status = res.status;
      const transient = res.status >= 500 || res.status === 429;
      if (!transient) throw err;
      lastErr = err;
    } catch (e) {
      lastErr = e;
      if (e?.status && e.status < 500 && e.status !== 429) throw e;
    }
    if (i < attempts - 1) await new Promise(r => setTimeout(r, 500 * Math.pow(2, i))); // 500ms, 1s, 2s
  }
  throw lastErr;
}

async function findSnapshotFileId(token) {
  const q = encodeURIComponent(`name='${FILENAME}' and trashed=false`);
  const url = `${DRIVE_API}/files?spaces=appDataFolder&q=${q}&fields=files(id,name,modifiedTime)`;
  const res = await driveFetch(url, token);
  const json = await res.json();
  return json.files?.[0]?.id || null;
}

export async function downloadSnapshot(token) {
  const id = await findSnapshotFileId(token);
  if (!id) return null;
  const res = await driveFetch(`${DRIVE_API}/files/${id}?alt=media`, token);
  try { return await res.json(); } catch { return null; }
}

export async function uploadSnapshot(token, snapshot) {
  const id = await findSnapshotFileId(token);
  const metadata = id ? {} : { name: FILENAME, parents: ["appDataFolder"] };
  const body = new Blob(
    [
      "--zfsep\r\n",
      "Content-Type: application/json; charset=UTF-8\r\n\r\n",
      JSON.stringify(metadata),
      "\r\n--zfsep\r\n",
      "Content-Type: application/json\r\n\r\n",
      JSON.stringify(snapshot),
      "\r\n--zfsep--",
    ],
    { type: "multipart/related; boundary=zfsep" }
  );
  const url = id
    ? `${DRIVE_UPLOAD}/${id}?uploadType=multipart`
    : `${DRIVE_UPLOAD}?uploadType=multipart`;
  const method = id ? "PATCH" : "POST";
  await driveFetch(url, token, {
    method,
    headers: { "Content-Type": "multipart/related; boundary=zfsep" },
    body,
  });
}
