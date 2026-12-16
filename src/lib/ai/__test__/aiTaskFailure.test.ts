import { describe, expect, it } from 'vitest';

import {
  buildAiRequestDebugDiagnostics,
  resolveAiRequestOutcome,
  toAiTaskStreamError,
} from '../aiTaskFailure';

describe('aiTaskFailure lifecycle outcome', () => {
  it('优先使用请求管理器的取消来源，并保留 timeout 与 superseded 区别', () => {
    expect(
      resolveAiRequestOutcome(
        Object.assign(new Error('aborted'), { name: 'AbortError' }),
        'user_interrupt'
      )
    ).toBe('cancelled');
    expect(
      resolveAiRequestOutcome(
        Object.assign(new Error('aborted'), { name: 'AbortError' }),
        'superseded'
      )
    ).toBe('superseded');
    expect(
      resolveAiRequestOutcome({ code: 'timeout', reason: 'timeout' })
    ).toBe('timeout');
  });

  it('没有取消来源时仍归类为 Provider transport', () => {
    expect(resolveAiRequestOutcome(new Error('network down'))).toBe(
      'provider_transport'
    );
  });

  it('错误没有取消字段时，从 transport Debug 保留取消来源', () => {
    expect(
      buildAiRequestDebugDiagnostics({
        error: new Error('aborted'),
        rawResult: {
          _streamDebug: {
            cancelReason: 'superseded',
          },
        },
      })
    ).toEqual(
      expect.objectContaining({
        outcome: 'superseded',
        cancelReason: 'superseded',
      })
    );
  });

  it('从统一 Provider 结果判断截断状态，而不是把截断当成完成', () => {
    expect(
      buildAiRequestDebugDiagnostics({
        rawResult: {
          completion: {
            state: 'truncated',
            finishReason: 'length',
          },
        },
      })
    ).toMatchObject({ providerCompleted: false });
  });

  it('流式错误重新归一化时保留公共请求上下文', () => {
    const result = toAiTaskStreamError(
      {
        code: 'retryable',
        requestContext: {
          requestKey: 'request-stream-1',
          taskType: 'interview-context-resume',
          scopeKey: 'interview-context-resume:session-1',
          providerId: 'aliyun',
          model: 'qwen-plus',
          source: 'server',
        },
      },
      'provider_transport'
    );

    expect(result.requestContext).toEqual({
      requestKey: 'request-stream-1',
      taskType: 'interview-context-resume',
      scopeKey: 'interview-context-resume:session-1',
      providerId: 'aliyun',
      model: 'qwen-plus',
      source: 'server',
    });
  });

  it('把 Provider 网络错误和真实请求上下文收口为公共错误信封', async () => {
    const failureModule = (await import('../aiTaskFailure')) as Record<
      string,
      unknown
    >;
    const buildEnvelope = failureModule.buildAiTaskFailureEnvelope;

    expect(buildEnvelope).toBeTypeOf('function');
    if (typeof buildEnvelope !== 'function') return;

    expect(
      buildEnvelope({
        error: {
          code: 'retryable',
          reason: 'network_error',
          requestContext: {
            requestKey: 'request-1',
            taskType: 'interview-context-resume',
            scopeKey: 'resume:session-1',
            providerId: 'aliyun',
            model: 'qwen-plus',
          },
        },
        fallbackOrigin: 'provider',
      })
    ).toMatchObject({
      origin: 'provider',
      category: 'network',
      context: {
        requestKey: 'request-1',
        taskType: 'interview-context-resume',
        scopeKey: 'resume:session-1',
        providerId: 'aliyun',
        model: 'qwen-plus',
      },
    });
  });

  it('区分生命周期超时与业务持久化失败', async () => {
    const failureModule = (await import('../aiTaskFailure')) as Record<
      string,
      unknown
    >;
    const buildEnvelope = failureModule.buildAiTaskFailureEnvelope;

    expect(buildEnvelope).toBeTypeOf('function');
    if (typeof buildEnvelope !== 'function') return;

    expect(
      buildEnvelope({
        error: { code: 'timeout', timeoutPhase: 'idle' },
        fallbackOrigin: 'lifecycle',
      })
    ).toMatchObject({ origin: 'lifecycle', category: 'timeout' });
    expect(
      buildEnvelope({
        error: { aiTaskDeliveryPhase: 'persistence' },
        fallbackOrigin: 'delivery',
      })
    ).toMatchObject({ origin: 'persistence', category: 'persistence' });
  });
});
