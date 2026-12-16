// MainScreen state machine and side-effects extracted from useMainScreenState.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSettingsPageReturn } from 'renderer/app/SettingsPageNavigationFrame';

import { getInterviewRuntime } from 'renderer/application/runtime/bootstrap/interviewRuntime';
import type {
  InterviewUserAction,
  InterviewViewState,
} from 'renderer/application/types/InterviewApplicationTypes';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';

import {
  flushPendingBilling,
  getCurrentSessionId,
  incrementAttemptOrPending,
  incrementSuccessOrPending,
} from 'renderer/application/domain/billing/sttBillingStorage';
import {
  SCREEN_CAPTURE_FAILED_NOTIFICATION,
  SCREEN_CAPTURE_PERMISSION_DENIED_NOTIFICATION,
  STT_AUTO_TURN_UNSUPPORTED_NOTIFICATION,
} from 'renderer/application/domain/notification/mappings/shared/notificationMappingCatalog';
import { getNotificationRuntime } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import { useInterviewReplayState } from 'renderer/features/replay';
import type { ReplayOverlaySttBillingDeps } from 'renderer/features/replay/hooks/useInterviewReplayState';
import type { SettingsNavigationTarget } from 'shared/settingsNavigationTarget';
import {
  getLongTermMemoryReason,
  getLongTermMemoryState,
} from './mainScreenState.selectors';
import { STATUS_BAR_TEXT } from 'renderer/shared/ui/StatusBar/statusBarMessages';
import { useQdrantHealth } from './useQdrantHealth';
import { useMemoryRetrievalHealth } from './useMemoryRetrievalHealth';
import { useMemoryDependencyHealth } from './useMemoryDependencyHealth';
import {
  collapseReplayList,
  expandReplayList,
} from './mainScreenState.transitions';
import { createLoadDevices } from './mainState.devices';
import {
  bindSttLevelListener,
  subscribeMainRuntimeState,
} from './mainState.effects';
import { bindMainNavigation, handleMainNavSelect } from './mainState.nav';
import type { MainScreenState, UiInputDevice } from './useMainScreenState';

