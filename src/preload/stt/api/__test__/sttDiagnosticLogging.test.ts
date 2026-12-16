// Regression tests for STT diagnostic logging hygiene.
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({
  ipcRenderer: {
    on: vi.fn(),
    removeListener: vi.fn(),
  },
}));

import { createSttEventHandlers } from '../sttEventHandlers';
import { createSttStateSync } from '../sttStateSync';

describe('STT diagnostic logging', () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: originalWindow,
    });
  });

  it('does not write diagnostic errors through console.log', () => {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { __STT_DIAGNOSTIC__: true },
    });
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const handlers = createSttEventHandlers();

    handlers.emitError({
      code: 'provider_not_configured',
      reason: 'openai_stt_byok_key_required',
    });

    expect(logSpy).not.toHaveBeenCalled();
  });

  it('does not write state-sync diagnostic errors through console.log', () => {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { __STT_DIAGNOSTIC__: true },
    });
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    type ProviderErrorListener = (error: {
      code: string;
      reason?: string;
    }) => void;
    let providerErrorListener: ProviderErrorListener | null = null;
    const sync = createSttStateSync({
      emitPartial: vi.fn(),
      emitFinal: vi.fn(),
      emitError: vi.fn(),
      emitAudioEvidenceError: vi.fn(),
      handlePartial: vi.fn(() => vi.fn()),
      handleFinal: vi.fn(() => vi.fn()),
      handleError: vi.fn(listener => {
        providerErrorListener = listener;
        return vi.fn();
      }),
      handleAudioEvidenceError: vi.fn(() => vi.fn()),
    });

    sync.onError(vi.fn());
    expect(providerErrorListener).toBeTypeOf('function');
    const emitProviderError =
      providerErrorListener as unknown as ProviderErrorListener;
    emitProviderError({
      code: 'provider_not_configured',
      reason: 'openai_stt_byok_key_required',
    });

    expect(logSpy).not.toHaveBeenCalled();
  });
});
