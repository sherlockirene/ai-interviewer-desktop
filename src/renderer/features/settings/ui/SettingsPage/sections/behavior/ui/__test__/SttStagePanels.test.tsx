// @vitest-environment jsdom
import { act } from 'react';
import { fireEvent } from '@testing-library/dom';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

import { STT_TUNING_DEFAULTS } from 'shared/stt/sttTuningConfig';
import { SttStageCapturePanel } from '../SttStageCapturePanel';
import { SttStageCommitDiagnosticsPanel } from '../SttStageCommitDiagnosticsPanel';
import { SttStageRefinePanel } from '../SttStageRefinePanel';
import { SttStageWindowingPanel } from '../SttStageWindowingPanel';

describe('SttStagePanels', () => {
  it('emits capture stage parameter updates', () => {
    const onChange = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        <SttStageCapturePanel
          text={{
            adaptiveGateEnabled: 'Enable adaptive gate',
            minSpeechMs: 'Min speech (ms)',
          }}
          sttTuningConfig={STT_TUNING_DEFAULTS}
          onSttTuningConfigChange={onChange}
        />
      );
    });

    const adaptiveGate = container.querySelector('input[type="checkbox"]');
    if (!(adaptiveGate instanceof HTMLInputElement)) {
      throw new Error('Adaptive gate switch not found');
    }
    fireEvent.click(adaptiveGate);
    expect(onChange).toHaveBeenCalledWith({ adaptiveGateEnabled: false });

    act(() => root.unmount());
    document.body.removeChild(container);
  });

  it('renders windowing, refine and commit stage fields', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        <>
          <SttStageWindowingPanel
            text={{
              captureWindowSec: 'Capture window (sec)',
              rightEdgeProtectionSec: 'Right-edge protection (sec)',
            }}
            sttTuningConfig={STT_TUNING_DEFAULTS}
            onSttTuningConfigChange={() => undefined}
          />
          <SttStageRefinePanel
            text={{
              refineSliceSec: 'Refine slice (sec)',
              fallbackIntervalSec: 'Fallback interval (sec)',
              minUnrefinedSec: 'Min unrefined span (sec)',
              maxQueuePending: 'Max refine queue pending',
              degradeFailThreshold: 'Degrade fail threshold',
              recoverProbeSec: 'Recover probe interval (sec)',
              eventDrivenEnabled: 'Enable event-driven refine',
            }}
            sttTuningConfig={STT_TUNING_DEFAULTS}
            onSttTuningConfigChange={() => undefined}
          />
          <SttStageCommitDiagnosticsPanel
            text={{
              patchHighlightMs: 'Patch highlight (ms)',
              showRefineDiagnostics: 'Show refine diagnostics',
            }}
            sttTuningConfig={STT_TUNING_DEFAULTS}
            onSttTuningConfigChange={() => undefined}
          />
        </>
      );
    });

    expect(container.textContent).toContain('Capture window (sec)');
    expect(container.textContent).toContain('Refine slice (sec)');
    expect(container.textContent).toContain('Patch highlight (ms)');

    act(() => root.unmount());
    document.body.removeChild(container);
  });
});
