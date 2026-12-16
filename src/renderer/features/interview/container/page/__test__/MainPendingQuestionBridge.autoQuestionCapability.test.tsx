// @vitest-environment jsdom
import { act, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MainPendingQuestionBridge } from '../MainPendingQuestionBridge.container';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import {
  __resetSttLevelTelemetryStoreForTests,
  publishSttCaptureActivity,
} from 'renderer/shared/runtime/sttTelemetry/sttLevelTelemetryStore';

vi.mock('renderer/features/interview/ui/PendingQuestionPanel', () => ({
  PendingQuestionPanel: () => null,
}));

const createViewState = () =>
  ({
    status: 'idle',
    stt: { status: 'listening' },
    ai: { status: 'idle' },
    interviewMode: 'interviewee',
    cards: { all: [], activeCardId: null, totalCount: 0, hasMore: false },
  }) as React.ComponentProps<
    typeof MainPendingQuestionBridge
  >['overlayViewState'];

describe('MainPendingQuestionBridge 自动提问路线能力', () => {
  afterEach(() => {
    act(() => {
      useSettingsStore.getState().setAutoQuestionEnabled(false);
      useSettingsStore.getState().setAutoQuestionSilenceMs(2000);
      useSettingsStore.getState().setSttAutoCommitSilenceMs(900);
    });
    __resetSttLevelTelemetryStoreForTests();
    vi.useRealTimers();
  });

  it('连续识别没有轮次收尾能力时不发起自动 AI 请求', async () => {
    vi.useFakeTimers();
    useSettingsStore.getState().setAutoQuestionEnabled(true);
    useSettingsStore.getState().setAutoQuestionSilenceMs(500);
    const onOverlayAction = vi.fn().mockResolvedValue(undefined);
    const onUnsupported = vi.fn();

    render(
      <MainPendingQuestionBridge
        overlayViewState={createViewState()}
        runtimeViewState={createViewState()}
        selectedSessionId="session-1"
        pendingSttState="capturing"
        getSttSessionMode={() => 'continuous_stream'}
        getSttSessionIdentity={() => 'stt-session-1'}
        canFinalizeCurrentTurn={() => false}
        onAutomaticQuestionUnsupported={onUnsupported}
        sttControlEnabled
        sttControlHint=""
        localAudioCaptureEnabled={false}
        localAudioDeviceId={null}
        localAudioInputDetected={false}
        remoteAudioDeviceId="remote-device"
        localAudioDevices={[]}
        onLocalAudioCaptureEnabledChange={vi.fn()}
        onLocalAudioDeviceChange={vi.fn()}
        onCreateSession={vi.fn().mockResolvedValue('session-1')}
        onOverlayAction={onOverlayAction}
        onRuntimeAction={vi.fn().mockResolvedValue(undefined)}
        onToggleStt={vi.fn()}
        onCaptureScreenshot={vi.fn()}
        onResetTranscript={vi.fn()}
      />
    );

    act(() => {
      publishSttCaptureActivity(true);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    act(() => {
      publishSttCaptureActivity(false);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(800);
    });

    expect(onOverlayAction).not.toHaveBeenCalled();
    expect(onUnsupported).toHaveBeenCalledOnce();

    act(() => {
      useSettingsStore.getState().setAutoQuestionSilenceMs(750);
    });
    expect(onUnsupported).toHaveBeenCalledOnce();
  });
});
