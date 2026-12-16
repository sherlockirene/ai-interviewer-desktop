import { describe, expect, it } from 'vitest';

import type { AudioChunk } from 'shared/audio/types';
import type { SttAudioInput } from 'shared/stt/types';
import { toProviderAudio } from 'preload/stt/orchestration/streaming/streamingSessionRuntimeSupport';

describe('STT 统一音频块契约', () => {
  it('把来源层 PCM 片段和公共会话身份一起交给 Provider', () => {
    const chunk: AudioChunk = {
      /** 中文：来源层只负责提供当前采集片段的 PCM 数据。 */
      data: Int16Array.from([0, 100, -100]),
      /** 中文：来源层提供该片段的统一采样格式。 */
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      /** 中文：来源层片段的采集时间戳。 */
      timestamp: 1_000,
      /** 中文：来源层只标记物理音频来源，不选择 Provider。 */
      source: 'device',
    };
    const encode = toProviderAudio as (
      /** 中文：待转换的来源层 PCM 片段。 */
      input: AudioChunk,
      /** 中文：当前冻结 STT 会话的唯一身份。 */
      sessionId: string,
      /** 中文：当前冻结 STT 会话的中性音频来源。 */
      audioSource: 'microphone' | 'system_audio' | 'audio_device' | 'recording'
    ) => SttAudioInput & { sessionId?: string };

    const providerInput = encode(chunk, 'stt-session-1', 'audio_device');

    expect(providerInput.sessionId).toBe('stt-session-1');
    expect(providerInput.audio.byteLength).toBeGreaterThan(0);
    expect(providerInput.format).toEqual(chunk.format);
    expect(providerInput.source).toBe('device');
    expect(providerInput.audioSource).toBe('audio_device');
  });
});
