import { describe, expect, it } from 'vitest';

import { NotificationCenter } from 'renderer/application/domain/notification/core/NotificationCenter';
import type { AiTaskUserFacingTerminalEvent } from '../aiTaskUserFacingState';

const createEvent = (
  patch: Partial<AiTaskUserFacingTerminalEvent>
): AiTaskUserFacingTerminalEvent => ({
  scope: {
    sessionId: 'session-1',
    taskType: 'interview-context-resume',
    target: 'resume',
    requestId: 'request-1',
  },
  status: 'failed',
  hasUsableResult: false,
  persistence: 'not_required',
  occurredAt: '2026-08-30T00:00:00.000Z',
  ...patch,
});

describe('AI task terminal notification', () => {
  it('带会话的终态历史保留安全的会话定位，不保留请求正文', async () => {
    const { dispatchAiTaskTerminalNotification } = await import('../aiTaskTerminalNotification');
    const center = new NotificationCenter();
    dispatchAiTaskTerminalNotification(center, createEvent({ notificationContext: { retryContext: { kind: 'ai_request', question: '私密回答' } } }));
    expect(center.getState().history[0].secondaryAction).toMatchObject({ id: 'open_session', sessionId: 'session-1' });
    expect(JSON.stringify(center.getState().history)).not.toContain('私密回答');
  });
  it('没有会话标识的独立请求不互相覆盖', async () => {
    const { dispatchAiTaskTerminalNotification } = await import('../aiTaskTerminalNotification');
    const center = new NotificationCenter();
    dispatchAiTaskTerminalNotification(center, createEvent({ scope: { taskType: 'interview-answer', requestId: 'one' } }));
    dispatchAiTaskTerminalNotification(center, createEvent({ scope: { taskType: 'interview-answer', requestId: 'two' } }));
    expect(center.getState().history).toHaveLength(2);
  });
  it('同一会话同一任务的重复失败合并，不合并其他会话', async () => {
    const { dispatchAiTaskTerminalNotification } = await import('../aiTaskTerminalNotification');
    const center = new NotificationCenter();
    const failure = { origin: 'provider' as const, category: 'network' as const, cause: {} };
    dispatchAiTaskTerminalNotification(center, createEvent({ failure }));
    dispatchAiTaskTerminalNotification(center, createEvent({ failure, scope: { sessionId: 'session-1', taskType: 'interview-context-resume', target: 'resume', requestId: 'retry-2' } }));
    dispatchAiTaskTerminalNotification(center, createEvent({ failure, scope: { sessionId: 'session-2', taskType: 'interview-context-resume', target: 'resume', requestId: 'retry-3' } }));
    expect(center.getState().history).toHaveLength(2);
    expect(center.getState().history.find(item => item.occurrences === 2)).toBeTruthy();
  });
  it('相同会话的简历重试成功后清除旧活动错误但保留历史', async () => {
    const { dispatchAiTaskTerminalNotification } = await import('../aiTaskTerminalNotification');
    const center = new NotificationCenter();
    dispatchAiTaskTerminalNotification(center, createEvent({ failure: { origin: 'task_contract', category: 'invalid_result', code: 'ai_empty_extraction_result', cause: {} } }));
    expect(center.getState().messages).toHaveLength(1);
    dispatchAiTaskTerminalNotification(center, createEvent({ status: 'completed', hasUsableResult: true, persistence: 'succeeded', scope: { sessionId: 'session-1', taskType: 'interview-context-resume', target: 'resume', requestId: 'request-2' } }));
    expect(center.getState().messages).toHaveLength(0);
    expect(center.getState().history).toHaveLength(1);
  });
  it('服务商输入超限时提示调整上下文而不自动重试', async () => {
    const { mapAiTaskTerminalNotification } = await import('../aiTaskTerminalNotification');
    const notification = mapAiTaskTerminalNotification(createEvent({ failure: {
      origin: 'provider', category: 'unknown', code: 'retryable', reason: 'provider_context_limit', cause: {},
    } }));
    expect(notification?.messageTranslation?.key).toBe('aiNotifications.providerContextLimit');
    expect(notification?.action?.id).toBe('open_settings');
  });
  it('短期记忆读取失败时提示未发送并提供原问题重试', async () => {
    const { mapAiTaskTerminalNotification } = await import('../aiTaskTerminalNotification');
    const retryContext = { kind: 'ai_request' as const, question: '问题', cardId: 'card-1' };
    const notification = mapAiTaskTerminalNotification(createEvent({
      scope: { taskType: 'interview-answer', requestId: '1', cardId: 'card-1' },
      notificationContext: { retryContext },
      failure: { origin: 'provider', category: 'unknown', code: 'retryable', reason: 'short_term_context_unavailable', cause: {} },
    }));
    expect(notification?.message).toContain('短期记忆');
    expect(notification?.message).toContain('未发送');
    expect(notification?.action?.id).toBe('retry');
    expect(notification?.retryContext).toEqual(retryContext);
  });
  it('超限通知展示估算需求与实际可用输入，明确输入上限而不是网络错误', async () => {
    const { mapAiTaskTerminalNotification } = await import('../aiTaskTerminalNotification');
    const notification = mapAiTaskTerminalNotification(createEvent({ failure: {
      origin: 'task_contract', category: 'invalid_result', code: 'ai_context_budget_exceeded',
      cause: { budgetDiagnostics: { requiredTokens: 9000, budgetTokens: 8192, maxOutputTokens: 8192, safetyTokens: 256, estimateScope: 'core_input', limitingFactor: 'input_budget' } },
    } }));
    expect(notification?.message).toContain('9000');
    expect(notification?.message).toContain('8192');
    expect(notification?.message).toContain('输入预算');
    expect(notification?.messageTranslation).toMatchObject({
      key: 'aiNotifications.contextBudgetExceededWithDetails',
      params: { requiredTokens: 9000, budgetTokens: 8192 },
    });
    expect(notification?.action?.labelTranslation?.key).toBe('actions.openSettings');
  });
  it('正常结束的部分结果仅提示内容不完整，不虚构请求中断', async () => {
    const { mapAiTaskTerminalNotification } = await import('../aiTaskTerminalNotification');
    const notification = mapAiTaskTerminalNotification(createEvent({
      scope: { taskType: 'interview-answer', requestId: 'qa-partial' },
      status: 'partial', hasUsableResult: true, persistence: 'succeeded',
    }));
    expect(notification).toMatchObject({
      level: 'warning', code: 'ai_partial_result', reason: 'partial',
      message: 'AI 回答内容不完整，已保留有效内容。',
    });
  });
  it('核心输入超过窗口时明确提示输入过长并提供设置入口', async () => {
    const { mapAiTaskTerminalNotification } = await import(
      '../aiTaskTerminalNotification'
    );
    const notification = mapAiTaskTerminalNotification(
      createEvent({
        failure: {
          origin: 'task_contract',
          category: 'configuration',
          code: 'ai_context_budget_exceeded',
          cause: {},
        },
      })
    );
    expect(notification?.message).toContain('输入');
    expect(notification?.message).toContain('窗口');
    expect(notification?.action?.id).toBe('open_settings');
  });
  it('不支持总生成限制时提示调整模型而非重试网络', async () => {
    const { mapAiTaskTerminalNotification } = await import(
      '../aiTaskTerminalNotification'
    );
    const notification = mapAiTaskTerminalNotification(
      createEvent({
        failure: {
          origin: 'provider',
          category: 'configuration',
          code: 'capability_unavailable',
          reason: 'generation_limit_unsupported',
          cause: {},
        },
      })
    );
    expect(notification?.message).toContain('生成上限');
    expect(notification?.action?.id).toBe('open_settings');
  });
  it.each(['partial', 'failed'] as const)(
    '长度终止的 %s 提醒修改生成设置而不是网络或取消',
    async status => {
      const { mapAiTaskTerminalNotification } = await import(
        '../aiTaskTerminalNotification'
      );
      const notification = mapAiTaskTerminalNotification(
        createEvent({
          status,
          hasUsableResult: status === 'partial',
          failure: {
            origin: 'task_contract',
            category: 'invalid_result',
            code: 'ai_generation_limit_reached',
            cause: {},
          },
        })
      );
      expect(notification?.message).toContain('生成上限');
      expect(notification?.action?.id).toBe('open_settings');
      expect(notification?.message).not.toContain('网络');
    }
  );
  it('取消、旧请求丢弃和正常完成不发送错误通知', async () => {
    const notificationModule = (await import(
      '../aiTaskTerminalNotification'
    )) as Record<string, unknown>;
    const mapNotification = notificationModule.mapAiTaskTerminalNotification;

    expect(mapNotification).toBeTypeOf('function');
    if (typeof mapNotification !== 'function') return;

    expect(mapNotification(createEvent({ status: 'cancelled' }))).toBeNull();
    expect(mapNotification(createEvent({ status: 'discarded' }))).toBeNull();
    expect(mapNotification(createEvent({ status: 'completed' }))).toBeNull();
  });

  it('DashScope 网络错误使用真实 Provider，不出现 Ollama 文案', async () => {
    const { mapAiTaskTerminalNotification } = await import(
      '../aiTaskTerminalNotification'
    );
    const notification = mapAiTaskTerminalNotification(
      createEvent({
        failure: {
          origin: 'provider',
          category: 'network',
          context: {
            providerId: 'aliyun',
            provider: { id: 'aliyun', displayName: '阿里云 DashScope' },
          },
          cause: new Error('Failed to fetch'),
        },
      })
    );

    expect(notification).toMatchObject({
      code: 'ai_provider_network_error',
      level: 'error',
    });
    expect(notification?.message).toContain('阿里云 DashScope');
    expect(notification?.message).not.toContain('Ollama');
  });

  it('DeepSeek 错误在缺少展示名称时仍从 manifest 显示真实 Provider', async () => {
    const { mapAiTaskTerminalNotification } = await import(
      '../aiTaskTerminalNotification'
    );
    const notification = mapAiTaskTerminalNotification(
      createEvent({
        failure: {
          origin: 'provider',
          category: 'network',
          context: { providerId: 'deepseek' },
          cause: new Error('Failed to fetch'),
        },
      })
    );

    expect(notification?.message).toContain('DeepSeek');
  });

  it('公共终态把无有效 Provider 映射为登录或配置提示', async () => {
    const { mapAiTaskTerminalNotification } = await import(
      '../aiTaskTerminalNotification'
    );
    const notification = mapAiTaskTerminalNotification(
      createEvent({
        failure: {
          origin: 'provider',
          category: 'configuration',
          code: 'provider_not_configured',
          reason: 'available_providers_empty',
          cause: { code: 'provider_not_configured' },
        },
      })
    );

    expect(notification).toMatchObject({
      code: 'provider_not_configured',
      reason: 'available_providers_empty',
      message: 'Please sign in or configure a valid model provider.',
      action: { id: 'open_settings', label: 'Open Settings' },
    });
  });

  it('Server 路由配置错误保留冻结的能力上下文并指向管理员', async () => {
    const { mapAiTaskTerminalNotification } = await import(
      '../aiTaskTerminalNotification'
    );
    const notification = mapAiTaskTerminalNotification(
      createEvent({
        failure: {
          origin: 'provider',
          category: 'configuration',
          code: 'provider_not_configured',
          reason: 'server_route_unavailable',
          context: {
            requestKey: 'request-1',
            providerId: 'aliyun',
            source: 'server',
            taskType: 'interview-answer',
          },
          cause: { code: 'provider_not_configured' },
        },
      })
    );

    expect(notification).toMatchObject({
      action: { id: 'contact_support' },
      capabilityContext: {
        domain: 'ai',
        providerId: 'aliyun',
        serviceId: 'llm',
        source: 'server',
        normalizedReason: 'server_route_unavailable',
      },
    });
    expect(notification?.message).toContain('admin');
    expect(notification?.message).not.toContain('API key');
  });

  it('没有专用错误码的 Server 鉴权失败也不要求用户检查服务端密钥', async () => {
    const { mapAiTaskTerminalNotification } = await import(
      '../aiTaskTerminalNotification'
    );
    const notification = mapAiTaskTerminalNotification(
      createEvent({
        failure: {
          origin: 'provider',
          category: 'authentication',
          context: {
            requestKey: 'request-1',
            providerId: 'aliyun',
            source: 'server',
            taskType: 'interview-answer',
          },
          cause: { code: 'unauthorized' },
        },
      })
    );

    expect(notification).toMatchObject({
      action: { id: 'contact_support' },
      capabilityContext: {
        domain: 'ai',
        providerId: 'aliyun',
        serviceId: 'llm',
        source: 'server',
      },
    });
    expect(notification?.message).toContain('admin');
    expect(notification?.message).not.toContain('API key');
  });

  it('部分结果和持久化失败使用不会丢失内容的提示', async () => {
    const { mapAiTaskTerminalNotification } = await import(
      '../aiTaskTerminalNotification'
    );

    expect(
      mapAiTaskTerminalNotification(
        createEvent({
          status: 'partial',
          hasUsableResult: true,
          failure: {
            origin: 'lifecycle',
            category: 'timeout',
            cause: { code: 'timeout' },
          },
        })
      )
    ).toMatchObject({
      level: 'warning',
      code: 'ai_partial_result',
      message: expect.stringContaining('已保留部分结果'),
    });
    expect(
      mapAiTaskTerminalNotification(
        createEvent({
          status: 'persistence_failed',
          hasUsableResult: true,
          persistence: 'failed',
        })
      )
    ).toMatchObject({
      level: 'warning',
      code: 'ai_result_not_saved',
      message: expect.stringContaining('尚未保存'),
    });
  });

  it('用户取消后即使保留部分结果也保持静默', async () => {
    const { mapAiTaskTerminalNotification } = await import(
      '../aiTaskTerminalNotification'
    );

    expect(
      mapAiTaskTerminalNotification(
        createEvent({
          status: 'partial',
          hasUsableResult: true,
          failure: {
            origin: 'lifecycle',
            category: 'cancelled',
            cause: { code: 'cancelled' },
          },
        })
      )
    ).toBeNull();
  });

  it('公共终态通知从请求携带的重试上下文生成重试动作', async () => {
    const { mapAiTaskTerminalNotification } = await import(
      '../aiTaskTerminalNotification'
    );

    const notification = mapAiTaskTerminalNotification(
      createEvent({
        status: 'partial',
        hasUsableResult: true,
        failure: {
          origin: 'lifecycle',
          category: 'timeout',
          cause: { code: 'timeout' },
        },
        // 中文：业务只携带重试数据，不能把消息中心操作带入任务服务。
        notificationContext: {
          retryContext: {
            kind: 'ai_request',
            question: '需要重试的问题',
            cardId: 'card-1',
            requestId: 'request-1',
          },
        },
      } as never)
    );

    expect(notification).toMatchObject({
      action: { id: 'retry' },
      retryContext: {
        kind: 'ai_request',
        question: '需要重试的问题',
        requestId: 'request-1',
      },
    });
  });

  it('通知去重包含请求作用域，不覆盖并行会话', async () => {
    const { dispatchAiTaskTerminalNotification } = await import(
      '../aiTaskTerminalNotification'
    );
    const center = new NotificationCenter();
    const failure = {
      origin: 'provider' as const,
      category: 'network' as const,
      cause: new Error('network'),
    };

    dispatchAiTaskTerminalNotification(center, createEvent({ failure }));
    dispatchAiTaskTerminalNotification(
      center,
      createEvent({
        scope: {
          sessionId: 'session-2',
          taskType: 'interview-context-resume',
          target: 'resume',
          requestId: 'request-2',
        },
        failure,
      })
    );

    expect(center.getState().messages).toHaveLength(2);
    center.dispose();
  });

  it('运行时统一消费所有公共终态通知', async () => {
    const { bindAiTaskTerminalNotifications } = await import(
      '../aiTaskTerminalNotification'
    );
    const { createAiTaskUserFacingStateRegistry } = await import(
      '../aiTaskUserFacingState'
    );
    const registry = createAiTaskUserFacingStateRegistry();
    const center = new NotificationCenter();
    const unsubscribe = bindAiTaskTerminalNotifications({
      registry,
      notificationCenter: center,
    });

    registry.publish(createEvent({ status: 'failed' }));
    registry.publish(
      createEvent({
        scope: {
          ...createEvent({}).scope,
          requestId: 'request-adapter',
        },
        status: 'failed',
      })
    );
    unsubscribe();

    expect(center.getState().messages).toHaveLength(1);
    expect(center.getState().history[0].occurrences).toBe(2);
    center.dispose();
  });
});
