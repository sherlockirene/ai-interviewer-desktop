import { describe, expect, it, vi } from 'vitest';

import type { AudioChunk } from 'shared/audio/types';
import type { SttAudioInput } from 'shared/stt/types';
import { createSttStoredAudioInputPort } from '../storedAudioInput';

const createAudio = (): SttAudioInput => ({
  /** 中文：测试保存音频的完整 WAV 字节；输入源会把它解码成 PCM 片段。 */
  audio: new Uint8Array([
    82, 73, 70, 70, 44, 0, 0, 0, 87, 65, 86, 69, 102, 109, 116, 32,
    16, 0, 0, 0, 1, 0, 1, 0, 128, 62, 0, 0, 0, 125, 0, 0, 2, 0,
    16, 0, 100, 97, 116, 97, 4, 0, 0, 0, 1, 0, 2, 0,
  ]),
  /** 中文：测试 WAV 的 PCM16 格式。 */
  format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
  /** 中文：保存的面试音频按设备音频来源交给公共输入源。 */
  source: 'device',
  /** 中文：所有 STT Provider 统一接收 WAV 输入。 */
  mimeType: 'audio/wav',
});

describe('createSttStoredAudioInputPort', () => {
  it('将保存音频按统一 AudioChunk 输入源分块发出', async () => {
    const chunks: AudioChunk[] = [];
    const input = createSttStoredAudioInputPort({
      /** 中文：测试读取已经关闭的音频文件，不依赖 Provider。 */
      readAudio: vi.fn().mockResolvedValue(createAudio()),
      /** 中文：固定时间便于验证来源端生成的输入片段。 */
      now: () => 1_000,
    });

    input.onData(chunk => chunks.push(chunk));
    await input.start({
      /** 中文：用一个 PCM 样本作为最小分块大小，验证输入源可以拆分音频。 */
      chunkSize: 1,
      mode: 'device',
    });

    expect(chunks).toHaveLength(2);
    expect(chunks[0]).toMatchObject({
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      source: 'device',
      timestamp: 1_000,
    });
    expect([...chunks[0].data]).toEqual([1]);
    expect([...chunks[1].data]).toEqual([2]);

    await input.stop();
  });

  it('取消输入源后不再向 Provider 输入迟到音频', async () => {
    let releaseRead: ((audio: SttAudioInput) => void) | undefined;
    const input = createSttStoredAudioInputPort({
      /** 中文：模拟文件读取尚未完成时收到取消。 */
      readAudio: () =>
        new Promise(resolve => {
          releaseRead = resolve;
        }),
    });
    const onData = vi.fn();
    input.onData(onData);

    const startPromise = input.start({ mode: 'device' });
    await input.stop();
    releaseRead?.(createAudio());
    await startPromise;

    expect(onData).not.toHaveBeenCalled();
  });
});
