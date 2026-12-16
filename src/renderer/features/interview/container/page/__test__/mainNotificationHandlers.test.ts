// @vitest-environment jsdom
// Tests for MainScreen notification action handlers.
import { describe, expect, it, vi } from 'vitest';

import { createMainNotificationActionHandler } from '../mainNotificationHandlers';
import * as navigation from '../mainNotifications';
import type { NotificationMessage, NotificationHistoryRecord } from 'renderer/application/domain/notification/types/notificationTypes';

const notify = vi.fn();

vi.mock('renderer/application/runtime/bootstrap/notificationRuntime', () => ({
  getNotificationRuntime: () => ({
    center: {
      notify,
    },
  }),
}));

const createDeps = () => {
  const dismiss = vi.fn();
  const handleUserAction = vi.fn();
  const onReplayOverlayAction = vi.fn().mockResolvedValue(undefined);
  const requestMicPermission = vi.fn();
  const requestSttMacosAuthorization = vi.fn();
  const openSettings = vi.fn();
  const openLocalModels = vi.fn();
  const messages: NotificationMessage[] = [
    {
      id: 'n1',
      level: 'warning',
      code: 'permission_denied',
      reason: 'capture_permission_denied',
      message: '语音识别权限未开启，请先授权后再启动 STT。',
      action: {
        id: 'request_stt_permission',
        label: '去授权',
      },
      secondaryAction: {
        id: 'retry_stt_start',
        label: '重试启动',
      },
      ttlMs: null,
      dedupeKey: 'product:retryable_network:stt:permission',
      createdAt: 1,
    },
  ];

  return {
    dismiss,
    handleUserAction,
    onReplayOverlayAction,
    requestMicPermission,
    requestSttMacosAuthorization,
    openSettings,
    openLocalModels,
    deps: {
      app: {
        authorization: {
          detect: vi.fn(),
        },
      } as unknown as typeof window.App,
      notificationState: {
        messages,
        history: [] as NotificationHistoryRecord[],
        markRead: vi.fn(),
        dismiss,
        pauseAutoDismiss: vi.fn(),
        resumeAutoDismiss: vi.fn(),
      },
      setActiveModal: vi.fn(),
      openSettings,
      openLocalModels,
      viewState: {
        status: 'idle',
        stt: { status: 'idle' },
        ai: { status: 'idle' },
      },
      replayOverlayViewState: {
        mode: 'default',
      },
      handleUserAction,
      onReplayOverlayAction,
      requestMicPermission,
      getCurrentSttProviderId: () => 'macos',
      requestSttMacosAuthorization,
    },
  };
};

