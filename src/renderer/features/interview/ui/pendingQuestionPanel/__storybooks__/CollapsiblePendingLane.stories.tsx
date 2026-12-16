// CollapsiblePendingLane — Storybook demo: only STT capture panel collapses,
// editor + toolbar always stay visible. Audio lamp glow is level-driven.
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, useCallback } from 'react';
import { ChevronUp, ChevronDown, Mic, MicOff, Image, Paintbrush } from 'lucide-react';
import { WaveformCanvas } from '../WaveformCanvas';
import { AudioPreviewControl } from '../AudioPreviewControl';

// ── Mock data generators ──────────────────────────────────────────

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

const makeStableMask = (stableBins: number): boolean[] =>
  Array.from({ length: BIN_COUNT }, (_, index) => index < stableBins);

const makePendingMask = (start: number, end: number): boolean[] =>
  Array.from({ length: BIN_COUNT }, (_, index) => index >= start && index < end);

const bufferedSecToBins = (sec: number): number =>
  Math.round((sec / 60) * BIN_COUNT);

// ── Level-driven Audio Lamp ──────────────────────────────────────

type AudioLampProps = {
  /** Audio level 0–1 (maps to sttAudioLevel). Drives glow radius and intensity. */
  level: number;
  /** When false, lamp is grey and static regardless of level. */
  active: boolean;
};

/**
 * Audio indicator whose glow scales with real-time audio level.
 * No CSS keyframe animation — the glow radius, opacity, and inner dot size
 * are computed from `level` with an 80ms transition for smooth interpolation.
 *
 * Visual mapping (level 0–1):
 *   - Outer halo:  12px → 26px diameter,  opacity 0.05 → 0.65
 *   - Inner dot:   6px  → 12px diameter,  opacity 0.50 → 1.0
 *   - Box-shadow:  0px  → 14px blur,      opacity 0 → 0.6
 */
const AudioLamp: React.FC<AudioLampProps> = ({ level, active }) => {
  const clamped = Math.max(0, Math.min(1, level));
  const outerSize = 12 + clamped * 14;
  const color = active ? 'rgba(52,211,153,' : 'rgba(161,161,170,';

  return (
    <span
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: 26, height: 26 }}
    >
      {/* Outer halo — size + opacity driven by audio level, 120ms transition smooths between data points */}
      <span
        className="absolute rounded-full"
        style={{
          width: outerSize,
          height: outerSize,
          backgroundColor: `${color}${active ? 0.6 + clamped * 0.3 : 0.35})`,
          opacity: active ? 0.25 + clamped * 0.55 : 0.5,
          transition: 'width 120ms linear, height 120ms linear, opacity 120ms linear, background-color 120ms linear',
        }}
      />
      {/* Inner dot — fixed size, color only */}
      <span
        className="relative inline-block rounded-full"
        style={{
          width: 7,
          height: 7,
          backgroundColor: active
            ? 'rgba(52,211,153,0.9)'
            : 'rgba(161,161,170,0.65)',
          transition: 'background-color 120ms linear',
        }}
      />
    </span>
  );
};

// ── Collapsed STT bar (44px, only replaces waveform + details) ────

type CollapsedSttBarProps = {
  level: number;
  isRecording: boolean;
  bufferedSec: number;
  windowSec: number;
  autoCommitEnabled: boolean;
  onToggle: () => void;
  onToggleAutoCommit: () => void;
  onClear: () => void;
};

