// @vitest-environment jsdom
import { act } from 'react';
import { fireEvent } from '@testing-library/dom';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

import { STT_TUNING_PRESETS } from 'shared/stt/sttTuningPresets';
import { SttPresetBar } from '../SttPresetBar';

describe('SttPresetBar', () => {
  it('renders preset options and emits selected preset config', () => {
    const onSelectPreset = vi.fn();
    const onSelectCustom = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        <SttPresetBar
          heading="Preset"
          customLabel="Custom"
          activePresetId="balanced"
          options={{
            balanced: 'Balanced',
            'noisy-room': 'Noisy Room',
            'soft-voice': 'Soft Voice',
            'low-latency': 'Low Latency',
          }}
          onSelectPreset={onSelectPreset}
          onSelectCustom={onSelectCustom}
        />
      );
    });

    const presetButtons = Array.from(container.querySelectorAll('button')).map(
      button => button.textContent?.trim()
    );
    expect(presetButtons[presetButtons.length - 1]).toBe('Custom');

    const customButton = Array.from(container.querySelectorAll('button')).find(
      button => button.textContent?.trim() === 'Custom'
    );
    if (!customButton) {
      throw new Error('Custom preset button not found');
    }
    fireEvent.click(customButton);
    expect(onSelectCustom).toHaveBeenCalledTimes(1);

    const noisyRoomButton = Array.from(container.querySelectorAll('button')).find(
      button => button.textContent?.trim() === 'Noisy Room'
    );
    if (!noisyRoomButton) {
      throw new Error('Noisy Room preset button not found');
    }
    expect(
      container.querySelector('button[data-preset-id="balanced"]')?.getAttribute(
        'data-selected'
      )
    ).toBe('true');
    fireEvent.click(noisyRoomButton);
    expect(onSelectPreset).toHaveBeenCalledWith(
      'noisy-room',
      STT_TUNING_PRESETS['noisy-room']
    );

    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
  });

  it('uses the custom option as its only selected indicator without an extra badge', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        <SttPresetBar
          heading="Preset"
          customLabel="Custom"
          activePresetId="custom"
          options={{
            balanced: 'Balanced',
            'noisy-room': 'Noisy Room',
            'soft-voice': 'Soft Voice',
            'low-latency': 'Low Latency',
          }}
          onSelectPreset={() => undefined}
          onSelectCustom={() => undefined}
        />
      );
    });

    const badge = container.querySelector('[data-testid="stt-preset-custom-badge"]');
    expect(badge).toBeNull();
    expect(container.querySelector('button[data-preset-id="custom"]')?.getAttribute('data-selected')).toBe('true');

    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
  });
});
