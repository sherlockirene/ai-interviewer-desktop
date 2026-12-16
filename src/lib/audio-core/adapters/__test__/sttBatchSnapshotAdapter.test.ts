import { describe, expect, it } from 'vitest';
import {
  createArtifactFromSnapshot,
  toSttAudioInputFromArtifact,
} from '../sttBatchSnapshotAdapter';

describe('sttBatchSnapshotAdapter', () => {
  it('maps snapshot to artifact with derived stats', () => {
    const input = {
      audio: new Uint8Array(2_044),
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 as const },
      mimeType: 'audio/wav' as const,
      source: 'system' as const,
    };

    const artifact = createArtifactFromSnapshot(input, {
      stage: 'after_trim',
      trimEnabled: true,
      minSpeechMs: 300,
      windowSeconds: 60,
    });

    expect(artifact).toBeTruthy();
    expect(artifact?.stats).toMatchObject({
      dataLen: 2_044,
      base64Bytes: 2_728,
      sampleRate: 16_000,
      channels: 1,
      bitDepth: 16,
      durationMs: 63,
    });
    expect(artifact?.meta).toMatchObject({
      sampleRateSource: 'capture_format',
      trimEnabled: true,
      minSpeechMs: 300,
      windowSeconds: 60,
    });
  });

  it('converts artifact back into stt input shape', () => {
    const input = {
      audio: new Uint8Array(1_244),
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 as const },
      mimeType: 'audio/wav' as const,
      source: 'device' as const,
    };

    const artifact = createArtifactFromSnapshot(input, {
      stage: 'before_trim',
      trimEnabled: false,
      minSpeechMs: null,
      windowSeconds: null,
    });

    expect(artifact).toBeTruthy();
    if (!artifact) {
      return;
    }

    const roundTrip = toSttAudioInputFromArtifact(artifact);
    expect(roundTrip).toEqual(input);
  });
});
