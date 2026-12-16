// Notification action handlers and reauth signal sync for MainScreen.
import type { MutableRefObject } from 'react';

import { runNotificationNavigation } from 'renderer/application/domain/notification/core/notificationNavigation';
import { resolveWebPurchaseUrl } from 'renderer/application/domain/notification/mappings/shared/notificationActionUrls';
import { getClientConfigSnapshot } from 'renderer/application/runtime/bootstrap/clientConfigRuntime';
import type { NotificationHostActionInput } from 'renderer/shared/ui/NotificationHost/NotificationHost';
import type { SettingsNavigationTarget } from 'shared/settingsNavigationTarget';

import type {
  AiRetryContext,
  InterviewUserAction,
} from 'renderer/application/types/InterviewApplicationTypes';
import type { AuthSessionStateModel } from 'renderer/features/auth';
import type { UseNotificationState } from 'renderer/features/interview/hooks/useNotificationState';
import type { SttProviderId } from 'shared/stt/types';
import type { MainScreenState } from '../../hooks/main/useMainScreenState';

const REAUTH_NOTIFICATION_SIGNALS = new Set([
  'session_invalid',
  'token_expired',
  'token_invalid',
  'session_revoked',
  'refresh_reused',
  'token_revoked',
  'unauthorized',
  'expired_code',
]);

const STT_RETRY_REASON_SIGNALS = new Set([
  'capture_no_source',
  'capture_unavailable',
  'capture_not_readable',
  'capture_device_not_found',
  'capture_overconstrained',
  'capture_start_failed',
  'capture_unknown',
  'empty_audio',
]);

const shouldRetrySttStartFromRetryAction = (
  message: UseNotificationState['messages'][number] | undefined
): boolean => {
  if (!message) {
    return false;
  }
  if (message.code !== 'retryable') {
    return false;
  }
  const reason = (message.reason ?? '').toLowerCase();
  if (!reason) {
    return false;
  }
  return STT_RETRY_REASON_SIGNALS.has(reason) || reason.startsWith('capture_');
};

const resolveNotificationRetryContext = (
  message: UseNotificationState['messages'][number] | undefined,
  viewState: MainScreenState['viewState']
):
  | {
      question: string;
      cardId?: string;
      retryContext?: AiRetryContext;
    }
  | 'stale'
  | null => {
  const retryContext = (
    message as
      | {
          retryContext?: {
            kind?: unknown;
            question?: unknown;
            cardId?: unknown;
            requestId?: unknown;
            generation?: unknown;
            providerId?: unknown;
            model?: unknown;
            source?: unknown;
            sessionId?: unknown;
            clientTraceId?: unknown;
          };
        }
      | undefined
  )?.retryContext;
  if (retryContext?.kind !== 'ai_request') {
    return null;
  }
  if (typeof retryContext.question !== 'string') {
    return null;
  }
  const question = retryContext.question.trim();
  if (!question) {
    return null;
  }
  if (
    typeof retryContext.cardId === 'string' &&
    retryContext.cardId.trim() &&
    Array.isArray(viewState.cards?.all) &&
    !viewState.cards.all.some(card => card.cardId === retryContext.cardId)
  ) {
    return 'stale' as const;
  }
  const hasGeneration = typeof retryContext.generation === 'number';
  const hasLegacyRequestId =
    !hasGeneration &&
    typeof retryContext.requestId === 'string' &&
    retryContext.requestId.trim();
  if (
    (hasGeneration || hasLegacyRequestId) &&
    typeof retryContext.cardId === 'string' &&
    retryContext.cardId.trim()
  ) {
    const cardState = viewState.taskStateByCardId?.get(retryContext.cardId);
    if (!cardState) {
      return 'stale' as const;
    }
    const generation =
      cardState && 'generation' in cardState ? cardState.generation : undefined;
    const expectedGeneration = hasGeneration
      ? retryContext.generation
      : Number(retryContext.requestId);
    if (typeof generation === 'number' && generation !== expectedGeneration) {
      return 'stale' as const;
    }
  }
  const replayBinding: {
    providerId?: string;
    model?: string;
    source?: 'interview' | 'replay';
    sessionId?: string;
    clientTraceId?: string;
  } = {};
  if (
    typeof retryContext.providerId === 'string' &&
    retryContext.providerId.trim()
  ) {
    replayBinding.providerId = retryContext.providerId;
  }
  if (typeof retryContext.model === 'string' && retryContext.model.trim()) {
    replayBinding.model = retryContext.model;
  }
  if (retryContext.source === 'interview' || retryContext.source === 'replay') {
    replayBinding.source = retryContext.source;
  }
  if (
    typeof retryContext.sessionId === 'string' &&
    retryContext.sessionId.trim()
  ) {
    replayBinding.sessionId = retryContext.sessionId;
  }
  if (
    typeof retryContext.clientTraceId === 'string' &&
    retryContext.clientTraceId.trim()
  ) {
    replayBinding.clientTraceId = retryContext.clientTraceId;
  }
  const hasReplayBinding = Object.keys(replayBinding).length > 0;
  return {
    question,
    cardId:
      typeof retryContext.cardId === 'string' && retryContext.cardId.trim()
        ? retryContext.cardId
        : undefined,
    ...(hasReplayBinding ? { retryContext: replayBinding } : {}),
  };
};

