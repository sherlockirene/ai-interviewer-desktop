// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  __resetSttLevelTelemetryStoreForTests,
  publishSttLevelTelemetry,
} from 'renderer/shared/runtime/sttTelemetry/sttLevelTelemetryStore';
import { PendingQuestionPanel } from 'renderer/features/interview/ui';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { STT_CAPTURE_PANEL_TEXT } from '../sttCapturePanelText';

const mountedRoots: ReturnType<typeof createRoot>[] = [];

const renderPanel = (
  props: React.ComponentProps<typeof PendingQuestionPanel>
) => {
  const container = document.createElement('div');
  const root = createRoot(container);
  mountedRoots.push(root);
  act(() => {
    root.render(React.createElement(PendingQuestionPanel, props));
  });
  return { container };
};

const clickByLabel = (container: HTMLElement, label: string) => {
  const target = container.querySelector(
    `button[aria-label="${label}"]`
  ) as HTMLButtonElement | null;
  if (!target) {
    throw new Error(`Button not found: ${label}`);
  }
  act(() => {
    target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
};

const getWindowText = (container: HTMLElement): string =>
  container.querySelector('[data-testid="pending-stt-status-window"]')
    ?.textContent ?? '';

const getCumulativeActiveBinCount = (container: HTMLElement): number =>
  container.querySelectorAll(
    '[data-testid="pending-stt-wave-bin"][data-cumulative-active="true"]'
  ).length;

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  __resetSttLevelTelemetryStoreForTests();
  useSettingsStore.getState().setAutoQuestionEnabled(false);
});

describe('PendingQuestionPanel STT rollback simulation', () => {
  it('keeps window and bins at cleared state when stale telemetry arrives after clear', () => {
    const { container } = renderPanel({
      pendingQuestion: { text: '', source: 'stt', timestamp: 1 },
      sttState: 'capturing',
      sttWindowDurationSec: 60,
      onCommitWindow: () => {},
    });

    act(() => {
      publishSttLevelTelemetry({
        level: 0.5,
        speechActive: true,
        bufferedSeconds: 26,
        cloudBufferedSeconds: 26,
        cloudTrackVersion: 40,
        waveformBins: Array.from({ length: 48 }, (_, index) =>
          index >= 10 && index < 20 ? 0.5 : 0
        ),
      });
    });
    expect(getWindowText(container)).toContain('Window 26s / 60s');
    expect(getCumulativeActiveBinCount(container)).toBe(10);

    act(() => {
      publishSttLevelTelemetry({
        level: 0,
        speechActive: false,
        bufferedSeconds: 0,
        cloudBufferedSeconds: 0,
        cloudTrackVersion: 41,
        waveformBins: Array.from({ length: 48 }, () => 0),
      });
    });
    expect(getWindowText(container)).toContain('Window 0s / 60s');
    expect(getCumulativeActiveBinCount(container)).toBe(0);

    act(() => {
      publishSttLevelTelemetry({
        level: 0.2,
        speechActive: false,
        bufferedSeconds: 8,
        cloudBufferedSeconds: 8,
        cloudTrackVersion: 39,
        waveformBins: Array.from({ length: 48 }, (_, index) =>
          index >= 30 && index < 34 ? 0.4 : 0
        ),
      });
    });
    expect(getWindowText(container)).toContain('Window 0s / 60s');
    expect(getCumulativeActiveBinCount(container)).toBe(0);
  });

  it('自动提问开关使用共享设置，后续窗口仍忽略过时遥测', () => {
    vi.useFakeTimers();
    try {
      const onCommitWindow = vi.fn();
      const { container } = renderPanel({
        pendingQuestion: { text: '', source: 'stt', timestamp: 1 },
        sttState: 'capturing',
        sttWindowDurationSec: 60,
        sttAudioLevel: 0,
        sttSpeechActive: false,
        sttCommitInFlight: false,
        onCommitWindow,
      });
      useSettingsStore.getState().setAutoQuestionEnabled(false);
      clickByLabel(container, STT_CAPTURE_PANEL_TEXT.autoQuestionLabel);
      expect(useSettingsStore.getState().autoQuestionEnabled).toBe(true);

      act(() => {
        publishSttLevelTelemetry({
          level: 0,
          speechActive: false,
          bufferedSeconds: 9,
          cloudBufferedSeconds: 9,
          cloudTrackVersion: 80,
          waveformBins: Array.from({ length: 48 }, (_, index) =>
            index >= 16 && index < 22 ? 0.35 : 0
          ),
        });
      });
      act(() => {
        vi.advanceTimersByTime(2300);
      });
      // 中文：自动提问由上层会话协调器处理，面板不能重复提交音频。
      expect(onCommitWindow).not.toHaveBeenCalled();

      act(() => {
        publishSttLevelTelemetry({
          level: 0,
          speechActive: false,
          bufferedSeconds: 0,
          cloudBufferedSeconds: 0,
          cloudTrackVersion: 81,
          waveformBins: Array.from({ length: 48 }, () => 0),
        });
      });
      expect(getWindowText(container)).toContain('Window 0s / 60s');
      expect(getCumulativeActiveBinCount(container)).toBe(0);

      act(() => {
        publishSttLevelTelemetry({
          level: 0,
          speechActive: false,
          bufferedSeconds: 7,
          cloudBufferedSeconds: 7,
          cloudTrackVersion: 79,
          waveformBins: Array.from({ length: 48 }, (_, index) =>
            index >= 8 && index < 14 ? 0.4 : 0
          ),
        });
      });
      expect(getWindowText(container)).toContain('Window 0s / 60s');
      expect(getCumulativeActiveBinCount(container)).toBe(0);

      act(() => {
        publishSttLevelTelemetry({
          level: 0,
          speechActive: false,
          bufferedSeconds: 8,
          cloudBufferedSeconds: 8,
          cloudTrackVersion: 82,
          waveformBins: Array.from({ length: 48 }, (_, index) =>
            index >= 24 && index < 30 ? 0.45 : 0
          ),
        });
      });
      expect(getWindowText(container)).toContain('Window 8s / 60s');
      expect(getCumulativeActiveBinCount(container)).toBe(6);
      act(() => {
        vi.advanceTimersByTime(2300);
      });
      expect(onCommitWindow).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
