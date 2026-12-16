/*
 * Composes MainScreen container state and handlers.
 */
import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { QuestionSpeechViewState } from 'renderer/features/speech/hooks/useQuestionSpeech';

import {
  type SttBillingSummary,
  flushPendingBilling,
  getPendingBilling,
  loadBillingSummary,
  setCurrentSessionId,
} from 'renderer/application/domain/billing/sttBillingStorage';
import { getInterviewReplayRuntime } from 'renderer/application/runtime/bootstrap/interviewReplayRuntime';
import { getNotificationRuntime } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import { getSelectedSttCapabilityRoute } from 'renderer/application/runtime/factories/sttCapabilityRoute';
import { useAuthSessionState } from 'renderer/features/auth';
import { useMainScreenState } from 'renderer/features/interview/hooks/main/useMainScreenState';
import { useAppUpdateState } from 'renderer/features/interview/hooks/useAppUpdateState';
import { useGlobalMicPermissionGate } from 'renderer/features/interview/hooks/useGlobalMicPermissionGate';
import { useNotificationState } from 'renderer/features/interview/hooks/useNotificationState';
import { LocalModelsPresentationContext } from 'renderer/features/localModels/LocalModelsPresentationContext';
import { useShortcutActionWiring } from 'renderer/features/settings/ui/shortcutSettings/useShortcutActionWiring';
import {
  useSttControlsState,
  useSttSourcePermissionState,
} from 'renderer/features/stt';
import {
  createStoppedAudioDeviceSetter,
  isAudioDeviceSelectionLocked,
} from 'renderer/features/stt/model/audioDeviceSelectionLock';
import {
  resolveSpeechActive,
  toLocalAudioLevel,
} from 'renderer/shared/runtime/sttTelemetry/sttLevelTelemetry';
import type { NotificationHostActionInput } from 'renderer/shared/ui';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { STT_LIVE_CAPABILITY_REQUIREMENT } from 'shared/stt/capabilityRoute';
import type { SttProviderId } from 'shared/stt/types';
import {
  MAIN_SCREEN_TEXT,
  MODAL_TEST_IDS,
  buildAudioDevices,
  buildMainLayoutWiring,
  buildMainQuickControlHandlers,
  buildMainStatusWiring,
  buildStatusModel,
  createMainNotificationHandler,
  createNotificationSessionOpener,
  syncMainNotificationState,
} from '../container';
import type { TeleprompterViewMode } from '../ui/answerArea/teleprompter/TeleprompterViewToggle';
import { useFocusModeLayoutController } from './focusMode/useFocusModeLayoutController';

const TEXT = MAIN_SCREEN_TEXT;
const LOCAL_AUDIO_INPUT_DECAY_MS = 900;

