import { Capacitor } from "@capacitor/core";
import { SocialLogin } from "@capgo/capacitor-social-login";

const IOS_CLIENT_ID = import.meta.env.VITE_GOOGLE_IOS_CLIENT_ID;
const WEB_CLIENT_ID = import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID;

export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.appdata";
export const DRIVE_FILE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const SCOPES = ["openid", "email", "profile", DRIVE_SCOPE, DRIVE_FILE_SCOPE];

let initPromise = null;
function ensureInit() {
  if (initPromise) return initPromise;
  initPromise = SocialLogin.initialize({
    google: {
      iOSClientId: IOS_CLIENT_ID,
      iOSServerClientId: WEB_CLIENT_ID,
      webClientId: WEB_CLIENT_ID,
      mode: "online",
    },
  });
  return initPromise;
}

function decodeIdTokenEmail(idToken) {
  try {
    const payload = idToken.split(".")[1];
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    const parsed = JSON.parse(decodeURIComponent(escape(json)));
    return parsed.email || null;
  } catch { return null; }
}

export async function signInWithGoogle({ forcePrompt = true, timeoutMs = 90000 } = {}) {
  await ensureInit();
  const loginPromise = SocialLogin.login({
    provider: "google",
    options: { scopes: SCOPES, forcePrompt },
  });
  const timeoutPromise = new Promise((_, reject) =>
    setTimeout(() => reject(new Error("Sign-in timed out — please try again")), timeoutMs)
  );
  const res = await Promise.race([loginPromise, timeoutPromise]);
  const r = res.result;
  if (r.responseType !== "online") throw new Error("Unexpected Google response type");
  const email = r.profile?.email || decodeIdTokenEmail(r.idToken || "");
  if (!email) throw new Error("Google sign-in did not return an email");
  const accessToken = typeof r.accessToken === "string" ? r.accessToken : r.accessToken?.token;
  if (!accessToken) throw new Error("Google sign-in did not return an access token");
  rememberToken(accessToken);
  return {
    email: email.toLowerCase(),
    name: r.profile?.name || null,
    imageUrl: r.profile?.imageUrl || null,
    accessToken,
    idToken: r.idToken || null,
  };
}

// In-memory cache so we don't refresh the token more than once per minute.
// Google access tokens are good for ~1 hour; rapid screen refreshes don't need a new one.
let _tokenCache = { token: null, gotAt: 0 };
const REFRESH_THROTTLE_MS = 60_000;

export async function refreshGoogleAccessToken({ force = false } = {}) {
  await ensureInit();
  if (!force && _tokenCache.token && (Date.now() - _tokenCache.gotAt) < REFRESH_THROTTLE_MS) {
    return _tokenCache.token;
  }
  try {
    const res = await SocialLogin.refresh({ provider: "google", options: { scopes: SCOPES } });
    const r = res?.result;
    if (!r) return null;
    const token = typeof r.accessToken === "string" ? r.accessToken : r.accessToken?.token;
    if (token) _tokenCache = { token, gotAt: Date.now() };
    return token || null;
  } catch { return null; }
}

// Called by signInWithGoogle so the cache stays warm after a fresh login.
export function rememberToken(token) {
  if (token) _tokenCache = { token, gotAt: Date.now() };
}

// Returns true if a Google session can be silently restored on the device.
export async function isGoogleSessionAlive() {
  await ensureInit();
  try {
    const res = await SocialLogin.isLoggedIn({ provider: "google" });
    return !!res?.isLoggedIn;
  } catch { return false; }
}

// Bulletproof sign-out: wipes the in-memory token cache, calls the native SDK logout,
// then resets the init promise so a subsequent login always re-authenticates from scratch
// rather than silently restoring a cached session. This closes the bypass where tapping
// Sign Out appeared to succeed but re-launching the app immediately skipped the login screen.
export async function signOutGoogle() {
  // 1. Destroy in-memory token cache immediately — no residual token can be returned
  //    by refreshGoogleAccessToken() after this point.
  _tokenCache = { token: null, gotAt: 0 };

  // 2. Revoke the native SDK session so the device OS and Google's keychain entry
  //    are cleared. Wrapped in try/catch because the plugin may throw if there is
  //    no active session (e.g., token already expired).
  try {
    await ensureInit();
    await SocialLogin.logout({ provider: "google" });
  } catch (e) {
    // Non-fatal: the local cache is already cleared above; the SDK session may
    // already be gone (e.g., revoked remotely). Log for debugging but do not rethrow.
    console.warn("[googleAuth] SocialLogin.logout threw (non-fatal):", e?.message || e);
  }

  // 3. Reset the init promise so the next signInWithGoogle() call re-runs initialize()
  //    from scratch. This prevents the SDK from restoring a silent session via its own
  //    internal cache after a logout.
  initPromise = null;

  // 4. On native platforms, explicitly check and log-out any lingering session state
  //    detected by the SDK (defensive, covers edge-cases where logout() succeeds but
  //    isLoggedIn() still returns true due to OS keychain timing).
  if (Capacitor.isNativePlatform()) {
    try {
      await ensureInit();
      const { isLoggedIn } = await SocialLogin.isLoggedIn({ provider: "google" });
      if (isLoggedIn) {
        await SocialLogin.logout({ provider: "google" });
      }
    } catch { /* best-effort cleanup */ }
    // Reset again after the second attempt so init is clean for the next login.
    initPromise = null;
  }
}
