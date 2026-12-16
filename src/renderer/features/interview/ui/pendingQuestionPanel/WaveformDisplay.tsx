// WaveformDisplay renders the STT waveform visualization (canvas or DOM mode).
import type * as React from 'react';
import { WaveformCanvas } from './WaveformCanvas';
import { WAVEFORM_COLOR } from './waveformPalette';

type WaveformRendererMode = 'canvas' | 'dom';

type RefinePatchBins =
  | {
      start: number;
      end: number;
      kind: 'drop' | 'tighten' | 'unchanged';
      seq?: number;
    }
  | undefined;

type RefineState = 'idle' | 'running' | 'patched' | 'degraded';

export type WaveformDisplayProps = {
  renderer: WaveformRendererMode;
  cumulativeWaveform: number[];
  liveWaveform: number[];
  speechActivity?: boolean[];
  stableWaveform?: boolean[];
  pendingWaveform?: boolean[];
  refineState?: RefineState;
  refinePatchBins?: RefinePatchBins;
};

const clampPercent = (value: number) =>
  Math.max(0, Math.min(100, Math.round(value * 100)));

/**
 * Renders the waveform visualization using either canvas or DOM mode.
 */
export const WaveformDisplay = (
  props: WaveformDisplayProps
): React.ReactElement => {
  const {
    renderer,
    cumulativeWaveform,
    liveWaveform,
    speechActivity = [],
    stableWaveform = [],
    pendingWaveform = [],
    refineState = 'idle',
    refinePatchBins,
  } = props;

  const patchStart = refinePatchBins
    ? Math.max(0, Math.min(refinePatchBins.start, refinePatchBins.end))
    : -1;
  const patchEnd = refinePatchBins
    ? Math.max(0, Math.max(refinePatchBins.start, refinePatchBins.end))
    : -1;

  if (renderer === 'canvas') {
    return (
      <WaveformCanvas
        cumulativeWaveform={cumulativeWaveform}
        liveWaveform={liveWaveform}
        speechActivity={speechActivity}
        stableWaveform={stableWaveform}
        pendingWaveform={pendingWaveform}
        refineState={refineState}
        refinePatchBins={refinePatchBins}
      />
    );
  }

  // DOM mode rendering
  return (
    <>
      {cumulativeWaveform.map((value, index) => {
        const isSpeechActive = speechActivity[index] ?? true;
        const isStable = stableWaveform[index] ?? false;
        const isPending = pendingWaveform[index] ?? (value > 0 && !isStable);
        const live = liveWaveform[index] ?? 0;
        const height = Math.max(value, live);
        const hasCumulative = value > 0;
        const hasLive = live > 0.01;
        const inRefinePatch =
          refineState === 'patched' &&
          patchStart >= 0 &&
          patchEnd > patchStart &&
          index >= patchStart &&
          index < patchEnd;

        return (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: static ring buffer display
            key={index}
            data-testid="pending-stt-wave-bin"
            data-speech-active={isSpeechActive ? 'true' : 'false'}
            data-cumulative-active={hasCumulative ? 'true' : 'false'}
            data-live-active={hasLive ? 'true' : 'false'}
            data-stable-active={isStable ? 'true' : 'false'}
            data-pending-active={isPending ? 'true' : 'false'}
            data-refine-patched={inRefinePatch ? 'true' : 'false'}
            data-refine-drop-animated={
              inRefinePatch && refinePatchBins?.kind === 'drop'
                ? 'true'
                : 'false'
            }
            className={[
              'min-w-[2px] flex-1 rounded-[2px]',
              'will-change-transform transition-[height,background-color,box-shadow,opacity,transform] duration-[120ms] ease-[cubic-bezier(0.2,0.8,0.2,1)]',
              inRefinePatch
                ? refinePatchBins?.kind === 'drop'
                  ? 'animate-pulse'
                  : ''
                : '',
              hasLive
                ? 'translate-y-[-1px] shadow-[0_0_8px_var(--ui-status-info-border)]'
                : 'shadow-none',
            ].join(' ')}
            style={{
              height: `${Math.max(6, clampPercent(height))}%`,
              opacity: hasCumulative || hasLive ? 1 : 0.22,
              backgroundColor: inRefinePatch
                ? refinePatchBins?.kind === 'drop'
                  ? WAVEFORM_COLOR.patchDrop
                  : WAVEFORM_COLOR.patchTighten
                : isStable && hasCumulative
                  ? WAVEFORM_COLOR.stable
                  : isPending && hasCumulative
                    ? WAVEFORM_COLOR.pending
                    : WAVEFORM_COLOR.rail,
            }}
          />
        );
      })}
    </>
  );
};
