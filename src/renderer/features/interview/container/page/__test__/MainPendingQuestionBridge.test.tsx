// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InterviewUserAction } from
  'renderer/application/types/InterviewApplicationTypes';
import { MainPendingQuestionBridge } from '../MainPendingQuestionBridge.container';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { publishSttCaptureActivity, __resetSttLevelTelemetryStoreForTests } from 'renderer/shared/runtime/sttTelemetry/sttLevelTelemetryStore';

const mountedRoots: Array<ReturnType<typeof createRoot>> = [];

vi.mock('renderer/features/interview/ui/PendingQuestionPanel', () => ({
  PendingQuestionPanel: ({
    modeLabel,
    helperText,
    sendLabel,
    submitDisabled,
    initialQuestion,
    localAudioCaptureEnabled,
    localAudioDeviceId,
    localAudioInputDetected,
    remoteAudioDeviceId,
    localAudioDevices,
    onLocalAudioCaptureEnabledChange,
    onLocalAudioDeviceChange,
    onPrepareQuestionSend,
    onGetAnswer,
    failedSubmissionState,
    onFailedSubmissionChange,
    onRetryFailedSubmission,
    onDiscardFailedSubmission,
  }: {
    modeLabel?: string;
    helperText?: string;
    sendLabel?: string;
    submitDisabled?: boolean;
    initialQuestion?: boolean;
    localAudioCaptureEnabled?: boolean;
    localAudioDeviceId?: string | null;
    localAudioInputDetected?: boolean;
    remoteAudioDeviceId?: string | null;
    localAudioDevices?: Array<{ deviceId: string; label: string }>;
    onLocalAudioCaptureEnabledChange?: (enabled: boolean) => void;
    onLocalAudioDeviceChange?: (deviceId: string | null) => void;
    onPrepareQuestionSend?: () => Promise<void>;
    onGetAnswer?: (text: string, aiInput?: unknown, recoveryId?: string, sttSessionIdentity?: string | null) => void;
    failedSubmissionState?: { text: string; recoveryId: string; retryUnavailable?: boolean } | null;
    onFailedSubmissionChange?: (value: null) => void;
    onRetryFailedSubmission?: (value: { text: string; recoveryId: string }) => Promise<unknown>;
    onDiscardFailedSubmission?: (value: { text: string; recoveryId: string }) => Promise<void>;
  }) => (
    <>
      <button
        type="button"
        data-helper-text={helperText ?? ''}
        data-initial-question={String(Boolean(initialQuestion))}
        data-local-audio-enabled={String(Boolean(localAudioCaptureEnabled))}
        data-local-audio-device={localAudioDeviceId ?? ''}
        data-local-device-count={String(localAudioDevices?.length ?? 0)}
        data-local-input-detected={String(Boolean(localAudioInputDetected))}
        data-mode-label={modeLabel ?? ''}
        data-remote-audio-device={remoteAudioDeviceId ?? ''}
        data-send-label={sendLabel ?? ''}
        data-testid="pending-bridge-send"
        disabled={submitDisabled}
        onClick={() => {
          onLocalAudioCaptureEnabledChange?.(!localAudioCaptureEnabled);
          onLocalAudioDeviceChange?.('local-device');
          onPrepareQuestionSend?.();
          onGetAnswer?.('候选人回答会使用缓存');
        }}
      >
        send
      </button>
      {failedSubmissionState ? (
        <div data-testid="bridge-failed-question" data-recovery-id={failedSubmissionState.recoveryId}>{failedSubmissionState.text}
          <button type="button" data-testid="bridge-retry-failed" disabled={failedSubmissionState.retryUnavailable} onClick={() => onRetryFailedSubmission?.(failedSubmissionState)}>retry</button>
          <button type="button" data-testid="bridge-discard-failed" onClick={async () => { await onDiscardFailedSubmission?.(failedSubmissionState); onFailedSubmissionChange?.(null); }}>discard</button>
        </div>
      ) : null}
    </>
  ),
}));

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
});

