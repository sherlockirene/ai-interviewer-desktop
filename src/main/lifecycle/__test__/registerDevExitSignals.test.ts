// Tests signal-driven development shutdown without touching real processes.
import { afterEach, expect, it, vi } from 'vitest';
import { registerDevExitSignals } from '../registerDevExitSignals';
import { isWindowsQuitRequested, setWindowsQuitRequested } from '../windowsQuitIntent';

afterEach(() => setWindowsQuitRequested(false));
it('requests a graceful quit once for terminal and termination signals', () => {
  const callbacks = new Map<string, () => void>();
  const source = { on: (signal: 'SIGINT' | 'SIGTERM', handler: () => void) => { callbacks.set(signal, handler); } };
  const quit = vi.fn();
  registerDevExitSignals(source, quit);
  callbacks.get('SIGTERM')?.();
  callbacks.get('SIGTERM')?.();
  callbacks.get('SIGINT')?.();
  expect(isWindowsQuitRequested()).toBe(true);
  expect(quit).toHaveBeenCalledOnce();
});
