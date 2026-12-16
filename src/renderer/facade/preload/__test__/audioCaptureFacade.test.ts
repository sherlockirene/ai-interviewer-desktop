// @vitest-environment jsdom
// local 录音 facade 的统一处理诊断字段透传测试。

import { afterEach, describe, expect, it, vi } from 'vitest';
import { PreloadAudioCaptureFacade } from '../audioCaptureFacade';

describe('PreloadAudioCaptureFacade', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('preserves processing kind and version in the captured segment', async () => {
    vi.stubGlobal('window', {
      App: {
        audioRecording: {
          start: vi.fn().mockResolvedValue({ path: '/tmp/local.wav' }),
          stop: vi.fn().mockResolvedValue({
            captured: true,
            durationSec: 3,
            effectiveSpeechSec: 2,
            vadEngine: 'silero',
            compactEnabled: true,
            outputKind: 'raw_fallback',
            processingVersion: 2,
          }),
        },
      },
    });
    const facade = new PreloadAudioCaptureFacade(() => 1_000);

    await facade.start({ mode: 'device', deviceId: 'local-mic' });
    const segment = await facade.stop();

    expect(segment).toMatchObject({
      vadEngine: 'silero',
      outputKind: 'raw_fallback',
      processingVersion: 2,
    });
  });

  it('forwards local audio evidence failure subscriptions', () => {
    const unsubscribe = vi.fn();
    const subscribe = vi.fn(() => unsubscribe);
    vi.stubGlobal('window', {
      App: {
        audioRecording: {
          onAudioEvidenceError: subscribe,
        },
      },
    });
    const facade = new PreloadAudioCaptureFacade(() => 1_000);
    const listener = vi.fn();

    expect(facade.onAudioEvidenceError(listener)).toBe(unsubscribe);
    expect(subscribe).toHaveBeenCalledWith(listener);
  });
});
