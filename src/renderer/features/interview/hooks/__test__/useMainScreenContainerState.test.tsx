import { speechFixture } from 'renderer/__test__/questionSpeechRuntimeFixture';
vi.mock('renderer/application/runtime/factories/createQuestionSpeechRuntime', async () => {
  const fixture = await import('renderer/__test__/questionSpeechRuntimeFixture');
  return { createQuestionSpeechRuntime: fixture.createQuestionSpeechRuntime };
});
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { LocalModelsPresentationContext } from 'renderer/features/localModels/LocalModelsPresentationContext';
import type { LocalModelsPresentationValue } from 'renderer/features/localModels/LocalModelsPresentationContext';
import type { UpdateState } from 'shared/update/types';

const mockUseSettingScreenState = vi.fn();
const mockUseAuthSessionState = vi.fn(() => ({
  state: { session: { status: 'anonymous' } },
  clearSession: vi.fn(),
}));
const installUpdateMock = vi.fn().mockResolvedValue(true);
const checkForUpdatesMock = vi.fn().mockResolvedValue(undefined);
const setOpacityMock = vi.fn().mockResolvedValue(undefined);
const setAlwaysOnTopMock = vi.fn().mockResolvedValue(undefined);
let audioRecordingDataListener: ((chunk: { data: Int16Array }) => void) | null =
  null;