describe('mainNotificationHandlers', () => {
  it('关联会话未能打开时保留通知未读', async () => {
    const { deps } = createDeps();
    deps.notificationState.messages = [];
    deps.notificationState.history = [{ id: 'old', level: 'error', code: 'failed', message: '失败', createdAt: 1, dedupeKey: 'old', read: false, occurrences: 1, action: { id: 'open_session', label: '前往处理', sessionId: 'session-1' } }];
    createMainNotificationActionHandler({ ...deps, openSession: vi.fn().mockResolvedValue(false) } as never)({ messageId: 'old', actionId: 'open_session' });
    await Promise.resolve();
    expect(deps.notificationState.markRead).not.toHaveBeenCalled();
  });
  it('打开模拟面试通知时切回面试者模式', async () => {
    expect(typeof navigation.createNotificationSessionOpener).toBe('function');
    const setMode = vi.fn();
    const selectSession = vi.fn().mockResolvedValue(undefined);
    const open = navigation.createNotificationSessionOpener({
      service: { selectSession, getViewState: () => ({ selectedSession: { id: 'mock-1', metadata: { kind: 'mock' } } }) },
      interviewMode: 'interviewer', modeLocked: false, setMode, onUnavailable: vi.fn(),
    });
    await open('mock-1');
    expect(setMode).toHaveBeenCalledWith('interviewee');
  });
  it('历史记录的会话入口使用原会话标识导航', () => {
    const { deps } = createDeps();
    const openSession = vi.fn().mockResolvedValue(true);
    deps.notificationState.messages = [];
    deps.notificationState.history = [{ id: 'old', level: 'error', code: 'failed', message: '失败', createdAt: 1, dedupeKey: 'old', read: false, occurrences: 1, action: { id: 'open_session', label: '前往处理', sessionId: 'session-1' } }];
    createMainNotificationActionHandler({ ...deps, openSession } as never)({ messageId: 'old', actionId: 'open_session' });
    expect(openSession).toHaveBeenCalledWith('session-1');
  });
  it('marks history read even when its active reminder still exists', () => {
    const { deps } = createDeps();
    deps.notificationState.history = [{ ...deps.notificationState.messages[0], read: false, occurrences: 1, action: { id: 'open_settings', label: '设置' } }];
    createMainNotificationActionHandler(deps as never)({ messageId: 'n1', actionId: 'open_settings' });
    expect(deps.notificationState.markRead).toHaveBeenCalledWith('n1');
  });
  it('routes dismissed history to its frozen settings target without replaying a request', () => {
    const { deps, openSettings, handleUserAction } = createDeps();
    deps.notificationState.history = [{ ...deps.notificationState.messages[0],
      read: false, occurrences: 1,
      action: { id: 'open_settings', label: '设置', settingsTarget: { section: 'provider', domain: 'embedding', providerId: 'dashscope' } },
      secondaryAction: undefined,
    }];
    deps.notificationState.messages = [];
    const handler = createMainNotificationActionHandler(deps as never);
    handler({ messageId: 'n1', actionId: 'open_settings' });
    expect(openSettings).toHaveBeenCalledWith({ section: 'provider', domain: 'embedding', providerId: 'dashscope' });
    expect(deps.notificationState.markRead).toHaveBeenCalledWith('n1');
    handler({ messageId: 'n1', actionId: 'retry_stt_start' });
    expect(handleUserAction).not.toHaveBeenCalled();
  });
  it('opens the targeted provider section from a capability notification', () => {
    const { deps, dismiss, openSettings } = createDeps();
    deps.notificationState.messages = [
      {
        ...deps.notificationState.messages[0],
        action: {
          id: 'open_settings',
          label: '打开设置',
          settingsTarget: {
            section: 'provider',
            domain: 'stt',
            providerId: 'tencent-asr',
            serviceId: 'tencent-realtime',
          },
        },
      },
    ];
    const handler = createMainNotificationActionHandler(deps as never);

    handler({ messageId: 'n1', actionId: 'open_settings' });

    expect(openSettings).toHaveBeenCalledWith({
      section: 'provider',
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-realtime',
    });
    expect(deps.setActiveModal).not.toHaveBeenCalled();
    expect(dismiss).toHaveBeenCalledWith('n1');
    expect(deps.handleUserAction).not.toHaveBeenCalled();
  });

  it('opens the local model picker from the first-run notification action', () => {
    const { deps, dismiss, openLocalModels } = createDeps();
    deps.notificationState.messages = [
      {
        ...deps.notificationState.messages[0],
        code: 'local_models_first_run',
        action: { id: 'open_local_models', label: '查看可选功能' },
      },
    ];
    const handler = createMainNotificationActionHandler(deps as never);

    handler({ messageId: 'n1', actionId: 'open_local_models' });

    expect(openLocalModels).toHaveBeenCalledOnce();
    expect(dismiss).toHaveBeenCalledWith('n1');
    expect(deps.openSettings).not.toHaveBeenCalled();
    expect(deps.handleUserAction).not.toHaveBeenCalled();
  });

  it('falls back to provider settings overview when a target is invalid', () => {
    const { deps, openSettings } = createDeps();
    deps.notificationState.messages = [
      {
        ...deps.notificationState.messages[0],
        action: {
          id: 'open_settings',
          label: '打开设置',
          settingsTarget: { section: 'missing' } as never,
        },
      },
    ];
    const handler = createMainNotificationActionHandler(deps as never);

    handler({ messageId: 'n1', actionId: 'open_settings' });

    expect(openSettings).toHaveBeenCalledWith({
      section: 'provider',
    });
  });

  it('requests permission without dismissing notification', () => {
    const {
      deps,
      dismiss,
      requestMicPermission,
      requestSttMacosAuthorization,
    } = createDeps();
    const handler = createMainNotificationActionHandler(deps as never);

    handler({
      messageId: 'n1',
      actionId: 'request_stt_permission',
    });

    expect(requestMicPermission).toHaveBeenCalledTimes(1);
    expect(requestSttMacosAuthorization).toHaveBeenCalledTimes(1);
    expect(dismiss).not.toHaveBeenCalled();
  });

  it('retries stt start through the public flow and dismisses the old notification', async () => {
    const { deps, dismiss, handleUserAction } = createDeps();
    const detect = deps.app?.authorization?.detect as ReturnType<typeof vi.fn>;
    const handler = createMainNotificationActionHandler(deps as never);

    handler({
      messageId: 'n1',
      actionId: 'retry_stt_start',
    });

    await Promise.resolve();
    await Promise.resolve();

    expect(handleUserAction).toHaveBeenCalledWith({ type: 'STT_START' });
    expect(dismiss).toHaveBeenCalledWith('n1');
    expect(detect).not.toHaveBeenCalled();
  });

  it('lets the public flow report permission failures instead of prechecking in the notification layer', async () => {
    notify.mockReset();
    const { deps, dismiss, handleUserAction } = createDeps();
    const detect = deps.app?.authorization?.detect as ReturnType<typeof vi.fn>;
    detect
      .mockResolvedValueOnce({
        globalMic: { status: 'denied' },
        resultCode: 'needs_attention',
      })
      .mockResolvedValueOnce({
        providerSpeech: { speechStatus: 'denied' },
        resultCode: 'needs_attention',
      });
    const handler = createMainNotificationActionHandler(deps as never);

    handler({
      messageId: 'n1',
      actionId: 'retry_stt_start',
    });

    await Promise.resolve();
    await Promise.resolve();

    expect(handleUserAction).toHaveBeenCalledWith({ type: 'STT_START' });
    expect(dismiss).toHaveBeenCalledWith('n1');
    expect(notify).not.toHaveBeenCalled();
    expect(detect).not.toHaveBeenCalled();
  });

  it('supports full permission recovery flow for retry start', async () => {
    notify.mockReset();
    const {
      deps,
      dismiss,
      handleUserAction,
      requestMicPermission,
      requestSttMacosAuthorization,
    } = createDeps();
    const detect = deps.app?.authorization?.detect as ReturnType<typeof vi.fn>;
    const handler = createMainNotificationActionHandler(deps as never);

    handler({
      messageId: 'n1',
      actionId: 'retry_stt_start',
    });
    await Promise.resolve();
    await Promise.resolve();

    expect(handleUserAction).toHaveBeenCalledWith({ type: 'STT_START' });
    expect(dismiss).toHaveBeenCalledWith('n1');
    expect(notify).not.toHaveBeenCalled();

    handler({
      messageId: 'n1',
      actionId: 'request_stt_permission',
    });

    expect(requestMicPermission).toHaveBeenCalledTimes(1);
    expect(requestSttMacosAuthorization).toHaveBeenCalledTimes(1);
    expect(dismiss).toHaveBeenCalledTimes(1);

    handler({
      messageId: 'n1',
      actionId: 'retry_stt_start',
    });
    await Promise.resolve();
    await Promise.resolve();

    expect(handleUserAction).toHaveBeenCalledTimes(2);
    expect(handleUserAction).toHaveBeenNthCalledWith(2, { type: 'STT_START' });
    expect(dismiss).toHaveBeenCalledTimes(2);
    expect(detect).not.toHaveBeenCalled();
  });

  it('does not inspect provider speech in the notification layer for any provider', async () => {
    const { deps, dismiss, handleUserAction } = createDeps();
    deps.getCurrentSttProviderId = () => 'openai';
    const detect = deps.app?.authorization?.detect as ReturnType<typeof vi.fn>;

    const handler = createMainNotificationActionHandler(deps as never);

    handler({
      messageId: 'n1',
      actionId: 'retry_stt_start',
    });

    await Promise.resolve();
    await Promise.resolve();

    expect(handleUserAction).toHaveBeenCalledWith({ type: 'STT_START' });
    expect(dismiss).toHaveBeenCalledWith('n1');
    expect(detect).not.toHaveBeenCalled();
  });

  it('does not request macos speech authorization when stt selection is cleared', () => {
    const {
      deps,
      dismiss,
      requestMicPermission,
      requestSttMacosAuthorization,
    } = createDeps();
    deps.getCurrentSttProviderId = () => null as never;
    const handler = createMainNotificationActionHandler(deps as never);

    handler({
      messageId: 'n1',
      actionId: 'request_stt_permission',
    });

    expect(requestMicPermission).toHaveBeenCalledTimes(1);
    expect(requestSttMacosAuthorization).not.toHaveBeenCalled();
    expect(dismiss).not.toHaveBeenCalled();
  });

  it('routes retry action to stt restart for stt capture failures instead of ai replay', async () => {
    const { deps, dismiss, handleUserAction } = createDeps();
    deps.notificationState.messages = [
      {
        id: 'n1',
        level: 'info',
        code: 'retryable',
        reason: 'capture_device_not_found',
        message: '未找到所选输入设备，请检查设备连接后重试。',
        action: {
          id: 'retry',
          label: '重试',
        },
        secondaryAction: {
          id: 'retry_stt_start',
          label: '重试启动',
        },
        ttlMs: null,
        dedupeKey: 'product:retryable_network:stt:capture_device_not_found',
        createdAt: 1,
      },
    ] as never;
    deps.viewState = {
      status: 'idle',
      stt: { status: 'idle' },
      ai: {
        status: 'idle',
        question: 'Should not replay AI question on stt retry',
      },
    } as never;
    const detect = deps.app?.authorization?.detect as ReturnType<typeof vi.fn>;
    const handler = createMainNotificationActionHandler(deps as never);

    handler({
      messageId: 'n1',
      actionId: 'retry',
    });

    await Promise.resolve();
    await Promise.resolve();

    expect(handleUserAction).toHaveBeenCalledWith({ type: 'STT_START' });
    expect(handleUserAction).not.toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'AI_REQUEST_ANSWER',
      })
    );
    expect(dismiss).toHaveBeenCalledWith('n1');
    expect(detect).not.toHaveBeenCalled();
  });

  it('uses retry context attached to the notification instead of current view state', () => {
    const { deps, dismiss, handleUserAction } = createDeps();
    deps.notificationState.messages = [
      {
        id: 'n1',
        level: 'info',
        code: 'retryable',
        reason: 'network_unreachable',
        message: '请求失败，请稍后重试。',
        action: {
          id: 'retry',
          label: '重试',
        },
        ttlMs: null,
        dedupeKey: 'product:retryable_network:ai',
        createdAt: 1,
        retryContext: {
          kind: 'ai_request',
          question: 'Original failed question',
          cardId: 'card-original',
          clientTraceId: 'client-original',
        },
      },
    ] as never;
    deps.viewState = {
      status: 'idle',
      stt: { status: 'idle' },
      ai: {
        status: 'generated',
        question: 'Current unrelated question',
        cardId: 'card-current',
      },
    } as never;
    const handler = createMainNotificationActionHandler(deps as never);

    handler({
      messageId: 'n1',
      actionId: 'retry',
    });

    expect(handleUserAction).toHaveBeenCalledWith({
      type: 'AI_REQUEST_ANSWER',
      question: 'Original failed question',
      cardId: 'card-original',
      retryContext: {
        clientTraceId: 'client-original',
      },
    });
    expect(dismiss).toHaveBeenCalledWith('n1');
  });

  it('does not replay AI retry when notification has no retry context', () => {
    const { deps, dismiss, handleUserAction } = createDeps();
    deps.notificationState.messages = [
      {
        id: 'n1',
        level: 'info',
        code: 'retryable',
        reason: 'network_unreachable',
        message: '请求失败，请稍后重试。',
        action: {
          id: 'retry',
          label: '重试',
        },
        ttlMs: null,
        dedupeKey: 'product:retryable_network:ai',
        createdAt: 1,
      },
    ] as never;
    deps.viewState = {
      status: 'idle',
      stt: { status: 'idle' },
      ai: {
        status: 'generated',
        question: 'Current unrelated question',
        cardId: 'card-current',
      },
    } as never;
    const handler = createMainNotificationActionHandler(deps as never);

    handler({
      messageId: 'n1',
      actionId: 'retry',
    });

    expect(handleUserAction).not.toHaveBeenCalled();
    expect(dismiss).not.toHaveBeenCalledWith('n1');
  });

  it('passes provider and session retry context when replaying a notification retry', () => {
    const { deps, dismiss, handleUserAction } = createDeps();
    deps.notificationState.messages = [
      {
        id: 'n1',
        level: 'info',
        code: 'retryable',
        reason: 'network_unreachable',
        message: '请求失败，请稍后重试。',
        action: {
          id: 'retry',
          label: '重试',
        },
        ttlMs: null,
        dedupeKey: 'product:retryable_network:ai',
        createdAt: 1,
        retryContext: {
          kind: 'ai_request',
          question: 'Original failed question',
          cardId: 'card-original',
          clientTraceId: 'client-original',
          providerId: 'openai',
          model: 'gpt-4o-mini',
          source: 'interview',
          sessionId: 'session-original',
        },
      },
    ] as never;
    deps.viewState = {
      status: 'idle',
      stt: { status: 'idle' },
      ai: { status: 'idle' },
    } as never;
    const handler = createMainNotificationActionHandler(deps as never);

    handler({
      messageId: 'n1',
      actionId: 'retry',
    });

    expect(handleUserAction).toHaveBeenCalledWith({
      type: 'AI_REQUEST_ANSWER',
      question: 'Original failed question',
      cardId: 'card-original',
      retryContext: {
        providerId: 'openai',
        model: 'gpt-4o-mini',
        source: 'interview',
        sessionId: 'session-original',
        clientTraceId: 'client-original',
      },
    });
    expect(dismiss).toHaveBeenCalledWith('n1');
  });

  it('routes replay retry through the card-scoped overlay action', async () => {
    const { deps, dismiss, handleUserAction, onReplayOverlayAction } =
      createDeps();
    deps.notificationState.messages = [
      {
        id: 'n1',
        level: 'info',
        code: 'retryable',
        reason: 'network_unreachable',
        message: '请求失败，请稍后重试。',
        action: {
          id: 'retry',
          label: '重试',
        },
        ttlMs: null,
        dedupeKey: 'product:retryable_network:ai',
        createdAt: 1,
        retryContext: {
          kind: 'ai_request',
          question: '卡片重试问题',
          cardId: 'card-replay',
          source: 'replay',
        },
      },
    ] as never;
    deps.viewState = {
      status: 'idle',
      stt: { status: 'idle' },
      ai: { status: 'idle' },
      cards: {
        all: [{ cardId: 'card-replay' }],
      },
    } as never;
    const handler = createMainNotificationActionHandler(deps as never);

    handler({
      messageId: 'n1',
      actionId: 'retry',
    });

    await Promise.resolve();
    await Promise.resolve();

    expect(onReplayOverlayAction).toHaveBeenCalledWith({
      type: 'AI_REQUEST_ANSWER',
      question: '卡片重试问题',
      cardId: 'card-replay',
      retryContext: {
        source: 'replay',
      },
    });
    expect(handleUserAction).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'AI_REQUEST_ANSWER' })
    );
    expect(dismiss).toHaveBeenCalledWith('n1');
  });

  it('does not replay a notification retry when the attached card context is stale', () => {
    const { deps, dismiss, handleUserAction } = createDeps();
    deps.notificationState.messages = [
      {
        id: 'n1',
        level: 'info',
        code: 'retryable',
        reason: 'network_unreachable',
        message: '请求失败，请稍后重试。',
        action: {
          id: 'retry',
          label: '重试',
        },
        ttlMs: null,
        dedupeKey: 'product:retryable_network:ai',
        createdAt: 1,
        retryContext: {
          kind: 'ai_request',
          question: 'Original failed question',
          cardId: 'card-original',
          clientTraceId: 'client-original',
        },
      },
    ] as never;
    deps.viewState = {
      status: 'idle',
      stt: { status: 'idle' },
      ai: { status: 'idle' },
      cards: {
        activeCardId: 'card-current',
        all: [
          {
            cardId: 'card-current',
            isActive: true,
            questionText: 'Current unrelated question',
          },
        ],
      },
    } as never;
    const handler = createMainNotificationActionHandler(deps as never);

    handler({
      messageId: 'n1',
      actionId: 'retry',
    });

    expect(handleUserAction).not.toHaveBeenCalled();
    expect(dismiss).not.toHaveBeenCalledWith('n1');
  });

  it('does not replay a notification retry when requestId no longer matches the card generation', () => {
    const { deps, dismiss, handleUserAction } = createDeps();
    deps.notificationState.messages = [
      {
        id: 'n1',
        level: 'info',
        code: 'retryable',
        reason: 'network_unreachable',
        message: '请求失败，请稍后重试。',
        action: {
          id: 'retry',
          label: '重试',
        },
        ttlMs: null,
        dedupeKey: 'product:retryable_network:ai',
        createdAt: 1,
        retryContext: {
          kind: 'ai_request',
          question: 'Original failed question',
          cardId: 'card-original',
          requestId: '1',
        },
      },
    ] as never;
    deps.viewState = {
      status: 'idle',
      stt: { status: 'idle' },
      ai: { status: 'idle' },
      cards: {
        activeCardId: 'card-original',
        all: [
          {
            cardId: 'card-original',
            isActive: true,
            questionText: 'Original failed question',
          },
        ],
      },
      taskStateByCardId: new Map([
        [
          'card-original',
          {
            status: 'completed',
            generation: 2,
            question: 'Newer request',
            cardId: 'card-original',
            answer: { summary: 'Done', keyPoints: [], explanation: 'Done' },
            performance: {
              totalDurationMs: 1,
              streamDeltaCount: 0,
              streamFallbackOccurred: false,
            },
          },
        ],
      ]),
    } as never;
    const handler = createMainNotificationActionHandler(deps as never);

    handler({
      messageId: 'n1',
      actionId: 'retry',
    });

    expect(handleUserAction).not.toHaveBeenCalled();
    expect(dismiss).not.toHaveBeenCalledWith('n1');
  });

  it('uses notification generation instead of requestId for stale retry checks', () => {
    const { deps, dismiss, handleUserAction } = createDeps();
    deps.notificationState.messages = [
      {
        id: 'n1',
        level: 'info',
        code: 'retryable',
        reason: 'network_unreachable',
        message: '请求失败，请稍后重试。',
        action: {
          id: 'retry',
          label: '重试',
        },
        ttlMs: null,
        dedupeKey: 'product:retryable_network:ai',
        createdAt: 1,
        retryContext: {
          kind: 'ai_request',
          question: 'Original failed question',
          cardId: 'card-original',
          requestId: '999',
          generation: 2,
          clientTraceId: 'client-original',
        },
      },
    ] as never;
    deps.viewState = {
      status: 'idle',
      stt: { status: 'idle' },
      ai: { status: 'idle' },
      cards: {
        activeCardId: 'card-original',
        all: [
          {
            cardId: 'card-original',
            isActive: true,
            questionText: 'Original failed question',
          },
        ],
      },
      taskStateByCardId: new Map([
        [
          'card-original',
          {
            status: 'completed',
            generation: 2,
            question: 'Original failed question',
            cardId: 'card-original',
            answer: { summary: 'Done', keyPoints: [], explanation: 'Done' },
            performance: {
              totalDurationMs: 1,
              streamDeltaCount: 0,
              streamFallbackOccurred: false,
            },
          },
        ],
      ]),
    } as never;
    const handler = createMainNotificationActionHandler(deps as never);

    handler({
      messageId: 'n1',
      actionId: 'retry',
    });

    expect(handleUserAction).toHaveBeenCalledWith({
      type: 'AI_REQUEST_ANSWER',
      question: 'Original failed question',
      cardId: 'card-original',
      retryContext: {
        clientTraceId: 'client-original',
      },
    });
    expect(dismiss).toHaveBeenCalledWith('n1');
  });

  it('does not replay a request-bound notification retry when card AI state is missing', () => {
    const { deps, dismiss, handleUserAction } = createDeps();
    deps.notificationState.messages = [
      {
        id: 'n1',
        level: 'info',
        code: 'retryable',
        reason: 'network_unreachable',
        message: '请求失败，请稍后重试。',
        action: {
          id: 'retry',
          label: '重试',
        },
        ttlMs: null,
        dedupeKey: 'product:retryable_network:ai',
        createdAt: 1,
        retryContext: {
          kind: 'ai_request',
          question: 'Original failed question',
          cardId: 'card-original',
          requestId: '1',
        },
      },
    ] as never;
    deps.viewState = {
      status: 'idle',
      stt: { status: 'idle' },
      ai: { status: 'idle' },
      cards: {
        activeCardId: 'card-original',
        all: [
          {
            cardId: 'card-original',
            isActive: true,
            questionText: 'Original failed question',
          },
        ],
      },
      taskStateByCardId: new Map(),
    } as never;
    const handler = createMainNotificationActionHandler(deps as never);

    handler({
      messageId: 'n1',
      actionId: 'retry',
    });

    expect(handleUserAction).not.toHaveBeenCalled();
    expect(dismiss).not.toHaveBeenCalledWith('n1');
  });
});
