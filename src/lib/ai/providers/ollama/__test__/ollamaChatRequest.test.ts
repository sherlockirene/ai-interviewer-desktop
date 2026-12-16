import { describe, expect, it } from 'vitest';
import {
  buildOllamaChatRequestBody,
  buildOllamaChatRequestUrl,
} from '../ollamaChatRequest';
import type { OllamaChatMessage } from '../ollamaChatTypes';
import { createInterviewAnswerTaskSpec } from '../../../taskSpecs/interviewAnswerTaskSpec';

describe('buildOllamaChatRequestBody', () => {
  it.each([false, true])('QA stream=%s 最终请求要求完整字段', stream => {
    const request = createInterviewAnswerTaskSpec().composeRequest({
      question: '如何规划多机房迁移？',
    });
    const body = buildOllamaChatRequestBody(
      'fixture-model', [{ role: 'user', content: request.question }],
      stream, undefined, undefined, request.outputJsonSchema
    );
    expect(body.format).toMatchObject({
      required: ['summary', 'keyPoints', 'explanation'],
    });
  });
  it('不把未声明的公共 max 档位伪装成 Ollama 支持的思考参数', () => {
    expect(() => buildOllamaChatRequestBody(
      'gpt-oss:20b', [{ role: 'user', content: 'test' }], true,
      { enabled: true, effort: 'max' }, undefined, undefined, undefined, undefined,
      { state: 'fixed', defaultEnabled: true, efforts: ['low', 'medium', 'high'], defaultEffort: 'medium' }
    )).toThrow('Ollama model does not support the requested reasoning effort.');
  });
  const buildBodyWithReasoning = buildOllamaChatRequestBody as unknown as (
    model: string,
    messages: OllamaChatMessage[],
    stream: boolean,
    reasoning?: { enabled: boolean }
  ) => ReturnType<typeof buildOllamaChatRequestBody>;

  it('should build request body with model and messages', () => {
    const messages: OllamaChatMessage[] = [
      { role: 'system', content: 'You are helpful' },
      { role: 'user', content: 'Hello' },
    ];

    const body = buildOllamaChatRequestBody('llama2', messages, false);

    expect(body).toEqual({
      model: 'llama2',
      messages,
      stream: false,
      format: 'json',
    });
  });

  it('只在任务明确申请时设置上下文窗口', () => {
    const messages: OllamaChatMessage[] = [
      { role: 'user', content: '生成整轮复盘' },
    ];

    const body = buildOllamaChatRequestBody(
      'gemma3:4b',
      messages,
      true,
      undefined,
      { contextWindowTokens: 8192 }
    );

    expect(body.options).toEqual({ num_ctx: 8192 });
  });

  it('独立翻译输出硬上限且不误用输出预留量', () => {
    const messages: OllamaChatMessage[] = [
      { role: 'user', content: '生成整轮复盘' },
    ];

    const cappedBody = buildOllamaChatRequestBody(
      'gemma3:4b',
      messages,
      false,
      undefined,
      {
        contextWindowTokens: 8192,
        maxOutputTokens: 3072,
      }
    );
    const reservedOnlyBody = buildOllamaChatRequestBody(
      'gemma3:4b',
      messages,
      false,
      undefined,
      {}
    );

    expect(cappedBody.options).toEqual({
      num_ctx: 8192,
      num_predict: 3072,
    });
    expect(reservedOnlyBody.options).toBeUndefined();
  });

  it('任务声明 JSON Schema 时使用结构约束而不是宽松 JSON 模式', () => {
    const messages: OllamaChatMessage[] = [
      { role: 'user', content: '生成整轮复盘' },
    ];
    const outputJsonSchema = {
      type: 'object',
      required: ['overallSummary'],
      properties: {
        overallSummary: { type: 'string' },
      },
    };

    const body = buildOllamaChatRequestBody(
      'gemma3:4b',
      messages,
      true,
      undefined,
      { contextWindowTokens: 8192 },
      outputJsonSchema
    );

    expect(body.format).toBe(outputJsonSchema);
  });

  it('按能力等级降级且 prompt_only 不发送 format 参数', () => {
    const messages: OllamaChatMessage[] = [
      { role: 'user', content: '生成整轮复盘' },
    ];
    const outputJsonSchema = {
      type: 'object',
      properties: { summary: { type: 'string' } },
    };

    const jsonObjectBody = buildOllamaChatRequestBody(
      'gemma3:4b',
      messages,
      false,
      undefined,
      undefined,
      outputJsonSchema,
      'json_object'
    );
    const promptOnlyBody = buildOllamaChatRequestBody(
      'gemma3:4b',
      messages,
      false,
      undefined,
      undefined,
      outputJsonSchema,
      'prompt_only'
    );

    expect(jsonObjectBody.format).toBe('json');
    expect(jsonObjectBody.messages[0]?.content).toContain(
      '仅返回一个 JSON 对象'
    );
    expect(promptOnlyBody.format).toBeUndefined();
    expect(promptOnlyBody.messages[0]?.content).toContain(
      '仅返回一个 JSON 对象'
    );
  });

  it('should support streaming mode', () => {
    const messages: OllamaChatMessage[] = [{ role: 'user', content: 'Hi' }];

    const body = buildOllamaChatRequestBody('mistral', messages, true);

    expect(body.stream).toBe(true);
    expect(body.model).toBe('mistral');
  });

  it('should always include format json', () => {
    const messages: OllamaChatMessage[] = [{ role: 'user', content: 'Test' }];

    const body = buildOllamaChatRequestBody('model', messages, false);

    expect(body.format).toBe('json');
  });

  it('should handle empty messages array', () => {
    const messages: OllamaChatMessage[] = [];

    const body = buildOllamaChatRequestBody('llama2', messages, false);

    expect(body.messages).toEqual([]);
  });

  it('should handle messages with images', () => {
    const messages: OllamaChatMessage[] = [
      { role: 'user', content: 'Describe', images: ['base64'] },
    ];

    const body = buildOllamaChatRequestBody('llava', messages, false);

    expect(body.messages[0].images).toEqual(['base64']);
  });

  it('maps enabled reasoning to Ollama think=true for regular thinking models', () => {
    const messages: OllamaChatMessage[] = [{ role: 'user', content: 'Think' }];

    const body = buildBodyWithReasoning('qwen3', messages, false, {
      enabled: true,
    });

    expect(body.think).toBe(true);
  });

  it('maps enabled reasoning to think=true for unknown Ollama models', () => {
    const messages: OllamaChatMessage[] = [
      { role: 'user', content: 'Think if supported' },
    ];

    const body = buildBodyWithReasoning('llama3.1:8b-custom', messages, false, {
      enabled: true,
    });

    expect(body.think).toBe(true);
  });

  it('maps disabled reasoning to Ollama think=false for regular thinking models', () => {
    const messages: OllamaChatMessage[] = [
      { role: 'user', content: 'No think' },
    ];

    const body = buildBodyWithReasoning('deepseek-r1', messages, false, {
      enabled: false,
    });

    expect(body.think).toBe(false);
  });

  it('maps enabled GPT-OSS reasoning to medium think level', () => {
    const messages: OllamaChatMessage[] = [
      { role: 'user', content: 'Headline' },
    ];

    const body = buildOllamaChatRequestBody('any-level-model', messages, false, {
      enabled: true,
    }, undefined, undefined, undefined, undefined,
    { state: 'fixed', defaultEnabled: true, efforts: ['low', 'medium', 'high'], defaultEffort: 'medium' });

    expect(body.think).toBe('medium');
  });

  it('关闭意图显式发送 false，不用省略参数冒充关闭', () => {
    const messages: OllamaChatMessage[] = [
      { role: 'user', content: 'Headline' },
    ];

    const body = buildBodyWithReasoning('gpt-oss:20b', messages, false, {
      enabled: false,
    });

    expect(body.think).toBe(false);
  });
});

