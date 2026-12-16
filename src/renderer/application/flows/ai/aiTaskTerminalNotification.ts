import { readAiContextBudgetDiagnostics } from 'lib/ai/context/aiContextBudgetDiagnostics';
import type { NotificationCenter } from 'renderer/application/domain/notification/core/NotificationCenter';
import { normalizeNotificationCapabilityReason } from 'renderer/application/domain/notification/mappings/shared/notificationErrorNormalizer';
import { mapAiErrorToNotification } from 'renderer/application/domain/notification/mappings/shared/notificationMappings';
import type {
  NotificationCapabilityContext,
  NotificationInput,
  NotificationMessage,
} from 'renderer/application/domain/notification/types/notificationTypes';
import { resolveBuiltinAiProviderManifest } from 'shared/providers';

import type {
  AiTaskUserFacingStateRegistry,
  AiTaskUserFacingTerminalEvent,
} from './aiTaskUserFacingState';

export const resolveAiTaskLabel = (
  /** 当前终态所属的稳定任务类型。 */
  taskType: string
): string => {
  if (taskType === 'interview-answer') return 'AI 回答';
  if (taskType === 'interview-context-resume') return '简历提取';
  if (taskType === 'interview-context-job') return '岗位提取';
  if (taskType === 'replay-card-review') return '单卡复盘';
  if (taskType === 'replay-session-review') return '整轮复盘';
  if (taskType === 'review-plan-generation') return '复习计划生成';
  if (taskType === 'review-plan-diagnosis') return '复习计划诊断';
  if (taskType === 'review-plan-adjustment') return '复习计划调整';
  if (taskType.startsWith('interviewer-')) return '面试官复盘';
  return 'AI 任务';
};

const resolveProviderLabel = (
  /** 终态错误信封中的真实 Provider 上下文。 */
  event: AiTaskUserFacingTerminalEvent
): string => {
  const context = event.failure?.context;
  if (context?.provider?.displayName) return context.provider.displayName;
  const providerId = context?.providerId?.toLowerCase();
  const manifestDisplayName = providerId
    ? resolveBuiltinAiProviderManifest(providerId)?.ui.displayName
    : undefined;
  if (manifestDisplayName) return manifestDisplayName;
  if (providerId === 'aliyun' || providerId === 'dashscope') {
    return '阿里云 DashScope';
  }
  if (providerId === 'ollama') return 'Ollama';
  if (providerId === 'openai') return 'OpenAI';
  if (providerId === 'claude' || providerId === 'anthropic') return 'Claude';
  return context?.providerId ?? 'AI 服务';
};

/** 中文：从失败终态的冻结请求上下文生成无凭据内容的通知路由摘要。 */
const resolveCapabilityContext = (
  /** 中文：已确认的 AI 请求失败终态；不从 cause 或原始异常推断路由。 */
  event: AiTaskUserFacingTerminalEvent
): NotificationCapabilityContext => {
  const context = event.failure?.context;
  const providerId = context?.providerId ?? context?.provider?.id;
  const source =
    context?.source === 'server' || context?.source === 'byok'
      ? context.source
      : undefined;
  const normalizedReason =
    normalizeNotificationCapabilityReason(event.failure?.reason) ??
    normalizeNotificationCapabilityReason(event.failure?.code);
  return {
    domain: 'ai',
    serviceId: 'llm',
    ...(providerId ? { providerId } : {}),
    ...(providerId
      ? {
          providerDisplayName:
            context?.provider?.displayName ?? resolveProviderLabel(event),
        }
      : {}),
    ...(source ? { source } : {}),
    ...(normalizedReason ? { normalizedReason } : {}),
  };
};

/** 为同一会话中的任务故障生成稳定去重键，不覆盖其他会话或任务。 */
const buildTerminalDedupeKey = (
  /** 需要映射为消息中心通知的唯一终态。 */
  event: AiTaskUserFacingTerminalEvent
): string =>
  [
    'ai-terminal',
    event.scope.sessionId ?? '-',
    event.scope.taskType,
    event.scope.target ?? '-',
    event.scope.cardId ?? '-',
    event.scope.sessionId ? '-' : event.scope.requestId,
    event.status,
    event.failure?.category ?? '-',
  ].join(':');