const renderBridge = (
  overrides: Partial<React.ComponentProps<typeof MainPendingQuestionBridge>> = {}
) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mountedRoots.push(root);
  const onOverlayAction = vi
    .fn<(action: InterviewUserAction) => Promise<void | false>>()
    .mockResolvedValue(undefined);
  const onRuntimeAction = vi
    .fn<(action: InterviewUserAction) => Promise<void>>()
    .mockResolvedValue(undefined);

  const defaultProps: React.ComponentProps<typeof MainPendingQuestionBridge> = {
        overlayViewState: {
          status: 'idle',
          stt: { status: 'idle' },
          ai: { status: 'idle' },
          interviewMode: 'interviewer',
          cards: {
            all: [],
            activeCardId: 'card-1',
            totalCount: 1,
            hasMore: false,
          },
        } as React.ComponentProps<typeof MainPendingQuestionBridge>['overlayViewState'],
        runtimeViewState: {
          status: 'idle',
          stt: { status: 'idle' },
          ai: { status: 'idle' },
        } as React.ComponentProps<typeof MainPendingQuestionBridge>['runtimeViewState'],
        selectedSessionId: 'session-1',
        pendingSttState: 'idle',
        sttSentenceWindowSec: 60,
        sttServiceCapability: { maxWindowSec: 60 },
        sttExecutionKind: 'unary',
        sttControlEnabled: true,
        sttControlHint: '',
        localAudioCaptureEnabled: false,
        localAudioDeviceId: null,
        localAudioInputDetected: false,
        remoteAudioDeviceId: 'remote-device',
        localAudioDevices: [],
        onLocalAudioCaptureEnabledChange: vi.fn(),
        onLocalAudioDeviceChange: vi.fn(),
        onCreateSession: vi.fn().mockResolvedValue('session-1'),
        onOverlayAction,
        onRuntimeAction,
        onToggleStt: vi.fn(),
        onCaptureScreenshot: vi.fn(),
        onUndoSttAppend: vi.fn(),
        onResetTranscript: vi.fn(),
  } as React.ComponentProps<typeof MainPendingQuestionBridge>;
  // 中文：同一个挂载实例用于模拟 STT 停止重开和面板重渲染。
  const rerender = (nextOverrides: Partial<React.ComponentProps<typeof MainPendingQuestionBridge>> = {}) => {
    act(() => {
      root.render(<MainPendingQuestionBridge {...defaultProps} {...overrides} {...nextOverrides} />);
    });
  };
  rerender();

  return { container, onOverlayAction, onRuntimeAction, rerender };
};

