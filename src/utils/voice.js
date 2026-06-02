// voice.js — speech-to-text (mic) + text-to-speech for ZyncBot.
//
// STT: on native iOS we use @capacitor-community/speech-recognition (the Web Speech
// recognition API is NOT available inside WKWebView). On web we fall back to
// webkitSpeechRecognition where present. Both resolve a single best-match transcript.
//
// TTS: window.speechSynthesis works in iOS WKWebView and on web, so spoken replies need
// no native plugin. Everything degrades gracefully (no-ops) where unsupported.

import { Capacitor } from "@capacitor/core";

let _SR = null; // lazily-imported native plugin
async function _plugin() {
  if (_SR) return _SR;
  const mod = await import("@capacitor-community/speech-recognition");
  _SR = mod.SpeechRecognition;
  return _SR;
}

// True when some form of speech recognition is usable.
export function speechRecognitionSupported() {
  if (Capacitor.isNativePlatform()) return true; // native plugin
  return typeof window !== "undefined" &&
    (window.SpeechRecognition || window.webkitSpeechRecognition);
}

// Ask for mic + speech permission up front. Returns true if granted (or web).
// We do NOT gate on available() — on some device locales SFSpeechRecognizer() is nil for
// the default locale yet en-US recognition still works, and gating there would skip the
// permission prompt entirely (the bug where "the dialog never came").
export async function ensureSpeechPermission() {
  if (!Capacitor.isNativePlatform()) return true;
  try {
    const SR = await _plugin();
    const perm = await SR.checkPermissions().catch(() => null);
    if (perm?.speechRecognition === "granted") return true;
    const req = await SR.requestPermissions();
    return req?.speechRecognition === "granted";
  } catch {
    return false;
  }
}

// Capture one utterance and resolve the transcript string (or "" if nothing/cancelled).
// `onPartial(text)` is called with interim results where the backend supports it.
//
// Native flow is tap-to-start / tap-to-stop: with partialResults:true the plugin's start()
// resolves IMMEDIATELY (it then streams results through the "partialResults" listener), so we
// must NOT stop in a finally right after start — that was killing the mic before any speech.
// Instead we keep the latest partial and resolve when the engine reports it stopped (either the
// user tapped the mic again → stopListening(), or iOS auto-ended on silence).
export async function listenOnce({ onPartial } = {}) {
  // ── Native (iOS / Android) ──
  if (Capacitor.isNativePlatform()) {
    const SR = await _plugin();
    const ok = await ensureSpeechPermission();
    if (!ok) throw new Error("Microphone / speech permission denied");

    let latest = "";
    let partialHandle = null, stateHandle = null;
    const cleanup = async () => {
      if (partialHandle?.remove) { try { await partialHandle.remove(); } catch {} }
      if (stateHandle?.remove)   { try { await stateHandle.remove(); } catch {} }
    };

    return new Promise((resolve, reject) => {
      (async () => {
        try {
          partialHandle = await SR.addListener("partialResults", (data) => {
            const t = data?.matches?.[0];
            if (t) { latest = t; if (onPartial) onPartial(t); }
          });
          stateHandle = await SR.addListener("listeningState", async (data) => {
            if (data?.status === "stopped") {
              await cleanup();
              resolve((latest || "").trim());
            }
          });
          // popup:false → we drive our own UI; partialResults:true for live transcription.
          await SR.start({ language: "en-US", maxResults: 1, partialResults: true, popup: false });
        } catch (e) {
          await cleanup();
          reject(e instanceof Error ? e : new Error(String(e?.message || e || "speech error")));
        }
      })();
    });
  }

  // ── Web fallback (Chrome/Safari desktop) ──
  return new Promise((resolve, reject) => {
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Rec) { reject(new Error("Speech recognition not supported here")); return; }
    const rec = new Rec();
    rec.lang = "en-US";
    rec.interimResults = !!onPartial;
    rec.maxAlternatives = 1;
    let finalText = "";
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else interim += r[0].transcript;
      }
      if (interim && onPartial) onPartial(interim);
    };
    rec.onerror = (e) => reject(new Error(e.error || "speech error"));
    rec.onend = () => resolve(finalText.trim());
    try { rec.start(); } catch (e) { reject(e); }
  });
}

// Stop an in-progress native capture early (e.g. user taps the mic again).
export async function stopListening() {
  if (Capacitor.isNativePlatform()) {
    try { const SR = await _plugin(); await SR.stop(); } catch {}
  }
}

// ── Text-to-speech (spoken replies) ──────────────────────────────────────────
// Strip markdown / emoji so the spoken output reads cleanly.
function _clean(text) {
  return String(text || "")
    .replace(/[*_`#>]/g, "")
    .replace(/\[(.*?)\]\(.*?\)/g, "$1")
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function speak(text) {
  try {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    const clean = _clean(text);
    if (!clean) return;
    window.speechSynthesis.cancel(); // interrupt any prior utterance
    const u = new SpeechSynthesisUtterance(clean.slice(0, 400)); // cap very long replies
    u.lang = "en-US";
    u.rate = 1.0;
    u.pitch = 1.0;
    window.speechSynthesis.speak(u);
  } catch { /* TTS unavailable — silent */ }
}

export function stopSpeaking() {
  try { window.speechSynthesis?.cancel(); } catch {}
}