/** 将唯一用户终态映射为消息中心输入；静默终态返回 null。 */
export const mapAiTaskTerminalNotification = (
  /** 协调器已经确认的单次用户可见终态。 */
  event: AiTaskUserFacingTerminalEvent
): NotificationInput | null => {
  /** 中文：重试参数随终态事件跨层传递，公共桥接器不反向读取业务输入。 */
  const retryContext = event.notificationContext?.retryContext;
  if (
    event.status === 'completed' ||
    event.status === 'cancelled' ||
    event.status === 'discarded'
  ) {
    return null;
  }
  if (
    event.status === 'partial' &&
    (event.failure?.category === 'cancelled' ||
      event.failure?.category === 'superseded')
  ) {
    return null;
  }

  const taskLabel = resolveAiTaskLabel(event.scope.taskType);
  const dedupeKey = buildTerminalDedupeKey(event);
  const capabilityContext = resolveCapabilityContext(event);
  if (event.failure?.reason === 'provider_context_limit') {
    return {
      level: 'error',
      code: 'ai_provider_context_limit',
      message:
        '服务商提示输入超过模型上下文限制。请减少输入或调整模型设置后重新提问。',
      messageTranslation: { key: 'aiNotifications.providerContextLimit' },
      action: {
        id: 'open_settings',
        label: '打开设置',
        labelTranslation: { key: 'actions.openSettings' },
      },
      capabilityContext,
      dedupeKey,
      ttlMs: null,
    };
  }
  if (event.failure?.reason === 'short_term_context_unavailable') {
    return {
      level: 'error',
      code: 'short_term_context_unavailable',
      message: '短期记忆读取失败，本次问题未发送。请重试。',
      messageTranslation: {
        key: 'aiNotifications.shortTermContextUnavailable',
      },
      dedupeKey,
      ttlMs: null,
      ...(retryContext
        ? {
            action: {
              id: 'retry' as const,
              label: '重试',
              labelTranslation: { key: 'actions.retry' },
            },
            retryContext,
          }
        : {}),
    };
  }
  if (event.failure?.code === 'ai_context_budget_exceeded') {
    const budget = readAiContextBudgetDiagnostics(event.failure.cause);
    const constraintLabel =
      budget?.limitingFactor === 'input_budget'
        ? '输入预算'
        : budget?.limitingFactor === 'context_window'
          ? '自定义上下文窗口'
          : '模型上下文窗口';
    const diagnosticText = budget
      ? `当前受${constraintLabel}限制：${budget.estimateScope === 'core_input' ? '核心输入' : '完整请求文本'}估算 ${budget.requiredTokens} Token，可用输入 ${budget.budgetTokens} Token。`
      : '';
    return {
      level: 'error',
      code: 'ai_context_budget_exceeded',
      message: `${taskLabel}的完整输入超过可用上下文窗口。${diagnosticText}请减少输入，或在设置中调整输入/窗口限制、降低生成上限后重试；核心内容未被截断，本次未发起 AI 请求。`,
      messageTranslation: budget
        ? {
            key: 'aiNotifications.contextBudgetExceededWithDetails',
            params: {
              requiredTokens: budget.requiredTokens,
              budgetTokens: budget.budgetTokens,
              limit: {
                key:
                  budget.limitingFactor === 'input_budget'
                    ? 'aiNotifications.inputBudgetLimit'
                    : budget.limitingFactor === 'context_window'
                      ? 'aiNotifications.customWindowLimit'
                      : 'aiNotifications.modelWindowLimit',
              },
              scope: {
                key:
                  budget.estimateScope === 'core_input'
                    ? 'aiNotifications.coreInput'
                    : 'aiNotifications.fullRequestText',
              },
            },
          }
        : { key: 'aiNotifications.contextBudgetExceeded' },
      action: {
        id: 'open_settings',
        label: '打开设置',
        labelTranslation: { key: 'actions.openSettings' },
      },
      capabilityContext,
      dedupeKey,
      ttlMs: null,
    };
  }
  if (event.failure?.reason === 'generation_limit_unsupported') {
    return {
      level: 'error',
      code: 'capability_unavailable',
      reason: 'generation_limit_unsupported',
      message: `${taskLabel}所选模型无法执行思考与回答合计的生成上限。请在设置中选择支持该限制的模型；本次未发起 AI 请求。`,
      action: { id: 'open_settings', label: '打开设置' },
      capabilityContext,
      dedupeKey,
      ttlMs: null,
    };
  }
  if (event.failure?.code === 'ai_generation_limit_reached') {
    return {
      level: event.hasUsableResult ? 'warning' : 'error',
      code: 'ai_generation_limit_reached',
      message: event.hasUsableResult
        ? `${taskLabel}达到生成上限，已保留可用结果。可在设置中提高生成上限后重试。`
        : `${taskLabel}达到生成上限，但没有可用内容。请在设置中调整生成上限或模型后重试。`,
      action: { id: 'open_settings', label: '打开设置' },
      capabilityContext,
      dedupeKey,
      ttlMs: null,
    };
  }
  if (event.status === 'persistence_failed') {
    return {
      level: 'warning',
      code: 'ai_result_not_saved',
      reason: 'persistence_failed',
      message: `${taskLabel}结果已生成，但尚未保存。`,
      ttlMs: null,
      dedupeKey,
    };
  }

  if (event.status === 'partial') {
    const reason = event.failure?.category ?? 'partial';
    const causeText =
      reason === 'timeout'
        ? '请求超时'
        : reason === 'network'
          ? '连接中断'
          : reason === 'cancelled'
            ? '生成已停止'
            : '生成未完整结束';
    return {
      level: 'warning',
      code: 'ai_partial_result',
      reason,
      message: event.failure
        ? `${taskLabel}${causeText}，已保留部分结果。`
        : `${taskLabel}内容不完整，已保留有效内容。`,
      ttlMs: 8_000,
      dedupeKey,
      ...(retryContext
        ? {
            action: { id: 'retry' as const, label: '重试' },
            retryContext,
          }
        : {}),
    };
  }

  // 复用既有的结构化产品通知矩阵；这里只传递已归一化的 code/reason，禁止读取原始错误文本。
  if (
    event.failure?.code === 'provider_not_configured' ||
    event.failure?.code === 'provider_source_not_selected'
  ) {
    const mapped = mapAiErrorToNotification(
      {
        code: event.failure.code,
        ...(event.failure.reason ? { reason: event.failure.reason } : {}),
      },
      capabilityContext
    );
    if (mapped) {
      return {
        ...mapped,
        // 旧 QA 终态通知已经按错误级别展示；迁移只改变事实来源，不改变页面语义。
        ...(event.failure.code === 'provider_not_configured'
          ? { level: 'error' as const }
          : {}),
        dedupeKey,
        ...(retryContext ? { retryContext } : {}),
      };
    }
  }

  const category = event.failure?.category ?? 'unknown';
  const providerLabel = resolveProviderLabel(event);
  if (category === 'configuration' || category === 'authentication') {
    const mapped = mapAiErrorToNotification(
      {
        code: 'provider_not_configured',
        reason: event.failure?.reason ?? event.failure?.code ?? category,
      },
      capabilityContext
    );
    if (mapped) {
      return {
        ...mapped,
        level: 'error',
        dedupeKey,
        ...(retryContext ? { retryContext } : {}),
      };
    }
  }

  const messages: Record<string, string> = {
    configuration: `${providerLabel}配置不可用，请检查服务商和模型设置。`,
    authentication: `${providerLabel}鉴权失败，请检查密钥或登录状态。`,
    network: `${providerLabel}网络请求失败，请检查网络连接后重试。`,
    rate_limit: `${providerLabel}请求受限，请稍后重试。`,
    timeout: `${taskLabel}请求超时，请重试或调整超时设置。`,
    invalid_result: `${taskLabel}返回结果无效，请重试。`,
    persistence: `${taskLabel}结果未能保存。`,
    unknown: `${taskLabel}失败，请重试。`,
  };
  return {
    level: 'error',
    code:
      category === 'network'
        ? 'ai_provider_network_error'
        : `ai_${category}_error`,
    reason: category,
    message: messages[category] ?? messages.unknown,
    ttlMs: null,
    dedupeKey,
    capabilityContext,
    ...(retryContext
      ? {
          action: { id: 'retry' as const, label: '重试' },
          retryContext,
        }
      : {}),
  };
};

