// 中文：真实供应商响应的裁剪样本，不包含凭据或业务正文。
import { describe, expect, it } from 'vitest';
import { resolveModelListCapabilities } from '../modelListCapabilities';

describe('模型目录元数据转换', () => {
  it('Reasoning 标签只确认能力线索，不推断控制开关', () => {
    expect(resolveModelListCapabilities('dashscope', { output: { models: [
      { model: 'future-model', capabilities: ['TG', 'Reasoning'] },
    ] } })).toEqual({ 'future-model': { reasoning: { available: true } } });
  });
  it('DashScope 保留上下文、回答上限和独立思考预算，不相加', () => {
    expect(resolveModelListCapabilities('dashscope', {
      output: { models: [{ model: 'qwen3.6-flash', capabilities: ['Reasoning', 'VU', 'TG'],
        model_info: { context_window: 1000000, max_output_tokens: 65536,
          max_reasoning_tokens: 131072, reasoning_max_output_tokens: 32768 },
        inference_metadata: { request_modality: ['Image', 'Text', 'Video'] } }] },
    })).toEqual({ 'qwen3.6-flash': {
      contextWindowTokens: 1000000, maxOutputTokens: 65536,
      inputModalities: ['image', 'text'],
      reasoning: { available: true, maxBudgetTokens: 131072, maxOutputTokens: 32768 },
    } });
  });
  it('DeepSeek 接住数值上限与 max 档位，不虚构模式开关', () => {
    expect(resolveModelListCapabilities('openai', { data: [{
      id: 'deepseek-flash', context_window: 1048576, max_output_tokens: 393216,
      input_modalities: ['text', 'image'],
      effort: { supported_levels: ['low', 'high', 'max'], default_level: 'high' },
    }] })).toEqual({ 'deepseek-flash': {
      contextWindowTokens: 1048576, maxOutputTokens: 393216,
      inputModalities: ['text', 'image'],
      reasoning: { supported: true, efforts: ['low', 'high', 'max'], defaultEffort: 'high' },
    } });
  });
  it.each([null, 0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, '8192'])(
    '异常上限 %s 保持未知', value => {
      expect(resolveModelListCapabilities('openai', { data: [{
        id: 'model', context_window: value, max_output_tokens: value,
      }] })).toEqual({});
    }
  );
  it('只有上下文时不推算最大输出，Ollama 列表不触发额外发现', () => {
    expect(resolveModelListCapabilities('openai', { data: [{ id: 'model', context_window: 65536 }] }))
      .toEqual({ model: { contextWindowTokens: 65536 } });
    expect(resolveModelListCapabilities('ollama', { models: [{ name: 'model' }] })).toEqual({});
  });
});