describe('buildOllamaChatRequestUrl', () => {
  it('should return /api/chat endpoint', () => {
    const url = buildOllamaChatRequestUrl('http://localhost:11434', undefined);

    expect(url).toBe('http://localhost:11434/api/chat');
  });

  it('should append query parameters', () => {
    const url = buildOllamaChatRequestUrl('http://localhost:11434', {
      key: 'value',
      foo: 'bar',
    });

    expect(url).toContain('/api/chat');
    expect(url).toContain('key=value');
    expect(url).toContain('foo=bar');
  });

  it('should handle URL with trailing slash', () => {
    const url = buildOllamaChatRequestUrl('http://localhost:11434/', undefined);

    expect(url).toBe('http://localhost:11434/api/chat');
  });

  it('should handle HTTPS base URL', () => {
    const url = buildOllamaChatRequestUrl(
      'https://ollama.example.com',
      undefined
    );

    expect(url).toBe('https://ollama.example.com/api/chat');
  });

  it('should encode special characters in query params', () => {
    const url = buildOllamaChatRequestUrl('http://localhost:11434', {
      key: 'value with spaces',
    });

    // URL API encodes spaces as '+' which is valid application/x-www-form-urlencoded
    expect(url).toMatch(/key=value[+%20]with[+%20]spaces/);
  });
});
