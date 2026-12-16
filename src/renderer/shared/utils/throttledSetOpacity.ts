/**
 * Module-level rAF-throttled wrapper for the Electron `setOpacity` IPC call.
 *
 * Zustand store updates remain synchronous (UI reacts instantly).
 * Only the IPC call to the main process is throttled to once per animation frame.
 *
 * Both the Quick Controls slider and the Settings Page slider share this
 * singleton so there is exactly one pending rAF at any time.
 */

let pendingValue: number | null = null;
let rafId: number | null = null;
let ipcFn: ((value: number) => void) | null = null;

const flush = () => {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  if (pendingValue !== null && ipcFn) {
    ipcFn(pendingValue);
    pendingValue = null;
  }
};

const tick = () => {
  rafId = null;
  if (pendingValue !== null && ipcFn) {
    ipcFn(pendingValue);
    pendingValue = null;
  }
};

/**
 * Schedule an IPC `setOpacity` call, throttled to once per animation frame.
 * The latest value wins — intermediate values are dropped.
 */
export const throttledSetOpacity = (value: number) => {
  pendingValue = value;
  if (rafId === null) {
    rafId = requestAnimationFrame(tick);
  }
};

/**
 * Update the underlying IPC function.
 * Call this once per render with the current `app?.window?.setOpacity` reference.
 */
export const setIpcFn = (fn: (value: number) => void) => {
  ipcFn = fn;
};

/**
 * Immediately send the last pending value (e.g. on unmount).
 */
export const flushOpacity = flush;