const mockUseMainScreenState = vi.fn(() => ({
  app: {
    update: {
      installUpdate: installUpdateMock,
      checkForUpdates: checkForUpdatesMock,
    },
    window: {
      setAlwaysOnTop: setAlwaysOnTopMock,
      setOpacity: setOpacityMock,
    },
    audioRecording: {
      onData: vi.fn((listener: (chunk: { data: Int16Array }) => void) => {
        audioRecordingDataListener = listener;
        return () => {
          audioRecordingDataListener = null;
        };
      }),
    },
  },
  viewState: {
    stt: { status: 'idle', windowBufferedSec: 0, windowDurationSec: 60 },
  },
  getCurrentSttState: () => ({ status: 'idle', operation: 'idle' }),
  replayState: {
    overlayViewState: {},
    viewState: { selectedSessionId: null as string | null },
  },
  inputDevices: [],
  isReplayListCollapsed: false,
  activeModal: null,
  memoryStatus: { shortTermEnabled: false, longTermState: 'off' },
  handleUserAction: vi.fn(),
  handleCollapseReplayList: vi.fn(),
  handleExpandReplayList: vi.fn(),
  handleNavSelect: vi.fn(),
  refreshAudioDevices: vi.fn(),
  setActiveModal: vi.fn(),
}));
const mockUseSttControlsState = vi.fn((_input?: unknown) => ({
  sttControlEnabled: true,
  sttControlHint: null,
  sttServiceCapability: { maxWindowSec: 60 },
  isSentenceWindowMode: true,
}));
const sourcePermissionHookResult = {
  /** 中文：测试替身中的对方来源状态，不参与本文件的业务断言。 */
  other: {
    routeId: 'other' as const,
    sourceKind: 'system_audio' as const,
    active: true,
    status: 'checking' as const,
    rawStatus: null,
    evidence: null,
    action: 'none' as const,
    resultCode: null,
    checkedAt: null,
  },
  /** 中文：测试替身中的己方来源状态，默认表示尚未启用。 */
  self: {
    routeId: 'self' as const,
    sourceKind: null,
    active: false,
    status: 'idle' as const,
    rawStatus: null,
    evidence: null,
    action: 'none' as const,
    resultCode: null,
    checkedAt: null,
  },
  /** 中文：测试替身保持授权刷新函数身份稳定，避免改变被测 Hook 的依赖行为。 */
  refresh: vi.fn().mockResolvedValue(undefined),
  /** 中文：测试替身保持来源授权操作函数身份稳定。 */
  requestPermission: vi.fn().mockResolvedValue(undefined),
  /** 中文：测试替身模拟真实 STT 启动成功后的来源能力确认。 */
  confirmSourceAvailable: vi.fn(),
};
const mockUseSttSourcePermissionState = vi.fn(
  (_input?: unknown) => sourcePermissionHookResult
);
const mockUseGlobalMicPermissionGate = vi.fn(() => ({
  requestMicPermission: vi.fn(),
}));
const mockUseNotificationState = vi.fn(() => ({
  messages: [],
  dismiss: vi.fn(),
  pauseAutoDismiss: vi.fn(),
  resumeAutoDismiss: vi.fn(),
}));
const mockUseAppUpdateState = vi.fn<() => UpdateState>(() => ({
  status: 'idle',
}));
const { mockTeleprompterSettings, mockUseSettingsStore } = vi.hoisted(() => {
  const teleprompterSettings = {
    enabled: false,
    width: 280,
    fontSize: 'base' as const,
    lineHeight: 'comfortable' as const,
    autoScroll: true,
    scrollSpeed: 5,
    focusMode: false,
    panelWidthPercent: 30,
    repeatScroll: false,
    repeatDelay: 4,
  };
  return {
    mockTeleprompterSettings: teleprompterSettings,
    mockUseSettingsStore: Object.assign(
      vi.fn(() => ({
        language: 'auto',
        overlayOpacity: 100,
        alwaysOnTop: false,
        setOverlayOpacity: vi.fn(),
        toggleAlwaysOnTop: vi.fn(),
        focusModeSettings: {
          windowBounds: { width: 420, height: 720 },
          overlayOpacity: 85,
          teleprompterSettings,
        },
        setFocusModeSettings: vi.fn(),
        selectedAudioDeviceId: null,
        setSelectedAudioDeviceId: vi.fn(),
        localAudioCaptureEnabled: false,
        localAudioDeviceId: null,
        setLocalAudioCaptureEnabled: vi.fn(),
        setLocalAudioDeviceId: vi.fn(),
        selectedModelByDomain: { ai: { openai: 'gpt-4o' } },
        providerConfigs: {},
        capabilityModelCatalogs: {},
        sttSentenceWindowSec: 60,
        availableProvidersByDomain: { stt: ['macos'] },
      })),
      {
        getState: vi.fn(() => ({
          alwaysOnTop: false,
          teleprompterSettings,
          providerSourceByDomain: { stt: { macos: 'local' } },
          selectedModelByDomain: { stt: { macos: '' } },
          providerHealthByDomain: { stt: {} },
          providerConfigs: {},
          tencentAsrSecretId: '',
          tencentAsrSecretKey: '',
        })),
      }
    ),
  };
});
const mockBuildAudioDevices = vi.fn((_input?: unknown) => []);
const mockBuildMainLayoutWiring = vi.fn((_input?: unknown) => ({
  appNavItems: [],
}));
const mockBuildMainQuickControlHandlers = vi.fn((_input?: unknown) => ({
  onToggleStt: vi.fn(),
  onOpacityChange: vi.fn(),
  onToggleAlwaysOnTop: vi.fn(),
}));
const mockBuildStatusModel = vi.fn((_input?: unknown) => ({
  micState: 'idle',
  sttState: 'idle',
}));
const mockCreateMainNotificationHandler = vi.fn((_input?: unknown) => vi.fn());
const mockSyncMainNotificationState = vi.fn((_input?: unknown) => undefined);
const mockOpenLocalModels = vi.fn();

vi.mock('renderer/application/domain/billing/sttBillingStorage', () => ({
  setCurrentSessionId: vi.fn(),
  getCurrentSessionId: vi.fn(() => null),
  loadBillingSummary: vi.fn(() => null),
  getPendingBilling: vi.fn(() => null),
  flushPendingBilling: vi.fn(),
}));

