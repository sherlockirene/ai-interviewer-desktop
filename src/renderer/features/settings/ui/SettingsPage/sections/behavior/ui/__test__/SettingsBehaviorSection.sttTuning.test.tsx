// @vitest-environment jsdom
import type * as React from 'react';
import { act } from 'react';
import { fireEvent } from '@testing-library/dom';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

import { STT_TUNING_DEFAULTS } from 'shared/stt/sttTuningConfig';
import { STT_TUNING_PRESETS } from 'shared/stt/sttTuningPresets';
import { SettingsBehaviorSection } from '../SettingsBehaviorSection';

const createText = () => ({
  heading: 'Advanced Settings',
  description: 'Tune behavior.',
  silenceLabel: 'Auto-commit silence (ms)',
  minCharsLabel: 'Auto-commit minimum characters',
  sentenceWindowLabel: 'Tencent sentence window (sec, max 60)',
  sentenceTrimLeadingSilenceLabel: 'Trim leading silence before send',
  sentenceMinSpeechMsLabel: 'Minimum speech duration (ms)',
  vadEngineLabel: 'VAD engine',
  vadCompactEnabledLabel: 'Enable mid-sentence silence compaction',
  vadEngineOptions: {
    energy: 'Energy',
    silero: 'Silero',
  },
  timeoutLabel: 'AI request timeout (ms)',
  formatLabel: 'Question cleanup',
  formatOptions: {
    basic: 'Basic',
    structured: 'Structured',
  },
  sttTuningHeading: 'STT Tuning',
  sttTuningDescription: 'Refine scheduling parameters.',
  sttTuningResetButton: 'Reset tuning',
  sttTuningPreset: {
    heading: 'Preset',
    customLabel: 'Custom',
    options: {
      balanced: 'Balanced',
      'noisy-room': 'Noisy Room',
      'soft-voice': 'Soft Voice',
      'low-latency': 'Low Latency',
    },
    resetStageButtons: {
      capture: 'Reset capture',
      windowing: 'Reset windowing',
      refine: 'Reset refine',
      commitDiagnostics: 'Reset diagnostics',
    },
  },
  sttTuningStageStatus: {
    enabled: 'Enabled',
    disabled: 'Disabled',
  },
  sttTuningLabels: {
    energyGateEnabled: 'Enable energy gate',
    adaptiveGateEnabled: 'Enable adaptive gate',
    windowingEnabled: 'Enable sentence windowing',
    sileroRefineEnabled: 'Enable Silero refine',
    captureWindowSec: 'Capture window (sec)',
    preRollMs: 'Pre-roll (ms)',
    hangoverMs: 'Hangover (ms)',
    mergeGapMs: 'Merge gap (ms)',
    rightEdgeProtectionSec: 'Right-edge protection (sec)',
    minSpeechMs: 'Min speech (ms)',
    eventDrivenEnabled: 'Enable event-driven refine',
    fallbackIntervalSec: 'Fallback interval (sec)',
    refineSliceSec: 'Refine slice (sec)',
    minUnrefinedSec: 'Min unrefined span (sec)',
    maxQueuePending: 'Max refine queue pending',
    degradeFailThreshold: 'Degrade fail threshold',
    recoverProbeSec: 'Recover probe interval (sec)',
    sendRefineWaitMs: 'Commit wait for refine (ms)',
    patchHighlightMs: 'Patch highlight (ms)',
    showRefineDiagnostics: 'Show refine diagnostics',
  },
  sttTuningGroupLabels: {
    capture: 'Capture (Energy Gate)',
    windowing: 'Windowing',
    refine: 'Refine (Silero)',
    commitDiagnostics: 'Commit & Diagnostics',
  },
  sttTuningGroupDescriptions: {
    capture: 'Controls speech boundary detection and continuity.',
    windowing: 'Controls 60-second sentence window buffering behavior.',
    refine: 'Controls async refine queue and fallback cadence.',
    commitDiagnostics: 'Controls commit delay and diagnostics rendering.',
  },
  sttTuningLabelTooltips: {
    minSpeechMs: 'Shorter value captures quieter and shorter utterances.',
  },
});

const createBaseProps = (): React.ComponentProps<
  typeof SettingsBehaviorSection