describe('MainPendingQuestionBridge', () => {
  it('切换目标后迟到的收尾失败不会显示在新卡片', async () => {
    vi.useFakeTimers();
    try {
      __resetSttLevelTelemetryStoreForTests();
      useSettingsStore.getState().setAutoQuestionEnabled(true);
      const overlayViewState = {
        status: 'idle', stt: { status: 'listening' }, ai: { status: 'idle' }, interviewMode: 'interviewee',
        cards: { all: [], activeCardId: 'old-card', totalCount: 1, hasMore: false },
      } as React.ComponentProps<typeof MainPendingQuestionBridge>['overlayViewState'];
      const { container, onOverlayAction, rerender } = renderBridge({ overlayViewState, pendingSttState: 'capturing', getSttSessionMode: () => 'sentence_window_commit' });
      let fail: (result: false) => void = () => undefined;
      onOverlayAction.mockImplementationOnce(() => new Promise(resolve => { fail = resolve; }));
      act(() => { publishSttCaptureActivity(true); });
      await act(async () => { await vi.advanceTimersByTimeAsync(100); });
      act(() => { publishSttCaptureActivity(false); });
      for (let i = 0; i < 5; i += 1) {
        await act(async () => { await vi.advanceTimersByTimeAsync(500); });
        act(() => { publishSttCaptureActivity(false); });
      }
      const action = onOverlayAction.mock.calls[0]?.[0];
      if (action?.type !== 'AI_REQUEST_ANSWER') throw new Error('missing question');
      rerender({ overlayViewState: { ...overlayViewState, cards: { all: [], activeCardId: 'new-card', totalCount: 2, hasMore: false } } as typeof overlayViewState });
      await act(async () => { fail(false); await Promise.resolve(); });
      expect(container.querySelector('[data-testid="bridge-failed-question"]')).toBeNull();
      expect(onOverlayAction).toHaveBeenCalledWith({ type: 'DISCARD_REPLAY_AUDIO_EVIDENCE', recoveryId: action.replayEvidenceRecoveryId });
    } finally {
      act(() => { useSettingsStore.getState().setAutoQuestionEnabled(false); });
      vi.useRealTimers();
    }
  });
  it('并发轮次均收尾失败时保留每一项恢复入口', async () => {
    vi.useFakeTimers();
    try {
      __resetSttLevelTelemetryStoreForTests();
      useSettingsStore.getState().setAutoQuestionEnabled(true);
      const overlayViewState = {
        status: 'idle', stt: { status: 'listening' }, ai: { status: 'idle' }, interviewMode: 'interviewee',
        cards: { all: [], activeCardId: 'card-1', totalCount: 1, hasMore: false },
      } as React.ComponentProps<typeof MainPendingQuestionBridge>['overlayViewState'];
      const { container, onOverlayAction } = renderBridge({ overlayViewState, pendingSttState: 'capturing', getSttSessionMode: () => 'sentence_window_commit' });
      const finishes: Array<(value: false) => void> = [];
      onOverlayAction.mockImplementation(action => action.type === 'AI_REQUEST_ANSWER'
        ? new Promise(resolve => { finishes.push(resolve); })
        : Promise.resolve());
      for (let turn = 0; turn < 2; turn += 1) {
        act(() => { publishSttCaptureActivity(true); });
        await act(async () => { await vi.advanceTimersByTimeAsync(100); });
        act(() => { publishSttCaptureActivity(false); });
        for (let i = 0; i < 5; i += 1) {
          await act(async () => { await vi.advanceTimersByTimeAsync(500); });
          act(() => { publishSttCaptureActivity(false); });
        }
      }
      expect(finishes).toHaveLength(2);
      const actions = onOverlayAction.mock.calls.map(call => call[0]).filter(action => action.type === 'AI_REQUEST_ANSWER');
      await act(async () => { finishes[0](false); finishes[1](false); await Promise.resolve(); });
      expect(container.querySelector('[data-testid="bridge-failed-question"]')?.getAttribute('data-recovery-id')).toBe(actions[0].replayEvidenceRecoveryId);
      await act(async () => { (container.querySelector('[data-testid="bridge-discard-failed"]') as HTMLButtonElement).click(); await Promise.resolve(); });
      expect(container.querySelector('[data-testid="bridge-failed-question"]')?.getAttribute('data-recovery-id')).toBe(actions[1].replayEvidenceRecoveryId);
    } finally {
      act(() => { useSettingsStore.getState().setAutoQuestionEnabled(false); });
      vi.useRealTimers();
    }
  });
  it('自动提问使用独立等待时间，不受 STT 句窗等待设置影响', async () => {
    vi.useFakeTimers();
    try {
      __resetSttLevelTelemetryStoreForTests();
      useSettingsStore.getState().setAutoQuestionEnabled(true);
      useSettingsStore.getState().setAutoQuestionSilenceMs(900);
      useSettingsStore.getState().setSttAutoCommitSilenceMs(4000);
      const overlayViewState = {
        status: 'idle', stt: { status: 'listening' }, ai: { status: 'idle' }, interviewMode: 'interviewee',
        cards: { all: [], activeCardId: null, totalCount: 0, hasMore: false },
      } as React.ComponentProps<typeof MainPendingQuestionBridge>['overlayViewState'];
      const { onOverlayAction } = renderBridge({ overlayViewState, pendingSttState: 'capturing', getSttSessionMode: () => 'sentence_window_commit' });
      act(() => { publishSttCaptureActivity(true); });
      await act(async () => { await vi.advanceTimersByTimeAsync(100); });
      act(() => { publishSttCaptureActivity(false); });
      await act(async () => { await vi.advanceTimersByTimeAsync(500); });
      act(() => { publishSttCaptureActivity(false); });
      expect(onOverlayAction).not.toHaveBeenCalled();
      await act(async () => { await vi.advanceTimersByTimeAsync(500); });
      expect(onOverlayAction).toHaveBeenCalledWith(expect.objectContaining({ type: 'AI_REQUEST_ANSWER' }));
    } finally {
      act(() => { useSettingsStore.getState().setAutoQuestionEnabled(false); useSettingsStore.getState().setAutoQuestionSilenceMs(2000); useSettingsStore.getState().setSttAutoCommitSilenceMs(900); });
      vi.useRealTimers();
    }
  });
  it('启用自动提问后，对方讲话并静音才走相同的发送动作', async () => {
    vi.useFakeTimers();
    try {
      __resetSttLevelTelemetryStoreForTests();
      useSettingsStore.getState().setAutoQuestionEnabled(true);
      const overlayViewState = {
        status: 'idle', stt: { status: 'listening' }, ai: { status: 'idle' }, interviewMode: 'interviewee',
        cards: { all: [], activeCardId: null, totalCount: 0, hasMore: false },
      } as React.ComponentProps<typeof MainPendingQuestionBridge>['overlayViewState'];
      const { onOverlayAction } = renderBridge({ overlayViewState, pendingSttState: 'capturing', getSttSessionMode: () => 'sentence_window_commit' });
      act(() => { publishSttCaptureActivity(true); });
      await act(async () => { await vi.advanceTimersByTimeAsync(100); });
      act(() => { publishSttCaptureActivity(false); });
      for (let i = 0; i < 5; i += 1) {
        await act(async () => { await vi.advanceTimersByTimeAsync(500); });
        act(() => { publishSttCaptureActivity(false); });
      }
      expect(onOverlayAction).toHaveBeenCalledWith(expect.objectContaining({ type: 'AI_REQUEST_ANSWER', question: '' }));
    } finally {
      act(() => { useSettingsStore.getState().setAutoQuestionEnabled(false); });
      vi.useRealTimers();
    }
  });
  it('自动提问期间活动卡片变化后，下一题独立提交且不等待前题完成', async () => {
    vi.useFakeTimers();
    try {
      __resetSttLevelTelemetryStoreForTests();
      useSettingsStore.getState().setAutoQuestionEnabled(true);
      /** 中文：模拟第一道自动提问尚未返回时创建的新活动卡片。 */
      let resolveFirstRequest: ((value: void | false) => void) | undefined;
      const overlayViewState = {
        status: 'idle',
        stt: { status: 'listening' },
        ai: { status: 'idle' },
        interviewMode: 'interviewee',
        cards: { all: [], activeCardId: 'card-1', totalCount: 1, hasMore: false },
      } as React.ComponentProps<typeof MainPendingQuestionBridge>['overlayViewState'];
      const { onOverlayAction, rerender } = renderBridge({
        overlayViewState,
        pendingSttState: 'capturing',
        getSttSessionMode: () => 'sentence_window_commit',
      });
      onOverlayAction.mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveFirstRequest = resolve;
          })
      );

      act(() => { publishSttCaptureActivity(true); });
      await act(async () => { await vi.advanceTimersByTimeAsync(100); });
      act(() => { publishSttCaptureActivity(false); });
      for (let i = 0; i < 5; i += 1) {
        await act(async () => { await vi.advanceTimersByTimeAsync(500); });
        act(() => { publishSttCaptureActivity(false); });
      }
      expect(onOverlayAction).toHaveBeenCalledTimes(1);

      rerender({
        overlayViewState: {
          ...overlayViewState,
          cards: { all: [], activeCardId: 'card-2', totalCount: 2, hasMore: false },
        } as React.ComponentProps<typeof MainPendingQuestionBridge>['overlayViewState'],
      });
      act(() => { publishSttCaptureActivity(true); });
      await act(async () => { await vi.advanceTimersByTimeAsync(100); });
      act(() => { publishSttCaptureActivity(false); });
      for (let i = 0; i < 5; i += 1) {
        await act(async () => { await vi.advanceTimersByTimeAsync(500); });
        act(() => { publishSttCaptureActivity(false); });
      }
      expect(onOverlayAction).toHaveBeenCalledTimes(2);
      const firstAction = onOverlayAction.mock.calls[0]?.[0];
      const secondAction = onOverlayAction.mock.calls[1]?.[0];
      const firstQuestionAction =
        firstAction?.type === 'AI_REQUEST_ANSWER' ? firstAction : undefined;
      const secondQuestionAction =
        secondAction?.type === 'AI_REQUEST_ANSWER' ? secondAction : undefined;
      expect(firstAction).toMatchObject({
        replayEvidenceCardId: 'card-1',
        queueWhenBusy: true,
      });
      expect(secondAction).toMatchObject({
        replayEvidenceCardId: 'card-2',
        queueWhenBusy: true,
      });
      expect(firstQuestionAction?.replayEvidenceRecoveryId).not.toBe(
        secondQuestionAction?.replayEvidenceRecoveryId
      );

      await act(async () => {
        resolveFirstRequest?.();
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(onOverlayAction).toHaveBeenCalledTimes(2);
    } finally {
      act(() => { useSettingsStore.getState().setAutoQuestionEnabled(false); });
      vi.useRealTimers();
    }
  });
  it('连续模式发送时必须要求明确的识别收尾', async () => {
    vi.useFakeTimers();
    try {
      __resetSttLevelTelemetryStoreForTests();
      useSettingsStore.getState().setAutoQuestionEnabled(true);
      const overlayViewState = {
        status: 'idle', stt: { status: 'listening' }, ai: { status: 'idle' }, interviewMode: 'interviewee',
        cards: { all: [], activeCardId: null, totalCount: 0, hasMore: false },
      } as React.ComponentProps<typeof MainPendingQuestionBridge>['overlayViewState'];
      const { onOverlayAction } = renderBridge({ overlayViewState, pendingSttState: 'capturing', getSttSessionMode: () => 'continuous_stream', canFinalizeCurrentTurn: () => true });
      act(() => { publishSttCaptureActivity(true); });
      act(() => { publishSttCaptureActivity(false); });
      for (let i = 0; i < 5; i += 1) {
        await act(async () => { await vi.advanceTimersByTimeAsync(500); });
        act(() => { publishSttCaptureActivity(false); });
      }
      expect(onOverlayAction).toHaveBeenCalledWith(expect.objectContaining({ requireFinalizedStt: true }));
    } finally {
      act(() => { useSettingsStore.getState().setAutoQuestionEnabled(false); });
      vi.useRealTimers();
    }
  });
  it('自动提问失败后，STT 重开仍保留原恢复身份，并可显式丢弃', async () => {
    vi.useFakeTimers();
    try {
      __resetSttLevelTelemetryStoreForTests();
      useSettingsStore.getState().setAutoQuestionEnabled(true);
      let currentSttIdentity = 'stt-session-1';
      const getSttSessionIdentity = () => currentSttIdentity;
      const overlayViewState = {
        status: 'idle', stt: { status: 'listening' }, ai: { status: 'idle' }, interviewMode: 'interviewee',
        cards: { all: [], activeCardId: 'card-1', totalCount: 1, hasMore: false },
      } as React.ComponentProps<typeof MainPendingQuestionBridge>['overlayViewState'];
      const { container, onOverlayAction, rerender } = renderBridge({
        overlayViewState,
        pendingSttState: 'capturing',
        getSttSessionMode: () => 'sentence_window_commit',
        getSttSessionIdentity,
      });
      onOverlayAction.mockResolvedValue(false);
      act(() => { publishSttCaptureActivity(true); });
      await act(async () => { await vi.advanceTimersByTimeAsync(100); });
      act(() => { publishSttCaptureActivity(false); });
      for (let i = 0; i < 5; i += 1) {
        await act(async () => { await vi.advanceTimersByTimeAsync(500); });
        act(() => { publishSttCaptureActivity(false); });
      }
      await act(async () => { await Promise.resolve(); });
      const firstAction = onOverlayAction.mock.calls[0]?.[0];
      expect(firstAction).toMatchObject({
        type: 'AI_REQUEST_ANSWER',
        replayEvidenceSttSessionIdentity: 'stt-session-1',
        replayEvidenceCardId: 'card-1',
      });
      if (firstAction?.type !== 'AI_REQUEST_ANSWER') throw new Error('missing automatic question action');
      expect(firstAction.replayEvidenceRecoveryId).toEqual(expect.any(String));
      expect(container.querySelector('[data-testid="bridge-failed-question"]')).not.toBeNull();

      const retry = container.querySelector('[data-testid="bridge-retry-failed"]') as HTMLButtonElement | null;
      await act(async () => { retry?.click(); });
      const retryAction = onOverlayAction.mock.calls[1]?.[0];
      expect(retryAction).toMatchObject({
        type: 'AI_REQUEST_ANSWER',
        replayEvidenceRecoveryId: firstAction.replayEvidenceRecoveryId,
        replayEvidenceSttSessionIdentity: 'stt-session-1',
        replayEvidenceCardId: 'card-1',
        requireFinalizedStt: true,
      });

      currentSttIdentity = 'stt-session-2';
      rerender({ pendingSttState: 'idle' });
      const unavailableRetry = container.querySelector('[data-testid="bridge-retry-failed"]') as HTMLButtonElement | null;
      expect(unavailableRetry?.disabled).toBe(true);

      const discard = container.querySelector('[data-testid="bridge-discard-failed"]') as HTMLButtonElement | null;
      await act(async () => { discard?.click(); });
      expect(onOverlayAction).toHaveBeenLastCalledWith({
        type: 'DISCARD_REPLAY_AUDIO_EVIDENCE',
        recoveryId: firstAction.replayEvidenceRecoveryId,
      });
      expect(container.querySelector('[data-testid="bridge-failed-question"]')).toBeNull();
    } finally {
      act(() => { useSettingsStore.getState().setAutoQuestionEnabled(false); });
      vi.useRealTimers();
    }
  });
  it('passes the first-question state to the pending composer', () => {
    const { container } = renderBridge({ isInitialQuestion: true });
    const button = container.querySelector(
      '[data-testid="pending-bridge-send"]'
    );

    expect(button?.getAttribute('data-initial-question')).toBe('true');
  });

  it('routes interviewer pending send to candidate answer draft', async () => {
    const { container, onOverlayAction, onRuntimeAction } = renderBridge();
    const button = container.querySelector(
      '[data-testid="pending-bridge-send"]'
    ) as HTMLButtonElement | null;

    expect(button?.dataset.modeLabel).toBe('Candidate answer draft');
    expect(button?.dataset.sendLabel).toBe('Submit for Assessment');

    await act(async () => {
      button?.click();
    });

    expect(onOverlayAction).toHaveBeenCalledWith({
      type: 'SUBMIT_CAPTURE_DRAFT',
      draft: expect.objectContaining({
        kind: 'candidate_answer',
        text: '候选人回答会使用缓存',
      }),
    });
    expect(onOverlayAction).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'AI_REQUEST_ANSWER' })
    );
    expect(onRuntimeAction).toHaveBeenCalledWith({
      type: 'PREPARE_PENDING_QUESTION_SEND',
    });
  });

  it('prepares the send boundary before the submit promise settles', async () => {
    let resolveSubmit: (() => void) | undefined;
    const submit = new Promise<void>(resolve => {
      resolveSubmit = resolve;
    });
    const onOverlayAction = vi.fn().mockReturnValue(submit);
    const { container, onRuntimeAction } = renderBridge({ onOverlayAction });
    const button = container.querySelector(
      '[data-testid="pending-bridge-send"]'
    ) as HTMLButtonElement | null;

    act(() => {
      button?.click();
    });
    expect(onRuntimeAction).toHaveBeenCalledWith({
      type: 'PREPARE_PENDING_QUESTION_SEND',
    });

    await act(async () => {
      resolveSubmit?.();
      await submit;
    });
    expect(onRuntimeAction).not.toHaveBeenCalledWith({
      type: 'DISMISS_PENDING_QUESTION',
    });
  });

  it('binds QA pending cleanup to the pending question that was submitted', async () => {
    let resolveSubmit: (() => void) | undefined;
    const submit = new Promise<void>(resolve => {
      resolveSubmit = resolve;
    });
    const onOverlayAction = vi.fn().mockReturnValue(submit);
    const { container, onRuntimeAction } = renderBridge({
      onOverlayAction,
      overlayViewState: {
        status: 'idle',
        stt: { status: 'idle' },
        ai: { status: 'idle' },
        interviewMode: 'interviewee',
        pendingQuestion: {
          text: '问题A',
          source: 'stt',
          timestamp: 101,
        },
        cards: {
          all: [],
          activeCardId: 'card-1',
          totalCount: 1,
          hasMore: false,
        },
      },
    });
    const button = container.querySelector(
      '[data-testid="pending-bridge-send"]'
    ) as HTMLButtonElement | null;

    act(() => {
      button?.click();
    });
    expect(onRuntimeAction).toHaveBeenCalledWith({
      type: 'PREPARE_PENDING_QUESTION_SEND',
      expectedTimestamp: 101,
    });

    await act(async () => {
      resolveSubmit?.();
      await submit;
    });

    expect(onRuntimeAction).not.toHaveBeenCalledWith({
      type: 'DISMISS_PENDING_QUESTION',
      expectedTimestamp: 101,
    });
  });

  it('keeps pending when submit fails', async () => {
    const onOverlayAction = vi
      .fn()
      .mockRejectedValue(new Error('persist failed'));
    const { container, onRuntimeAction } = renderBridge({ onOverlayAction });
    const button = container.querySelector(
      '[data-testid="pending-bridge-send"]'
    ) as HTMLButtonElement | null;

    await act(async () => {
      button?.click();
      await Promise.resolve();
    });

    expect(onRuntimeAction).toHaveBeenCalledWith({
      type: 'PREPARE_PENDING_QUESTION_SEND',
    });
  });

  it('disables interviewer pending send when active card is missing', () => {
    const { container, onOverlayAction } = renderBridge({
      overlayViewState: {
        status: 'idle',
        stt: { status: 'idle' },
        ai: { status: 'idle' },
        interviewMode: 'interviewer',
        cards: {
          all: [],
          activeCardId: null,
          totalCount: 0,
          hasMore: false,
        },
      },
    });
    const button = container.querySelector(
      '[data-testid="pending-bridge-send"]'
    ) as HTMLButtonElement | null;

    expect(button?.disabled).toBe(true);
    expect(button?.dataset.helperText).toBe(
      'Create or select the current question card first'
    );

    act(() => {
      button?.click();
    });

    expect(onOverlayAction).not.toHaveBeenCalled();
  });

  it('passes local audio capture settings through to pending panel', () => {
    const onLocalAudioCaptureEnabledChange = vi.fn();
    const onLocalAudioDeviceChange = vi.fn();
    const { container } = renderBridge({
      localAudioCaptureEnabled: true,
      localAudioDeviceId: 'local-device',
      localAudioInputDetected: true,
      remoteAudioDeviceId: 'remote-device',
      localAudioDevices: [
        { deviceId: 'remote-device', label: 'Remote mic' },
        { deviceId: 'local-device', label: 'Local mic' },
      ],
      onLocalAudioCaptureEnabledChange,
      onLocalAudioDeviceChange,
    });
    const button = container.querySelector(
      '[data-testid="pending-bridge-send"]'
    ) as HTMLButtonElement | null;

    expect(button?.dataset.localAudioEnabled).toBe('true');
    expect(button?.dataset.localAudioDevice).toBe('local-device');
    expect(button?.dataset.localInputDetected).toBe('true');
    expect(button?.dataset.remoteAudioDevice).toBe('remote-device');
    expect(button?.dataset.localDeviceCount).toBe('2');

    act(() => {
      button?.click();
    });

    expect(onLocalAudioCaptureEnabledChange).toHaveBeenCalledWith(false);
    expect(onLocalAudioDeviceChange).toHaveBeenCalledWith('local-device');
  });
});