/** 把唯一用户终态发送到消息中心；静默终态不产生消息。 */
export const dispatchAiTaskTerminalNotification = (
  /** Renderer 中唯一的消息中心；未注入时保持无副作用。 */
  notificationCenter: NotificationCenter | undefined,
  /** 协调器发布的单次用户可见终态。 */
  event: AiTaskUserFacingTerminalEvent
): NotificationMessage | null => {
  // 同一资料提取重新成功后移除已解决的活动错误，历史仍保留。
  if (
    notificationCenter &&
    event.status === 'completed' &&
    event.persistence === 'succeeded' &&
    (event.scope.taskType === 'interview-context-resume' ||
      event.scope.taskType === 'interview-context-job')
  ) {
    const prefix = `${[
      'ai-terminal',
      event.scope.sessionId ?? '-',
      event.scope.taskType,
      event.scope.target ?? '-',
      event.scope.cardId ?? '-',
    ].join(':')}:`;
    for (const message of notificationCenter.getState().messages) {
      if (
        message.dedupeKey.startsWith(prefix) &&
        message.code === 'ai_invalid_result_error'
      )
        notificationCenter.dismiss(message.id);
    }
  }
  const notification = mapAiTaskTerminalNotification(event);
  if (!notification || !notificationCenter) return null;
  return notificationCenter.notify({
    ...notification,
    ...(event.scope.sessionId && !notification.secondaryAction
      ? {
          secondaryAction: {
            id: 'open_session' as const,
            label: '前往处理',
            labelTranslation: { key: 'actions.openSession' },
            sessionId: event.scope.sessionId,
          },
        }
      : {}),
  });
};

/** 将公共唯一终态绑定到消息中心；通知桥接器是唯一消息入口。 */
export const bindAiTaskTerminalNotifications = (input: {
  /** 中文：Renderer 全部 AI 任务共享的用户终态注册表。 */
  registry: AiTaskUserFacingStateRegistry;
  /** 中文：Renderer 唯一消息中心。 */
  notificationCenter: NotificationCenter;
}): (() => void) =>
  input.registry.subscribeTerminal(event => {
    dispatchAiTaskTerminalNotification(input.notificationCenter, event);
  });
