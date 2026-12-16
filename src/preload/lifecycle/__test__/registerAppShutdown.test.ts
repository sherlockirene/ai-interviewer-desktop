// Unit tests for preload shutdown handlers.
import { describe, expect, it, vi } from 'vitest';

import { registerAppShutdown } from '../registerAppShutdown';

const onMock = vi.fn();

vi.mock('electron', () => ({
  ipcRenderer: {
    on: (...args: unknown[]) => onMock(...args),
  },
}));

describe('registerAppShutdown', () => {
  it('invokes resource stop handlers on shutdown', async () => {
    const logger = {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };
    const audioRecording = { stop: vi.fn().mockResolvedValue(undefined) };
    const stt = { stopListening: vi.fn().mockResolvedValue(undefined) };
    const aiOutboxRetryRuntime = { stop: vi.fn() };

    registerAppShutdown({
      logger,
      audioRecording,
      stt,
      aiOutboxRetryRuntime,
    });

    const handler = onMock.mock.calls[0]?.[1] as (() => void) | undefined;
    expect(handler).toBeTypeOf('function');

    handler?.();
    await Promise.resolve();

    expect(audioRecording.stop).toHaveBeenCalledTimes(1);
    expect(stt.stopListening).toHaveBeenCalledTimes(1);
    expect(aiOutboxRetryRuntime.stop).toHaveBeenCalledTimes(1);
  });
});
