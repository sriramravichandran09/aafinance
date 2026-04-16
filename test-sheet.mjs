// ─── Quick test: Service Account → JWT → access token → Sheet write ──────────
// New format: one tab per year, categories as rows, months (Jan..Dec) as columns
// Run:  node test-sheet.mjs
import { createSign } from "crypto";

const SA = {
  client_email: "sheet-267@aa-finance-493416.iam.gserviceaccount.com",
  private_key: `-----BEGIN PRIVATE KEY-----
MIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQCpAqLoACOYjhG3
7xBmXdQe476Kde/vdifPT9W4upwgDM+HjRioGZEdsGFY9NTPnwX/JweuqXa538nB
o8s/sVLEqY40jrRN9xF2b2hIdkxYk+UxJ0pJYffVE/IUOdrsQ0wCgYErCqobrlbR
j4oQKiHrxGZWB/Jrr4F0IqsS8w77+mgQ35qCHd3C/rVqsx19DP3TC64veYiaFmAE
wVKMLVRs+KAICfJV+BgJg5WUbdzB6cEBA8MeyleNeb26X3aTKyrRY+KkkjlAUMs3
Fx2Lo3AkRIiSDjTfYgpuv/vhTHscZCS0gZJr3RsK8HFTbhuqvtmdMscUjZXw8H0V
n/jgXafZAgMBAAECggEANNeMrKHifz+oHYyi4YajnDbTq8HdD08vejt5VIUP7Ftl
BXohg+lefFxZy3DdGr8bJmADIGJ+qvXjxGXcVeEwwilLO3aEvD2r2Y5SmhlWnHk9
NwWUTeZSEO5oCVffcXBHEx9/jcALWJVFMsdAwPYTXf4tiud4LaAVhwSR3V5eSHzL
dYdlTXhSwTTqhq8Jjzs1PesrhtynS1WP1siMyAvwUVO520NXM3PUrD0rCxhbigjY
sQ6eW2ewTDCM1j8EfcoRMK4LTPzJ6jTXEthJ14kMl9gGTItKeXMEojVh/Vs/neP4
0MWda0B8vwD2SIgfCdjYitbJRX4D/7Fij5ZyZmkE4wKBgQDd8990SFKyoLA0Ud8v
nd3AZonovgw9Chk6RqbUtTMsJNf8YjVxltcTbuFhz2SOm+tfbcv/IjrGC8YVnXfr
rgBXc16nnfaSU8w0EI02U+Pr/UEhzEsSyXRQgkgYz69sAvNkN+Ht+ysRqBvjhsHN
Q5tcwTm3C4uYidfF+rbeXDuYJwKBgQDC77T1bwb6kJXiLvc4diKSX1ouA5mIdNX4
uugRDPJeicF8WWxM8DDghYvg/w7OmK4YMFu/id55s52XuU6uMsB0mBGpdNAZ89YD
kVEhRX4PiEMPj2OU966FJ3gXNTRs6xTz4Exh9QwqXO5DG0vkbr+otzmiaBr9WaLa
j/G30yS//wKBgQDG14nUKkr0PuM9LC/v/9U/Xl2kxkY+lQJ+4/boTyF2JdfeArnw
dnterJJ8RwnGfUdD6iC9BJR1Au1GRhm+addigThGoEzbUPl7l2x7RHLH485rEhQb
06FB00X1/HIjKQ2WNj5RLxipq9q4XuzXEP9p/K3RICXC1ZMaif80fJrjNwKBgGmE
vax5HAr3xto3WAUNFWusB7GOq0YNEGHiMopAOtXntX9tHE2NWre+MlhpWAeG5/4Z
9x/4LiAslOqzGR78Q+cZBb53h8n0jm1B9OuQpUsdFEfQ8zOI2sQi+EN/vlAS9DWK
vW3s6lfoE+TpWqxdMovOGnmJ5sorAhdTAaHivirbAoGBALWorKeeFCcrVcYScf0M
79/N57/QX5Sek8dvmiJcq416Lnx3FdOrbjN4ZzAoDPaQIPg38pm+egvINg9Ts8t5
3cP6dXiRZ2deVnajDgPz+GD8+TNubnYmHSMhV2NClk9SQW7gyMiJtaekfc4MWRL2
tjlVwf/CSvFHHuRSUq6tvkCP
-----END PRIVATE KEY-----`,
};
const SHEET_ID = "10mJ16tVKsCQX8vJYO7UDtmsGNmAfzSmJ4M5WtuyrG00";
const YEAR = 2026;

// Category order must match App.jsx DCATS (earn → exp → inv)
const ALL_CATS = [
  { sec:"earn", k:"saru_sal" }, { sec:"earn", k:"sri_sal"  }, { sec:"earn", k:"emp_c"   },
  { sec:"earn", k:"other_i"  }, { sec:"earn", k:"cra"      },
  { sec:"exp",  k:"rent"     }, { sec:"exp",  k:"hydro"    }, { sec:"exp",  k:"daycare" },
  { sec:"exp",  k:"sri_cc"   }, { sec:"exp",  k:"saru_cc"  }, { sec:"exp",  k:"debit"   },
  { sec:"exp",  k:"car_emi"  }, { sec:"exp",  k:"car_xemi" }, { sec:"exp",  k:"car_ins" },
  { sec:"exp",  k:"misc"     }, { sec:"exp",  k:"loan"     },
  { sec:"inv",  k:"sri_tfsa" }, { sec:"inv",  k:"saru_tfsa"}, { sec:"inv",  k:"sri_fhsa"},
  { sec:"inv",  k:"saru_fhsa"}, { sec:"inv",  k:"sri_rrsp" }, { sec:"inv",  k:"saru_rrsp"},
  { sec:"inv",  k:"sri_eps"  }, { sec:"inv",  k:"saru_eps" }, { sec:"inv",  k:"sri_ind" },
  { sec:"inv",  k:"saru_ind" }, { sec:"inv",  k:"sri_sav"  }, { sec:"inv",  k:"saru_sav"},
  { sec:"inv",  k:"saru_ca"  }, { sec:"inv",  k:"captain"  }, { sec:"inv",  k:"gold"    },
  { sec:"inv",  k:"sri_pen"  }, { sec:"inv",  k:"saru_pen" }, { sec:"inv",  k:"saru_ppf"},
  { sec:"inv",  k:"sri_ppf"  }, { sec:"inv",  k:"sri_lic"  }, { sec:"inv",  k:"aarin_lic"},
  { sec:"inv",  k:"sri_ins"  }, { sec:"inv",  k:"saru_ins" }, { sec:"inv",  k:"blr_plot"},
];
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

