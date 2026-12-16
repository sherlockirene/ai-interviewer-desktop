// Renderer-side debug mode utility using localStorage persistence.
//
// debugLog is opt-in and gated at runtime by isDebugEnabled(). Users enable
// diagnostic output from Settings; it stays off by default. debugWarn always
// emits (console.warn) regardless of the toggle so that actionable warnings
// are never silently dropped.
//
// Usage:
//   import { debugLog, debugWarn } from 'renderer/shared/utils/debugLog';
//   debugLog('SDK response:', response);   // only when debug is enabled
//   debugWarn('unexpected state', state);    // always works

export const DEBUG_STORAGE_KEY = '__interviewer_debug_mode__';

const DEBUG_CHANGE_EVENT = '__interviewer_debug_change__';

/**
 * Read the current debug toggle state from localStorage.
 * Defaults to false when the key is absent or the value is not 'true'.
 */
export const isDebugEnabled = (): boolean => {
  try {
    return localStorage.getItem(DEBUG_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
};

/**
 * Persist the debug toggle state to localStorage and notify listeners.
 */
export const setDebugEnabled = (enabled: boolean): void => {
  try {
    if (enabled) {
      localStorage.setItem(DEBUG_STORAGE_KEY, 'true');
    } else {
      localStorage.removeItem(DEBUG_STORAGE_KEY);
    }
  } catch {
    // localStorage may be unavailable in some contexts; swallow silently.
  }
  // Dispatch a custom event so in-app listeners can react.
  try {
    window.dispatchEvent(
      new CustomEvent(DEBUG_CHANGE_EVENT, { detail: { enabled } }),
    );
  } catch {
    // window may not be available in SSR / test contexts.
  }
};

/**
 * Conditionally log a diagnostic message.
 * Only produces output when debug mode is enabled.
 * These calls are stripped in production builds via esbuild's drop option.
 *
 * @param args  Values to log (passed directly to console.log).
 */
export const debugLog = (...args: unknown[]): void => {
  if (!isDebugEnabled()) return;
  console.log('[diagnostic]', ...args);
};

/**
 * Always emit a diagnostic warning, regardless of debug mode.
 * Uses console.warn which is preserved in production builds.
 *
 * @param args  Values to log (passed directly to console.warn).
 */
export const debugWarn = (...args: unknown[]): void => {
  console.warn('[diagnostic]', ...args);
};

/**
 * Subscribe to debug state changes.
 * Returns an unsubscribe function.
 *
 * @param callback  Fires with the new enabled state when setDebugEnabled is called.
 */
export const onDebugChange = (
  callback: (enabled: boolean) => void,
): (() => void) => {
  const handler = (event: Event): void => {
    const detail = (event as CustomEvent).detail as { enabled: boolean };
    callback(detail.enabled);
  };
  try {
    window.addEventListener(DEBUG_CHANGE_EVENT, handler);
  } catch {
    // window not available; no-op.
  }
  return () => {
    try {
      window.removeEventListener(DEBUG_CHANGE_EVENT, handler);
    } catch {
      // no-op
    }
  };
};
