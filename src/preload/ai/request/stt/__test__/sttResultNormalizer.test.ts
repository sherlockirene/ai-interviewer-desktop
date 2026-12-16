import { describe, expect, it, vi } from 'vitest';

import type {
  SttAudioInput,
  SttProviderResult,
} from 'shared/stt/types';

import { normalizeSttProviderResult } from '../sttResultNormalizer';

const baseInput: SttAudioInput = {
  /** 中文：测试使用的最小 PCM 音频。 */
  audio: new Uint8Array([0, 1, 2]),
  /** 中文：测试音频的采样格式。 */
  format: { sampleRate: 48_000, channels: 2, bitDepth: 16 },
  /** 中文：公共 STT 输入固定使用 WAV。 */
  mimeType: 'audio/wav',
  /** 中文：测试输入来自系统音频。 */
  source: 'system',
};

describe('normalizeSttProviderResult', () => {
  it('补齐 Provider 缺失字段并从 segments 生成文本', () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(123456);
    const result: SttProviderResult = {
      /** 中文：模拟 Provider 未直接返回文本，仅返回分段。 */
      segments: [
        { text: 'hello', startMs: 0, endMs: 500 },
        { text: 'world', startMs: 500, endMs: 1000 },
      ],
      /** 中文：Provider 返回的识别语言。 */
      language: 'en',
    };

    expect(normalizeSttProviderResult(baseInput, result)).toEqual({
      text: 'hello world',
      segments: result.segments,
      language: 'en',
      createdAt: 123456,
      source: 'system',
    });

    now.mockRestore();
  });

  it('保留 Provider 已提供的文本、来源和创建时间', () => {
    const result: SttProviderResult = {
      /** 中文：模拟 Provider 已直接返回最终文本。 */
      text: 'final transcript',
      /** 中文：该测试不需要额外时间分段。 */
      segments: [],
      /** 中文：Provider 返回的创建时间。 */
      createdAt: 111,
      /** 中文：Provider 返回的设备音频来源。 */
      source: 'device',
    };

    expect(normalizeSttProviderResult(baseInput, result)).toMatchObject({
      text: 'final transcript',
      source: 'device',
      createdAt: 111,
    });
  });
});