export const createMainNotificationActionHandler = (deps: {
  app: typeof window.App | undefined;
  notificationState: UseNotificationState;
  setActiveModal: (value: MainScreenState['activeModal']) => void;
  /** 中文：打开设置整页并携带定位目标；不修改任何能力 Binding。 */
  openSettings: (
    /** 中文：已清洗的定位目标；不修改任何能力 Binding。 */
    target?: SettingsNavigationTarget | null
  ) => void;
  /** 中文：从通知中心打开由应用壳托管的本地模型选择器。 */
  openLocalModels?: () => void;
  /** 中文：跳转到记录关联的会话。 */
  openSession?: (sessionId: string) => Promise<boolean>;
  viewState: MainScreenState['viewState'];
  replayOverlayViewState: MainScreenState['replayState']['overlayViewState'];
  handleUserAction: MainScreenState['handleUserAction'];
  /** 中文：复盘 QA 重试必须回到卡片级控制器，避免误入旧的全局请求入口。 */
  onReplayOverlayAction?: MainScreenState['replayState']['onOverlayAction'];
  requestMicPermission: () => void;
  getCurrentSttProviderId?: () => SttProviderId | null;
  requestSttMacosAuthorization?: () => void;
}) => {
  const retrySttStart = (messageId: string): void => {
    // 中文：权限检查、设备检查和错误通知统一由公共 STT 启动链负责。
    // 中文：通知层只转发用户意图，不能基于旧快照提前阻断或伪造成功状态。
    void deps.handleUserAction({ type: 'STT_START' });
    deps.notificationState.dismiss(messageId);
  };

  return (input: NotificationHostActionInput): void => {
    const message = deps.notificationState.messages.find(
      item => item.id === input.messageId
    );
    const history = deps.notificationState.history?.find(
      item => item.id === input.messageId
    );
    const record = message ?? history;
    const selectedAction = [record?.action, record?.secondaryAction].find(
      action => action?.id === input.actionId
    );
    // 中文：历史只允许原记录中的安全导航动作，不执行已经过期的重试或授权。
    if (!message) {
      if (
        !selectedAction ||
        ![
          'go_login',
          'open_settings',
          'open_local_models',
          'open_session',
          'open_web_purchase',
          'contact_support',
        ].includes(input.actionId)
      )
        return;
    }
    if (input.actionId === 'open_session') {
      if (selectedAction?.sessionId && deps.openSession) {
        void deps.openSession(selectedAction.sessionId).then(opened => {
          if (opened && history)
            deps.notificationState.markRead(input.messageId);
        });
      }
      return;
    }
    if (history) deps.notificationState.markRead(input.messageId);
    if (
      runNotificationNavigation(
        selectedAction ?? { id: input.actionId, label: '' },
        {
          openSettings: deps.openSettings,
          openExternal: url => {
            void window.App.external.openExternal(url);
          },
          contactSupport: () => deps.setActiveModal('about'),
          purchaseUrl:
            input.actionId === 'open_web_purchase'
              ? resolveWebPurchaseUrl()
              : null,
          onPurchaseUnavailable: () =>
            deps.app?.logger?.warn('notification.purchase_url_unavailable', {
              source: getClientConfigSnapshot().source,
            }),
        }
      )
    ) {
      deps.notificationState.dismiss(input.messageId);
    } else if (input.actionId === 'open_screen_capture_settings') {
      void window.App?.authorization?.authorize({ lane: 'screen_capture' });
      deps.notificationState.dismiss(input.messageId);
    } else if (input.actionId === 'open_local_models') {
      if (!deps.openLocalModels) return;
      deps.openLocalModels();
      if (message) deps.notificationState.dismiss(input.messageId);
    } else if (input.actionId === 'retry') {
      if (shouldRetrySttStartFromRetryAction(message)) {
        retrySttStart(input.messageId);
        return;
      }
      const retryContext = resolveNotificationRetryContext(
        message,
        deps.viewState
      );
      if (retryContext === 'stale') {
        deps.app?.logger?.info('notification.retry_stale_context', {
          code: message?.code ?? 'unknown',
          reason: message?.reason ?? null,
        });
        return;
      }
      if (retryContext) {
        const retryAction: InterviewUserAction = {
          type: 'AI_REQUEST_ANSWER',
          question: retryContext.question,
          cardId: retryContext.cardId,
        };
        if (retryContext.retryContext) {
          retryAction.retryContext = retryContext.retryContext;
        }
        if (
          retryContext.retryContext?.source === 'replay' &&
          deps.onReplayOverlayAction
        ) {
          void deps.onReplayOverlayAction(retryAction).then(
            () => {
              deps.notificationState.dismiss(input.messageId);
            },
            error => {
              deps.app?.logger?.warn('notification.replay_retry_failed', {
                error,
              });
            }
          );
          return;
        }
        deps.handleUserAction(retryAction);
        deps.notificationState.dismiss(input.messageId);
        return;
      }
      const code = message?.code ?? 'unknown';
      const reason = message?.reason ?? null;
      deps.app?.logger?.info('notification.retry_deferred', {
        code,
        reason,
      });
    } else if (input.actionId === 'request_stt_permission') {
      deps.requestMicPermission();
      if (deps.getCurrentSttProviderId?.() === 'macos') {
        deps.requestSttMacosAuthorization?.();
      }
    } else if (input.actionId === 'retry_stt_start') {
      retrySttStart(input.messageId);
    }
  };
};

export const syncMainReauthNotifications = (input: {
  notificationState: UseNotificationState;
  handledReauthMessageIds: MutableRefObject<Set<string>>;
  authSession: AuthSessionStateModel;
}) => {
  const visibleMessageIds = new Set(
    input.notificationState.messages.map(item => item.id)
  );
  for (const handledId of input.handledReauthMessageIds.current) {
    if (!visibleMessageIds.has(handledId)) {
      input.handledReauthMessageIds.current.delete(handledId);
    }
  }
  for (const message of input.notificationState.messages) {
    if (input.handledReauthMessageIds.current.has(message.id)) {
      continue;
    }
    const signalCode = message.code.toLowerCase();
    const signalReason = message.reason?.toLowerCase();
    const shouldRequireReauth =
      REAUTH_NOTIFICATION_SIGNALS.has(signalCode) ||
      (signalReason ? REAUTH_NOTIFICATION_SIGNALS.has(signalReason) : false);
    if (!shouldRequireReauth) {
      continue;
    }
    input.handledReauthMessageIds.current.add(message.id);
    void input.authSession.clearSession();
  }
};
