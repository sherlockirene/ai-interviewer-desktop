import { describe, expect, it, vi } from 'vitest';

import { finalizeReplayAudioEvidence } from '../replayOverlayLocalAudio';

describe('finalizeReplayAudioEvidence', () => {
  it('finalizes both audio parties through one submit boundary', async () => {
    const segments = {
      local: {
        segmentId: 'local-1',
        durationSec: 1,
        effectiveSpeechSec: 1,
        storageRef: '/recordings/local-1.wav',
        capturedAt: 1,
        captureConfig: { mode: 'device' },
      },
      remote: {
        segmentId: 'remote-1',
        audioParty: 'remote' as const,
        durationSec: 1,
        effectiveSpeechSec: 1,
        storageRef: '/recordings/remote-1.wav',
        capturedAt: 2,
        captureConfig: { mode: 'device' },
      },
    };
    const coordinator = {
      finalizeReplayAudioSegments: vi.fn().mockResolvedValue(segments),
    };

    await expect(
      finalizeReplayAudioEvidence({ coordinator })
    ).resolves.toEqual(segments);
    expect(coordinator.finalizeReplayAudioSegments).toHaveBeenCalledTimes(1);
  });

  it('returns empty parties when finalization fails', async () => {
    const logger = {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };

    await expect(
      finalizeReplayAudioEvidence({
        coordinator: {
          finalizeReplayAudioSegments: vi
            .fn()
            .mockRejectedValue(new Error('capture failed')),
        },
        logger,
      })
    ).resolves.toEqual({ local: null, remote: null });
    expect(logger.warn).toHaveBeenCalledTimes(1);
  });
});