const CollapsedSttBar: React.FC<CollapsedSttBarProps> = ({
  level,
  isRecording,
  bufferedSec,
  windowSec,
  autoCommitEnabled,
  onToggle,
  onToggleAutoCommit,
  onClear,
}) => {
  const bufferPercent = Math.min(100, Math.round((bufferedSec / windowSec) * 100));
  return (
    <div className="flex h-11 items-center gap-2.5 px-3">
      <AudioLamp level={level} active={isRecording} />

      <span className="text-[11px] font-semibold tracking-[0.01em] text-muted-foreground font-mono tabular-nums">
        {bufferedSec}s / {windowSec}s
      </span>

      {/* Mini progress track */}
      <div className="flex-1 h-1 rounded-full bg-zinc-800/80 overflow-hidden min-w-0">
        <div
          className="h-full rounded-full bg-emerald-500/60 transition-all duration-300"
          style={{ width: `${bufferPercent}%` }}
        />
      </div>

      <span className="text-[10px] font-mono tabular-nums text-muted-foreground/50 w-8 text-right">
        {bufferPercent}%
      </span>

      {/* Simplified auto-commit toggle — icon-only */}
      <button
        type="button"
        onClick={onToggleAutoCommit}
        className={[
          'rounded-full p-1 transition',
          autoCommitEnabled
            ? 'text-emerald-300 bg-emerald-400/15'
            : 'text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/50',
        ].join(' ')}
        aria-pressed={autoCommitEnabled}
        aria-label="Auto commit"
        title="Auto commit"
      >
        <span className="inline-block h-2.5 w-2.5 rounded-full border border-current">
          {autoCommitEnabled && (
            <span className="block h-full w-full rounded-full bg-emerald-400" />
          )}
        </span>
      </button>

      {/* Simplified clear buffer — icon-only */}
      <button
        type="button"
        onClick={onClear}
        className="rounded-full p-1 text-zinc-500 transition hover:text-zinc-300 hover:bg-zinc-800/50"
        aria-label="Clear buffer"
        title="Clear buffer"
      >
        <Paintbrush size={12} />
      </button>

      {/* Toggle expand/collapse */}
      <button
        type="button"
        onClick={onToggle}
        className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[10px] text-muted-foreground/40 transition hover:text-muted-foreground/70 hover:bg-zinc-800/40"
      >
        <ChevronUp size={10} />
      </button>
    </div>
  );
};

// ── Expanded STT panel (waveform + status row + details) ──────────

type ExpandedSttPanelProps = {
  level: number;
  isRecording: boolean;
  bufferedSec: number;
  windowSec: number;
  showDetails?: boolean;
  autoCommitEnabled: boolean;
  onToggle: () => void;
  onToggleAutoCommit: () => void;
  onClear: () => void;
};

const ExpandedSttPanel: React.FC<ExpandedSttPanelProps> = ({
  level,
  isRecording,
  bufferedSec,
  windowSec,
  showDetails = false,
  autoCommitEnabled,
  onToggle,
  onToggleAutoCommit,
  onClear,
}) => {
  const bufferedBins = bufferedSecToBins(bufferedSec);
  const stableBins = Math.max(1, Math.floor(bufferedBins * 0.4));
  const waveformShadowClass = isRecording
    ? 'shadow-[inset_0_0_0_1px_rgba(16,185,129,0.25),inset_0_0_20px_rgba(16,185,129,0.08),0_8px_22px_rgba(0,0,0,0.20)]'
    : 'shadow-[inset_0_0_0_1px_rgba(148,163,184,0.15),0_8px_22px_rgba(0,0,0,0.20)]';

  return (
    <div className="border-t border-zinc-700/45 px-3 pb-1 pt-1.5">
      {/* Status row */}
      <div className="mb-1.5 flex items-center gap-2">
        <div className="inline-flex h-[22px] items-center gap-2 rounded-full bg-zinc-900/45 px-2.5 shadow-[inset_0_0_0_1px_rgba(148,163,184,0.10)]">
          <AudioLamp level={level} active={isRecording} />
          <span className="text-[11px] font-semibold font-mono tabular-nums text-muted-foreground">
            {bufferedSec}s / {windowSec}s
          </span>
          <span className="text-[11px] text-muted-foreground/80">idle</span>
        </div>
        <div className="flex-1" />
        {/* Auto-commit toggle — same as production */}
        <button
          type="button"
          onClick={onToggleAutoCommit}
          className={[
            'rounded-full border px-2.5 py-1.5 text-[10px] font-medium transition',
            autoCommitEnabled
              ? 'border-emerald-400/75 bg-emerald-400/12 text-emerald-200'
              : 'border-zinc-600/70 bg-zinc-900/40 text-zinc-300',
          ].join(' ')}
          aria-pressed={autoCommitEnabled}
        >
          <span className="inline-flex items-center gap-1.5">
            {autoCommitEnabled && (
              <span className="inline-block h-2 w-2 rounded-full bg-emerald-400" aria-hidden />
            )}
            auto
          </span>
        </button>
        {/* Clear buffer */}
        <button
          type="button"
          onClick={onClear}
          className="rounded-full border border-transparent bg-transparent p-2 text-foreground/70 transition hover:bg-zinc-800/30 hover:text-foreground"
          aria-label="Clear buffer"
        >
          <Paintbrush size={14} />
        </button>
        {/* Collapse toggle */}
        <button
          type="button"
          onClick={onToggle}
          className="rounded-full border border-transparent bg-transparent p-2 text-foreground/70 transition hover:bg-zinc-800/30 hover:text-foreground"
          aria-label="Minimize STT panel"
        >
          <ChevronDown size={14} />
        </button>
      </div>

      {/* Waveform */}
      <div
        className={`flex h-[80px] items-end rounded-2xl bg-gradient-to-b from-zinc-900/32 to-zinc-950/28 px-0 py-0 ${waveformShadowClass}`}
      >
        <WaveformCanvas
          cumulativeWaveform={makeBufferedWaveform(bufferedBins)}
          liveWaveform={makeLiveWaveform(isRecording ? 6 : 2)}
          stableWaveform={makeStableMask(stableBins)}
          pendingWaveform={makePendingMask(stableBins, bufferedBins)}
        />
      </div>

      {/* Details toggle row */}
      <div className="mt-0.5 flex items-center justify-end">
        <span className="text-[10px] text-muted-foreground/40">
          {showDetails ? 'Details ▲' : 'Details'}
        </span>
      </div>

      {/* Details panel */}
      {showDetails && (
        <div className="mt-1 overflow-hidden rounded-md bg-zinc-900/18 px-2 py-1.5 max-h-[220px] opacity-100">
          <p className="mb-1 text-[10px] text-muted-foreground">
            {bufferedSec}s / {windowSec}s
          </p>
          <AudioPreviewControl
            previewPlayable={bufferedSec > 0}
            previewPlaying={false}
            previewPositionSec={0}
            previewDurationSec={bufferedSec}
            bufferedSec={bufferedSec}
            onPreviewPlayToggle={() => {}}
            onPreviewPositionChange={() => {}}
          />
        </div>
      )}
    </div>
  );
};