export const useMainScreenMachine = (): MainScreenState => {
  const appRef = useRef<typeof window.App>(window.App);
  const app = appRef.current;
  const navigate = useNavigate();
  const closeSettings = useSettingsPageReturn();
  /** 中文：路由暂态只携带设置定位信息，不携带密钥或重选能力。 */
  const openSettings = useCallback(
    (target?: SettingsNavigationTarget | null) => {
      navigate('/settings', { state: { settingsTarget: target ?? null } });
    },
    [navigate]
  );
  const runtime = getInterviewRuntime();
  const [viewState, setViewState] = useState<InterviewViewState>(() =>
    runtime.service.getMainScreenViewState()
  );
  const replaySttBillingDeps = useMemo<ReplayOverlaySttBillingDeps>(
    () => ({
      /** 中文：动作层只读取活动 STT 会话快照，不持有可变策略管理器。 */
      getSttSessionMode: () =>
        runtime.service.getSttCoordinator().getCurrentSttSessionMode(),
      /** 中文：音频重开后提供新身份，失败重试仍使用原身份。 */
      getSttSessionIdentity: () =>
        runtime.service.getSttCoordinator().getCurrentSttSessionIdentity(),
      sttController: runtime.service.getSttController(),
      sttCoordinator: runtime.service.getSttCoordinator(),
      // Billing deps: stable module-level functions that read current state on call.
      billingSessionId: getCurrentSessionId,
      incrementAttemptOrPending,
      incrementSuccessOrPending,
      flushPendingBilling,
    }),
    []
  );
  /** 中文：读取当前冻结 STT 路线是否能安全收尾问题轮次。 */
  const canFinalizeCurrentTurn = useCallback(
    () => runtime.service.getSttCoordinator().canFinalizeCurrentTurn(),
    [runtime]
  );
  /** 中文：不支持自动收尾时复用消息通知中心提示用户。 */
  const notifyAutomaticQuestionUnsupported = useCallback(() => {
    getNotificationRuntime().center.notify(
      STT_AUTO_TURN_UNSUPPORTED_NOTIFICATION
    );
  }, []);

  const replayState = useInterviewReplayState(
    viewState.stt.finalText ?? null,
    viewState.pendingQuestion,
    replaySttBillingDeps,
    viewState.stt
  );
  const [inputDevices, setInputDevices] = useState<UiInputDevice[]>([]);
  const [localInputDevices, setLocalInputDevices] = useState<UiInputDevice[]>(
    []
  );
  const [isReplayListCollapsed, setIsReplayListCollapsed] = useState(false);
  const [activeModal, setActiveModal] =
    useState<MainScreenState['activeModal']>(null);
  const lastDeviceSignature = useRef<string>('');
  const lastLocalDeviceSignature = useRef<string>('');
  /** 中文：只允许最新一次设备刷新向页面和设置写入结果。 */
  const deviceRefreshVersion = useRef(0);
  const selectedAudioDeviceId = useSettingsStore(
    state => state.selectedAudioDeviceId
  );
  const setSelectedAudioDeviceId = useSettingsStore(
    state => state.setSelectedAudioDeviceId
  );
  const selectedLocalAudioDeviceId = useSettingsStore(
    state => state.localAudioDeviceId
  );
  const setLocalAudioDeviceId = useSettingsStore(
    state => state.setLocalAudioDeviceId
  );
  const shortTermMemoryEnabled = useSettingsStore(
    state => state.shortTermMemoryEnabled
  );
  const longTermMemoryEnabled = useSettingsStore(
    state => state.longTermMemoryEnabled
  );
  const qdrantHealth = useQdrantHealth(longTermMemoryEnabled);
  const retrievalHealth = useMemoryRetrievalHealth();
  const dependencyHealth = useMemoryDependencyHealth(longTermMemoryEnabled);
  const memoryReason = getLongTermMemoryReason(
    qdrantHealth,
    retrievalHealth,
    dependencyHealth
  );
  const runtimeActions = useRef({
    captureScreenshotForQuestion: async (): Promise<void> => {
      try {
        const screenshot = await app?.ocr?.captureScreenshot?.();
        if (screenshot) {
          const source = screenshot.source ?? 'system';
          const format = screenshot.format ?? 'image/png';
          const width = screenshot.width ?? 0;
          const height = screenshot.height ?? 0;
          const hint = `Screenshot captured (${source}, ${format}, ${width}x${height}). Ask your question.`;
          await runtime.service.handleUserAction({
            type: 'SET_PENDING_QUESTION',
            text: hint,
            source: 'user',
          });
        }
      } catch (error) {
        // Surface capture failures to devtools for immediate diagnosis.
        console.error('[interview] captureScreenshotForQuestion failed', error);
        // Check if it's a permission error and show notification
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        if (
          errorMessage.includes('permission') ||
          errorMessage.includes('permission_requesting')
        ) {
          getNotificationRuntime().center.notify(
            SCREEN_CAPTURE_PERMISSION_DENIED_NOTIFICATION
          );
        } else {
          getNotificationRuntime().center.notify(
            SCREEN_CAPTURE_FAILED_NOTIFICATION
          );
        }
      }
    },
  });

  const handleUserAction = useCallback(
    (action: InterviewUserAction): Promise<void> => {
      if (action.type === 'CAPTURE_SCREENSHOT_FOR_QUESTION') {
        void runtimeActions.current.captureScreenshotForQuestion?.();
        return Promise.resolve();
      }
      return runtime.service.handleUserAction(action);
    },
    [runtime]
  );

  const handleCollapseReplayList = useCallback(() => {
    collapseReplayList(setIsReplayListCollapsed);
  }, []);

  const handleExpandReplayList = useCallback(() => {
    expandReplayList(setIsReplayListCollapsed);
  }, []);

  const setReplayListCollapsed = useCallback((value: boolean) => {
    setIsReplayListCollapsed(value);
  }, []);

  const handleNavSelect = useCallback(
    (id: string) => {
      if (id === 'review') {
        navigate('/review');
        return;
      }
      handleMainNavSelect(id, setActiveModal, navigate);
    },
    [navigate]
  );

  useEffect(() => {
    bindMainNavigation({
      app,
      navigate,
      setActiveModal,
    });
  }, [app, navigate]);

  // Inject ensureSession callback so coordinator can create sessions in live mode.
  // This bridges the domain layer (coordinator) to the replay system (React state).
  useEffect(() => {
    const replayService = replayState;
    const replayRuntime = replayState;
    const ensureSession = async (): Promise<string | null> => {
      const { getInterviewReplayRuntime } = await import(
        'renderer/application/runtime/bootstrap/interviewReplayRuntime'
      );
      const { ensureReplaySessionId } = await import(
        'renderer/features/replay/replayOverlayUtils'
      );
      const replayRuntimeService = getInterviewReplayRuntime().service;
      return ensureReplaySessionId({
        sessionId: replayRuntimeService.getViewState().selectedSessionId,
        replayService: replayRuntimeService,
      });
    };
    runtime.service.setEnsureSession(ensureSession);
  }, [runtime, replayState]);

  const loadDevices = useCallback(
    createLoadDevices({
      app,
      selectedAudioDeviceId,
      setSelectedAudioDeviceId,
      selectedLocalAudioDeviceId,
      setLocalAudioDeviceId,
      lastDeviceSignatureRef: lastDeviceSignature,
      lastLocalDeviceSignatureRef: lastLocalDeviceSignature,
      refreshVersionRef: deviceRefreshVersion,
      setInputDevices,
      setLocalInputDevices,
    }),
    [
      app,
      selectedAudioDeviceId,
      setSelectedAudioDeviceId,
      selectedLocalAudioDeviceId,
      setLocalAudioDeviceId,
    ]
  );

  useEffect(() => {
    void loadDevices('initial');
  }, [loadDevices]);

  useEffect(() => {
    const mediaDevices = navigator.mediaDevices;
    if (!mediaDevices || !loadDevices) {
      return;
    }
    const handleDeviceChange = () => {
      void loadDevices('devicechange');
    };
    if (mediaDevices.addEventListener) {
      mediaDevices.addEventListener('devicechange', handleDeviceChange);
      return () => {
        mediaDevices.removeEventListener('devicechange', handleDeviceChange);
      };
    }
    const intervalId = window.setInterval(() => {
      void loadDevices('poll');
    }, 15000);
    return () => {
      window.clearInterval(intervalId);
    };
  }, [loadDevices]);

  useEffect(() => {
    return subscribeMainRuntimeState({
      runtime,
      setViewState,
    });
  }, [runtime]);

  useEffect(() => {
    return bindSttLevelListener({
      app,
      runtime,
    });
  }, [runtime, app]);

  return {
    app,
    viewState,
    getCurrentSttState: () => runtime.service.getViewState().stt,
    /** 中文：读取当前活动会话冻结的识别模式，不从设置卡片推测。 */
    getSttSessionMode: replaySttBillingDeps.getSttSessionMode,
    canFinalizeCurrentTurn,
    getSttSessionIdentity: replaySttBillingDeps.getSttSessionIdentity,
    notifyAutomaticQuestionUnsupported,
    replayState,
    inputDevices,
    localInputDevices,
    isReplayListCollapsed,
    activeModal,
    openSettings,
    closeSettings,
    memoryStatus: {
      shortTermEnabled: shortTermMemoryEnabled,
      longTermState: getLongTermMemoryState(
        longTermMemoryEnabled,
        qdrantHealth,
        retrievalHealth,
        dependencyHealth
      ),
      longTermDetail: memoryReason
        ? STATUS_BAR_TEXT.memory.longTerm[memoryReason]
        : undefined,
    },
    handleUserAction,
    handleCollapseReplayList,
    handleExpandReplayList,
    setReplayListCollapsed,
    handleNavSelect,
    refreshAudioDevices: () => {
      void loadDevices('manual');
    },
    setActiveModal,
  };
};
