import { describe, expect, it } from 'vitest';

import { createAiCapabilityRuntime } from '../../aiCapabilityRuntime';

describe('单 Provider 能力 Registry 外层契约', () => {
  it('LLM Registry 提供统一外层能力并保留 LLM 解析值', () => {
    const registry = createAiCapabilityRuntime().llmProviderRegistry;

    expect(registry.domain).toBe('ai');
    expect(registry.list()).toContain('ollama');
    expect(registry.has('ollama')).toBe(true);
    expect(registry.resolve('ollama').providerId).toBe('ollama');
  });

  it('Embedding Registry 提供统一外层能力并返回协议 Adapter', () => {
    const registry = createAiCapabilityRuntime().embeddingProviderRegistry;

    expect(registry.domain).toBe('embedding');
    expect(registry.list()).toEqual(['openai', 'ollama', 'aliyun']);
    expect(registry.has(' OLLAMA ')).toBe(true);
    expect(registry.resolve(' OLLAMA ').providerId).toBe('ollama');
  });

  it('OCR Registry 提供统一外层能力并显式解析本地 Provider', () => {
    const registry = createAiCapabilityRuntime().ocrProviderRegistry;

    expect(registry.domain).toBe('ocr');
    expect(registry.list()).toEqual(['local-tesseract','local-ppocr']);
    expect(registry.has('LOCAL-TESSERACT')).toBe(true);
    expect(registry.resolve('local-tesseract')).toBeDefined();
    expect(registry.has('LOCAL-PPOCR')).toBe(true);
    expect(registry.resolve('local-ppocr')).toBeDefined();
  });

  it('STT Registry 提供统一外层能力并保留 Provider + Service 查询', () => {
    const registry = createAiCapabilityRuntime().sttProviderRegistry;

    expect(registry.domain).toBe('stt');
    expect(registry.list()).toContain('openai:openai-window');
    expect(
      registry.has({ providerId: ' OPENAI ', serviceId: ' OPENAI-WINDOW ' })
    ).toBe(true);
    expect(
      registry.resolve({
        providerId: ' OPENAI ',
        serviceId: ' OPENAI-WINDOW ',
      }).providerId
    ).toBe('openai');
  });
});