// ── Main demo — editor always visible, only STT area collapses ────

type DemoProps = {
  level: number;
  isRecording: boolean;
  bufferedSec: number;
  windowSec: number;
  showDetails?: boolean;
  initialCollapsed?: boolean;
};

const CollapsiblePendingLaneDemo: React.FC<DemoProps> = ({
  level,
  isRecording,
  bufferedSec,
  windowSec,
  showDetails = false,
  initialCollapsed = false,
}) => {
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [autoCommitEnabled, setAutoCommitEnabled] = useState(false);
  const handleToggle = useCallback(() => setCollapsed(prev => !prev), []);
  const handleToggleAutoCommit = useCallback(
    () => setAutoCommitEnabled(prev => !prev),
    [],
  );

  return (
    <div className="w-[420px]">
      <div className="rounded-2xl border border-zinc-700/55 bg-zinc-900/78 backdrop-blur shadow-[0_8px_24px_-18px_rgba(0,0,0,0.65)]">
        {/* ── Editor area — ALWAYS visible ── */}
        <div className="px-3 pt-2.5 pb-2">
          {/* Mock textarea */}
          <div className="w-full rounded-md bg-transparent px-1 py-2 text-sm text-foreground/80 min-h-[40px]">
            Your question draft appears here...
          </div>

          {/* Toolbar */}
          <div className="mt-2 flex items-center gap-1.5">
            {/* Screenshot button */}
            <button
              type="button"
              className="rounded-full p-1.5 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50 transition-all duration-300 ease-out"
            >
              <Image size={14} />
            </button>

            {/* Mic button — recording state adds glow */}
            <button
              type="button"
              className={[
                'rounded-full p-1.5 transition-all duration-300 ease-out',
                isRecording
                  ? 'text-emerald-300 bg-emerald-400/15 shadow-[0_0_12px_rgba(52,211,153,0.3)] scale-105'
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50',
              ].join(' ')}
            >
              {isRecording ? <Mic size={14} /> : <MicOff size={14} />}
            </button>

            <div className="flex-1" />

            {/* Send button */}
            <button
              type="button"
              className="rounded-full bg-sky-500/90 px-3 py-1.5 text-[11px] font-semibold text-white shadow-[0_0_12px_rgba(14,165,233,0.3)] transition-all duration-300 ease-out"
            >
              Send
            </button>
          </div>
        </div>

        {/* ── STT area — COLLAPSIBLE ── */}
        {collapsed ? (
          <div className="border-t border-zinc-700/45">
            <CollapsedSttBar
              level={level}
              isRecording={isRecording}
              bufferedSec={bufferedSec}
              windowSec={windowSec}
              autoCommitEnabled={autoCommitEnabled}
              onToggle={handleToggle}
              onToggleAutoCommit={handleToggleAutoCommit}
              onClear={() => {}}
            />
          </div>
        ) : (
          <ExpandedSttPanel
            level={level}
            isRecording={isRecording}
            bufferedSec={bufferedSec}
            windowSec={windowSec}
            showDetails={showDetails}
            autoCommitEnabled={autoCommitEnabled}
            onToggle={handleToggle}
            onToggleAutoCommit={handleToggleAutoCommit}
            onClear={() => {}}
          />
        )}
      </div>
    </div>
  );
};

