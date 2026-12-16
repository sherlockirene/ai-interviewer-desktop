// TDD Red Phase: raw result stream reasoning support
// Tests verify that generateStream properly extracts and returns reasoning

import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  createRunnerFixture,
  createSseResponse,
} from './openAiCompatibleRunner.fixtures';

describe('openAiCompatibleRunner raw result stream reasoning (TDD Red)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('should extract reasoning from stream delta and return in final result', async () => {
    const { runner } = createRunnerFixture({
      providerId: 'deepseek',
      providerLabel: 'DeepSeek',
      model: 'deepseek-chat',
      reasoning: true,
    });

    // SSE stream with reasoning_content field (DeepSeek format)
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, _init?: RequestInit) =>
        createSseResponse([
          'data: {"model":"deepseek-chat","choices":[{"delta":{"reasoning_content":"让我分析这份简历","content":"{\\"extractedInfo\\":"}}]}\n\n',
          'data: {"choices":[{"delta":{"reasoning_content":"候选人主要使用 React","content":"{\\"name\\":\\"张三\\"}"}}]}\n\n',
          'data: [DONE]\n\n',
        ])
      )
    );

    const onDelta = vi.fn();
    const result = await (runner.generateStream as NonNullable<
      typeof runner.generateStream
    >)({ prompt: 'Extract resume' }, onDelta);

    // Red test: reasoning should be extracted and returned
    expect(result.reasoning).toBe('让我分析这份简历候选人主要使用 React');
    expect(result.rawText).toContain('extractedInfo');
  });

  it('should emit text-delta events with reasoning when available', async () => {
    const { runner } = createRunnerFixture({
      providerId: 'deepseek',
      providerLabel: 'DeepSeek',
      model: 'deepseek-chat',
      reasoning: true,
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, _init?: RequestInit) =>
        createSseResponse([
          'data: {"choices":[{"delta":{"reasoning_content":"思考中...","content":"{\\"a\\":1}"}}]}\n\n',
          'data: [DONE]\n\n',
        ])
      )
    );

    const onDelta = vi.fn();
    await (runner.generateStream as NonNullable<
      typeof runner.generateStream
    >)({ prompt: 'Test' }, onDelta);

    // Red test: onDelta should be called with text containing the JSON
    const textDeltas = onDelta.mock.calls.filter(
      (call: unknown[]) =>
        typeof call[0] === 'object' &&
        call[0] !== null &&
        'text' in (call[0] as Record<string, unknown>) &&
        typeof (call[0] as Record<string, unknown>).text === 'string' &&
        ((call[0] as Record<string, unknown>).text as string).includes('"a":1')
    );
    expect(textDeltas.length).toBeGreaterThan(0);
  });

  it('should handle stream without reasoning gracefully', async () => {
    const { runner } = createRunnerFixture({
      providerId: 'openai',
      providerLabel: 'OpenAI',
      model: 'gpt-4',
      reasoning: false,
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, _init?: RequestInit) =>
        createSseResponse([
          'data: {"choices":[{"delta":{"content":"{\\"extractedInfo\\":\\"test\\"}"}}]}\n\n',
          'data: [DONE]\n\n',
        ])
      )
    );

    const result = await (runner.generateStream as NonNullable<
      typeof runner.generateStream
    >)(
      { prompt: 'Extract' },
      () => undefined
    );

    // Red test: should work without reasoning
    expect(result.reasoning).toBeUndefined();
    expect(result.rawText).toBe('{"extractedInfo":"test"}');
  });

  it('应将每个原始文本帧交给公共页面调度器，而不是在 Provider 再次合并', async () => {
    vi.spyOn(performance, 'now').mockReturnValue(100);
    const { runner } = createRunnerFixture({
      providerId: 'openai',
      providerLabel: 'OpenAI',
      model: 'gpt-4',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        createSseResponse([
          'data: {"choices":[{"delta":{"content":"A"}}]}\n\n',
          'data: {"choices":[{"delta":{"content":"B"}}]}\n\n',
          'data: {"choices":[{"delta":{"content":"C"}}]}\n\n',
          'data: [DONE]\n\n',
        ])
      )
    );

    const onDelta = vi.fn();
    await (runner.generateStream as NonNullable<
      typeof runner.generateStream
    >)({ prompt: 'raw frames' }, onDelta);

    expect(onDelta.mock.calls.map(call => call[0]?.text)).toEqual(['A', 'B', 'C']);
  });

  it('should support alternative reasoning field names', async () => {
    const { runner } = createRunnerFixture({
      providerId: 'aliyun',
      providerLabel: 'Aliyun',
      model: 'qwen',
      reasoning: true,
    });

    // Some providers use 'reasoning' or 'thinking' instead of 'reasoning_content'
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, _init?: RequestInit) =>
        createSseResponse([
          'data: {"choices":[{"delta":{"reasoning":"分析开始","content":"{\\"data\\":1}"}}]}\n\n',
          'data: [DONE]\n\n',
        ])
      )
    );

    const result = await (runner.generateStream as NonNullable<
      typeof runner.generateStream
    >)(
      { prompt: 'Extract' },
      () => undefined
    );

    // Red test: should extract from 'reasoning' field
    expect(result.reasoning).toBe('分析开始');
  });
});