export function useMainScreenContainerState() {
  const authSession = useAuthSessionState();
  const {
    app,
    viewState,
    getCurrentSttState,
    getSttSessionMode,
    canFinalizeCurrentTurn,
    getSttSessionIdentity,
    notifyAutomaticQuestionUnsupported,
    replayState,
    inputDevices,
    localInputDevices,
    isReplayListCollapsed,
    activeModal,
    openSettings,
    closeSettings,
    memoryStatus,
    handleUserAction,
    handleCollapseReplayList,
    handleExpandReplayList,
    setReplayListCollapsed,
    handleNavSelect,
    refreshAudioDevices,
    setActiveModal,
  } = useMainScreenState();
  const {
    language,
    overlayOpacity,
    alwaysOnTop,
    setOverlayOpacity,
    toggleAlwaysOnTop,
    focusModeSettings,
    setFocusModeSettings,
    selectedAudioDeviceId,
    setSelectedAudioDeviceId,
    localAudioCaptureEnabled,
    localAudioDeviceId,
    setLocalAudioCaptureEnabled,
    setLocalAudioDeviceId,
    sttSentenceWindowSec,
  } = useSettingsStore();
  const audioDeviceSelectionDisabled = isAudioDeviceSelectionLocked(
    viewState.stt
  );
  // 启动中按钮已经显示“停止”，按钮与快捷键必须发送取消而非再次启动。
  const isSttToggleStop =
    viewState.stt.status === 'listening' ||
    viewState.stt.operation === 'starting';
  const selectAudioDevice = createStoppedAudioDeviceSetter(
    getCurrentSttState,
    setSelectedAudioDeviceId
  );
  const selectLocalAudioDevice = createStoppedAudioDeviceSetter(
    getCurrentSttState,
    setLocalAudioDeviceId
  );
  const selectLocalAudioCapture = createStoppedAudioDeviceSetter(
    getCurrentSttState,
    setLocalAudioCaptureEnabled
  );
  /** 中文：主界面展示和启动使用同一份实时业务意图路由。 */
  const sttCapabilityRoute = getSelectedSttCapabilityRoute(
    STT_LIVE_CAPABILITY_REQUIREMENT
  );
  /** 中文：当前 STT Provider 只从正式冻结路由派生，禁止读取旧 Provider 镜像。 */
  const sttProvider = sttCapabilityRoute?.providerId ?? null;
  /** 中文：控制区的可用 Provider 只表示当前正式路由，避免旧目录误导启动状态。 */
  const sttAvailableProviders = sttProvider
    ? ([sttProvider] as SttProviderId[])
    : [];
  void language;
  const {
    sttControlEnabled,
    sttControlHint,
    sttServiceCapability,
    isSentenceWindowMode,
  } = useSttControlsState({
    sttProvider,
    sttAvailableProviders,
    sttCapabilityRoute,
    disabledHint: TEXT.stt.disabledHint,
  });
  const selectedOtherAudioDeviceId = selectedAudioDeviceId ?? 'system';
  /** 中文：对方来源只由 Quick Control 的设备选择决定，不读取己方状态。 */
  const otherSourceKind =
    selectedOtherAudioDeviceId === 'system' ? 'system_audio' : 'audio_device';
  /** 中文：己方来源只有在开关和设备都已就绪时才进入权限检查。 */
  const selfSourceKind =
    localAudioCaptureEnabled && localAudioDeviceId ? 'audio_device' : null;
  const {
    other: otherSourcePermission,
    self: selfSourcePermission,
    requestPermission,
    confirmSourceAvailable,
  } = useSttSourcePermissionState({
    authorization: app?.authorization,
    otherSourceKind,
    selfSourceKind,
  });
  const requestOtherSourcePermission = useCallback(
    () => requestPermission('other'),
    [requestPermission]
  );
  const requestSelfSourcePermission = useCallback(
    () => requestPermission('self'),
    [requestPermission]
  );
  const notificationState = useNotificationState();
  const localModelsPresentation = useContext(LocalModelsPresentationContext);
  const [viewMode, setViewMode] = useState<TeleprompterViewMode>('standard');
  const [sidebarWidthPercent, setSidebarWidthPercent] = useState(20);
  const [interviewContextCollapsed, setInterviewContextCollapsed] =
    useState(false);
  const [quickControlsCollapsed, setQuickControlsCollapsed] = useState(false);
  const [localAudioInputDetected, setLocalAudioInputDetected] = useState(false);
  const appUpdateState = useAppUpdateState();
  const handledReauthMessageIds = useRef(new Set<string>());
  const lastBillingSessionId = useRef<string | null>(null);
  const localAudioInputDecayTimerRef = useRef<ReturnType<
    typeof setTimeout
  > | null>(null);
  const sttReadyRef = useRef(false);
  const { requestMicPermission } = useGlobalMicPermissionGate();

  const sttReady =
    viewState.stt.status === 'listening' &&
    viewState.stt.operation !== 'starting' &&
    viewState.stt.operation !== 'stopping';

  useEffect(() => {
    if (sttReady && !sttReadyRef.current) {
      if (otherSourcePermission.active) {
        confirmSourceAvailable('other');
      }
      if (selfSourcePermission.active) {
        confirmSourceAvailable('self');
      }
    }
    sttReadyRef.current = sttReady;
  }, [
    confirmSourceAvailable,
    otherSourcePermission.active,
    selfSourcePermission.active,
    sttReady,
  ]);

  const audioDevices = useMemo(() => {
    return buildAudioDevices({
      inputDevices,
      selectedAudioDeviceId,
      text: TEXT,
    });
  }, [inputDevices, selectedAudioDeviceId]);

  const statusModel = useMemo(() => {
    return buildStatusModel({
      viewState,
      text: TEXT,
    });
  }, [viewState]);

  const [sttBillingSummary, setSttBillingSummary] = useState<SttBillingSummary>(
    {
      totalAttempts: 0,
      successfulCommits: 0,
      totalSeconds: 0,
    }
  );

  // Session 切换时同步计费 session ID，并轮询刷新 billing summary
  // 使用 useLayoutEffect 确保在 DOM paint 前完成同步，避免 STT 事件在 session ID 更新前触发
  useLayoutEffect(() => {
    // selectedSessionId is authoritative; session object may be stale after createSession.
    // Always use selectedSessionId first, falling back to session?.id only when selectedSessionId is null.
    const session = replayState.viewState.selectedSession;
    const sessionId =
      replayState.viewState.selectedSessionId ?? session?.id ?? null;

    // 仅在 session ID 真正变化时才处理
    if (sessionId && sessionId !== lastBillingSessionId.current) {
      // 同步 session ID 到 billing 模块，确保后续 billing 写入使用正确 ID
      setCurrentSessionId(sessionId);
      // === 关键修复：flush pending billing 到新创建的 session ===
      // STT auto-commit 可能在 session 创建前已记录到 pending，需要合并
      flushPendingBilling(sessionId);
      // =============================================
      lastBillingSessionId.current = sessionId;
      // 立即读取新 session 的计费数据
      const summary = loadBillingSummary(sessionId);
      if (summary) {
        setSttBillingSummary(summary);
      } else {
        setSttBillingSummary({
          totalAttempts: 0,
          successfulCommits: 0,
          totalSeconds: 0,
        });
      }
    } else if (!sessionId) {
      // 未选中任何 session（实时面试模式），清空 currentSessionId
      // 让 billing 模块知道当前没有 active session，需等待 AI 请求时创建
      setCurrentSessionId(null);
      lastBillingSessionId.current = null;
      // 显示 pending 计费数据
      const pending = getPendingBilling();
      if (pending) {
        setSttBillingSummary(pending);
      } else {
        setSttBillingSummary({
          totalAttempts: 0,
          successfulCommits: 0,
          totalSeconds: 0,
        });
      }
    }
    if (!sessionId) {
      // 实时模式：轮询 pending 数据
      const refreshPending = () => {
        const pending = getPendingBilling();
        if (pending) {
          setSttBillingSummary(prev => {
            if (
              prev.totalAttempts === pending.totalAttempts &&
              prev.successfulCommits === pending.successfulCommits &&
              prev.totalSeconds === pending.totalSeconds
            ) {
              return prev;
            }
            return pending;
          });
        }
      };
      refreshPending();
      const interval = setInterval(refreshPending, 1000);
      return () => clearInterval(interval);
    }

    const refresh = () => {
      const summary = loadBillingSummary(sessionId);
      if (summary) {
        setSttBillingSummary(prev => {
          if (
            prev.totalAttempts === summary.totalAttempts &&
            prev.successfulCommits === summary.successfulCommits &&
            prev.totalSeconds === summary.totalSeconds
          ) {
            return prev;
          }
          return summary;
        });
      } else {
        // Session 无 localStorage 数据，检查 pending 或重置为零
        const pending = getPendingBilling();
        if (pending) {
          setSttBillingSummary(prev => {
            if (
              prev.totalAttempts === pending.totalAttempts &&
              prev.successfulCommits === pending.successfulCommits &&
              prev.totalSeconds === pending.totalSeconds
            ) {
              return prev;
            }
            return pending;
          });
        } else {
          // 无数据时显式重置，避免旧 billing 残留
          setSttBillingSummary(prev => {
            if (
              prev.totalAttempts === 0 &&
              prev.successfulCommits === 0 &&
              prev.totalSeconds === 0
            ) {
              return prev;
            }
            return { totalAttempts: 0, successfulCommits: 0, totalSeconds: 0 };
          });
        }
      }
    };

    refresh();
    const interval = setInterval(refresh, 1000);
    return () => clearInterval(interval);
  }, [replayState.viewState.selectedSessionId]);

  useEffect(() => {
    void app?.window?.setAlwaysOnTop?.(alwaysOnTop);
  }, [app, alwaysOnTop]);

  useEffect(() => {
    void app?.window?.setOpacity?.(overlayOpacity);
  }, [app, overlayOpacity]);

  useEffect(() => {
    const unsubscribe = app?.audioRecording?.onData?.(chunk => {
      const level = toLocalAudioLevel(chunk.data);
      if (resolveSpeechActive({ level })) {
        setLocalAudioInputDetected(true);
        if (localAudioInputDecayTimerRef.current) {
          clearTimeout(localAudioInputDecayTimerRef.current);
        }
        localAudioInputDecayTimerRef.current = setTimeout(() => {
          localAudioInputDecayTimerRef.current = null;
          setLocalAudioInputDetected(false);
        }, LOCAL_AUDIO_INPUT_DECAY_MS);
      }
    });
    return () => unsubscribe?.();
  }, [app]);

  useEffect(() => {
    return () => {
      if (localAudioInputDecayTimerRef.current) {
        clearTimeout(localAudioInputDecayTimerRef.current);
        localAudioInputDecayTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (viewState.stt.status !== 'listening') {
      if (localAudioInputDecayTimerRef.current) {
        clearTimeout(localAudioInputDecayTimerRef.current);
        localAudioInputDecayTimerRef.current = null;
      }
      setLocalAudioInputDetected(false);
    }
  }, [viewState.stt.status]);

  const setAlwaysOnTop = useCallback(
    (value: boolean) => {
      if (useSettingsStore.getState().alwaysOnTop !== value) {
        toggleAlwaysOnTop();
      }
      void app?.window?.setAlwaysOnTop?.(value);
    },
    [app, toggleAlwaysOnTop]
  );

  useFocusModeLayoutController({
    viewMode,
    focusModeSettings,
    setFocusModeSettings,
    windowAdapter: app?.window,
    overlayOpacity,
    alwaysOnTop,
    replayListCollapsed: isReplayListCollapsed,
    sidebarWidthPercent,
    interviewContextCollapsed,
    quickControlsCollapsed,
    teleprompterSettings: useSettingsStore.getState().teleprompterSettings,
    setOverlayOpacity,
    setAlwaysOnTop,
    setReplayListCollapsed,
    setSidebarWidthPercent,
    setInterviewContextCollapsed,
    setQuickControlsCollapsed,
  });

  const overlayViewState = replayState.overlayViewState;

  const { appNavItems } = useMemo(
    () =>
      buildMainLayoutWiring({
        text: TEXT,
      }),
    []
  );
  const { shouldShowHeaderBar, isInterviewBusy } = buildMainStatusWiring({
    text: TEXT,
    viewState,
  });
  const modalTestIds = MODAL_TEST_IDS;

  const handleNotificationAction = useCallback(
    (input: NotificationHostActionInput): void => {
      createMainNotificationHandler({
        app,
        notificationState,
        setActiveModal,
        openSettings,
        openSession: createNotificationSessionOpener({
          service: getInterviewReplayRuntime().service,
          interviewMode: replayState.interviewMode,
          modeLocked: replayState.isInterviewModeLocked,
          setMode: replayState.onSetInterviewMode,
          onUnavailable: () =>
            getNotificationRuntime().center.notify({
              level: 'warning',
              code: 'notification_session_unavailable',
              message: '关联会话不可用，可能已被删除。',
              messageTranslation: { key: 'sessionUnavailable' },
            }),
          onLocked: () =>
            getNotificationRuntime().center.notify({
              level: 'warning',
              code: 'notification_session_locked',
              message: '请先停止语音采集，再打开会话。',
              messageTranslation: { key: 'sessionLocked' },
            }),
        }),
        viewState,
        replayOverlayViewState: replayState.overlayViewState,
        handleUserAction,
        onReplayOverlayAction: replayState.onOverlayAction,
        requestMicPermission,
        openLocalModels: localModelsPresentation?.onOpenPrompt,
        getCurrentSttProviderId: () => sttProvider,
        requestSttMacosAuthorization: () => {
          void app?.authorization?.authorize?.({
            lane: 'provider_speech',
          });
        },
      })(input);
    },
    [
      app,
      handleUserAction,
      replayState.onOverlayAction,
      replayState.onSelectSession,
      replayState.onSetInterviewMode,
      replayState.interviewMode,
      replayState.isInterviewModeLocked,
      notificationState,
      localModelsPresentation?.onOpenPrompt,
      replayState.overlayViewState,
      requestMicPermission,
      sttProvider,
      setActiveModal,
      openSettings,
      viewState,
    ]
  );

  useEffect(() => {
    syncMainNotificationState({
      notificationState,
      handledReauthMessageIds,
      authSession,
    });
  }, [authSession, notificationState.messages]);

  const quickControlHandlers = useMemo(
    () =>
      buildMainQuickControlHandlers({
        app,
        alwaysOnTop,
        setOverlayOpacity,
        toggleAlwaysOnTop,
        handleUserAction,
        isSttListening: isSttToggleStop,
      }),
    [
      app,
      alwaysOnTop,
      setOverlayOpacity,
      toggleAlwaysOnTop,
      handleUserAction,
      isSttToggleStop,
    ]
  );

  useShortcutActionWiring({
    onToggleStt: () => {
      handleUserAction({
        type: isSttToggleStop ? 'STT_STOP' : 'STT_START',
      });
    },
    onToggleAlwaysOnTop: () => {
      const nextValue = !alwaysOnTop;
      toggleAlwaysOnTop();
      void app?.window?.setAlwaysOnTop?.(nextValue);
    },
    onOpenSettings: () => {
      handleNavSelect('settings');
    },
    onIncreaseOpacity: () => {
      const next = Math.min(100, overlayOpacity + 5);
      setOverlayOpacity(next);
      void app?.window?.setOpacity?.(next);
    },
    onDecreaseOpacity: () => {
      const next = Math.max(20, overlayOpacity - 5);
      setOverlayOpacity(next);
      void app?.window?.setOpacity?.(next);
    },
    onCreateSession: () => {
      void replayState.onCreateSession();
    },
  });

  const updateBadge = useMemo(() => {
    const appVersion =
      'version' in appUpdateState
        ? (appUpdateState as { version?: string }).version
        : undefined;
    const versionLabel = appVersion
      ? TEXT.replayControls.updateVersion.replace('{{version}}', appVersion)
      : '';

    if (appUpdateState.status === 'checking') {
      return {
        label: TEXT.replayControls.updateChecking,
        ariaLabel: TEXT.replayControls.updateChecking,
        onClick: () => undefined,
        disabled: true,
        status: appUpdateState.status,
      };
    }
    if (appUpdateState.status === 'available') {
      return {
        label: versionLabel
          ? `${TEXT.replayControls.updateAvailable} — ${versionLabel}`
          : TEXT.replayControls.updateAvailable,
        ariaLabel: TEXT.replayControls.installUpdate,
        status: appUpdateState.status,
        onClick: () => {
          void app?.update?.installUpdate?.();
        },
      };
    }
    if (appUpdateState.status === 'downloading') {
      return {
        label: `${TEXT.replayControls.updatingUpdate} ${appUpdateState.percent}%`,
        ariaLabel: TEXT.replayControls.installUpdate,
        onClick: () => undefined,
        disabled: true,
        status: appUpdateState.status,
      };
    }
    if (appUpdateState.status === 'downloaded') {
      return {
        label: versionLabel
          ? `${TEXT.replayControls.updateReady} — ${versionLabel}`
          : TEXT.replayControls.updateReady,
        ariaLabel: TEXT.replayControls.installUpdate,
        status: appUpdateState.status,
        onClick: () => {
          void app?.update?.installUpdate?.();
        },
      };
    }
    if (appUpdateState.status === 'error') {
      return {
        label: TEXT.replayControls.updateError,
        ariaLabel: TEXT.replayControls.updateRetry,
        status: appUpdateState.status,
        onClick: () => {
          void app?.update?.checkForUpdates?.();
        },
      };
    }
    return undefined;
  }, [app, appUpdateState]);

  return {
    authSession,
    replayState,
    viewState,
    isReplayListCollapsed,
    activeModal,
    openSettings,
    closeSettings,
    memoryStatus,
    handleUserAction,
    handleCollapseReplayList,
    handleExpandReplayList,
    handleNavSelect,
    refreshAudioDevices,
    setActiveModal,
    overlayOpacity,
    alwaysOnTop,
    inputDevices,
    localInputDevices,
    selectedAudioDeviceId,
    setSelectedAudioDeviceId: selectAudioDevice,
    localAudioCaptureEnabled,
    localAudioDeviceId,
    localAudioInputDetected,
    setLocalAudioCaptureEnabled: selectLocalAudioCapture,
    setLocalAudioDeviceId: selectLocalAudioDevice,
    audioDeviceSelectionDisabled,
    sttExecutionKind: sttCapabilityRoute?.executionKind ?? null,
    getSttSessionMode,
    canFinalizeCurrentTurn,
    /** 中文：读取活动 STT 身份，用于隔离停止重开后的录音轮次。 */
    getSttSessionIdentity,
    notifyAutomaticQuestionUnsupported,
    sttServiceCapability,
    sttControlEnabled,
    sttControlHint,
    isSentenceWindowMode,
    notificationState,
    audioDevices,
    statusModel,
    sttBillingSummary,
    overlayViewState,
    questionSpeech: null as QuestionSpeechViewState | null,
    appNavItems,
    updateBadge,
    shouldShowHeaderBar,
    isInterviewBusy,
    modalTestIds,
    handleNotificationAction,
    quickControlHandlers,
    sttProvider,
    sttSentenceWindowSec,
    viewMode,
    setViewMode,
    sidebarWidthPercent,
    setSidebarWidthPercent,
    interviewContextCollapsed,
    setInterviewContextCollapsed,
    quickControlsCollapsed,
    setQuickControlsCollapsed,
    otherSourcePermission,
    selfSourcePermission,
    requestOtherSourcePermission,
    requestSelfSourcePermission,
  };
}