// ── Story meta ───────────────────────────────────────────────────

const meta = {
  title:
    'Renderer/Components/PendingQuestionPanel/CollapsiblePendingLane',
  component: CollapsiblePendingLaneDemo,
  tags: ['autodocs'],
  args: {
    level: 0.55,
    isRecording: true,
    bufferedSec: 22,
    windowSec: 60,
    showDetails: false,
    initialCollapsed: false,
  },
  argTypes: {
    level: { control: { type: 'range', min: 0, max: 1, step: 0.01 } },
    isRecording: { control: 'boolean' },
    bufferedSec: { control: { type: 'number', min: 0, max: 60 } },
    windowSec: { control: { type: 'number', min: 10, max: 120 } },
    showDetails: { control: 'boolean' },
    initialCollapsed: { control: 'boolean' },
  },
} satisfies Meta<typeof CollapsiblePendingLaneDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

// ── Stories ──────────────────────────────────────────────────────

/** Default: expanded. Editor + toolbar always visible, STT area shows waveform. */
export const Expanded: Story = {
  args: {
    initialCollapsed: false,
    level: 0.55,
    isRecording: true,
    bufferedSec: 22,
    showDetails: false,
  },
};

/** STT area collapsed to 44px bar below editor. Editor + toolbar remain interactive. */
export const Collapsed: Story = {
  args: {
    initialCollapsed: true,
    level: 0.55,
    isRecording: true,
    bufferedSec: 22,
  },
};

/** Collapsed when idle — grey lamp, no buffer. */
export const CollapsedIdle: Story = {
  args: {
    initialCollapsed: true,
    level: 0,
    isRecording: false,
    bufferedSec: 0,
  },
};

/** Collapsed with near-full buffer (85%). */
export const CollapsedNearFull: Story = {
  args: {
    initialCollapsed: true,
    level: 0.3,
    isRecording: true,
    bufferedSec: 51,
    windowSec: 60,
  },
};

/** Expanded with details panel open (preview controls). */
export const ExpandedWithDetails: Story = {
  args: {
    initialCollapsed: false,
    level: 0.55,
    isRecording: true,
    bufferedSec: 34,
    showDetails: true,
  },
};

/** Side-by-side: collapsed vs expanded. Editor always present in both. */
export const SideBySide: Story = {
  render: () => (
    <div className="flex flex-col gap-10">
      <div>
        <p className="mb-2 text-[11px] text-muted-foreground/60 uppercase tracking-wider">
          Collapsed — STT bar only, editor always visible
        </p>
        <CollapsiblePendingLaneDemo
          level={0.55}
          isRecording={true}
          bufferedSec={22}
          windowSec={60}
          initialCollapsed={true}
        />
      </div>
      <div>
        <p className="mb-2 text-[11px] text-muted-foreground/60 uppercase tracking-wider">
          Expanded — waveform + status row
        </p>
        <CollapsiblePendingLaneDemo
          level={0.55}
          isRecording={true}
          bufferedSec={22}
          windowSec={60}
          initialCollapsed={false}
        />
      </div>
    </div>
  ),
};

/**
 * Audio lamp glow comparison at different levels.
 * Left to right: silent (0), whisper (0.15), speech (0.4), loud (0.75), max (1.0).
 */
export const AudioLampLevels: Story = {
  render: () => {
    const levels = [
      { label: '0 (silent)', level: 0 },
      { label: '0.15', level: 0.15 },
      { label: '0.4', level: 0.4 },
      { label: '0.75', level: 0.75 },
      { label: '1.0 (max)', level: 1.0 },
    ];
    return (
      <div className="flex gap-6 items-center p-4 rounded-xl bg-zinc-900/50">
        {levels.map(({ label, level }) => (
          <div key={label} className="flex flex-col items-center gap-2">
            <AudioLamp level={level} active={true} />
            <span className="text-[10px] font-mono text-muted-foreground/60">
              {label}
            </span>
          </div>
        ))}
      </div>
    );
  },
};

/** Collapsed with very low buffer (just started recording, 4s). */
export const CollapsedLowBuffer: Story = {
  args: {
    initialCollapsed: true,
    level: 0.6,
    isRecording: true,
    bufferedSec: 4,
    windowSec: 60,
  },
};

/** Expanded without details, 18s buffered. */
export const ExpandedSttOnly: Story = {
  args: {
    initialCollapsed: false,
    level: 0.4,
    isRecording: true,
    bufferedSec: 18,
    showDetails: false,
  },
};
