// 云端在线 STT 组合处理实例的契约测试。

import { describe, expect, it } from 'vitest';
import { createSttOnlineProcessingEngine } from '../processingEngine';

describe('createSttOnlineProcessingEngine', () => {
  it('returns track and VAD state from one shared online engine', () => {
    const runtime = createSttOnlineProcessingEngine({
      maxSeconds: 30,
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      source: 'system',
      sileroRefineEnabled: true,
      paddingMs: 80,
      vad: {
        minSpeechMs: 120,
        preRollMs: 40,
        hangoverMs: 100,
        mergeGapMs: 200,
        frameMs: 20,
      },
    });

    expect(runtime.cloudTrack).toBe(runtime.engine.onlineTrack);
    expect(runtime.engine.getPolicy()).toEqual(
      expect.objectContaining({
        profile: 'stt_online',
        maxBufferedSeconds: 30,
        sileroRefineEnabled: true,
        minSpeechMs: 120,
        mergeGapMs: 200,
      })
    );
    expect(runtime.onlineVad.snapshot()).toEqual({ mode: 'idle' });
  });
});
