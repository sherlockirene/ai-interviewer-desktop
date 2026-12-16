// Tests for request state preparation in the control-plane stage.
import { describe, expect, it, vi } from 'vitest';
import { estimatePromptTokens } from 'lib/ai/aiTokenTelemetry';

import { prepareAiTaskRequest } from '../aiTaskRequestPreparation';
import { resolveFallbackReserveAmount } from '../aiTaskMeteredDescriptor';
import {
  resolveEstimatedOutputTokens,
  supportsServerDualChannelPricing,
} from '../aiServerPricingCapabilities';

describe('aiTaskRequestPreparation', () => {
  /** 中文：请求准备测试只提供冻结 Route 的运行时字段，不混入计费控制面。 */
  const selection = {
    runtimeProviderConfig: { apiKey: '', baseUrl: 'https://example.com' },
    requestUrl: 'https://example.com/chat',
    requestModel: 'model-a',
  } as never;

  it('marks the previous request as superseded and aborts the controller', async () => {
    const abort = vi.fn();
    const previousContext = {
      cancelReason: undefined as
        | 'user_interrupt'
        | 'timeout'
        | 'superseded'
        | undefined,
    };
    const requestState = {
      requestsByScope: {
        'interactive:default': {
          controller: { abort } as unknown as AbortController,
          requestContext: previousContext,
        },
      },
    } as unknown as import('../aiRequestManager').MutableAiRequestState;

    await prepareAiTaskRequest({ selection, requestState });

    expect(abort).toHaveBeenCalledOnce();
    expect(previousContext.cancelReason).toBe('superseded');
    expect(
      requestState.requestsByScope?.['interactive:default']?.controller
    ).toBeInstanceOf(AbortController);
  });

  it('does not abort an existing request from a different scope', async () => {
    const abort = vi.fn();
    const controller = { abort } as unknown as AbortController;
    const requestState = {
      latestScopeKey: 'answer:session-a',
      requestsByScope: {
        'answer:session-a': {
          controller,
          requestContext: null,
        },
      },
    } as unknown as import('../aiRequestManager').MutableAiRequestState;

    const result = await prepareAiTaskRequest({
      selection,
      requestState,
      scopeKey: 'extract:session-b',
    });
    const nextController = result.requestRecord.controller;

    expect(abort).not.toHaveBeenCalled();
    expect(
      requestState.requestsByScope?.['answer:session-a']?.controller
    ).toBe(controller);
    expect(
      requestState.requestsByScope?.['extract:session-b']?.controller
    ).toBe(nextController);
  });

  it('only supersedes the previous request within the same scope', async () => {
    const abortA = vi.fn();
    const abortB = vi.fn();
    const previousContext = {
      cancelReason: undefined,
    } as {
      cancelReason?: 'user_interrupt' | 'timeout' | 'superseded';
    };
    const requestState = {
      latestScopeKey: 'answer:session-a',
      requestsByScope: {
        'answer:session-a': {
          controller: { abort: abortA } as unknown as AbortController,
          requestContext: previousContext,
        },
        'extract:session-a': {
          controller: { abort: abortB } as unknown as AbortController,
          requestContext: null,
        },
      },
    } as unknown as import('../aiRequestManager').MutableAiRequestState;

    await prepareAiTaskRequest({
      selection,
      requestState,
      scopeKey: 'answer:session-a',
    });

    expect(abortA).toHaveBeenCalledOnce();
    expect(abortB).not.toHaveBeenCalled();
    expect(previousContext.cancelReason).toBe('superseded');
  });

  it('estimates smaller reserve amounts for lightweight models', () => {
    expect(resolveFallbackReserveAmount('aliyun', 'qwen-flash')).toBe(512);
    expect(resolveFallbackReserveAmount('openai', 'gpt-4o-mini')).toBe(512);
  });

  it('estimates larger reserve amounts for heavier models', () => {
    expect(resolveFallbackReserveAmount('aliyun', 'qwen-max')).toBe(2048);
    expect(resolveFallbackReserveAmount('claude', 'claude-3-opus')).toBe(
      2048
    );
  });

  it('falls back to the default estimate for unknown models', () => {
    expect(resolveFallbackReserveAmount('aliyun', 'custom-model')).toBe(512);
  });

  it('uses model-specific fallback reserve overrides before local heuristics', () => {
    expect(
      resolveFallbackReserveAmount('aliyun', 'qwen-flash', {
        defaultAmount: 768,
        modelAmounts: {
          'qwen-flash': 1536,
        },
      })
    ).toBe(1536);
  });

  it('prefers the server-provided default when no model override exists', () => {
    expect(
      resolveFallbackReserveAmount('aliyun', 'custom-model', {
        defaultAmount: 768,
        modelAmounts: {},
      })
    ).toBe(768);
  });

  it('prefers server-provided output token estimates for the selected model', () => {
    expect(
      resolveEstimatedOutputTokens('qwen-flash', {
        defaultOutputTokens: 800,
        modelOutputTokens: {
          'qwen-flash': 600,
        },
      })
    ).toBe(600);
  });

  it('falls back to the reserve policy default output tokens', () => {
    expect(
      resolveEstimatedOutputTokens('custom-model', {
        defaultOutputTokens: 800,
        modelOutputTokens: {},
      })
    ).toBe(800);
  });

  it('uses a provider capability helper for server dual-channel pricing', () => {
    expect(
      supportsServerDualChannelPricing({
        providerId: 'aliyun',
        dualChannelPricingProviders: ['aliyun'],
      })
    ).toBe(true);
    expect(
      supportsServerDualChannelPricing({
        providerId: 'ollama',
        dualChannelPricingProviders: ['ollama'],
      })
    ).toBe(true);
    expect(
      supportsServerDualChannelPricing({
        providerId: 'openai',
        dualChannelPricingProviders: ['openai'],
      })
    ).toBe(false);
    expect(
      supportsServerDualChannelPricing({
        providerId: 'aliyun',
        dualChannelPricingProviders: [],
      })
    ).toBe(false);
    expect(
      supportsServerDualChannelPricing({
        providerId: 'aliyun',
      })
    ).toBe(false);
  });

  it('estimates prompt tokens from the question and system prompt text', () => {
    expect(
      estimatePromptTokens({
        question: '请总结一下这段面试回答',
        systemPrompt: '你是一个严谨的面试助手。',
      })
    ).toBeGreaterThan(1);
  });

  it('includes the system prompt when estimating prompt tokens', () => {
    const questionOnly = estimatePromptTokens({
      question: 'Question?',
    });
    const withSystemPrompt = estimatePromptTokens({
      question: 'Question?',
      systemPrompt: '你是一个严谨的面试助手。',
    });

    expect(withSystemPrompt).toBeGreaterThan(questionOnly);
  });
});
