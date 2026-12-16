// WaveformCanvas showcase — Spectrum Dense with bezier live envelope.
import type { Meta, StoryObj } from '@storybook/react-vite';
import type * as React from 'react';
import { WaveformCanvas } from '../WaveformCanvas';

const BIN_COUNT = 48;

const makeBufferedWaveform = (
  bufferedBins: number,
  maxVal = 0.92
): number[] =>
  Array.from({ length: BIN_COUNT }, (_, index) => {
    if (index >= bufferedBins) return 0;
    if (bufferedBins <= 1) return maxVal;
    const fraction = index / (bufferedBins - 1);
    return Math.max(0.08, fraction * (maxVal - 0.08) + 0.08);
  });

const makeLiveWaveform = (activeBins: number): number[] =>
  Array.from({ length: BIN_COUNT }, (_, index) => {
    const rightEdge = BIN_COUNT - 1;
    const leftEdge = BIN_COUNT - activeBins;
    if (index < leftEdge) return 0;
    if (activeBins <= 1) return 0.85;
    const fraction = (index - leftEdge) / (activeBins - 1);
    return 0.08 + fraction * 0.77;
  });

const makeSpeechActivity = (activeBins: number): boolean[] =>
  Array.from({ length: BIN_COUNT }, (_, index) => index < activeBins);

const makeStableMask = (stableBins: number): boolean[] =>
  Array.from({ length: BIN_COUNT }, (_, index) => index < stableBins);

const makePendingMask = (start: number, end: number): boolean[] =>
  Array.from(
    { length: BIN_COUNT },
    (_, index) => index >= start && index < end
  );

const sharedProps = {
  cumulativeWaveform: makeBufferedWaveform(22),
  liveWaveform: makeLiveWaveform(6),
  speechActivity: makeSpeechActivity(22),
  stableWaveform: makeStableMask(8),
  pendingWaveform: makePendingMask(8, 22),
};

// ── Metadata ────────────────────────────────────────────────────

const meta = {
  title:
    'Renderer/Components/PendingQuestionPanel/WaveformCanvas',
  component: WaveformCanvas,
  tags: ['autodocs'],
  args: sharedProps,
} satisfies Meta<typeof WaveformCanvas>;

export default meta;
type Story = StoryObj<typeof meta>;

// ── Stories ─────────────────────────────────────────────────────

const WaveformContainer: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => (
  <div className="flex h-[80px] items-end rounded-2xl bg-gradient-to-b from-zinc-900/32 to-zinc-950/28 px-0 py-0 shadow-[inset_0_0_0_1px_rgba(148,163,184,0.15),0_8px_22px_rgba(0,0,0,0.20)]">
    {children}
  </div>
);

/** Spectrum Dense layout: 1px gap, continuous bezier live envelope, stable zone indicator. */
export const SpectrumDense: Story = {
  render: (args: React.ComponentProps<typeof WaveformCanvas>) => (
    <WaveformContainer>
      <WaveformCanvas {...args} />
    </WaveformContainer>
  ),
};

/** Live audio prominently visible with bezier envelope curve and glow. */
export const LiveAudioEnvelope: Story = {
  args: {
    liveWaveform: makeLiveWaveform(12),
    cumulativeWaveform: makeBufferedWaveform(30),
    stableWaveform: makeStableMask(18),
    pendingWaveform: makePendingMask(18, 30),
  },
  render: (args: React.ComponentProps<typeof WaveformCanvas>) => (
    <WaveformContainer>
      <WaveformCanvas {...args} />
    </WaveformContainer>
  ),
};

/** Stable zone fills most of the window with a clear emerald bottom indicator. */
export const StableZoneIndicator: Story = {
  args: {
    cumulativeWaveform: makeBufferedWaveform(48),
    liveWaveform: makeLiveWaveform(3),
    stableWaveform: makeStableMask(40),
    pendingWaveform: makePendingMask(40, 48),
  },
  render: (args: React.ComponentProps<typeof WaveformCanvas>) => (
    <WaveformContainer>
      <WaveformCanvas {...args} />
    </WaveformContainer>
  ),
};
