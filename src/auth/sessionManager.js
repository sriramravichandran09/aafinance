// sessionManager.js — enforces inactivity lock and foreground re-lock via Capacitor App events.
//
// Inactivity contract:
//   • Any user interaction (tap, scroll, keypress) should call recordActivity().
//   • After INACTIVITY_MS of silence, onLock("inactivity") fires.
//
// Foreground contract:
//   • When the app is backgrounded, the inactivity timer is paused and the departure time
//     is stamped.
//   • When the app returns to foreground, elapsed background time is checked.
//     If it exceeds BACKGROUND_LOCK_MS, onLock("background") fires immediately instead
//     of restarting the inactivity timer — the user must re-authenticate.
//
// Usage (from App root, called once):
//   initSessionManager({ onLock: () => setScreen("biolock") });
//   // Then on every user gesture: recordActivity();

import { Capacitor } from "@capacitor/core";

const INACTIVITY_MS    = 5 * 60 * 1000;   // 5 minutes idle → lock
const BACKGROUND_LOCK_MS = 15 * 60 * 1000; // 15 minutes backgrounded → lock on resume

let _onLock           = null;
let _inactivityTimer  = null;
let _backgroundedAt   = null;
let _initialized      = false;
let _appListener      = null;
let _active           = false;  // false until initSessionManager is called; false after destroy

function _clearTimer() {
  if (_inactivityTimer !== null) {
    clearTimeout(_inactivityTimer);
    _inactivityTimer = null;
  }
}

function _startTimer() {
  _clearTimer();
  if (!_onLock || !_active) return;
  _inactivityTimer = setTimeout(() => {
    if (_onLock && _active) _onLock("inactivity");
  }, INACTIVITY_MS);
}

// Call this whenever the user interacts (touch, key, scroll). App.jsx wires this
// to onTouchStart / onKeyDown on the root wrapper div.
export function recordActivity() {
  if (!_active) return;
  _startTimer();
}

// Call once from App root after the user has successfully authenticated.
// onLock receives "inactivity" | "background" as the reason string.
export function initSessionManager({ onLock }) {
  if (_initialized) {
    // Re-initializing (e.g., user logs in again after sign-out): update the callback.
    _onLock = onLock;
    _active = true;
    _backgroundedAt = null;
    _startTimer();
    return;
  }
  _initialized = true;
  _onLock = onLock;
  _active = true;
  _backgroundedAt = null;

  _startTimer();

  // Wire Capacitor App foreground / background events only on native.
  // In a browser dev build, skip — there is no App plugin.
  if (Capacitor.isNativePlatform()) {
    import("@capacitor/app").then(({ App: CapApp }) => {
      CapApp.addListener("appStateChange", ({ isActive }) => {
        if (!_active) return;

        if (!isActive) {
          // App moving to background: pause the inactivity timer, record time.
          _clearTimer();
          _backgroundedAt = Date.now();
        } else {
          // App returning to foreground.
          if (_backgroundedAt !== null) {
            const elapsed = Date.now() - _backgroundedAt;
            _backgroundedAt = null;

            if (elapsed >= BACKGROUND_LOCK_MS && _onLock) {
              // Exceeded the allowed background gap — lock immediately.
              _onLock("background");
              return; // do NOT restart inactivity timer until re-auth completes
            }
          }
          // Background gap was short — resume inactivity tracking.
          _startTimer();
        }
      }).then(handle => { _appListener = handle; });
    }).catch(() => { /* App plugin unavailable in web builds */ });
  }
}

// Call on sign-out so the next login starts with a clean state.
export function destroySessionManager() {
  _active      = false;
  _initialized = false;
  _onLock      = null;
  _backgroundedAt = null;
  _clearTimer();
  if (_appListener) {
    _appListener.remove();
    _appListener = null;
  }
}

// Pause locking (e.g., while the auth modal is open over the top of the app during
// a Drive reconnect flow — we do not want to lock mid-flow).
export function pauseSessionManager() {
  _clearTimer();
}

// Resume after pauseSessionManager (e.g., Drive reconnect modal closed).
export function resumeSessionManager() {
  if (_active) _startTimer();
}
