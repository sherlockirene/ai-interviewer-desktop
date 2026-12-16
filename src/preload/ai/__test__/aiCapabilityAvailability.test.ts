import { describe, expect, it } from 'vitest';

import type { AiCapabilityDomain } from 'shared/ai/capabilityRoute';
import { createAiCapabilityRuntime } from '../aiCapabilityRuntime';
import { createAiCapabilityAvailabilityAPI } from '../aiCapabilityAvailability';

const createRegistry = (domain: AiCapabilityDomain, keys: readonly string[]) =>
  ({
    domain,
    list: () => [...keys],
    has: () => true,
    resolve: () => ({}) as never,
  }) as never;

describe('AI 能力运行时可用性快照', () => {
  it('publishes only registered TTS services, without enabling unrelated providers', () => {
    const snapshot = createAiCapabilityAvailabilityAPI(createAiCapabilityRuntime()).getSnapshot();
    expect(snapshot).toHaveProperty('ttsServiceKeys');
    expect((snapshot as { ttsServiceKeys?: string[] }).ttsServiceKeys).toContain('aliyun:qwen-tts');
    expect((snapshot as { ttsServiceKeys?: string[] }).ttsServiceKeys).not.toContain('aliyun:cosyvoice');
  });
  it('只暴露各能力 Registry 中真实注册的可执行键', () => {
    const api = createAiCapabilityAvailabilityAPI({
      llmProviderRegistry: createRegistry('ai', ['ollama']),
      embeddingProviderRegistry: createRegistry('embedding', ['ollama']),
      sttProviderRegistry: createRegistry('stt', ['macos:macos-native']),
      ocrProviderRegistry: createRegistry('ocr', ['local-tesseract']),
    });

    expect(api.getSnapshot()).toEqual({
      providersByDomain: {
        ai: ['ollama'],
        embedding: ['ollama'],
        ocr: ['local-tesseract'],
      },
      sttServiceKeys: ['macos:macos-native'],
    });
    expect(Object.isFrozen(api.getSnapshot())).toBe(true);
  });
});
