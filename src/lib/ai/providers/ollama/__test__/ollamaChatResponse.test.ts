import { describe, expect, it } from 'vitest';

import { readOllamaChatResponsePayload } from '../ollamaChatResponse';
import type { OllamaChatResponse } from '../ollamaChatTypes';

describe('readOllamaChatResponsePayload', () => {
  it('读取原始文本和模型标识，不解析任务字段', () => {
    const payload: OllamaChatResponse = {
      model: 'llama2',
      message: {
        role: 'assistant',
        content: '{"title":"计划","stages":[]}',
      },
      done: true,
    };

    expect(readOllamaChatResponsePayload(payload)).toEqual({
      content: '{"title":"计划","stages":[]}',
      model: 'llama2',
    });
  });

  it('读取 message.reasoning_content，并优先于顶层 reasoning_content', () => {
    const payload = {
      model: 'deepseek-r1:8b',
      message: {
        role: 'assistant',
        content: '{"summary":"test"}',
        reasoning_content: 'message reasoning',
        thinking: 'thinking content',
      },
      reasoning_content: 'payload reasoning',
      done: true,
    } as unknown as OllamaChatResponse;

    expect(readOllamaChatResponsePayload(payload)?.reasoning).toBe(
      'message reasoning'
    );
  });

  it('在没有 reasoning_content 时读取 thinking', () => {
    const payload = {
      model: 'deepseek-r1:8b',
      message: {
        role: 'assistant',
        content: '{"summary":"test"}',
        thinking: 'thinking content',
      },
      done: true,
    } as unknown as OllamaChatResponse;

    expect(readOllamaChatResponsePayload(payload)?.reasoning).toBe(
      'thinking content'
    );
  });

  it('无 message 或 content 时返回空结果', () => {
    expect(readOllamaChatResponsePayload({ done: true })).toBeNull();
    expect(
      readOllamaChatResponsePayload({
        message: { role: 'assistant', content: 123 },
      })
    ).toBeNull();
    expect(readOllamaChatResponsePayload('not an object')).toBeNull();
  });
});
