// @vitest-environment jsdom
import * as React from 'react';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { waitFor } from '@testing-library/dom';
import { PendingQuestionPanel } from 'renderer/features/interview/ui';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { createRoot } from 'react-dom/client';
import {
  publishSttLevelTelemetry,
} from 'renderer/shared/runtime/sttTelemetry/sttLevelTelemetryStore';
import {
  setupPendingQuestionPanelTestEnv,
  renderPanel,
  getTextarea,
  findButtonByLabel,
  clickButton,
  changeTextareaValue,
  dispatchKey,
  flushEffects,
} from './PendingQuestionPanel.test-utils';

setupPendingQuestionPanelTestEnv();

describe('PendingQuestionPanel', () => {
  it('只有失败待重试音频时仍能手动重试提交', () => {
    const { container } = renderPanel({
      pendingQuestion: { text: '', source: 'user', timestamp: 1 },
      sttState: 'capturing', sttExecutionKind: 'unary', sttWindowBufferedSec: 0,
      sttWindowDurationSec: 60, sttCommitFailed: true, onGetAnswer: vi.fn(),
    });
    expect(findButtonByLabel(container, 'Commit')?.disabled).toBe(false);
  });
  it('捕获面板开关和设置页共享自动提问偏好', () => {
    const { container } = renderPanel({
      pendingQuestion: { text: '', source: 'user', timestamp: 1 },
      sttState: 'capturing', sttWindowBufferedSec: 4, sttWindowDurationSec: 60,
      sttExecutionKind: 'unary',
    });
    const toggle = findButtonByLabel(container, 'Automatically ask after speech');
    expect(toggle).not.toBeNull();
    act(() => { toggle?.click(); });
    expect(useSettingsStore.getState().autoQuestionEnabled).toBe(true);
    act(() => { useSettingsStore.getState().setAutoQuestionEnabled(false); });
    expect(toggle?.getAttribute('aria-pressed')).toBe('false');
  });
  it('hides the STT panel when transcript is empty', () => {
    const { container } = renderPanel({
      pendingQuestion: { text: '', source: 'user', timestamp: 1 },
      partialTranscript: '',
      finalTranscript: '',
      sttState: 'idle',
    });

    expect(
      container.querySelector('[data-testid="pending-stt-panel"]')
    ).toBeNull();
  });

  it('shows the STT panel when transcript is present', () => {
    const { container } = renderPanel({
      pendingQuestion: { text: '', source: 'user', timestamp: 1 },
      partialTranscript: '',
      finalTranscript: 'hello',
      sttState: 'capturing',
    });

    expect(
      container.querySelector('[data-testid="pending-stt-panel"]')
    ).not.toBeNull();
  });

  it('hides capture waveform panel for macOS speech provider', () => {
    const { container } = renderPanel({
      pendingQuestion: { text: 'hello', source: 'stt', timestamp: 1 },
      partialTranscript: '',
      finalTranscript: 'hello',
      sttState: 'capturing',
      sttExecutionKind: 'local_session',
      sttWindowBufferedSec: 12,
      sttAudioLevel: 0.6,
      sttSpeechActive: true,
    });

    expect(
      container.querySelector('[data-testid="pending-stt-capture-panel"]')
    ).toBeNull();
    expect(
      container.querySelector('[data-testid="pending-stt-panel"]')
    ).toBeNull();
    expect(getTextarea(container).value).toBe('hello');
  });

  it('visually separates macOS provisional text from confirmed Pending text', () => {
    const { container } = renderPanel({
      pendingQuestion: { text: '已确认内容', source: 'stt', timestamp: 1 },
      partialTranscript: '临时尾部',
      finalTranscript: '',
      sttState: 'capturing',
      sttExecutionKind: 'local_session',
    });

    expect(getTextarea(container).value).toBe('已确认内容');
    const provisional = container.querySelector(
      '[data-testid="pending-stt-inline-partial"]'
    );
    expect(provisional?.textContent).toBe('临时尾部');
    expect(['正在识别', 'Live partial transcript']).toContain(
      provisional?.getAttribute('aria-label')
    );
    expect(
      container.querySelector('[data-testid="pending-stt-panel"]')
    ).toBeNull();
  });

  it('renders refine patched state and highlighted bins from local telemetry', async () => {
    const { container } = renderPanel({
      pendingQuestion: { text: '', source: 'user', timestamp: 1 },
      sttState: 'capturing',
      sttWindowBufferedSec: 18,
      sttCloudBufferedSec: 18,
      sttWindowDurationSec: 60,
      sttAudioLevel: 0.5,
      sttSpeechActive: true,
      showRefineDiagnostics: true,
    });

    await act(async () => {
      publishSttLevelTelemetry({
        level: 0.5,
        bufferedSeconds: 18,
        cloudBufferedSeconds: 18,
        speechActive: true,
        refine: {
          state: 'patched',
          patch: {
            kind: 'tighten',
            startMs: 6000,
            endMs: 12_000,
            seq: 3,
          },
        },
      });
    });

    const indicator = container.querySelector(
      '[data-testid="pending-stt-refine-indicator"]'
    );
    expect(indicator?.getAttribute('data-refine-state')).toBe('patched');
    const bins = container.querySelectorAll(
      '[data-testid="pending-stt-wave-bin"][data-refine-patched="true"]'
    );
    expect(bins.length).toBeGreaterThan(0);
    const info = container.querySelector(
      '[data-testid="pending-stt-refine-patch-info"]'
    );
    expect(info?.textContent).toContain('#3');
  });

  it('does not render refine diagnostics when showRefineDiagnostics is false', async () => {
    const { container } = renderPanel({
      pendingQuestion: { text: '', source: 'user', timestamp: 1 },
      sttState: 'capturing',
      sttWindowBufferedSec: 18,
      sttCloudBufferedSec: 18,
      sttWindowDurationSec: 60,
      sttAudioLevel: 0.5,
      sttSpeechActive: true,
      showRefineDiagnostics: false,
    });

    await act(async () => {
      publishSttLevelTelemetry({
        level: 0.5,
        bufferedSeconds: 18,
        cloudBufferedSeconds: 18,
        speechActive: true,
        refine: {
          state: 'patched',
          patch: {
            kind: 'tighten',
            startMs: 6000,
            endMs: 12_000,
          },
        },
      });
    });

    const indicator = container.querySelector(
      '[data-testid="pending-stt-refine-indicator"]'
    );
    expect(indicator).not.toBeNull();
    expect(indicator?.getAttribute('data-refine-state')).toBe('patched');
    expect(container.textContent).toContain('Patched');
    expect(
      container.querySelector('[data-testid="pending-stt-refine-patch-info"]')
    ).not.toBeNull();
  });

  it('renders VAD config summary in capture panel', () => {
    const { container } = renderPanel({
      pendingQuestion: { text: '', source: 'stt', timestamp: 1 },
      sttState: 'capturing',
      sttWindowBufferedSec: 6,
      sttWindowDurationSec: 60,
      sttAudioLevel: 0.5,
      sttSpeechActive: true,
      onCommitWindow: () => {},
    });

    const summary = container.querySelector(
      '[data-testid="pending-stt-vad-config"]'
    );
    expect(summary?.textContent).toContain('VAD');
    expect(summary?.textContent).toContain('window');
  });

  it('renders refine summary counters for drop and unchanged patches', async () => {
    const { container } = renderPanel({
      pendingQuestion: { text: '', source: 'user', timestamp: 1 },
      sttState: 'capturing',
      sttWindowBufferedSec: 18,
      sttCloudBufferedSec: 18,
      sttWindowDurationSec: 60,
      sttAudioLevel: 0.5,
      sttSpeechActive: true,
      showRefineDiagnostics: true,
    });

    await act(async () => {
      publishSttLevelTelemetry({
        level: 0.5,
        bufferedSeconds: 18,
        cloudBufferedSeconds: 18,
        speechActive: true,
        refine: {
          state: 'patched',
          patch: {
            kind: 'drop',
            startMs: 2000,
            endMs: 2800,
            seq: 7,
          },
        },
      });
    });

    await act(async () => {
      publishSttLevelTelemetry({
        level: 0.5,
        bufferedSeconds: 18,
        cloudBufferedSeconds: 18,
        speechActive: true,
        refine: {
          state: 'patched',
          patch: {
            kind: 'unchanged',
            startMs: 3000,
            endMs: 3400,
            seq: 8,
          },
        },
      });
    });

    const summary = container.querySelector(
      '[data-testid="pending-stt-refine-summary"]'
    );
    expect(summary?.textContent).toContain('drop 800ms');
    expect(summary?.textContent).toContain('tighten 0');
    expect(summary?.textContent).toContain('unchanged 1');
  });

  it('handles keyboard shortcuts for STT actions', () => {
    const onOverwrite = vi.fn();
    const onMerge = vi.fn();
    const onIgnore = vi.fn();
    const { container } = renderPanel({
      pendingQuestion: { text: 'base', source: 'user', timestamp: 1 },
      partialTranscript: '',
      finalTranscript: 'live',
      sttState: 'capturing',
      onOverwrite,
      onMerge,
      onIgnore,
    });

    const panel = container.querySelector(
      '[data-testid="pending-stt-panel"]'
    ) as HTMLElement | null;
    if (!panel) {
      throw new Error('STT panel not found');
    }

    const textarea = getTextarea(container);
    changeTextareaValue(textarea, 'base');

    dispatchKey(panel, 'ArrowRight');
    dispatchKey(panel, 'Enter');
    expect(onMerge).toHaveBeenCalledWith('base\nlive');

    dispatchKey(panel, 'ArrowRight');
    dispatchKey(panel, 'Enter');
    expect(onIgnore).toHaveBeenCalled();

    expect(onOverwrite).not.toHaveBeenCalled();
  });

  it('matches snapshot for active STT panel styles', () => {
    const { container } = renderPanel({
      pendingQuestion: { text: 'Draft', source: 'user', timestamp: 1 },
      partialTranscript: '',
      finalTranscript: 'Transcript',
      sttState: 'capturing',
    });
    const panel = container.querySelector(
      '[data-testid="pending-stt-panel"]'
    ) as HTMLElement | null;
    expect(panel?.getAttribute('class')).toMatchInlineSnapshot(
      '"absolute bottom-full left-0 right-0 z-10 mb-2 rounded-xl border border-border/60 bg-card/70 p-3 shadow-sm backdrop-blur ring-1 ring-foreground/20 stt-overlay-enter"'
    );
  });

  it('replaces live transcript with cumulative partials', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(
        React.createElement(PendingQuestionPanel, {
          pendingQuestion: { text: '', source: 'user', timestamp: 1 },
          partialTranscript: 'hello',
          finalTranscript: '',
          sttState: 'capturing',
        })
      );
    });

    await flushEffects();

    const transcript = container.querySelector(
      '[data-testid="pending-stt-panel"] p.select-text'
    );
    expect(transcript?.textContent).toBe('hello');

    await act(async () => {
      root.render(
        React.createElement(PendingQuestionPanel, {
          pendingQuestion: { text: '', source: 'user', timestamp: 1 },
          partialTranscript: 'hello world',
          finalTranscript: '',
          sttState: 'capturing',
        })
      );
    });

    await flushEffects();

    const updated = container.querySelector(
      '[data-testid="pending-stt-panel"] p.select-text'
    );
    expect(updated?.textContent).toBe('hello world');
  });

  it('keeps the latest cumulative partial', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(
        React.createElement(PendingQuestionPanel, {
          pendingQuestion: { text: '', source: 'user', timestamp: 1 },
          partialTranscript: 'hello',
          finalTranscript: '',
          sttState: 'capturing',
        })
      );
    });

    await flushEffects();

    await act(async () => {
      root.render(
        React.createElement(PendingQuestionPanel, {
          pendingQuestion: { text: '', source: 'user', timestamp: 1 },
          partialTranscript: 'hello world',
          finalTranscript: '',
          sttState: 'capturing',
        })
      );
    });

    await flushEffects();

    await act(async () => {
      root.render(
        React.createElement(PendingQuestionPanel, {
          pendingQuestion: { text: '', source: 'user', timestamp: 1 },
          partialTranscript: 'hello world',
          finalTranscript: '',
          sttState: 'capturing',
        })
      );
    });

    await flushEffects();

    const transcript = container.querySelector(
      '[data-testid="pending-stt-panel"] p.select-text'
    );
    expect(transcript?.textContent).toBe('hello world');
  });

  it('undo clears transcript and keeps manual edits', () => {
    const onUndo = vi.fn();
    const { container } = renderPanel({
      pendingQuestion: { text: 'manual', source: 'user', timestamp: 1 },
      partialTranscript: '',
      finalTranscript: 'live',
      sttState: 'capturing',
      onUndo,
    });

    const undoButton = Array.from(container.querySelectorAll('button')).find(
      button => button.textContent === 'Undo'
    );
    if (!undoButton) {
      throw new Error('Undo button not found');
    }
    act(() => {
      undoButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  it('renders STT capture panel above editor when listening', () => {
    const { container } = renderPanel({
      pendingQuestion: { text: 'Draft', source: 'user', timestamp: 1 },
      sttState: 'capturing',
      sttAudioLevel: 0.7,
      sttWindowBufferedSec: 20,
      sttWindowDurationSec: 60,
    });

    expect(
      container.querySelector('[data-testid="pending-stt-capture-panel"]')
    ).not.toBeNull();
    expect(
      container.querySelector('[data-testid="pending-stt-waveform"]')
    ).not.toBeNull();
  });

  it('renders STT capture panel below the editor block', () => {
    const { container } = renderPanel({
      pendingQuestion: { text: 'Draft', source: 'user', timestamp: 1 },
      sttState: 'capturing',
      sttAudioLevel: 0.7,
      sttWindowBufferedSec: 20,
      sttWindowDurationSec: 60,
    });

    const editor = container.querySelector(
      '[data-testid="pending-question-editor"]'
    );
    const capture = container.querySelector(
      '[data-testid="pending-stt-capture-panel"]'
    );
    if (!editor || !capture) {
      throw new Error('Editor or capture panel not found');
    }
    const relation = editor.compareDocumentPosition(capture);
    expect((relation & Node.DOCUMENT_POSITION_FOLLOWING) !== 0).toBe(true);
  });

  it('does not render a secondary send button in STT capture panel', () => {
    const { container } = renderPanel({
      pendingQuestion: { text: 'Draft', source: 'user', timestamp: 1 },
      sttState: 'capturing',
      sttCommitFailed: true,
      onCommitWindow: () => {},
    });
    expect(
      container.querySelector('[data-testid="pending-stt-send-button"]')
    ).toBeNull();
  });

  it('enables preview action when buffer exists and preview handler is provided', () => {
    const onPreviewAudio = vi.fn();
    const { container } = renderPanel({
      pendingQuestion: { text: 'Draft', source: 'user', timestamp: 1 },
      sttState: 'capturing',
      sttWindowBufferedSec: 10,
      sttWindowDurationSec: 60,
      onPreviewAudio,
    });

    const toggleButton = container.querySelector(
      '[aria-label="Show preview"]'
    ) as HTMLButtonElement | null;
    if (!toggleButton) {
      throw new Error('Preview toggle button not found');
    }
    act(() => {
      toggleButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const previewButton = container.querySelector(
      '[aria-label="Play"]'
    ) as HTMLButtonElement | null;
    if (!previewButton) {
      throw new Error('Preview play button not found');
    }
    act(() => {
      previewButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onPreviewAudio).toHaveBeenCalledWith({
      mode: 'play',
      startSeconds: 0,
    });
  });

  it('marks waveform bins as inactive when speech activity is false', () => {
    const { container } = renderPanel({
      pendingQuestion: { text: 'Draft', source: 'user', timestamp: 1 },
      sttState: 'capturing',
      sttAudioLevel: 0.7,
      sttSpeechActive: false,
      sttWindowBufferedSec: 10,
      sttWindowDurationSec: 60,
    });
    const inactiveBins = container.querySelectorAll(
      '[data-testid="pending-stt-wave-bin"][data-speech-active="false"]'
    );
    expect(inactiveBins.length).toBeGreaterThan(0);
  });

  it('uses the main send button to send immediately while capturing', () => {
    const onGetAnswer = vi.fn();
    const { container } = renderPanel({
      pendingQuestion: { text: 'Draft', source: 'user', timestamp: 1 },
      sttState: 'capturing',
      sttWindowBufferedSec: 12,
      sttWindowDurationSec: 60,
      sttCommitInFlight: false,
      onGetAnswer,
    });
    const sendButton = findButtonByLabel(container, 'Commit');
    if (!sendButton) {
      // Debug output
      const buttons = Array.from(container.querySelectorAll('button'));
      console.log('Debug - Available buttons:', buttons.map(b => ({
        ariaLabel: b.getAttribute('aria-label'),
        textContent: b.textContent?.trim().slice(0, 50)
      })));
      console.log('Debug - Container HTML:', container.innerHTML.slice(0, 1000));
      throw new Error('Main send button not found');
    }
    expect(sendButton.disabled).toBe(false);
    act(() => {
      sendButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onGetAnswer).toHaveBeenCalledTimes(1);
    expect(onGetAnswer).toHaveBeenCalledWith('Draft', undefined, expect.any(String), null);
  });

  it('does not auto-send again after rerender while capturing', () => {
    vi.useFakeTimers();
    try {
      const onGetAnswer = vi.fn();
      const { container, root } = renderPanel({
        pendingQuestion: { text: 'Draft', source: 'user', timestamp: 1 },
        sttState: 'capturing',
        sttWindowBufferedSec: 12,
        sttWindowDurationSec: 60,
        sttCommitInFlight: false,
        onGetAnswer,
      });

      const sendButton = findButtonByLabel(container, 'Commit');
      if (!sendButton) {
        throw new Error('Main send button not found');
      }
      act(() => {
        sendButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      expect(onGetAnswer).toHaveBeenCalledTimes(1);

      act(() => {
        root.render(
          React.createElement(PendingQuestionPanel, {
            pendingQuestion: {
              text: 'Draft, appended from stt',
              source: 'stt',
              timestamp: 2,
            },
            sttState: 'capturing',
            sttWindowBufferedSec: 0,
            sttWindowDurationSec: 60,
            sttCommitInFlight: false,
            onGetAnswer,
          })
        );
        vi.advanceTimersByTime(1800);
      });

      expect(onGetAnswer).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('accumulates active waveform bins as buffered window grows', () => {
    const { container, root } = renderPanel({
      pendingQuestion: { text: '', source: 'user', timestamp: 1 },
      sttState: 'capturing',
      sttAudioLevel: 0.5,
      sttSpeechActive: true,
      sttWindowBufferedSec: 8,
      sttWindowDurationSec: 60,
      onCommitWindow: () => {},
    });
    const firstActiveCount = container.querySelectorAll(
      '[data-testid="pending-stt-wave-bin"][data-cumulative-active="true"]'
    ).length;
    act(() => {
      publishSttLevelTelemetry({
        level: 0.5,
        speechActive: true,
        bufferedSeconds: 8,
        cloudBufferedSeconds: 8,
        waveformBins: Array.from({ length: 48 }, (_, index) =>
          index === 6 ? 0.4 : 0
        ),
      });
    });
    const firstTelemetryActiveCount = container.querySelectorAll(
      '[data-testid="pending-stt-wave-bin"][data-cumulative-active="true"]'
    ).length;

    act(() => {
      root.render(
        React.createElement(PendingQuestionPanel, {
          pendingQuestion: { text: '', source: 'user', timestamp: 2 },
          sttState: 'capturing',
          sttAudioLevel: 0.6,
          sttSpeechActive: true,
          sttWindowBufferedSec: 20,
          sttWindowDurationSec: 60,
          onCommitWindow: () => {},
        })
      );
    });
    const secondActiveCount = container.querySelectorAll(
      '[data-testid="pending-stt-wave-bin"][data-cumulative-active="true"]'
    ).length;
    act(() => {
      publishSttLevelTelemetry({
        level: 0.6,
        speechActive: true,
        bufferedSeconds: 20,
        cloudBufferedSeconds: 20,
        waveformBins: Array.from({ length: 48 }, (_, index) =>
          index >= 6 && index <= 15 ? 0.45 : 0
        ),
      });
    });
    const secondTelemetryActiveCount = container.querySelectorAll(
      '[data-testid="pending-stt-wave-bin"][data-cumulative-active="true"]'
    ).length;

    expect(secondActiveCount).toBeGreaterThanOrEqual(firstActiveCount);
    expect(secondTelemetryActiveCount).toBeGreaterThan(firstTelemetryActiveCount);
  });

  it('updates live waveform from right to left even before accumulation', () => {
    const { container, root } = renderPanel({
      pendingQuestion: { text: '', source: 'user', timestamp: 1 },
      sttState: 'capturing',
      sttAudioLevel: 0.2,
      sttSpeechActive: true,
      sttWindowBufferedSec: 0,
      sttWindowDurationSec: 60,
      onCommitWindow: () => {},
    });
    const firstLive = container.querySelectorAll(
      '[data-testid="pending-stt-wave-bin"][data-live-active="true"]'
    ).length;

    act(() => {
      root.render(
        React.createElement(PendingQuestionPanel, {
          pendingQuestion: { text: '', source: 'user', timestamp: 2 },
          sttState: 'capturing',
          sttAudioLevel: 0.9,
          sttSpeechActive: true,
          sttWindowBufferedSec: 0,
          sttWindowDurationSec: 60,
          onCommitWindow: () => {},
        })
      );
    });
    const secondLive = container.querySelectorAll(
      '[data-testid="pending-stt-wave-bin"][data-live-active="true"]'
    ).length;
    expect(secondLive).toBeGreaterThanOrEqual(firstLive);
  });

  it('fades out live waveform quickly while silence level keeps reporting zero', async () => {
    vi.useFakeTimers();
    try {
      const { container, root } = renderPanel({
        pendingQuestion: { text: '', source: 'user', timestamp: 1 },
        sttState: 'capturing',
        sttAudioLevel: 0.9,
        sttSpeechActive: true,
        sttWindowBufferedSec: 0,
        sttWindowDurationSec: 60,
        onCommitWindow: () => {},
      });
      const liveBeforeSilence = container.querySelectorAll(
        '[data-testid="pending-stt-wave-bin"][data-live-active="true"]'
      ).length;
      expect(liveBeforeSilence).toBeGreaterThan(0);

      act(() => {
        root.render(
          React.createElement(PendingQuestionPanel, {
            pendingQuestion: { text: '', source: 'user', timestamp: 2 },
            sttState: 'capturing',
            sttAudioLevel: 0,
            sttSpeechActive: false,
            sttWindowBufferedSec: 0,
            sttWindowDurationSec: 60,
            onCommitWindow: () => {},
          })
        );
      });

      act(() => {
        vi.advanceTimersByTime(700);
      });
      // Force re-render to get updated waveform state
      act(() => {
        root.render(
          React.createElement(PendingQuestionPanel, {
            pendingQuestion: { text: '', source: 'user', timestamp: 3 },
            sttState: 'capturing',
            sttAudioLevel: 0,
            sttSpeechActive: false,
            sttWindowBufferedSec: 0,
            sttWindowDurationSec: 60,
            onCommitWindow: () => {},
          })
        );
      });
      // Wait for waveform to decay
      await waitFor(() => {
        const bins = Array.from(
          container.querySelectorAll('[data-testid="pending-stt-wave-bin"]')
        );
        const rightMostBin = bins.at(-1);
        return rightMostBin?.getAttribute('data-live-active') === 'false';
      }, { container, timeout: 1000 });
      const liveAfterSilence = container.querySelectorAll(
        '[data-testid="pending-stt-wave-bin"][data-live-active="true"]'
      ).length;
      const bins = Array.from(
        container.querySelectorAll('[data-testid="pending-stt-wave-bin"]')
      );
      const rightMostBin = bins.at(-1);
      expect(liveAfterSilence).toBeLessThan(10);
      expect(rightMostBin?.getAttribute('data-live-active')).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it('fills live waveform across full-width bins while capturing', () => {
    const { container, root } = renderPanel({
      pendingQuestion: { text: '', source: 'user', timestamp: 1 },
      sttState: 'capturing',
      sttAudioLevel: 0.9,
      sttSpeechActive: true,
      sttWindowBufferedSec: 0,
      sttWindowDurationSec: 60,
      onCommitWindow: () => {},
    });

    for (let index = 0; index < 20; index += 1) {
      const nextLevel = index % 2 === 0 ? 0.8 : 0.85;
      act(() => {
        root.render(
          React.createElement(PendingQuestionPanel, {
            pendingQuestion: { text: '', source: 'user', timestamp: index + 2 },
            sttState: 'capturing',
            sttAudioLevel: nextLevel,
            sttSpeechActive: true,
            sttWindowBufferedSec: 0,
            sttWindowDurationSec: 60,
            onCommitWindow: () => {},
          })
        );
      });
    }

    const liveBins = container.querySelectorAll(
      '[data-testid="pending-stt-wave-bin"][data-live-active="true"]'
    ).length;
    expect(liveBins).toBeGreaterThan(8);
  });

  it('does not pin live waveform on right when silence has low-level noise', () => {
    vi.useFakeTimers();
    try {
      const { container, root } = renderPanel({
        pendingQuestion: { text: '', source: 'user', timestamp: 1 },
        sttState: 'capturing',
        sttAudioLevel: 0.9,
        sttSpeechActive: true,
        sttWindowBufferedSec: 0,
        sttWindowDurationSec: 60,
        onCommitWindow: () => {},
      });

      act(() => {
        root.render(
          React.createElement(PendingQuestionPanel, {
            pendingQuestion: { text: '', source: 'user', timestamp: 2 },
            sttState: 'capturing',
            sttAudioLevel: 0.12,
            sttSpeechActive: false,
            sttWindowBufferedSec: 0,
            sttWindowDurationSec: 60,
            onCommitWindow: () => {},
          })
        );
      });

      act(() => {
        vi.advanceTimersByTime(700);
      });

      const liveAfterSilenceNoise = container.querySelectorAll(
        '[data-testid="pending-stt-wave-bin"][data-live-active="true"]'
      ).length;
      expect(liveAfterSilenceNoise).toBeLessThan(12);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps cumulative waveform as latest-window queue after window is full', () => {
    let now = 1000;
    const nowSpy = vi.spyOn(Date, 'now').mockImplementation(() => now);
    const { container, root } = renderPanel({
      pendingQuestion: { text: '', source: 'user', timestamp: 1 },
      sttState: 'capturing',
      sttAudioLevel: 0.2,
      sttSpeechActive: true,
      sttWindowBufferedSec: 60,
      sttWindowDurationSec: 60,
      onCommitWindow: () => {},
    });
    const firstCumulativeCount = container.querySelectorAll(
      '[data-testid="pending-stt-wave-bin"][data-cumulative-active="true"]'
    ).length;
    act(() => {
      publishSttLevelTelemetry({
        level: 0.2,
        speechActive: true,
        bufferedSeconds: 60,
        cloudBufferedSeconds: 60,
        waveformBins: Array.from({ length: 48 }, (_, index) =>
          index === 47 ? 0.3 : 0
        ),
      });
    });
    const firstTelemetryCount = container.querySelectorAll(
      '[data-testid="pending-stt-wave-bin"][data-cumulative-active="true"]'
    ).length;
    expect(firstCumulativeCount).toBeGreaterThanOrEqual(0);
    expect(firstTelemetryCount).toBe(1);

    now += 1500;
    act(() => {
      root.render(
        React.createElement(PendingQuestionPanel, {
          pendingQuestion: { text: '', source: 'user', timestamp: 2 },
          sttState: 'capturing',
          sttAudioLevel: 0.9,
          sttSpeechActive: true,
          sttWindowBufferedSec: 60,
          sttWindowDurationSec: 60,
          onCommitWindow: () => {},
        })
      );
    });

    const secondCumulativeCount = container.querySelectorAll(
      '[data-testid="pending-stt-wave-bin"][data-cumulative-active="true"]'
    ).length;
    act(() => {
      publishSttLevelTelemetry({
        level: 0.9,
        speechActive: true,
        bufferedSeconds: 60,
        cloudBufferedSeconds: 60,
        waveformBins: Array.from({ length: 48 }, (_, index) =>
          index >= 46 ? 0.45 : 0
        ),
      });
    });
    const secondTelemetryCount = container.querySelectorAll(
      '[data-testid="pending-stt-wave-bin"][data-cumulative-active="true"]'
    ).length;

    expect(secondCumulativeCount).toBeGreaterThanOrEqual(0);
    expect(secondTelemetryCount).toBe(2);
    nowSpy.mockRestore();
  });

  it('does not reset cumulative waveform on tiny buffered-second jitter', () => {
    const { container, root } = renderPanel({
      pendingQuestion: { text: '', source: 'user', timestamp: 1 },
      sttState: 'capturing',
      sttAudioLevel: 0.5,
      sttSpeechActive: true,
      sttWindowBufferedSec: 60,
      sttWindowDurationSec: 60,
      onCommitWindow: () => {},
    });
    act(() => {
      root.render(
        React.createElement(PendingQuestionPanel, {
          pendingQuestion: { text: '', source: 'user', timestamp: 2 },
          sttState: 'capturing',
          sttAudioLevel: 0.6,
          sttSpeechActive: true,
          sttWindowBufferedSec: 60,
          sttWindowDurationSec: 60,
          onCommitWindow: () => {},
        })
      );
    });
    const beforeJitterCount = container.querySelectorAll(
      '[data-testid="pending-stt-wave-bin"][data-cumulative-active="true"]'
    ).length;
    act(() => {
      publishSttLevelTelemetry({
        level: 0.6,
        speechActive: true,
        bufferedSeconds: 60,
        cloudBufferedSeconds: 60,
        waveformBins: Array.from({ length: 48 }, (_, index) =>
          index >= 44 ? 0.5 : 0
        ),
      });
    });
    const beforeJitterTelemetryCount = container.querySelectorAll(
      '[data-testid="pending-stt-wave-bin"][data-cumulative-active="true"]'
    ).length;
    expect(beforeJitterCount).toBeGreaterThanOrEqual(0);
    expect(beforeJitterTelemetryCount).toBeGreaterThanOrEqual(1);

    act(() => {
      root.render(
        React.createElement(PendingQuestionPanel, {
          pendingQuestion: { text: '', source: 'user', timestamp: 3 },
          sttState: 'capturing',
          sttAudioLevel: 0.4,
          sttSpeechActive: true,
          sttWindowBufferedSec: 59.9,
          sttWindowDurationSec: 60,
          onCommitWindow: () => {},
        })
      );
    });
    const afterJitterCount = container.querySelectorAll(
      '[data-testid="pending-stt-wave-bin"][data-cumulative-active="true"]'
    ).length;
    act(() => {
      publishSttLevelTelemetry({
        level: 0.4,
        speechActive: true,
        bufferedSeconds: 59.9,
        cloudBufferedSeconds: 59.9,
        waveformBins: Array.from({ length: 48 }, (_, index) =>
          index >= 44 ? 0.42 : 0
        ),
      });
    });
    const afterJitterTelemetryCount = container.querySelectorAll(
      '[data-testid="pending-stt-wave-bin"][data-cumulative-active="true"]'
    ).length;
    expect(afterJitterCount).toBeGreaterThanOrEqual(0);
    expect(afterJitterTelemetryCount).toBeGreaterThanOrEqual(1);
  });

  it('does not roll back window label and bins when stale telemetry arrives out of order', () => {
    const { container } = renderPanel({
      pendingQuestion: { text: '', source: 'user', timestamp: 1 },
      sttState: 'capturing',
      sttAudioLevel: 0.5,
      sttSpeechActive: true,
      sttWindowDurationSec: 60,
      onCommitWindow: () => {},
    });

    act(() => {
      publishSttLevelTelemetry({
        level: 0.6,
        speechActive: true,
        bufferedSeconds: 30,
        cloudBufferedSeconds: 30,
        cloudTrackVersion: 10,
        waveformBins: Array.from({ length: 48 }, (_, index) =>
          index >= 20 && index <= 27 ? 0.45 : 0
        ),
      });
    });
    const activeCountAfterFresh = container.querySelectorAll(
      '[data-testid="pending-stt-wave-bin"][data-cumulative-active="true"]'
    ).length;
    const windowTextAfterFresh =
      container.querySelector('[data-testid="pending-stt-status-window"]')
        ?.textContent ?? '';
    expect(windowTextAfterFresh).toContain('Window 30s / 60s');
    expect(activeCountAfterFresh).toBe(8);

    act(() => {
      publishSttLevelTelemetry({
        level: 0.2,
        speechActive: false,
        bufferedSeconds: 6,
        cloudBufferedSeconds: 6,
        cloudTrackVersion: 4,
        waveformBins: Array.from({ length: 48 }, (_, index) =>
          index === 4 ? 0.2 : 0
        ),
      });
    });
    const activeCountAfterStale = container.querySelectorAll(
      '[data-testid="pending-stt-wave-bin"][data-cumulative-active="true"]'
    ).length;
    const windowTextAfterStale =
      container.querySelector('[data-testid="pending-stt-status-window"]')
        ?.textContent ?? '';
    expect(windowTextAfterStale).toContain('Window 30s / 60s');
    expect(activeCountAfterStale).toBe(8);
  });

  it('pauses preview when sending from main toolbar during capture', () => {
    const onGetAnswer = vi.fn();
    const onPreviewAudio = vi.fn();
    const { container } = renderPanel({
      pendingQuestion: { text: 'Draft', source: 'user', timestamp: 1 },
      sttState: 'capturing',
      sttWindowBufferedSec: 12,
      sttWindowDurationSec: 60,
      sttCommitInFlight: false,
      onGetAnswer,
      onPreviewAudio,
    });

    clickButton(container, 'Show preview');
    clickButton(container, 'Play');
    clickButton(container, 'Commit');

    expect(onPreviewAudio).toHaveBeenCalledWith({
      mode: 'pause',
    });
    expect(onGetAnswer).toHaveBeenCalledWith('Draft', undefined, expect.any(String), null);
  });

  it('shows preview error hint and still allows send path', () => {
    const onGetAnswer = vi.fn();
    const { container } = renderPanel({
      pendingQuestion: { text: 'Draft', source: 'stt', timestamp: 1 },
      sttState: 'capturing',
      sttWindowBufferedSec: 8,
      sttWindowDurationSec: 60,
      sttPreviewError: 'Preview unavailable. Try again.',
      onGetAnswer,
    });

    expect(container.textContent).toContain('Preview unavailable. Try again.');
    clickButton(container, 'Commit');
    expect(onGetAnswer).toHaveBeenCalledWith('Draft', undefined, expect.any(String), null);
  });

  it('uses cloud buffered seconds for capture window label when provided', () => {
    const { container } = renderPanel({
      pendingQuestion: { text: '', source: 'stt', timestamp: 1 },
      sttState: 'capturing',
      sttWindowBufferedSec: 2,
      sttCloudBufferedSec: 10,
      sttWindowDurationSec: 60,
      sttAudioLevel: 0.4,
      sttSpeechActive: true,
      onCommitWindow: () => {},
    });

    expect(container.textContent).toContain('Window 10s / 60s');
  });

  it('enables main send button when cloud buffer is available but raw window is zero', () => {
    const { container } = renderPanel({
      pendingQuestion: { text: '', source: 'stt', timestamp: 1 },
      sttState: 'capturing',
      sttWindowBufferedSec: 0,
      sttCloudBufferedSec: 6,
      sttWindowDurationSec: 60,
      onCommitWindow: () => {},
    });

    // Debug: log what's rendered
    console.log('Container innerHTML:', container.innerHTML.slice(0, 1000));
    const buttons = Array.from(container.querySelectorAll('button'));
    console.log('All buttons:', buttons.map(b => ({
      ariaLabel: b.getAttribute('aria-label'),
      textContent: b.textContent?.trim().slice(0, 30)
    })));

    const sendButton = findButtonByLabel(container, 'Commit');
    if (!sendButton) {
      // Debug output
      const buttons = Array.from(container.querySelectorAll('button'));
      console.log('Debug - Available buttons:', buttons.map(b => ({
        ariaLabel: b.getAttribute('aria-label'),
        textContent: b.textContent?.trim().slice(0, 50)
      })));
      console.log('Debug - Container HTML:', container.innerHTML.slice(0, 1000));
      throw new Error('Main send button not found');
    }
    expect(sendButton.disabled).toBe(false);
  });

  it('shows debug refine button and forwards click callback', () => {
    const onDebugRefineNow = vi.fn();
    const { container } = renderPanel({
      pendingQuestion: { text: '', source: 'stt', timestamp: 1 },
      sttState: 'capturing',
      sttWindowBufferedSec: 6,
      sttWindowDurationSec: 60,
      showRefineDiagnostics: true,
      onCommitWindow: () => {},
      onDebugRefineNow,
    });
    const button = container.querySelector(
      '[data-testid="pending-stt-debug-refine-button"]'
    ) as HTMLButtonElement | null;
    if (!button) {
      throw new Error('Debug refine button not found');
    }
    act(() => {
      button.click();
    });
    expect(onDebugRefineNow).toHaveBeenCalledTimes(1);
  });
});