> => ({
  text: createText(),
  sttAutoCommitSilenceMs: 900,
  sttAutoCommitMinChars: 6,
  sttSentenceWindowSec: 60,
  sttSentenceTrimLeadingSilence: true,
  sttSentenceMinSpeechMs: 300,
  sttVadEngine: 'energy',
  sttVadCompactEnabled: true,
  sttSessionMode: 'sentence_window_commit',
  aiRequestTimeoutMs: 10_000,
  questionFormatStrategy: 'basic',
  onSttAutoCommitSilenceMsChange: () => undefined,
  onSttAutoCommitMinCharsChange: () => undefined,
  onSttSentenceWindowSecChange: () => undefined,
  onSttSentenceTrimLeadingSilenceChange: () => undefined,
  onSttSentenceMinSpeechMsChange: () => undefined,
  onSttVadEngineChange: () => undefined,
  onSttVadCompactEnabledChange: () => undefined,
  sttTuningPresetSelection: 'balanced',
  sttTuningCustomSnapshot: STT_TUNING_DEFAULTS,
  onSttTuningPresetSelectionChange: () => undefined,
  onSttTuningCustomSnapshotChange: () => undefined,
  onAiRequestTimeoutMsChange: () => undefined,
  onQuestionFormatStrategyChange: () => undefined,
});

const renderSection = (
  props: React.ComponentProps<typeof SettingsBehaviorSection>
) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(<SettingsBehaviorSection {...props} />);
  });
  return {
    container,
    cleanup: () => {
      act(() => {
        root.unmount();
      });
      document.body.removeChild(container);
    },
  };
};

const queryToggleByLabel = (container: HTMLElement, label: string) => {
  const labels = Array.from(container.querySelectorAll('label'));
  const match = labels.find(item => item.textContent?.includes(label));
  if (!match) {
    return null;
  }
  return match.querySelector('input[type="checkbox"]');
};

const queryGateToggleByName = (container: HTMLElement, name: string) =>
  container.querySelector(`input[type="checkbox"][aria-label="${name}"]`);

