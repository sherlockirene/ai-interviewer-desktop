import { describe, expect, it } from 'vitest';

import type { AiProviderTransportResult, AiTokenTelemetry } from 'lib/ai/types';
import {
  buildAiTaskTokenUsage,
  formatAiTaskDebugData,
} from '../aiTaskDebug';

describe('aiTaskDebug', () => {
  it('按任务无关的公共结构记录原始结果和请求身份', () => {
    const rawResult: AiProviderTransportResult = {
      rawText: '{"name":"张三"}',
      reasoning: '先识别姓名',
      provider: { id: 'dashscope', displayName: '阿里云 DashScope' },
      model: 'qwen-plus',
      providerRequestId: 'provider-request-1',
      completion: { state: 'completed', finishReason: 'stop' },
      usage: {
        unit: 'token',
        inputQuantity: 120,
        outputQuantity: 30,
      },
      usageSource: 'provider',
    };

    const record = formatAiTaskDebugData(
      'interview-context-resume',
      '简历原文',
      {
        requestContext: {
          requestKey: 'request-1',
          scopeKey: 'session-1',
          groupId: 'context-extraction',
        },
        rawResult,
        parsedResult: { name: '张三' },
        lifecycle: 'completed',
        delivery: { displayed: true, persisted: true },
      }
    );

    expect(record.requestContext).toEqual({
      taskType: 'interview-context-resume',
      requestKey: 'request-1',
      scopeKey: 'session-1',
      groupId: 'context-extraction',
    });
    expect(record.rawInput).toBe('简历原文');
    expect(record.rawOutput).toBe(rawResult.rawText);
    expect(record.reasoning).toBe(rawResult.reasoning);
    expect(record.transport).toEqual({
      provider: rawResult.provider,
      model: rawResult.model,
      providerRequestId: rawResult.providerRequestId,
      completion: rawResult.completion,
      usage: rawResult.usage,
      usageSource: rawResult.usageSource,
    });
    expect(record.interpretation).toEqual({
      parsedResult: { name: '张三' },
    });
    expect(record.telemetry).toEqual({
      input: 120,
      output: 30,
      source: 'provider',
    });
    expect(record.lifecycle).toBe('completed');
    expect(record.delivery).toEqual({ displayed: true, persisted: true });
  });

  it('没有 Provider 用量时使用公共 telemetry，并保留估算来源', () => {
    const rawResult: AiProviderTransportResult = { rawText: 'partial' };
    const telemetry: AiTokenTelemetry = {
      estimatedInputTokens: 80,
      estimatedOutputTokens: 16,
      actualInputTokens: 80,
      actualOutputTokens: 16,
      source: 'estimated',
    };

    expect(buildAiTaskTokenUsage(rawResult, telemetry)).toEqual({
      input: 80,
      output: 16,
      source: 'telemetry_fallback',
    });
  });

  it('Provider 失败对象携带用量时也由公共 Debug 保留原生用量', () => {
    const error = {
      code: 'provider_empty_response',
      /** 中文：Provider 在空结果错误中仍返回的原生输入/输出 token。 */
      providerUsage: {
        inputQuantity: 24,
        outputQuantity: 6,
      },
      requestContext: {
        requestKey: 'request-provider-usage-error',
        providerId: 'aliyun',
        model: 'qwen-plus',
        source: 'server' as const,
      },
    };

    const record = formatAiTaskDebugData('review-plan-generation', '计划输入', {
      error,
    });

    expect(record.transport).toEqual({
      model: 'qwen-plus',
      usage: {
        unit: 'token',
        inputQuantity: 24,
        outputQuantity: 6,
      },
      usageSource: 'provider',
    });
    expect(record.telemetry).toEqual({
      input: 24,
      output: 6,
      source: 'provider',
    });
  });

  it('不要求所有任务都存在 QA 专属字段', () => {
    const record = formatAiTaskDebugData(
      'review-plan-generation',
      '计划输入',
      { rawResult: { rawText: '计划结果' } }
    );

    expect(record.rawOutput).toBe('计划结果');
    expect(record.interpretation).toBeUndefined();
    expect(record.telemetry).toBeUndefined();
  });

  it('失败记录从公共错误上下文恢复 requestKey、scope、模型和来源', () => {
    const record = formatAiTaskDebugData(
      'interview-context-resume',
      '简历原文',
      {
        error: {
          code: 'retryable',
          requestContext: {
            requestKey: 'request-failed-1',
            scopeKey: 'session-1',
            groupId: 'context-1',
            model: 'qwen-plus',
            source: 'server',
          },
        },
      }
    );

    expect(record.requestContext).toMatchObject({
      taskType: 'interview-context-resume',
      requestKey: 'request-failed-1',
      scopeKey: 'session-1',
      groupId: 'context-1',
      model: 'qwen-plus',
      source: 'server',
    });
  });

  it('显式任务类型覆盖错误上下文中的旧任务类型', () => {
    const record = formatAiTaskDebugData('review-plan-generation', '计划输入', {
      error: {
        requestContext: {
          requestKey: 'request-2',
          taskType: 'interview-answer',
        },
      },
    });

    expect(record.requestContext.taskType).toBe('review-plan-generation');
  });

  it('从失败的 streamDebug 恢复有效原文，并统一序列化错误', () => {
    const error = Object.assign(new Error('请求被中止'), {
      code: 'retryable',
      reason: 'cancelled',
      cancelReason: 'user_interrupt' as const,
      requestContext: {
        requestKey: 'request-partial-1',
        scopeKey: 'answer:card-1',
        model: 'qwen-plus',
        source: 'server' as const,
      },
      streamDebug: {
        accumulatedContent: '{"summary":"已有内容"',
        reasoning: '已完成分析',
        startedAt: '2026-08-26T00:00:00.000Z',
        endedAt: '2026-08-26T00:00:01.000Z',
      },
    });

    const record = formatAiTaskDebugData(
      'interview-answer',
      '问题',
      { error }
    );

    expect(record.rawOutput).toBe('{"summary":"已有内容"');
    expect(record.reasoning).toBe('已完成分析');
    expect(record.error).toMatchObject({
      name: 'Error',
      message: '请求被中止',
      code: 'retryable',
      cancelReason: 'user_interrupt',
    });
    expect(record.requestDiagnostics).toMatchObject({
      outcome: 'cancelled',
      cancelReason: 'user_interrupt',
      elapsedMs: 1_000,
    });
    expect(record.requestContext).toMatchObject({
      requestKey: 'request-partial-1',
      scopeKey: 'answer:card-1',
      model: 'qwen-plus',
      source: 'server',
    });
  });

  it('在公共 Debug 顶层保留版本化结果质量诊断', () => {
    const qualityDiagnostics = {
      promptContractVersion: 'interview-context-resume-v2',
      qualityContractVersion: 'resume-context-quality-v1',
      state: 'partial' as const,
      corePercentage: 20,
      groupResults: [],
      acceptedPaths: ['name'],
      rejectedPaths: [{ path: 'email', reason: 'empty_string' as const }],
      extensionPaths: [],
    };

    const record = formatAiTaskDebugData(
      'interview-context-resume',
      '简历原文',
      {
        parsedResult: { extractedInfo: { name: '张三' } },
        qualityDiagnostics,
      }
    );

    expect(record.interpretation?.qualityDiagnostics).toEqual(
      qualityDiagnostics
    );
    expect(record.error).toBeUndefined();
  });

  it('保留请求生命周期和实际结构化输出模式诊断', () => {
    const requestDiagnostics = {
      /** 请求最终生命周期结果。 */
      outcome: 'timeout' as const,
      /** 请求中止来源。 */
      cancelReason: 'timeout' as const,
      /** 公共超时发生的阶段。 */
      timeoutPhase: 'total' as const,
      /** 本次请求配置的总超时时间。 */
      timeoutMs: 60000,
      /** 本次请求实际耗时。 */
      elapsedMs: 60000,
      /** Provider 是否收到完成帧。 */
      providerCompleted: false,
      /** Provider 实际采用的结构化输出模式。 */
      structuredOutputMode: 'json_schema' as const,
    };

    const record = formatAiTaskDebugData(
      'interview-context-resume',
      '简历原文',
      { requestDiagnostics }
    );

    expect(record.requestDiagnostics).toEqual(requestDiagnostics);
  });
});
