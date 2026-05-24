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
  return {
    email: email.toLowerCase(),
    name: r.profile?.name || null,
    imageUrl: r.profile?.imageUrl || null,
    accessToken,
    idToken: r.idToken || null,
  };
}

export async function refreshGoogleAccessToken() {
  await ensureInit();
  try {
    const res = await SocialLogin.refresh({ provider: "google", options: { scopes: SCOPES } });
    const r = res?.result;
    if (!r) return null;
    const token = typeof r.accessToken === "string" ? r.accessToken : r.accessToken?.token;
    return token || null;
  } catch { return null; }
}

// Returns true if a Google session can be silently restored on the device.
export async function isGoogleSessionAlive() {
  await ensureInit();
  try {
    const res = await SocialLogin.isLoggedIn({ provider: "google" });
    return !!res?.isLoggedIn;
  } catch { return false; }
}

export async function signOutGoogle() {
  await ensureInit();
  try { await SocialLogin.logout({ provider: "google" }); } catch {}
}
