import { Capacitor, registerPlugin } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import { SocialLogin } from "@capgo/capacitor-social-login";

const IOS_CLIENT_ID = import.meta.env.VITE_GOOGLE_IOS_CLIENT_ID;
const WEB_CLIENT_ID = import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID;

export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.appdata";
export const DRIVE_FILE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const SCOPES = ["openid", "email", "profile", DRIVE_SCOPE, DRIVE_FILE_SCOPE];

// Deep-link listener for the OAuth redirect callback.
// On iPad the WKWebView window hierarchy can cause ASWebAuthenticationSession to lose
// its presentation context, resulting in a black screen. Registering an appUrlOpen
// listener gives the app a second path to receive the OAuth callback URL if the
// SDK's internal handler stalls.
let _urlOpenHandler = null;
if (Capacitor.isNativePlatform()) {
  CapApp.addListener("appUrlOpen", ({ url }) => {
    // Forward any OAuth-scheme URLs into the SocialLogin plugin so it can
    // complete the pending login promise. The plugin internally calls its
    // handleOpenURL method when this is invoked.
    try {
      if (url && (url.includes("oauth") || url.includes("google") || url.includes("callback"))) {
        // @capgo/capacitor-social-login v6+ exposes handleOpenUrl:
        if (typeof SocialLogin.handleOpenUrl === "function") {
          SocialLogin.handleOpenUrl({ url });
        }
      }
    } catch { /* non-fatal — plugin may handle it on its own side */ }
  });
}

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

function _extractResult(res) {
  const r = res?.result ?? res;
  if (!r) throw new Error("Google sign-in returned empty result");
  // Some plugin versions wrap in `result`, others return flat — normalise.
  if (r.responseType && r.responseType !== "online") throw new Error("Unexpected Google response type: " + r.responseType);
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

// True when running on an iPad (user-agent check — works inside WKWebView).
function _isIPad() {
  try {
    const ua = navigator.userAgent || "";
    // iOS 13+ iPads report as "Macintosh" with a touch event, older ones say "iPad".
    return /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  } catch { return false; }
}

export async function signInWithGoogle({ forcePrompt = true, timeoutMs = 60000 } = {}) {
  await ensureInit();

  // Silent restore path — skips the interactive sheet entirely when a session is alive.
  // Prioritised on iPad where the interactive sheet presentation is most fragile.
  if (Capacitor.isNativePlatform() && !forcePrompt) {
    try {
      const isAlive = await isGoogleSessionAlive();
      if (isAlive) {
        const refreshed = await refreshGoogleAccessToken({ force: true });
        if (refreshed) {
          const res = await SocialLogin.getAuthorizationCode({
            provider: "google",
            options: { scopes: SCOPES },
          }).catch(() => null);
          if (res) return _extractResult(res);
        }
      }
    } catch { /* fall through to interactive flow */ }
  }

  // On iPad, yield to the main run-loop before launching the auth sheet so that
  // WKWebView's window hierarchy is fully committed and GIDSignIn can find a valid
  // key window to present from. Without this yield the window may still be in a
  // transitional state, causing the black-screen hang.
  if (Capacitor.isNativePlatform() && _isIPad()) {
    await new Promise(r => setTimeout(r, 120));
  }

  // Interactive flow. On iPad use a shorter timeout so the user sees a retry prompt
  // quickly instead of staring at a black screen for 60 seconds.
  const effectiveTimeout = Capacitor.isNativePlatform()
    ? (_isIPad() ? 25000 : 60000)
    : timeoutMs;
  const loginPromise = SocialLogin.login({
    provider: "google",
    options: { scopes: SCOPES, forcePrompt },
  });
  const timeoutPromise = new Promise((_, reject) =>
    setTimeout(() => reject(new Error("Sign-in timed out — please try again.")), effectiveTimeout)
  );
  const res = await Promise.race([loginPromise, timeoutPromise]);
  return _extractResult(res);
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