vi.mock('renderer/features/settings/hooks/useSettingScreenState', () => ({
  useSettingScreenState: () => mockUseSettingScreenState(),
}));
vi.mock('renderer/features/auth', () => ({
  useAuthSessionState: () => mockUseAuthSessionState(),
}));
vi.mock('renderer/features/interview/hooks/main/useMainScreenState', () => ({
  useMainScreenState: () => mockUseMainScreenState(),
}));
vi.mock('renderer/features/stt', () => ({
  useSttControlsState: (input: unknown) => mockUseSttControlsState(input),
  useSttSourcePermissionState: (input: unknown) =>
    mockUseSttSourcePermissionState(input),
}));
vi.mock('renderer/features/interview/hooks/useGlobalMicPermissionGate', () => ({
  useGlobalMicPermissionGate: () => mockUseGlobalMicPermissionGate(),
}));
vi.mock('renderer/features/interview/hooks/useNotificationState', () => ({
  useNotificationState: () => mockUseNotificationState(),
}));
vi.mock('renderer/features/interview/hooks/useAppUpdateState', () => ({
  useAppUpdateState: () => mockUseAppUpdateState(),
}));
vi.mock('renderer/store/settings/useSettingsStore', () => ({
  useSettingsStore: mockUseSettingsStore,
}));
vi.mock(
  'renderer/features/settings/ui/shortcutSettings/useShortcutActionWiring',
  () => ({
    useShortcutActionWiring: () => undefined,
  })
);

vi.mock('../../container', () => ({
  MAIN_SCREEN_TEXT: {
    replayControls: {
      updateAvailable: 'Update Available',
      updateVersion: 'v{{version}}',
      updateReady: 'Update',
      updatingUpdate: 'Updating',
      installUpdate: 'Install update',
      updateError: 'Update Failed',
      updateRetry: 'Retry',
      updateChecking: 'Checking...',
      updateDownload: 'Download Update',
      updateInstallHint: 'Install hint text',
    },
    stt: { disabledHint: 'disabled' },
  },
  buildAudioDevices: (input: unknown) => mockBuildAudioDevices(input),
  buildMainLayoutWiring: (input: unknown) => mockBuildMainLayoutWiring(input),
  buildMainQuickControlHandlers: (input: unknown) =>
    mockBuildMainQuickControlHandlers(input),
  buildMainStatusWiring: () => ({
    shouldShowHeaderBar: true,
    isInterviewBusy: false,
  }),
  buildStatusModel: (input: unknown) => mockBuildStatusModel(input),
  createMainNotificationHandler: (input: unknown) =>
    mockCreateMainNotificationHandler(input),
  createNotificationSessionOpener: () => vi.fn(),
  syncMainNotificationState: (input: unknown) =>
    mockSyncMainNotificationState(input),
  MODAL_TEST_IDS: { about: 'about-modal' },
}));

vi.mock('renderer/application/runtime/bootstrap/interviewReplayRuntime', () => ({
  getInterviewReplayRuntime: () => ({ service: {} }),
}));

import { useMainScreenContainerState } from '../useMainScreenContainerState';
import {
  setCurrentSessionId,
  flushPendingBilling,
  loadBillingSummary,
} from 'renderer/application/domain/billing/sttBillingStorage';

const mockSetCurrentSessionId = vi.mocked(setCurrentSessionId);
const mockFlushPendingBilling = vi.mocked(flushPendingBilling);
const mockLoadBillingSummary = vi.mocked(loadBillingSummary);

const mountedRoots: ReturnType<typeof createRoot>[] = [];

/** 中文：容器测试需要的 STT 启停状态，保留稳定的窗口字段。 */
type TestSttViewState = {
  /** 中文：STT 当前是否已经进入监听状态。 */
  status: 'idle' | 'listening';
  /** 中文：当前是否正在执行启动或停止操作。 */
  operation?: 'idle' | 'starting' | 'stopping';
  /** 中文：测试用句窗已缓存秒数。 */
  windowBufferedSec: number;
  /** 中文：测试用句窗总时长秒数。 */
  windowDurationSec: number;
};

