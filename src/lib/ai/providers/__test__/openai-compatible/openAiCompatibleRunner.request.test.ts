import { describe, expect, it } from 'vitest';

import {
  buildOpenAiCompatibleRequestBody,
  buildOpenAiCompatibleRequestUrl,
} from '../../openai-compatible/openAiCompatibleRunner.request';

describe('openAiCompatibleRunner.request', () => {
  it('按流式状态和结构化输出能力构造请求体', () => {
    const messages = [{ role: 'user' as const, content: '生成结果' }];
    const schema = {
      type: 'object',
      required: ['summary'],
      properties: { summary: { type: 'string' } },
    };

    const schemaBody = buildOpenAiCompatibleRequestBody(
      'demo-model',
      messages,
      0.2,
      false,
      'json_schema',
      schema
    );
    const objectBody = buildOpenAiCompatibleRequestBody(
      'demo-model',
      messages,
      0.2,
      false,
      'json_object',
      schema
    );
    const promptBody = buildOpenAiCompatibleRequestBody(
      'demo-model',
      messages,
      0.2,
      true,
      'prompt_only',
      schema
    );

    expect(schemaBody.response_format).toEqual({
      type: 'json_schema',
      json_schema: { name: 'response', strict: false, schema },
    });
    expect(objectBody.response_format).toEqual({ type: 'json_object' });
    expect(promptBody.response_format).toBeUndefined();
    expect(promptBody.stream).toBe(true);
    expect(promptBody.stream_options).toEqual({ include_usage: true });
    expect(
      (promptBody.messages as Array<{ content: string }>)[0]?.content
    ).toContain('仅返回一个 JSON 对象');
  });

  it('只把显式 maxOutputTokens 映射为输出上限', () => {
    const messages = [{ role: 'user' as const, content: '生成结果' }];
    const cappedBody = buildOpenAiCompatibleRequestBody(
      'demo-model',
      messages,
      0.2,
      false,
      'prompt_only',
      undefined,
      { maxOutputTokens: 3072 }
    );
    const uncappedBody = buildOpenAiCompatibleRequestBody(
      'demo-model',
      messages,
      0.2,
      false,
      'prompt_only',
      undefined,
      {}
    );

    expect(cappedBody.max_completion_tokens).toBe(3072);
    expect(uncappedBody.max_completion_tokens).toBeUndefined();
  });

  it('把通用采样意图映射为 OpenAI-compatible 请求参数', () => {
    const messages = [{ role: 'user' as const, content: '生成结果' }];
    const body = buildOpenAiCompatibleRequestBody(
      'demo-model',
      messages,
      0.2,
      false,
      'prompt_only',
      undefined,
      undefined,
      {
        sampling: {
          temperature: 0.7,
          topP: 0.85,
          stop: ['<END>'],
        },
      }
    );

    expect(body.temperature).toBe(0.7);
    expect(body.top_p).toBe(0.85);
    expect(body.stop).toEqual(['<END>']);
  });

  it('构造普通和服务端直连的请求 URL', () => {
    expect(
      buildOpenAiCompatibleRequestUrl('https://example.com/v1', {
        nonce: 'abc',
        sig: '123',
      })
    ).toBe('https://example.com/v1/chat/completions?nonce=abc&sig=123');
    expect(
      buildOpenAiCompatibleRequestUrl(
        'http://localhost:8787/direct/provider-call',
        {
          nonce: 'abc',
        }
      )
    ).toBe('http://localhost:8787/direct/provider-call?nonce=abc');
  });
});
