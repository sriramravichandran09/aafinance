// Thin wrapper around @capacitor/haptics. All calls are fire-and-forget and fail silently
// on web or where the plugin is unavailable, so callers never need to guard. Keep the
// vocabulary small and intentional so feedback stays meaningful rather than noisy.

import { Capacitor } from "@capacitor/core";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";

const ON = Capacitor.isNativePlatform();

// Light tap — buttons, keypad keys, row taps. The most common feedback.
export function tapLight() { if (ON) Haptics.impact({ style: ImpactStyle.Light }).catch(() => {}); }

// Medium tap — confirming an action button (Save, Done).
export function tapMedium() { if (ON) Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {}); }

// Selection tick — toggles, segmented controls, picker changes.
export function selection() { if (ON) Haptics.selectionStart().then(() => Haptics.selectionEnd()).catch(() => {}); }

// Success / warning / error notification buzzes — outcome of an operation.
export function success() { if (ON) Haptics.notification({ type: NotificationType.Success }).catch(() => {}); }
export function warning() { if (ON) Haptics.notification({ type: NotificationType.Warning }).catch(() => {}); }
export function error()   { if (ON) Haptics.notification({ type: NotificationType.Error }).catch(() => {}); }

export default { tapLight, tapMedium, selection, success, warning, error };