const renderContainerHookWithRoot = () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mountedRoots.push(root);
  let snapshot: ReturnType<typeof useMainScreenContainerState> | null = null;

  function Probe() {
    snapshot = useMainScreenContainerState();
    return null;
  }

  act(() => {
    root.render(
      <LocalModelsPresentationContext.Provider
        value={
          {
            models: [],
            onAction: vi.fn(),
            onOpenPrompt: mockOpenLocalModels,
          } satisfies LocalModelsPresentationValue
        }
      >
        <Probe />
      </LocalModelsPresentationContext.Provider>
    );
  });

  return {
    getSnapshot: () => snapshot,
    rerender: () => {
      act(() => {
        root.render(<Probe />);
      });
    },
  };
};

const renderContainerHook = () => {
  return renderContainerHookWithRoot().getSnapshot;
};

afterEach(() => {
  vi.useRealTimers();
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
  vi.clearAllMocks();
  audioRecordingDataListener = null;
});

describe('useMainScreenContainerState', () => {
  it('将首启通知动作连接到应用壳的本地模型选择器', () => {
    const getSnapshot = renderContainerHook();
    act(() =>
      getSnapshot()?.handleNotificationAction({
        messageId: 'first-run',
        actionId: 'open_local_models',
      })
    );

    const dependencies = mockCreateMainNotificationHandler.mock.lastCall?.[0] as
      | { openLocalModels?: () => void }
      | undefined;
    expect(dependencies?.openLocalModels).toEqual(expect.any(Function));
    dependencies?.openLocalModels?.();
    expect(mockOpenLocalModels).toHaveBeenCalledOnce();
  });

  it('面试官页面不再提供错误的 TTS 入口', async () => {
    const base = mockUseMainScreenState();
    const handleUserAction = vi.fn();
    let activeCardId = 'confirmed-first';
    mockUseMainScreenState.mockImplementation(() => ({
      ...base, handleUserAction,
      replayState: {
        ...base.replayState,
        viewState: { ...base.replayState.viewState, selectedSessionId: 'session-tts' },
        overlayViewState: { interviewMode: 'interviewer',
          captureDraft: { text: '未确认草稿不得朗读' },
          cards: { activeCardId, all: [
            { cardId: 'confirmed-first', questionText: '已确认首题', answerText: '参考答案不得朗读' },
            { cardId: 'confirmed-next', questionText: '已确认下一题', nextQuestionDraft: { question: '未确认下一题' } },
          ] },
        },
      },
    }));
    const hook = renderContainerHookWithRoot();
    expect(hook.getSnapshot()?.questionSpeech).toBeNull();
    expect(speechFixture.synthesize).not.toHaveBeenCalled();
    activeCardId = 'confirmed-next';
    hook.rerender();
    expect(hook.getSnapshot()?.questionSpeech).toBeNull();
    expect(handleUserAction).not.toHaveBeenCalled();
    mockUseMainScreenState.mockImplementation(() => base);
  });

  it('routes the visible stop button to cancellation while STT is starting', () => {
    const base = mockUseMainScreenState();
    const startingState = {
      ...base,
      viewState: { ...base.viewState, stt: { ...base.viewState.stt, operation: 'starting' } },
    };
    mockUseMainScreenState.mockReturnValueOnce(startingState);
    renderContainerHook();
    expect(mockBuildMainQuickControlHandlers).toHaveBeenCalledWith(expect.objectContaining({isSttListening:true}));
  });
  it('does not initialize settings screen state during main screen startup', () => {
    const getSnapshot = renderContainerHook();

    expect(getSnapshot()).not.toBeNull();
    expect(mockUseSettingScreenState).not.toHaveBeenCalled();
  });

  it('仅在 STT 启动操作完成后确认来源可用，不在 starting 阶段提前确认', () => {
    const markSourceAvailable =
      sourcePermissionHookResult.confirmSourceAvailable;
    const baseState = mockUseMainScreenState();
    let sttViewState: TestSttViewState = {
      ...baseState.viewState.stt,
      status: 'listening' as const,
      operation: 'starting' as const,
    };
    mockUseMainScreenState.mockClear();
    mockUseMainScreenState.mockImplementation(() => ({
      ...baseState,
      viewState: {
        ...baseState.viewState,
        stt: sttViewState,
      },
    }));

    const { rerender } = renderContainerHookWithRoot();
    expect(markSourceAvailable).not.toHaveBeenCalled();

    sttViewState = { ...sttViewState, operation: 'idle' };
    rerender();

    expect(markSourceAvailable).toHaveBeenCalledWith('other');
    expect(markSourceAvailable).not.toHaveBeenCalledWith('self');
  });

  it('triggers install update from the badge action', async () => {
    mockUseAppUpdateState.mockReturnValue({
      status: 'downloaded',
      version: '0.0.2',
    });

    const getSnapshot = renderContainerHook();
    const state = getSnapshot();

    expect(state?.updateBadge?.label).toContain('Update');
    expect(state?.updateBadge?.label).toContain('0.0.2');

    await act(async () => {
      state?.updateBadge?.onClick();
      await Promise.resolve();
    });

    expect(installUpdateMock).toHaveBeenCalledTimes(1);
  });

  it('shows progress badge while update is downloading in dev mode', () => {
    mockUseAppUpdateState.mockReturnValue({
      status: 'downloading',
      percent: 42,
      transferredBytes: 42,
      totalBytes: 100,
    });

    const getSnapshot = renderContainerHook();

    expect(getSnapshot()?.updateBadge?.label).toBe('Updating 42%');
    expect(getSnapshot()?.updateBadge?.disabled).toBe(true);
  });

  it('exposes local audio capture settings and input devices for pending panel', () => {
    const setLocalAudioCaptureEnabled = vi.fn();
    const setLocalAudioDeviceId = vi.fn();
    let deviceState = { status: 'idle', operation: 'idle' };
    const defaultMainScreenState = mockUseMainScreenState();
    const localAudioMainScreenState = {
      ...defaultMainScreenState,
      getCurrentSttState: () => deviceState,
      inputDevices: [
        { deviceId: 'remote-device', label: 'Remote mic' },
        { deviceId: 'local-device', label: 'Local mic' },
      ] as never,
    };
    mockUseMainScreenState
      .mockReturnValueOnce(localAudioMainScreenState)
      .mockReturnValueOnce(localAudioMainScreenState)
      .mockReturnValueOnce(localAudioMainScreenState);
    const localAudioSettingsSnapshot = {
      language: 'auto',
      overlayOpacity: 100,
      alwaysOnTop: false,
      setOverlayOpacity: vi.fn(),
      toggleAlwaysOnTop: vi.fn(),
      focusModeSettings: {
        windowBounds: { width: 420, height: 720 },
        overlayOpacity: 85,
        teleprompterSettings: mockTeleprompterSettings,
      },
      setFocusModeSettings: vi.fn(),
      selectedAudioDeviceId: 'remote-device' as never,
      setSelectedAudioDeviceId: vi.fn(),
      localAudioCaptureEnabled: true,
      localAudioDeviceId: 'local-device' as never,
      setLocalAudioCaptureEnabled,
      setLocalAudioDeviceId,
      selectedModelByDomain: { ai: { openai: 'gpt-4o' } },
      providerConfigs: {},
      capabilityModelCatalogs: {},
      sttSentenceWindowSec: 60,
      availableProvidersByDomain: { stt: ['macos'] },
    };
    mockUseSettingsStore
      .mockReturnValueOnce(localAudioSettingsSnapshot)
      .mockReturnValueOnce(localAudioSettingsSnapshot)
      .mockReturnValueOnce(localAudioSettingsSnapshot);

    const getSnapshot = renderContainerHook();
    const snapshot = getSnapshot();

    expect(snapshot?.localAudioCaptureEnabled).toBe(true);
    expect(snapshot?.localAudioDeviceId).toBe('local-device');
    expect(snapshot?.selectedAudioDeviceId).toBe('remote-device');
    expect(snapshot?.inputDevices).toEqual([
      { deviceId: 'remote-device', label: 'Remote mic' },
      { deviceId: 'local-device', label: 'Local mic' },
    ]);
    snapshot?.setLocalAudioCaptureEnabled(false);
    snapshot?.setLocalAudioDeviceId('another-local-device');
    expect(setLocalAudioCaptureEnabled).toHaveBeenCalledWith(false);
    expect(setLocalAudioDeviceId).toHaveBeenCalledWith('another-local-device');
    deviceState = { status: 'listening', operation: 'idle' };
    snapshot?.setLocalAudioCaptureEnabled(true);
    snapshot?.setLocalAudioDeviceId('blocked-device');
    expect(setLocalAudioCaptureEnabled).toHaveBeenCalledTimes(1);
    expect(setLocalAudioDeviceId).toHaveBeenCalledTimes(1);
  });

  it('marks local audio input as detected when recording chunks arrive', () => {
    const getSnapshot = renderContainerHookWithRoot();

    expect(getSnapshot.getSnapshot()?.localAudioInputDetected).toBe(false);

    act(() => {
      audioRecordingDataListener?.({ data: new Int16Array([0, 20]) });
    });

    expect(getSnapshot.getSnapshot()?.localAudioInputDetected).toBe(false);

    act(() => {
      audioRecordingDataListener?.({ data: new Int16Array([0, 12_000]) });
    });

    expect(getSnapshot.getSnapshot()?.localAudioInputDetected).toBe(true);
  });

  it('clears local audio input detected after the silence window', () => {
    vi.useFakeTimers();
    const getSnapshot = renderContainerHookWithRoot();

    act(() => {
      audioRecordingDataListener?.({ data: new Int16Array([0, 12_000]) });
    });

    expect(getSnapshot.getSnapshot()?.localAudioInputDetected).toBe(true);

    act(() => {
      vi.advanceTimersByTime(899);
    });

    expect(getSnapshot.getSnapshot()?.localAudioInputDetected).toBe(true);

    act(() => {
      vi.advanceTimersByTime(1);
    });

    expect(getSnapshot.getSnapshot()?.localAudioInputDetected).toBe(false);
  });

  it('does not fallback stt provider to macos when selection is cleared', () => {
    mockUseSettingsStore.mockReturnValueOnce({
      language: 'auto',
      overlayOpacity: 100,
      alwaysOnTop: false,
      setOverlayOpacity: vi.fn(),
      toggleAlwaysOnTop: vi.fn(),
      focusModeSettings: {
        windowBounds: { width: 420, height: 720 },
        overlayOpacity: 85,
        teleprompterSettings: mockTeleprompterSettings,
      },
      setFocusModeSettings: vi.fn(),
      selectedAudioDeviceId: null,
      setSelectedAudioDeviceId: vi.fn(),
      localAudioCaptureEnabled: false,
      localAudioDeviceId: null,
      setLocalAudioCaptureEnabled: vi.fn(),
      setLocalAudioDeviceId: vi.fn(),
      selectedModelByDomain: { ai: { openai: 'gpt-4o' } },
      providerConfigs: {},
      capabilityModelCatalogs: {},
      sttSentenceWindowSec: 60,
      availableProvidersByDomain: { stt: [] },
    });

    renderContainerHook();

    expect(mockUseSttControlsState).toHaveBeenCalledWith(
      expect.objectContaining({
        sttProvider: null,
        sttAvailableProviders: [],
      })
    );
  });

  it('uses the formal STT capability selection instead of the legacy provider field', () => {
    const bindingId = 'stt:tencent-asr:tencent-realtime:server::';
    vi.stubGlobal('window', {
      App: {
        capabilities: {
          /** 中文：测试运行时只注册正式选择的 Tencent 持续识别 Service。 */
          getSnapshot: () => ({
            providersByDomain: { ai: [], embedding: [], ocr: [] },
            sttServiceKeys: ['tencent-asr:tencent-realtime'],
          }),
        },
      },
    });
    mockUseSettingsStore.getState.mockReturnValueOnce({
      /** 中文：旧镜像故意保留旧 Provider，验证它不会再参与运行时决策。 */
      selectedProviderByDomain: { ai: 'openai', stt: 'macos' },
      providerSourceByDomain: { stt: { macos: 'local' } },
      selectedAudioDeviceId: null,
      providerConfigs: {},
      capabilityBindingsById: {
        [bindingId]: {
          bindingId,
          domain: 'stt',
          providerId: 'tencent-asr',
          serviceId: 'tencent-realtime',
          source: 'server',
          validation: 'valid',
        },
      },
      capabilitySelectionByDomain: {
        stt: { domain: 'stt', bindingId },
      },
    } as never);

    renderContainerHook();

    expect(mockUseSttControlsState).toHaveBeenCalledWith(
      expect.objectContaining({
        sttProvider: 'tencent-asr',
      })
    );
  });

  it('syncs billing session ID when a replay session is selected', () => {
    mockLoadBillingSummary.mockReturnValue({
      totalAttempts: 2,
      successfulCommits: 2,
      totalSeconds: 10,
    });
    mockUseMainScreenState.mockReturnValueOnce({
      ...mockUseMainScreenState(),
      replayState: {
        overlayViewState: {},
        viewState: {
          selectedSessionId: 'interview_session_A',
        },
      },
    });

    renderContainerHook();

    // setCurrentSessionId and flushPendingBilling should be called for the selected session
    expect(mockSetCurrentSessionId).toHaveBeenCalledWith('interview_session_A');
    expect(mockFlushPendingBilling).toHaveBeenCalledWith('interview_session_A');
    expect(mockLoadBillingSummary).toHaveBeenCalledWith('interview_session_A');
  });

  it('resets billing summary when switching to a session with no billing data', () => {
    mockLoadBillingSummary.mockReturnValue(null);
    mockUseMainScreenState.mockReturnValueOnce({
      ...mockUseMainScreenState(),
      replayState: {
        overlayViewState: {},
        viewState: {
          selectedSessionId: 'interview_session_B',
        },
      },
    });

    renderContainerHook();

    expect(mockSetCurrentSessionId).toHaveBeenCalledWith('interview_session_B');
    expect(mockLoadBillingSummary).toHaveBeenCalledWith('interview_session_B');
  });

  it('shows error badge with retry when update enters error state', () => {
    mockUseAppUpdateState.mockReturnValue({
      status: 'error',
      message: 'update_error',
    });

    const getSnapshot = renderContainerHook();
    const badge = getSnapshot()?.updateBadge;

    expect(badge?.label).toBe('Update Failed');
    expect(badge?.disabled).toBeFalsy();
  });

  it('calls checkForUpdates when error badge retry is clicked', async () => {
    mockUseAppUpdateState.mockReturnValue({
      status: 'error',
      message: 'network_error',
    });

    const getSnapshot = renderContainerHook();

    await act(async () => {
      getSnapshot()?.updateBadge?.onClick();
      await Promise.resolve();
    });

    expect(checkForUpdatesMock).toHaveBeenCalledTimes(1);
  });

  it('shows checking badge while update is being checked', () => {
    mockUseAppUpdateState.mockReturnValue({ status: 'checking' });

    const getSnapshot = renderContainerHook();
    const badge = getSnapshot()?.updateBadge;

    expect(badge?.label).toBe('Checking...');
    expect(badge?.disabled).toBe(true);
  });

  it('includes version in badge label when update is available with version', () => {
    mockUseAppUpdateState.mockReturnValue({
      status: 'available',
      version: '0.0.29',
    });

    const getSnapshot = renderContainerHook();
    const badge = getSnapshot()?.updateBadge;

    expect(badge?.label).toContain('0.0.29');
  });

  it('includes version in badge label when update is downloaded with version', () => {
    mockUseAppUpdateState.mockReturnValue({
      status: 'downloaded',
      version: '0.0.30',
    });

    const getSnapshot = renderContainerHook();
    const badge = getSnapshot()?.updateBadge;

    expect(badge?.label).toContain('0.0.30');
  });

  it('clears currentSessionId when no replay session is selected (live mode)', () => {
    mockUseMainScreenState.mockReturnValueOnce({
      ...mockUseMainScreenState(),
      replayState: {
        overlayViewState: {},
        viewState: {
          selectedSessionId: null,
        },
      },
    });

    renderContainerHook();

    // Should set currentSessionId to null for live mode
    expect(mockSetCurrentSessionId).toHaveBeenCalledWith(null);
  });

  it('syncs overlay opacity changes to the real window', () => {
    let overlayOpacity = 100;
    mockUseSettingsStore.mockImplementation(() => ({
      language: 'auto',
      overlayOpacity,
      alwaysOnTop: false,
      setOverlayOpacity: vi.fn(),
      toggleAlwaysOnTop: vi.fn(),
      focusModeSettings: {
        windowBounds: { width: 420, height: 720 },
        overlayOpacity: 85,
        teleprompterSettings: mockTeleprompterSettings,
      },
      setFocusModeSettings: vi.fn(),
      selectedAudioDeviceId: null,
      setSelectedAudioDeviceId: vi.fn(),
      localAudioCaptureEnabled: false,
      localAudioDeviceId: null,
      setLocalAudioCaptureEnabled: vi.fn(),
      setLocalAudioDeviceId: vi.fn(),
      selectedModelByDomain: { ai: { openai: 'gpt-4o' } },
      providerConfigs: {},
      capabilityModelCatalogs: {},
      sttSentenceWindowSec: 60,
      availableProvidersByDomain: { stt: ['macos'] },
    }));
    const { rerender } = renderContainerHookWithRoot();
    setOpacityMock.mockClear();

    overlayOpacity = 76;
    rerender();

    expect(setOpacityMock).toHaveBeenCalledWith(76);
  });

  it('does not use session review state to gate STT_START dispatch', () => {
    const handleUserAction = vi.fn();
    const baseState = mockUseMainScreenState();
    const generatingState = {
      ...baseState,
      handleUserAction,
      replayState: {
        ...baseState.replayState,
        viewState: {
          ...baseState.replayState.viewState,
          reviewStatus: 'generating',
        },
      },
    };
    mockUseMainScreenState
      .mockReturnValueOnce(generatingState)
      .mockReturnValueOnce(generatingState)
      .mockReturnValueOnce(generatingState);

    const getSnapshot = renderContainerHook();

    act(() => {
      getSnapshot()?.handleUserAction({ type: 'STT_START' });
      getSnapshot()?.handleUserAction({ type: 'STT_STOP' });
    });

    expect(handleUserAction).toHaveBeenCalledWith({ type: 'STT_START' });
    expect(handleUserAction).toHaveBeenCalledWith({ type: 'STT_STOP' });
    expect(getSnapshot()?.sttControlEnabled).toBe(true);
  });

  it('does not disable STT controls from interviewer scoring metadata', () => {
    const handleUserAction = vi.fn();
    const baseState = mockUseMainScreenState();
    const generatingState = {
      ...baseState,
      handleUserAction,
      replayState: {
        ...baseState.replayState,
        overlayViewState: {
          interviewerSessionReview: {
            status: 'generating',
            assessedCardIds: [],
            unassessedCardIds: [],
            updatedAt: 1,
          },
        },
        viewState: {
          ...baseState.replayState.viewState,
          reviewStatus: 'idle',
        },
      },
    };
    mockUseMainScreenState
      .mockReturnValueOnce(generatingState)
      .mockReturnValueOnce(generatingState)
      .mockReturnValueOnce(generatingState);

    const getSnapshot = renderContainerHook();
    act(() => {
      getSnapshot()?.handleUserAction({ type: 'STT_START' });
    });

    expect(handleUserAction).toHaveBeenCalledWith({ type: 'STT_START' });
    expect(getSnapshot()?.sttControlEnabled).toBe(true);
  });
});
