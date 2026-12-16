// @vitest-environment jsdom
// Unit tests for SttCapturePanel rendering and interactions.
import { describe, expect, it, vi } from 'vitest';
import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  areSttCapturePanelPropsEqual,
  SttCapturePanel,
} from '../SttCapturePanel';

const renderPanel = (props: React.ComponentProps<typeof SttCapturePanel>) => {
  const container = document.createElement('div');
  const root = createRoot(container);
  act(() => {
    root.render(React.createElement(SttCapturePanel, props));
  });
  return { container, root };
};

describe('SttCapturePanel', () => {
  it('renders compact status row with status dot, window and refine state', () => {
    const { container } = renderPanel({
      level: 0.4,
      bufferedSec: 8,
      windowSec: 60,
      cumulativeWaveform: [0.2, 0.4, 0.6],
      liveWaveform: [0, 0, 0],
      speechActivity: [true, true, true],
      commitInFlight: false,
      commitFailed: false,
      sendEnabled: true,
      previewPlayable: true,
      detailsExpanded: false,
      previewPositionSec: 0,
      previewDurationSec: 0,
      previewPlaying: false,
      refineState: 'running',
      onClear: () => {},
      onToggleDetails: () => {},
      onPreviewPlayToggle: () => {},
      onPreviewPositionChange: () => {},
    });

    const statusRow = container.querySelector(
      '[data-testid="pending-stt-status-row"]'
    );
    expect(statusRow).not.toBeNull();
    expect(
      container.querySelector('[data-testid="pending-stt-status-strip"]')
    ).not.toBeNull();
    expect(
      container.querySelector('[data-testid="pending-stt-action-group"]')
    ).not.toBeNull();
    expect(
      container.querySelector('[data-testid="pending-stt-status-dot"]')
    ).not.toBeNull();
    expect(
      container.querySelector('[data-testid="pending-stt-status-window"]')
        ?.textContent
    ).toContain('Window');
    expect(
      container.querySelector('[data-testid="pending-stt-status-refine"]')
        ?.textContent
    ).toContain('Refining');
  });

  it('keeps audio lamp green while level is active and gray when silent', () => {
    const { container: activeContainer } = renderPanel({
      level: 0.35,
      bufferedSec: 8,
      windowSec: 60,
      cumulativeWaveform: [0.2, 0.4, 0.6],
      liveWaveform: [0, 0, 0],
      speechActivity: [true, true, true],
      commitInFlight: false,
      commitFailed: false,
      sendEnabled: true,
      previewPlayable: true,
      detailsExpanded: false,
      previewPositionSec: 0,
      previewDurationSec: 0,
      previewPlaying: false,
      refineState: 'idle',
      onClear: () => {},
      onToggleDetails: () => {},
      onPreviewPlayToggle: () => {},
      onPreviewPositionChange: () => {},
    });
    // Level-driven lamp: green when active (emerald via style.backgroundColor)
    const activeLamp = activeContainer.querySelector(
      '[data-testid="pending-stt-status-dot-inner"]'
    ) as HTMLElement | null;
    expect(activeLamp?.style.backgroundColor).toContain('var(--ui-status-success)');
    const activeWrapper = activeContainer.querySelector(
      '[data-testid="pending-stt-status-dot"]'
    );
    expect(activeWrapper?.getAttribute('title')).toBe('Audio lamp');

    const { container: idleContainer } = renderPanel({
      level: 0,
      bufferedSec: 8,
      windowSec: 60,
      cumulativeWaveform: [0.2, 0.4, 0.6],
      liveWaveform: [0, 0, 0],
      speechActivity: [true, true, true],
      commitInFlight: false,
      commitFailed: false,
      sendEnabled: true,
      previewPlayable: true,
      detailsExpanded: false,
      previewPositionSec: 0,
      previewDurationSec: 0,
      previewPlaying: false,
      refineState: 'running',
      onClear: () => {},
      onToggleDetails: () => {},
      onPreviewPlayToggle: () => {},
      onPreviewPositionChange: () => {},
    });
    // Level-driven lamp: gray when silent (zinc via style.backgroundColor)
    const idleLamp = idleContainer.querySelector(
      '[data-testid="pending-stt-status-dot-inner"]'
    ) as HTMLElement | null;
    expect(idleLamp?.style.backgroundColor).toContain('var(--ui-text-subtle)');
  });

  it('uses brush clear icon and auto-commit toggle in action group', () => {
    const { container } = renderPanel({
      level: 0.4,
      bufferedSec: 8,
      windowSec: 60,
      cumulativeWaveform: [0.2, 0.4, 0.6],
      liveWaveform: [0, 0, 0],
      speechActivity: [true, true, true],
      commitInFlight: false,
      commitFailed: false,
      sendEnabled: true,
      previewPlayable: true,
      detailsExpanded: false,
      previewPositionSec: 0,
      previewDurationSec: 0,
      previewPlaying: false,
      onClear: () => {},
      onToggleDetails: () => {},
      onPreviewPlayToggle: () => {},
      onPreviewPositionChange: () => {},
    });
    expect(
      container.querySelector('svg.lucide-brush-cleaning')
    ).not.toBeNull();
    const autoCommitToggle = container.querySelector(
      '[data-testid="pending-stt-auto-commit-toggle"]'
    ) as HTMLButtonElement | null;
    if (!autoCommitToggle) {
      throw new Error('Auto-commit toggle not found');
    }
    expect(
      container.querySelector('[data-testid="pending-stt-send-button"]')
    ).toBeNull();
  });

  it('does not render left mic icon and vertical level meter', () => {
    const { container } = renderPanel({
      level: 0.4,
      bufferedSec: 8,
      windowSec: 60,
      cumulativeWaveform: [0.2, 0.4, 0.6],
      liveWaveform: [0, 0, 0],
      speechActivity: [true, true, true],
      commitInFlight: false,
      commitFailed: false,
      sendEnabled: true,
      previewPlayable: true,
      detailsExpanded: false,
      previewPositionSec: 0,
      previewDurationSec: 0,
      previewPlaying: false,
      onClear: () => {},
      onToggleDetails: () => {},
      onPreviewPlayToggle: () => {},
      onPreviewPositionChange: () => {},
    });

    expect(container.querySelector('svg.lucide-mic')).toBeNull();
    expect(container.querySelector('[data-testid="pending-stt-level-meter"]')).toBeNull();
  });

  it('renders capture area without nested card shell styles', () => {
    const { container } = renderPanel({
      level: 0.4,
      bufferedSec: 8,
      windowSec: 60,
      cumulativeWaveform: [0.2, 0.4, 0.6],
      liveWaveform: [0, 0, 0],
      speechActivity: [true, true, true],
      commitInFlight: false,
      commitFailed: false,
      sendEnabled: true,
      previewPlayable: true,
      detailsExpanded: false,
      previewPositionSec: 0,
      previewDurationSec: 0,
      previewPlaying: false,
      onClear: () => {},
      onToggleDetails: () => {},
      onPreviewPlayToggle: () => {},
      onPreviewPositionChange: () => {},
    });
    const panel = container.querySelector(
      '[data-testid="pending-stt-capture-panel"]'
    );
    if (!panel) {
      throw new Error('Capture panel not found');
    }
    const panelClass = panel.getAttribute('class') ?? '';
    expect(panelClass).not.toContain('rounded-xl');
    expect(panelClass).not.toContain('border');
    expect(panelClass).not.toContain('bg-zinc-950/35');
    expect(panelClass).not.toContain('pb-2');
  });

  it('defaults auto renderer to dom in test mode', () => {
    const { container } = renderPanel({
      level: 0.4,
      bufferedSec: 8,
      windowSec: 60,
      cumulativeWaveform: [0.2, 0.4, 0.6],
      liveWaveform: [0, 0, 0],
      speechActivity: [true, true, true],
      commitInFlight: false,
      commitFailed: false,
      sendEnabled: true,
      previewPlayable: true,
      detailsExpanded: false,
      previewPositionSec: 0,
      previewDurationSec: 0,
      previewPlaying: false,
      waveformRenderer: 'auto',
      onClear: () => {},
      onToggleDetails: () => {},
      onPreviewPlayToggle: () => {},
      onPreviewPositionChange: () => {},
    });

    expect(
      container.querySelector('[data-testid="pending-stt-waveform-canvas"]')
    ).toBeNull();
    expect(
      container.querySelectorAll('[data-testid="pending-stt-wave-bin"]')
    ).toHaveLength(3);
  });

  it('supports dev override for auto renderer via localStorage', () => {
    window.localStorage.setItem('stt.waveformRenderer', 'canvas');
    const { container } = renderPanel({
      level: 0.4,
      bufferedSec: 8,
      windowSec: 60,
      cumulativeWaveform: [0.2, 0.4, 0.6],
      liveWaveform: [0, 0, 0],
      speechActivity: [true, true, true],
      commitInFlight: false,
      commitFailed: false,
      sendEnabled: true,
      previewPlayable: true,
      detailsExpanded: false,
      previewPositionSec: 0,
      previewDurationSec: 0,
      previewPlaying: false,
      waveformRenderer: 'auto',
      onClear: () => {},
      onToggleDetails: () => {},
      onPreviewPlayToggle: () => {},
      onPreviewPositionChange: () => {},
    });

    expect(
      container.querySelector('[data-testid="pending-stt-waveform-canvas"]')
    ).not.toBeNull();
    expect(
      container.querySelectorAll('[data-testid="pending-stt-wave-bin"]')
    ).toHaveLength(0);
    window.localStorage.removeItem('stt.waveformRenderer');
  });

  it('falls back to active style when speechActivity payload is missing', () => {
    const { container } = renderPanel({
      level: 0.4,
      bufferedSec: 8,
      windowSec: 60,
      cumulativeWaveform: [0.2, 0.4, 0.6],
      liveWaveform: [0, 0, 0],
      speechActivity: undefined,
      commitInFlight: false,
      commitFailed: false,
      sendEnabled: true,
      previewPlayable: true,
      detailsExpanded: false,
      previewPositionSec: 0,
      previewDurationSec: 0,
      previewPlaying: false,
      onClear: () => {},
      onToggleDetails: () => {},
      onPreviewPlayToggle: () => {},
      onPreviewPositionChange: () => {},
    });

    const bins = Array.from(
      container.querySelectorAll('[data-testid="pending-stt-wave-bin"]')
    );
    expect(bins).toHaveLength(3);
    for (const bin of bins) {
      expect(bin.getAttribute('data-speech-active')).toBe('true');
    }
  });

  it('uses active style by default when speechActivity entry is missing', () => {
    const { container } = renderPanel({
      level: 0.4,
      bufferedSec: 8,
      windowSec: 60,
      cumulativeWaveform: [0.2, 0.4, 0.6],
      liveWaveform: [0, 0, 0],
      speechActivity: [],
      commitInFlight: false,
      commitFailed: false,
      sendEnabled: true,
      previewPlayable: true,
      detailsExpanded: false,
      previewPositionSec: 0,
      previewDurationSec: 0,
      previewPlaying: false,
      onClear: () => {},
      onToggleDetails: () => {},
      onPreviewPlayToggle: () => {},
      onPreviewPositionChange: () => {},
    });

    const bins = Array.from(
      container.querySelectorAll('[data-testid="pending-stt-wave-bin"]')
    );
    expect(bins).toHaveLength(3);
    for (const bin of bins) {
      expect(bin.getAttribute('data-speech-active')).toBe('true');
    }
  });

  it('does not trigger preview callback when preview button is disabled', () => {
    const onPreview = vi.fn();
    const { container } = renderPanel({
      level: 0.4,
      bufferedSec: 0,
      windowSec: 60,
      cumulativeWaveform: [0.2, 0.4, 0.6],
      liveWaveform: [0, 0, 0],
      speechActivity: [true, true, true],
      commitInFlight: false,
      commitFailed: false,
      sendEnabled: true,
      previewPlayable: false,
      detailsExpanded: true,
      previewPositionSec: 0,
      previewDurationSec: 0,
      previewPlaying: false,
      onClear: () => {},
      onToggleDetails: () => {},
      onPreviewPlayToggle: onPreview,
      onPreviewPositionChange: () => {},
    });
    const preview = container.querySelector(
      'button[aria-label="Play"]'
    ) as HTMLButtonElement | null;
    if (!preview) {
      throw new Error('Preview button not found');
    }

    expect(preview.disabled).toBe(true);
    act(() => {
      preview.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onPreview).not.toHaveBeenCalled();
  });

  it('emits preview seek changes when dragging playhead', () => {
    const onPreviewPositionChange = vi.fn();
    const { container } = renderPanel({
      level: 0.4,
      bufferedSec: 12,
      windowSec: 60,
      cumulativeWaveform: [0.2, 0.4, 0.6],
      liveWaveform: [0, 0, 0],
      speechActivity: [true, true, true],
      commitInFlight: false,
      commitFailed: false,
      sendEnabled: true,
      previewPlayable: true,
      detailsExpanded: true,
      previewPositionSec: 2,
      previewDurationSec: 12,
      previewPlaying: false,
      onClear: () => {},
      onToggleDetails: () => {},
      onPreviewPlayToggle: () => {},
      onPreviewPositionChange,
    });
    const seek = container.querySelector(
      '[data-testid="pending-stt-preview-seek"]'
    ) as HTMLInputElement | null;
    if (!seek) {
      throw new Error('Preview seek input not found');
    }
    const valueSetter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value'
    )?.set;
    act(() => {
      valueSetter?.call(seek, '7');
      seek.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(onPreviewPositionChange).toHaveBeenCalledWith(7);
  });

  it('renders details toggle as icon-only subtle trigger', () => {
    const { container } = renderPanel({
      level: 0.4,
      bufferedSec: 12,
      windowSec: 60,
      cumulativeWaveform: [0.2, 0.4, 0.6],
      liveWaveform: [0, 0, 0],
      speechActivity: [true, true, true],
      commitInFlight: false,
      commitFailed: false,
      sendEnabled: true,
      previewPlayable: true,
      detailsExpanded: false,
      previewPositionSec: 2,
      previewDurationSec: 12,
      previewPlaying: false,
      onClear: () => {},
      onToggleDetails: () => {},
      onPreviewPlayToggle: () => {},
      onPreviewPositionChange: () => {},
    });
    const toggle = container.querySelector(
      '[data-testid="pending-stt-details-toggle"]'
    ) as HTMLButtonElement | null;
    if (!toggle) {
      throw new Error('Details toggle not found');
    }
    expect(toggle.textContent?.trim()).toBe('Details');
    expect(toggle.getAttribute('class')).toContain('bg-transparent');
    expect(toggle.getAttribute('class')).toContain('mt-0.5');
    const detailsPanel = container.querySelector(
      '[data-testid="pending-stt-details-panel"]'
    ) as HTMLDivElement | null;
    expect(detailsPanel).not.toBeNull();
    expect(detailsPanel?.hidden).toBe(true);
  });

  it('uses neutral tones for waveform and details layers', () => {
    const { container } = renderPanel({
      level: 0.4,
      bufferedSec: 12,
      windowSec: 60,
      cumulativeWaveform: [0.2, 0.4, 0.6],
      liveWaveform: [0, 0, 0],
      speechActivity: [true, true, true],
      commitInFlight: false,
      commitFailed: false,
      sendEnabled: true,
      previewPlayable: true,
      detailsExpanded: true,
      previewPositionSec: 2,
      previewDurationSec: 12,
      previewPlaying: false,
      onClear: () => {},
      onToggleDetails: () => {},
      onPreviewPlayToggle: () => {},
      onPreviewPositionChange: () => {},
    });
    const waveform = container.querySelector('[data-testid="pending-stt-waveform"]');
    const details = container.querySelector(
      '[data-testid="pending-stt-details-toggle"]'
    )?.nextElementSibling;
    if (!waveform || !details) {
      throw new Error('Waveform or details layer not found');
    }
    const waveformClass = waveform.getAttribute('class') ?? '';
    const detailsClass = details.getAttribute('class') ?? '';
    expect(waveformClass).toContain('h-[80px]');
    expect(waveformClass).toContain('rounded-2xl');
    expect(waveformClass).toContain('bg-gradient-to-b');
    expect(detailsClass).toContain('bg-[var(--ui-surface-card)]');
    expect(waveformClass).not.toContain('slate');
    expect(detailsClass).not.toContain('slate');
  });

  it('uses a unified motion curve for waveform bins and details panel', () => {
    const { container } = renderPanel({
      level: 0.4,
      bufferedSec: 12,
      windowSec: 60,
      cumulativeWaveform: [0.3, 0.5, 0.2],
      liveWaveform: [0.6, 0.2, 0.1],
      speechActivity: [true, true, true],
      commitInFlight: false,
      commitFailed: false,
      sendEnabled: true,
      previewPlayable: true,
      detailsExpanded: true,
      previewPositionSec: 2,
      previewDurationSec: 12,
      previewPlaying: false,
      onClear: () => {},
      onToggleDetails: () => {},
      onPreviewPlayToggle: () => {},
      onPreviewPositionChange: () => {},
    });
    const firstBin = container.querySelector(
      '[data-testid="pending-stt-wave-bin"]'
    );
    const detailsPanel = container.querySelector(
      '[data-testid="pending-stt-details-panel"]'
    );
    expect(firstBin?.getAttribute('class')).toContain('duration-[120ms]');
    expect(firstBin?.getAttribute('class')).toContain(
      'ease-[cubic-bezier(0.2,0.8,0.2,1)]'
    );
    expect(detailsPanel?.getAttribute('class')).toContain('duration-[120ms]');
    expect(firstBin?.getAttribute('class')).toContain('will-change-transform');
  });

  it('keeps base segment semantics while marking live overlay bins', () => {
    const { container } = renderPanel({
      level: 0.4,
      bufferedSec: 12,
      windowSec: 60,
      cumulativeWaveform: [0.3, 0, 0.4],
      liveWaveform: [0.6, 0, 0.7],
      speechActivity: [true, true, true],
      commitInFlight: false,
      commitFailed: false,
      sendEnabled: true,
      previewPlayable: true,
      detailsExpanded: false,
      previewPositionSec: 0,
      previewDurationSec: 0,
      previewPlaying: false,
      onClear: () => {},
      onToggleDetails: () => {},
      onPreviewPlayToggle: () => {},
      onPreviewPositionChange: () => {},
    });

    const liveBins = container.querySelectorAll(
      '[data-testid="pending-stt-wave-bin"][data-live-active="true"]'
    );
    expect(liveBins.length).toBe(2);
    const pendingBins = container.querySelectorAll(
      '[data-testid="pending-stt-wave-bin"][data-pending-active="true"]'
    );
    expect(pendingBins.length).toBe(2);
  });

  it('renders stable bins with dedicated stable marker', () => {
    const { container } = renderPanel({
      level: 0.4,
      bufferedSec: 12,
      windowSec: 60,
      cumulativeWaveform: [0.3, 0.2, 0.1],
      liveWaveform: [0, 0, 0],
      speechActivity: [true, true, true],
      stableWaveform: [false, true, false],
      commitInFlight: false,
      commitFailed: false,
      sendEnabled: true,
      previewPlayable: true,
      detailsExpanded: false,
      previewPositionSec: 0,
      previewDurationSec: 0,
      previewPlaying: false,
      onClear: () => {},
      onToggleDetails: () => {},
      onPreviewPlayToggle: () => {},
      onPreviewPositionChange: () => {},
    });

    const bins = Array.from(
      container.querySelectorAll('[data-testid="pending-stt-wave-bin"]')
    );
    expect(bins).toHaveLength(3);
    expect(bins[0]?.getAttribute('data-stable-active')).toBe('false');
    expect(bins[1]?.getAttribute('data-stable-active')).toBe('true');
    expect(bins[2]?.getAttribute('data-stable-active')).toBe('false');
  });

  it('renders refine status indicator for running and degraded states', () => {
    const { container: runningContainer } = renderPanel({
      level: 0.4,
      bufferedSec: 12,
      windowSec: 60,
      cumulativeWaveform: [0.3, 0, 0.4],
      liveWaveform: [0.6, 0, 0.7],
      speechActivity: [true, true, true],
      commitInFlight: false,
      commitFailed: false,
      sendEnabled: true,
      previewPlayable: true,
      detailsExpanded: false,
      previewPositionSec: 0,
      previewDurationSec: 0,
      previewPlaying: false,
      refineState: 'running',
      showRefineDiagnostics: true,
      onClear: () => {},
      onToggleDetails: () => {},
      onPreviewPlayToggle: () => {},
      onPreviewPositionChange: () => {},
    });
    const runningIndicator = runningContainer.querySelector(
      '[data-testid="pending-stt-refine-indicator"]'
    );
    expect(runningIndicator?.getAttribute('data-refine-state')).toBe('running');
    expect(runningContainer.textContent).toContain('Refining');

    const { container: degradedContainer } = renderPanel({
      level: 0.4,
      bufferedSec: 12,
      windowSec: 60,
      cumulativeWaveform: [0.3, 0, 0.4],
      liveWaveform: [0.6, 0, 0.7],
      speechActivity: [true, true, true],
      commitInFlight: false,
      commitFailed: false,
      sendEnabled: true,
      previewPlayable: true,
      detailsExpanded: false,
      previewPositionSec: 0,
      previewDurationSec: 0,
      previewPlaying: false,
      refineState: 'degraded',
      showRefineDiagnostics: true,
      onClear: () => {},
      onToggleDetails: () => {},
      onPreviewPlayToggle: () => {},
      onPreviewPositionChange: () => {},
    });
    const degradedIndicator = degradedContainer.querySelector(
      '[data-testid="pending-stt-refine-indicator"]'
    );
    expect(degradedIndicator?.getAttribute('data-refine-state')).toBe('degraded');
    expect(degradedContainer.textContent).toContain('Fallback');
  });

  it('renders refine patch info and handles debug refine button click', () => {
    const onDebugRefineNow = vi.fn();
    const { container } = renderPanel({
      level: 0.4,
      bufferedSec: 12,
      windowSec: 60,
      cumulativeWaveform: [0.2, 0.4, 0.6],
      liveWaveform: [0, 0, 0],
      speechActivity: [true, true, true],
      commitInFlight: false,
      commitFailed: false,
      sendEnabled: true,
      previewPlayable: true,
      detailsExpanded: false,
      previewPositionSec: 0,
      previewDurationSec: 0,
      previewPlaying: false,
      refineState: 'patched',
      refinePatchBins: {
        kind: 'drop',
        start: 5,
        end: 9,
        seq: 7,
      },
      showRefineDiagnostics: true,
      showDebugRefineButton: true,
      onDebugRefineNow,
      onClear: () => {},
      onToggleDetails: () => {},
      onPreviewPlayToggle: () => {},
      onPreviewPositionChange: () => {},
    });
    const info = container.querySelector(
      '[data-testid="pending-stt-refine-patch-info"]'
    );
    expect(info?.textContent).toContain('DROP 5-9 #7');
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

  it('keeps refine status text and patch info while hiding debug button when showRefineDiagnostics is false', () => {
    const { container } = renderPanel({
      level: 0.4,
      bufferedSec: 12,
      windowSec: 60,
      cumulativeWaveform: [0.2, 0.4, 0.6],
      liveWaveform: [0, 0, 0],
      speechActivity: [true, true, true],
      commitInFlight: false,
      commitFailed: false,
      sendEnabled: true,
      previewPlayable: true,
      detailsExpanded: false,
      previewPositionSec: 0,
      previewDurationSec: 0,
      previewPlaying: false,
      refineState: 'patched',
      refinePatchBins: {
        kind: 'drop',
        start: 1,
        end: 2,
      },
      showDebugRefineButton: true,
      showRefineDiagnostics: false,
      onDebugRefineNow: () => {},
      onClear: () => {},
      onToggleDetails: () => {},
      onPreviewPlayToggle: () => {},
      onPreviewPositionChange: () => {},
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
    expect(
      container.querySelector('[data-testid="pending-stt-debug-refine-button"]')
    ).toBeNull();
  });

  it('renders VAD configuration summary when provided', () => {
    const { container } = renderPanel({
      level: 0.4,
      bufferedSec: 12,
      windowSec: 60,
      cumulativeWaveform: [0.2, 0.4, 0.6],
      liveWaveform: [0, 0, 0],
      speechActivity: [true, true, true],
      commitInFlight: false,
      commitFailed: false,
      sendEnabled: true,
      previewPlayable: true,
      detailsExpanded: false,
      previewPositionSec: 0,
      previewDurationSec: 0,
      previewPlaying: false,
      vadConfigSummary:
        'VAD energy · compact on · window 60s · min 300ms · event on',
      onClear: () => {},
      onToggleDetails: () => {},
      onPreviewPlayToggle: () => {},
      onPreviewPositionChange: () => {},
    });

    const summary = container.querySelector('[data-testid="pending-stt-vad-config"]');
    expect(summary?.textContent).toContain('VAD energy');
  });

  it('marks refine patched bins inside selected patch range', () => {
    const { container } = renderPanel({
      level: 0.4,
      bufferedSec: 12,
      windowSec: 60,
      cumulativeWaveform: [0.3, 0.2, 0.4, 0.1, 0.2],
      liveWaveform: [0, 0, 0, 0, 0],
      speechActivity: [true, true, true, true, true],
      commitInFlight: false,
      commitFailed: false,
      sendEnabled: true,
      previewPlayable: true,
      detailsExpanded: false,
      previewPositionSec: 0,
      previewDurationSec: 0,
      previewPlaying: false,
      refineState: 'patched',
      refinePatchBins: {
        start: 1,
        end: 3,
        kind: 'tighten',
      },
      showRefineDiagnostics: true,
      onClear: () => {},
      onToggleDetails: () => {},
      onPreviewPlayToggle: () => {},
      onPreviewPositionChange: () => {},
    });

    const patchedBins = container.querySelectorAll(
      '[data-testid="pending-stt-wave-bin"][data-refine-patched="true"]'
    );
    expect(patchedBins).toHaveLength(2);
  });

  it('animates only drop patches and keeps unchanged patch static', () => {
    const { container: dropContainer } = renderPanel({
      level: 0.4,
      bufferedSec: 12,
      windowSec: 60,
      cumulativeWaveform: [0.2, 0.4, 0.6],
      liveWaveform: [0, 0, 0],
      speechActivity: [true, true, true],
      commitInFlight: false,
      commitFailed: false,
      sendEnabled: true,
      previewPlayable: true,
      detailsExpanded: false,
      previewPositionSec: 0,
      previewDurationSec: 0,
      previewPlaying: false,
      refineState: 'patched',
      refinePatchBins: {
        kind: 'drop',
        start: 0,
        end: 2,
      },
      onClear: () => {},
      onToggleDetails: () => {},
      onPreviewPlayToggle: () => {},
      onPreviewPositionChange: () => {},
    });
    const dropAnimatedBins = dropContainer.querySelectorAll(
      '[data-testid="pending-stt-wave-bin"][data-refine-drop-animated="true"]'
    );
    expect(dropAnimatedBins.length).toBeGreaterThan(0);
    for (const bin of Array.from(dropAnimatedBins)) {
      expect(bin.className).toContain('animate-pulse');
    }

    const { container: unchangedContainer } = renderPanel({
      level: 0.4,
      bufferedSec: 12,
      windowSec: 60,
      cumulativeWaveform: [0.2, 0.4, 0.6],
      liveWaveform: [0, 0, 0],
      speechActivity: [true, true, true],
      commitInFlight: false,
      commitFailed: false,
      sendEnabled: true,
      previewPlayable: true,
      detailsExpanded: false,
      previewPositionSec: 0,
      previewDurationSec: 0,
      previewPlaying: false,
      refineState: 'patched',
      refinePatchBins: {
        kind: 'unchanged',
        start: 0,
        end: 2,
      },
      onClear: () => {},
      onToggleDetails: () => {},
      onPreviewPlayToggle: () => {},
      onPreviewPositionChange: () => {},
    });
    const unchangedAnimatedBins = unchangedContainer.querySelectorAll(
      '[data-testid="pending-stt-wave-bin"][data-refine-drop-animated="true"]'
    );
    expect(unchangedAnimatedBins).toHaveLength(0);
  });

  it('matches memo comparator for identical props and detects waveform changes', () => {
    const props: React.ComponentProps<typeof SttCapturePanel> = {
      level: 0.4,
      bufferedSec: 12,
      windowSec: 60,
      cumulativeWaveform: [0.3, 0, 0.4],
      liveWaveform: [0.6, 0, 0.7],
      speechActivity: [true, true, true],
      commitInFlight: false,
      commitFailed: false,
      sendEnabled: true,
      previewPlayable: true,
      detailsExpanded: false,
      previewPositionSec: 0,
      previewDurationSec: 0,
      previewPlaying: false,
      refineState: 'idle',
      refinePatchBins: undefined,
      onClear: () => {},
      onToggleDetails: () => {},
      onPreviewPlayToggle: () => {},
      onPreviewPositionChange: () => {},
    };
    const sameProps = props;
    const changedWaveProps = {
      ...props,
      liveWaveform: [...props.liveWaveform],
    };

    expect(areSttCapturePanelPropsEqual(props, sameProps)).toBe(true);
    expect(areSttCapturePanelPropsEqual(props, changedWaveProps)).toBe(false);
  });

  it('returns false when any comparable prop changes', () => {
    const baseProps: React.ComponentProps<typeof SttCapturePanel> = {
      level: 0.4,
      bufferedSec: 12,
      windowSec: 60,
      cumulativeWaveform: [0.3, 0, 0.4],
      liveWaveform: [0.6, 0, 0.7],
      speechActivity: [true, true, true],
      commitInFlight: false,
      commitFailed: false,
      sendEnabled: true,
      previewPlayable: true,
      detailsExpanded: false,
      previewPositionSec: 0,
      previewDurationSec: 0,
      previewPlaying: false,
      refineState: 'idle',
      refinePatchBins: undefined,
      previewErrorMessage: null,
      onClear: () => {},
      onToggleDetails: () => {},
      onPreviewPlayToggle: () => {},
      onPreviewPositionChange: () => {},
    };

    const changedCases: Array<React.ComponentProps<typeof SttCapturePanel>> = [
      { ...baseProps, level: 0.5 },
      { ...baseProps, bufferedSec: 13 },
      { ...baseProps, windowSec: 61 },
      { ...baseProps, cumulativeWaveform: [...baseProps.cumulativeWaveform] },
      { ...baseProps, liveWaveform: [...baseProps.liveWaveform] },
      { ...baseProps, speechActivity: [...(baseProps.speechActivity ?? [])] },
      { ...baseProps, commitInFlight: true },
      { ...baseProps, commitFailed: true },
      { ...baseProps, sendEnabled: false },
      { ...baseProps, previewPlayable: false },
      { ...baseProps, detailsExpanded: true },
      { ...baseProps, previewPositionSec: 1 },
      { ...baseProps, previewDurationSec: 1 },
      { ...baseProps, previewPlaying: true },
      { ...baseProps, refineState: 'running' },
      {
        ...baseProps,
        refinePatchBins: { start: 1, end: 2, kind: 'tighten' as const },
      },
      { ...baseProps, previewErrorMessage: 'preview-error' },
      { ...baseProps, onClear: () => {} },
      { ...baseProps, onToggleDetails: () => {} },
      { ...baseProps, onPreviewPlayToggle: () => {} },
      { ...baseProps, onPreviewPositionChange: () => {} },
    ];

    for (const changedProps of changedCases) {
      expect(areSttCapturePanelPropsEqual(baseProps, changedProps)).toBe(false);
    }
  });

  it('treats equivalent refinePatchBins values as equal in comparator', () => {
    const baseProps: React.ComponentProps<typeof SttCapturePanel> = {
      level: 0.4,
      bufferedSec: 12,
      windowSec: 60,
      cumulativeWaveform: [0.3, 0, 0.4],
      liveWaveform: [0.6, 0, 0.7],
      speechActivity: [true, true, true],
      commitInFlight: false,
      commitFailed: false,
      sendEnabled: true,
      previewPlayable: true,
      detailsExpanded: false,
      previewPositionSec: 0,
      previewDurationSec: 0,
      previewPlaying: false,
      refineState: 'patched',
      refinePatchBins: { start: 1, end: 3, kind: 'tighten' },
      previewErrorMessage: null,
      onClear: () => {},
      onToggleDetails: () => {},
      onPreviewPlayToggle: () => {},
      onPreviewPositionChange: () => {},
    };
    const sameValueDifferentRef = {
      ...baseProps,
      refinePatchBins: { start: 1, end: 3, kind: 'tighten' as const },
    };

    expect(areSttCapturePanelPropsEqual(baseProps, sameValueDifferentRef)).toBe(
      true
    );
  });
});