function catRowNum(sec, k) {
  const idx = ALL_CATS.findIndex(c => c.sec === sec && c.k === k);
  return idx === -1 ? null : idx + 2;
}
function moColLetter(mo) { return String.fromCharCode(65 + mo + 2); }

// ── Step 1: build & sign the JWT ─────────────────────────────────────────────
function b64url(obj) {
  return Buffer.from(JSON.stringify(obj)).toString("base64url");
}
function makeJWT() {
  const now = Math.floor(Date.now() / 1000);
  const header  = { alg: "RS256", typ: "JWT" };
  const payload = {
    iss:   SA.client_email,
    scope: "https://www.googleapis.com/auth/spreadsheets",
    aud:   "https://oauth2.googleapis.com/token",
    iat:   now, exp: now + 3600,
  };
  const sigInput = `${b64url(header)}.${b64url(payload)}`;
  const sign = createSign("RSA-SHA256");
  sign.update(sigInput);
  const sig = sign.sign(SA.private_key, "base64url");
  return `${sigInput}.${sig}`;
}

// ── Step 2: exchange JWT for access token ─────────────────────────────────────
async function getToken() {
  const jwt = makeJWT();
  const res  = await fetch("https://oauth2.googleapis.com/token", {
    method:  "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body:    `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${jwt}`,
  });
  const data = await res.json();
  if (!data.access_token) throw new Error("Token exchange failed:\n" + JSON.stringify(data, null, 2));
  console.log("  Access token obtained ✓:", data.access_token.slice(0, 20) + "…");
  return data.access_token;
}

// ── Step 3: ensure year tab with pivoted layout ───────────────────────────────
async function ensureYearTab(token) {
  // Check if tab exists
  const meta = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}`,
    { headers: { Authorization: `Bearer ${token}` } });
  const metaJ = await meta.json();
  const exists = (metaJ.sheets || []).some(s => s.properties.title === String(YEAR));

  if (!exists) {
    console.log(`  Creating tab "${YEAR}"…`);
    await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}:batchUpdate`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ requests: [{ addSheet: { properties: { title: String(YEAR) } } }] }),
    });
  } else {
    console.log(`  Tab "${YEAR}" already exists ✓`);
  }

  // Check if layout already written
  const chk = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values/${encodeURIComponent(`${YEAR}!A1`)}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const chkJ = await chk.json();
  if (chkJ.values?.[0]?.[0] === "Section") {
    console.log("  Layout already written ✓");
    return;
  }

  // Write full skeleton
  const rows = [
    ["Section", "Category", ...MONTHS],
    ...ALL_CATS.map(c => [c.sec, c.k, ...Array(12).fill("")]),
  ];
  const range = encodeURIComponent(`${YEAR}!A1:N${rows.length}`);
  const upd = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values/${range}?valueInputOption=RAW`,
    { method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ values: rows }) }
  );
  const updJ = await upd.json();
  if (updJ.error) throw new Error("Layout write failed: " + JSON.stringify(updJ.error));
  console.log("  Layout written ✓ →", updJ.updatedRange);
}

// ── Step 4: write a test cell ─────────────────────────────────────────────────
async function writeTestCell(token) {
  const sec = "earn", k = "sri_sal", mo = 0; // Jan
  const rowNum = catRowNum(sec, k);
  const col    = moColLetter(mo);
  const cell   = `${YEAR}!${col}${rowNum}`;
  console.log(`  Writing test value 8500 to cell ${cell} (${sec}.${k} / Jan)…`);

  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values/${encodeURIComponent(cell)}?valueInputOption=RAW`,
    { method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ values: [["8500"]] }) }
  );
  const j = await res.json();
  if (j.error) throw new Error("Cell write failed:\n" + JSON.stringify(j.error, null, 2));
  console.log("  Cell written ✓ →", j.updatedRange);
}

// ── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  console.log("\n[1] Signing JWT & getting token…");
  const token = await getToken().catch(e => { console.error("✗", e.message); process.exit(1); });

  console.log(`\n[2] Ensuring ${YEAR} tab with pivoted layout…`);
  await ensureYearTab(token).catch(e => { console.error("✗", e.message); process.exit(1); });

  console.log("\n[3] Writing test cell (earn › sri_sal › Jan)…");
  await writeTestCell(token).catch(e => { console.error("✗", e.message); process.exit(1); });

  console.log(`
All steps passed. Sheet tab "${YEAR}" now has:
  Row 1  : Section | Category | Jan | Feb | ... | Dec
  Row 2  : earn    | saru_sal | ...
  Row 3  : earn    | sri_sal  | 8500 (test value) | ...
  ...
  Row 17 : exp     | loan     | ...
  Row 18+: inv     | ...      | ...

Edit any month column directly in the sheet — the app reads it back on next load.
`);
}

main();