describe('SettingsBehaviorSection stt tuning controls', () => {
  it('renders tuning controls in sentence window mode', () => {
    const { container, cleanup } = renderSection(createBaseProps());

    expect(container.textContent).toContain('STT Tuning');
    expect(container.textContent).toContain('Auto-commit silence (ms)');
    expect(
      container.querySelector('input[aria-label="Capture window (sec)"]')
    ).toBeTruthy();
    expect(container.querySelector('input[aria-label="Pre-roll (ms)"]')).toBeTruthy();
    expect(container.querySelector('input[aria-label="Hangover (ms)"]')).toBeTruthy();
    expect(container.querySelector('input[aria-label="Merge gap (ms)"]')).toBeTruthy();
    expect(
      container.querySelector('input[aria-label="Refine slice (sec)"]')
    ).toBeTruthy();
    expect(
      container.querySelector('input[aria-label="Right-edge protection (sec)"]')
    ).toBeTruthy();
    expect(
      container.querySelector('input[aria-label="Min speech (ms)"]')
    ).toBeTruthy();
    expect(
      container.querySelector('input[aria-label="Min unrefined span (sec)"]')
    ).toBeTruthy();
    expect(
      container.querySelector('input[aria-label="Max refine queue pending"]')
    ).toBeTruthy();
    expect(
      container.querySelector('input[aria-label="Degrade fail threshold"]')
    ).toBeTruthy();
    expect(
      container.querySelector('input[aria-label="Recover probe interval (sec)"]')
    ).toBeTruthy();
    expect(
      container.querySelector('input[aria-label="Patch highlight (ms)"]')
    ).toBeTruthy();
    expect(
      container.querySelector('input[aria-label="Commit wait for refine (ms)"]')
    ).toBeTruthy();
    expect(queryToggleByLabel(container, 'Enable adaptive gate')).toBeTruthy();
    expect(queryToggleByLabel(container, 'Enable event-driven refine')).toBeTruthy();
    expect(container.textContent).toContain('Show refine diagnostics');
    cleanup();
  });

  it('groups tuning controls into pipeline stages', () => {
    const { container, cleanup } = renderSection(createBaseProps());
    const textContent = container.textContent ?? '';

    const captureIndex = textContent.indexOf('Capture (Energy Gate)');
    const windowingIndex = textContent.indexOf('Windowing');
    const refineIndex = textContent.indexOf('Refine (Silero)');
    const diagnosticsIndex = textContent.indexOf('Commit & Diagnostics');

    expect(captureIndex).toBeGreaterThanOrEqual(0);
    expect(windowingIndex).toBeGreaterThan(captureIndex);
    expect(refineIndex).toBeGreaterThan(windowingIndex);
    expect(diagnosticsIndex).toBeGreaterThan(refineIndex);

    cleanup();
  });

  it('shows tuning params only when module switches are enabled', () => {
    const { container, cleanup } = renderSection({
      ...createBaseProps(),
      sttTuningConfig: {
        ...STT_TUNING_DEFAULTS,
        windowingEnabled: false,
        sileroRefineEnabled: false,
      },
    });

    expect(container.textContent).toContain('Preset');
    expect(container.textContent).toContain('Custom');
    expect(
      container.querySelector('[data-testid="stt-stage-card-capture"]')
    ).toBeTruthy();
    expect(
      container.querySelector('[data-testid="stt-stage-card-windowing"]')
    ).toBeTruthy();
    expect(
      container.querySelector('[data-testid="stt-stage-card-refine"]')
    ).toBeTruthy();
    expect(
      container.querySelector('[data-testid="stt-stage-card-commit"]')
    ).toBeTruthy();
    expect(
      queryGateToggleByName(container, 'Capture (Energy Gate) gate')
    ).toBeFalsy();
    expect(queryGateToggleByName(container, 'Windowing gate')).toBeTruthy();
    expect(queryGateToggleByName(container, 'Refine (Silero) gate')).toBeTruthy();
    expect(
      container.querySelector('input[aria-label="Min speech (ms)"]')
    ).toBeTruthy();
    expect(
      container.querySelector('input[aria-label="Capture window (sec)"]')
    ).toBeFalsy();
    expect(
      container.querySelector('input[aria-label="Refine slice (sec)"]')
    ).toBeFalsy();
    cleanup();
  });

  it('does not render standalone capability gates section', () => {
    const { container, cleanup } = renderSection(createBaseProps());

    expect(container.textContent).not.toContain('Capability Gates');

    cleanup();
  });

  it('renders gate switches without duplicated gate label text', () => {
    const { container, cleanup } = renderSection(createBaseProps());

    expect(container.textContent).not.toContain('Enable energy gate');
    expect(container.textContent).not.toContain('Enable sentence windowing');
    expect(container.textContent).not.toContain('Enable Silero refine');

    cleanup();
  });

  it('shows all stage cards with default tuning', () => {
    const { container, cleanup } = renderSection(createBaseProps());
    expect(
      container.querySelector('[data-testid="stt-stage-card-capture"]')
    ).toBeTruthy();
    expect(
      container.querySelector('[data-testid="stt-stage-card-windowing"]')
    ).toBeTruthy();
    expect(
      container.querySelector('[data-testid="stt-stage-card-refine"]')
    ).toBeTruthy();
    expect(
      container.querySelector('[data-testid="stt-stage-card-commit"]')
    ).toBeTruthy();
    cleanup();
  });

  it('renders capture and refine parameters inside their stage cards', () => {
    const { container, cleanup } = renderSection(createBaseProps());
    const textContent = container.textContent ?? '';
    const captureTitleIndex = textContent.indexOf('Capture (Energy Gate)');
    const captureWindowIndex = textContent.indexOf('Capture window (sec)');
    const refineTitleIndex = textContent.indexOf('Refine (Silero)');
    const refineSliceIndex = textContent.indexOf('Refine slice (sec)');

    expect(captureTitleIndex).toBeGreaterThanOrEqual(0);
    expect(captureWindowIndex).toBeGreaterThan(captureTitleIndex);
    expect(refineTitleIndex).toBeGreaterThanOrEqual(0);
    expect(refineSliceIndex).toBeGreaterThan(refineTitleIndex);

    cleanup();
  });

  it('forces energy VAD engine when silero refine is disabled', () => {
    const { container, cleanup } = renderSection({
      ...createBaseProps(),
      sttVadEngine: 'silero',
      sttTuningConfig: {
        ...STT_TUNING_DEFAULTS,
        sileroRefineEnabled: false,
      },
    });
    const vadEngineSelect = container.querySelector(
      'select[aria-label="VAD engine"]'
    );

    if (!(vadEngineSelect instanceof HTMLSelectElement)) {
      throw new Error('VAD engine select not found');
    }

    expect(vadEngineSelect.value).toBe('energy');
    expect(vadEngineSelect.disabled).toBe(true);

    cleanup();
  });

  it('emits partial updates and reset callback', () => {
    const onChange = vi.fn();
    const onReset = vi.fn();
    const onPresetSelectionChange = vi.fn();
    const { container, cleanup } = renderSection({
      ...createBaseProps(),
      sttTuningConfig: STT_TUNING_DEFAULTS,
      onSttTuningConfigChange: onChange,
      onResetSttTuningConfig: onReset,
      onSttTuningPresetSelectionChange: onPresetSelectionChange,
    });

    const refineSliceInput = container.querySelector(
      'input[aria-label="Refine slice (sec)"]'
    );
    if (!(refineSliceInput instanceof HTMLInputElement)) {
      throw new Error('Refine slice input not found');
    }
    fireEvent.change(refineSliceInput, {
      target: { value: '7' },
    });
    expect(onChange).toHaveBeenCalledWith({ refineSliceSec: 7 });

    const rightEdgeInput = container.querySelector(
      'input[aria-label="Right-edge protection (sec)"]'
    );
    if (!(rightEdgeInput instanceof HTMLInputElement)) {
      throw new Error('Right-edge protection input not found');
    }
    fireEvent.change(rightEdgeInput, {
      target: { value: '1.8' },
    });
    expect(onChange).toHaveBeenCalledWith({ rightEdgeProtectionSec: 1.8 });

    const eventDrivenInput = queryToggleByLabel(
      container,
      'Enable event-driven refine'
    );
    if (!(eventDrivenInput instanceof HTMLInputElement)) {
      throw new Error('Event-driven input not found');
    }
    fireEvent.click(eventDrivenInput);
    expect(onChange).toHaveBeenCalledWith({ eventDrivenEnabled: false });

    const patchHighlightInput = container.querySelector(
      'input[aria-label="Patch highlight (ms)"]'
    );
    if (!(patchHighlightInput instanceof HTMLInputElement)) {
      throw new Error('Patch highlight input not found');
    }
    fireEvent.change(patchHighlightInput, {
      target: { value: '1200' },
    });
    expect(onChange).toHaveBeenCalledWith({ patchHighlightMs: 1200 });

    const resetButton = Array.from(container.querySelectorAll('button')).find(
      button => button.textContent?.trim() === 'Reset tuning'
    );
    if (!resetButton) {
      throw new Error('Reset button not found');
    }
    fireEvent.click(resetButton);
    expect(onPresetSelectionChange).not.toHaveBeenCalled();
    expect(onReset).toHaveBeenCalledTimes(1);
    cleanup();
  });

  it('applies preset and supports stage reset actions', () => {
    const onChange = vi.fn();
    const onPresetSelectionChange = vi.fn();
    const { container, cleanup } = renderSection({
      ...createBaseProps(),
      sttTuningConfig: STT_TUNING_PRESETS['noisy-room'],
      sttTuningPresetSelection: 'noisy-room',
      onSttTuningConfigChange: onChange,
      onSttTuningPresetSelectionChange: onPresetSelectionChange,
    });

    const noisyRoomButton = Array.from(container.querySelectorAll('button')).find(
      button => button.textContent?.trim() === 'Noisy Room'
    );
    if (!noisyRoomButton) {
      throw new Error('Noisy Room preset button not found');
    }
    fireEvent.click(noisyRoomButton);
    expect(onPresetSelectionChange).toHaveBeenCalledWith('noisy-room');

    const resetCaptureButton = Array.from(
      container.querySelectorAll('button')
    ).find(button => button.textContent?.trim() === 'Reset capture');
    if (!resetCaptureButton) {
      throw new Error('Reset capture button not found');
    }
    fireEvent.click(resetCaptureButton);
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        energyGateEnabled: STT_TUNING_PRESETS['noisy-room'].energyGateEnabled,
        minSpeechMs: STT_TUNING_PRESETS['noisy-room'].minSpeechMs,
        adaptiveGateEnabled: STT_TUNING_PRESETS['noisy-room'].adaptiveGateEnabled,
      })
    );

    cleanup();
  });

  it('keeps selected preset when resetting stage values', () => {
    const onChange = vi.fn();
    const { container, cleanup } = renderSection({
      ...createBaseProps(),
      sttTuningConfig: STT_TUNING_DEFAULTS,
      onSttTuningConfigChange: onChange,
    });

    const balancedButton = Array.from(container.querySelectorAll('button')).find(
      button => button.textContent?.trim() === 'Balanced'
    );
    if (!balancedButton) {
      throw new Error('Balanced preset button not found');
    }
    fireEvent.click(balancedButton);

    const resetWindowingButton = Array.from(
      container.querySelectorAll('button')
    ).find(button => button.textContent?.trim() === 'Reset windowing');
    if (!resetWindowingButton) {
      throw new Error('Reset windowing button not found');
    }
    fireEvent.click(resetWindowingButton);

    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        windowingEnabled: STT_TUNING_PRESETS.balanced.windowingEnabled,
        captureWindowSec: STT_TUNING_PRESETS.balanced.captureWindowSec,
        rightEdgeProtectionSec:
          STT_TUNING_PRESETS.balanced.rightEdgeProtectionSec,
      })
    );

    cleanup();
  });

  it('does not switch preset selection to custom on parameter edits', () => {
    const onChange = vi.fn();
    const onPresetSelectionChange = vi.fn();
    const { container, cleanup } = renderSection({
      ...createBaseProps(),
      sttTuningPresetSelection: 'balanced',
      sttTuningConfig: STT_TUNING_PRESETS.balanced,
      onSttTuningConfigChange: onChange,
      onSttTuningPresetSelectionChange: onPresetSelectionChange,
    });

    const preRollInput = container.querySelector(
      'input[aria-label="Pre-roll (ms)"]'
    );
    if (!(preRollInput instanceof HTMLInputElement)) {
      throw new Error('Pre-roll input not found');
    }
    fireEvent.change(preRollInput, { target: { value: '300' } });

    expect(onChange).toHaveBeenCalledWith({ preRollMs: 300 });
    expect(onPresetSelectionChange).not.toHaveBeenCalledWith('custom');

    cleanup();
  });

  it('applies low latency preset with refine gate off only', () => {
    const onChange = vi.fn();
    const onPresetSelectionChange = vi.fn();
    const { container, cleanup } = renderSection({
      ...createBaseProps(),
      sttTuningConfig: STT_TUNING_DEFAULTS,
      onSttTuningConfigChange: onChange,
      onSttTuningPresetSelectionChange: onPresetSelectionChange,
    });

    const lowLatencyButton = Array.from(container.querySelectorAll('button')).find(
      button => button.textContent?.trim() === 'Low Latency'
    );
    if (!lowLatencyButton) {
      throw new Error('Low Latency preset button not found');
    }
    fireEvent.click(lowLatencyButton);
    expect(onPresetSelectionChange).toHaveBeenCalledWith('low-latency');

    expect(onChange).not.toHaveBeenCalledWith(
      expect.objectContaining({
        energyGateEnabled: true,
        windowingEnabled: true,
        sileroRefineEnabled: false,
      })
    );

    cleanup();
  });

  it('shows custom preset state when config diverges from known presets', () => {
    const { container, cleanup } = renderSection({
      ...createBaseProps(),
      sttTuningConfig: {
        ...STT_TUNING_DEFAULTS,
        minSpeechMs: STT_TUNING_DEFAULTS.minSpeechMs + 10,
      },
    });

    expect(container.textContent).toContain('Custom');
    cleanup();
  });

  it('activates custom preset state and keeps manual tuning editable', () => {
    const onChange = vi.fn();
    const onPresetSelectionChange = vi.fn();
    const onCustomSnapshotChange = vi.fn();
    const { container, cleanup } = renderSection({
      ...createBaseProps(),
      sttTuningConfig: STT_TUNING_DEFAULTS,
      sttTuningPresetSelection: 'custom',
      onSttTuningConfigChange: onChange,
      onSttTuningPresetSelectionChange: onPresetSelectionChange,
      onSttTuningCustomSnapshotChange: onCustomSnapshotChange,
    });

    const preRollInput = container.querySelector(
      'input[aria-label="Pre-roll (ms)"]'
    );
    if (!(preRollInput instanceof HTMLInputElement)) {
      throw new Error('Pre-roll input not found');
    }
    expect(preRollInput.disabled).toBe(false);

    const customButton = Array.from(container.querySelectorAll('button')).find(
      button => button.textContent?.trim() === 'Custom'
    );
    if (!customButton) {
      throw new Error('Custom preset button not found');
    }
    fireEvent.click(customButton);

    expect(onPresetSelectionChange).toHaveBeenCalledWith('custom');
    expect(container.textContent).toContain('Custom');

    const unlockedPreRollInput = container.querySelector(
      'input[aria-label="Pre-roll (ms)"]'
    );
    if (!(unlockedPreRollInput instanceof HTMLInputElement)) {
      throw new Error('Unlocked pre-roll input not found');
    }
    expect(unlockedPreRollInput.disabled).toBe(false);

    fireEvent.change(unlockedPreRollInput, {
      target: { value: '300' },
    });
    expect(onCustomSnapshotChange).toHaveBeenCalledWith({ preRollMs: 300 });
    expect(onChange).toHaveBeenCalledWith({ preRollMs: 300 });
    cleanup();
  });

  it('does not render duplicated preset details panel', () => {
    const { container, cleanup } = renderSection({
      ...createBaseProps(),
      sttTuningConfig: STT_TUNING_PRESETS['noisy-room'],
    });

    const details = container.querySelector('[data-testid="stt-preset-details"]');
    expect(details).toBeFalsy();

    cleanup();
  });

  it('keeps capture controls visible even when persisted energy gate is false', () => {
    const { container, cleanup } = renderSection({
      ...createBaseProps(),
      sttTuningConfig: {
        ...STT_TUNING_DEFAULTS,
        energyGateEnabled: false,
      },
    });

    expect(container.textContent).toContain('Preset');
    expect(container.textContent).toContain('Custom');
    expect(
      container.querySelector('input[aria-label="Min speech (ms)"]')
    ).toBeTruthy();
    expect(
      queryGateToggleByName(container, 'Capture (Energy Gate) gate')
    ).toBeFalsy();

    cleanup();
  });

  it('hides capture gate toggle while keeping other ability toggles', () => {
    const { container, cleanup } = renderSection({
      ...createBaseProps(),
      sttTuningConfig: STT_TUNING_DEFAULTS,
    });

    expect(
      container.querySelector('[data-testid="stt-stage-card-capture"]')
    ).toBeTruthy();

    const energyGateInput = queryGateToggleByName(
      container,
      'Capture (Energy Gate) gate'
    );
    expect(energyGateInput).toBeFalsy();
    expect(queryGateToggleByName(container, 'Windowing gate')).toBeTruthy();
    expect(queryGateToggleByName(container, 'Refine (Silero) gate')).toBeTruthy();

    cleanup();
  });

  it('renders stage descriptions and parameter tooltips', () => {
    const { container, cleanup } = renderSection({
      ...createBaseProps(),
      sttTuningConfig: STT_TUNING_DEFAULTS,
    });

    expect(container.textContent).toContain(
      'Controls speech boundary detection and continuity.'
    );
    expect(container.textContent).toContain(
      'Controls 60-second sentence window buffering behavior.'
    );

    const minSpeechLabel = Array.from(container.querySelectorAll('span')).find(
      item => item.textContent?.trim() === 'Min speech (ms)'
    );
    expect(minSpeechLabel?.getAttribute('title')).toBe(
      'Shorter value captures quieter and shorter utterances.'
    );

    cleanup();
  });

  it('restores custom snapshot after switching preset', () => {
    const onChange = vi.fn();
    const onPresetSelectionChange = vi.fn();
    const { container, cleanup } = renderSection({
      ...createBaseProps(),
      sttTuningConfig: STT_TUNING_DEFAULTS,
      sttTuningCustomSnapshot: {
        ...STT_TUNING_DEFAULTS,
        preRollMs: 280,
      },
      onSttTuningConfigChange: onChange,
      onSttTuningPresetSelectionChange: onPresetSelectionChange,
    });

    const customButton = Array.from(container.querySelectorAll('button')).find(
      button => button.textContent?.trim() === 'Custom'
    );
    if (!customButton) {
      throw new Error('Custom preset button not found');
    }
    fireEvent.click(customButton);
    expect(onPresetSelectionChange).toHaveBeenCalledWith('custom');

    const preRollInput = container.querySelector('input[aria-label="Pre-roll (ms)"]');
    if (!(preRollInput instanceof HTMLInputElement)) {
      throw new Error('Pre-roll input not found');
    }
    fireEvent.change(preRollInput, {
      target: { value: '300' },
    });

    const lowLatencyButton = Array.from(container.querySelectorAll('button')).find(
      button => button.textContent?.trim() === 'Low Latency'
    );
    if (!lowLatencyButton) {
      throw new Error('Low Latency preset button not found');
    }
    fireEvent.click(lowLatencyButton);
    expect(onPresetSelectionChange).toHaveBeenCalledWith('low-latency');

    fireEvent.click(customButton);
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        preRollMs: 300,
      })
    );

    cleanup();
  });
});
