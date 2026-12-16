import { describe, expect, it } from 'vitest';

import {
  normalizeDomainProviderSets,
} from '../providerDomain';

describe('providerDomain', () => {
  it('normalizes and filters provider ids by domain', () => {
    const result = normalizeDomainProviderSets({
      ai: ['openai', 'foo', 'ollama'],
      embedding: ['openai', 'claude'],
      stt: ['macos', 'bar', 'tencent-asr'],
      tts: ['aliyun', 'local-kokoro', 'unknown', 'aliyun'],
      ocr: ['local-tesseract', 'baidu'],
    });

    expect(result).toEqual({
      ai: ['openai', 'ollama'],
      embedding: ['openai'],
      stt: ['macos', 'tencent-asr'],
      tts: ['aliyun', 'local-kokoro'],
      ocr: ['local-tesseract'],
    });
  });
});
