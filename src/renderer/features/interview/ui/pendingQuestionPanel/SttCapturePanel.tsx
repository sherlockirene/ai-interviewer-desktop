import { ChevronDown, ChevronUp, Loader2, Paintbrush } from 'lucide-react';
// SttCapturePanel renders sentence-window capture telemetry and actions.
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { AudioPreviewControl } from './AudioPreviewControl';
import { WaveformDisplay } from './WaveformDisplay';
import { STT_CAPTURE_PANEL_TEXT } from './sttCapturePanelText';

type SttCapturePanelProps = {
  level: number;
  bufferedSec: number;
  windowSec: number;
  cumulativeWaveform: number[];
  liveWaveform: number[];
  speechActivity?: boolean[];
  stableWaveform?: boolean[];
  pendingWaveform?: boolean[];
  commitInFlight: boolean;
  commitFailed: boolean;
  sendEnabled: boolean;
  autoCommitEnabled?: boolean;
  /** 中文：业务场景可覆盖自动按钮的无障碍说明。 */
  autoCommitLabel?: string;
  previewPlayable: boolean;
  detailsExpanded: boolean;
  previewPositionSec: number;
  previewDurationSec: number;
  previewPlaying: boolean;
  previewErrorMessage?: string | null;
  refineState?: 'idle' | 'running' | 'patched' | 'degraded';
  refinePatchBins?: {
    start: number;
    end: number;
    kind: 'drop' | 'tighten' | 'unchanged';
    seq?: number;
  };
  refineSummaryText?: string;
  vadConfigSummary?: string;
  showRefineDiagnostics?: boolean;
  showDebugRefineButton?: boolean;
  onDebugRefineNow?: () => void;
  waveformRenderer?: 'auto' | 'canvas' | 'dom';
  onClear: () => void;
  onToggleDetails: () => void;
  onPreviewPlayToggle: () => void;
  onPreviewPositionChange: (seconds: number) => void;
  onToggleAutoCommit?: (enabled: boolean) => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
};
const DEFAULT_WAVEFORM_RENDERER: 'canvas' | 'dom' =
  import.meta.env.MODE === 'test' ? 'dom' : 'canvas';
const WAVEFORM_RENDERER_STORAGE_KEY = 'stt.waveformRenderer';
const WAVEFORM_RENDERER_OPTIONS = ['canvas', 'dom'] as const;
type WaveformRendererMode = (typeof WAVEFORM_RENDERER_OPTIONS)[number];

const isWaveformRendererMode = (
  value: unknown
): value is WaveformRendererMode => {
  return (
    typeof value === 'string' &&
    (WAVEFORM_RENDERER_OPTIONS as readonly string[]).includes(value)
  );
};

const resolveAutoWaveformRenderer = (): WaveformRendererMode => {
  if (import.meta.env.MODE === 'production' || typeof window === 'undefined') {
    return DEFAULT_WAVEFORM_RENDERER;
  }
  const windowOverride = (
    window as Window & { __STT_WAVEFORM_RENDERER__?: unknown }
  ).__STT_WAVEFORM_RENDERER__;
  if (isWaveformRendererMode(windowOverride)) {
    return windowOverride;
  }
  const storageOverride = window.localStorage.getItem(
    WAVEFORM_RENDERER_STORAGE_KEY
  );
  if (isWaveformRendererMode(storageOverride)) {
    return storageOverride;
  }
  return DEFAULT_WAVEFORM_RENDERER;
};

const isRefinePatchBinsEqual = (
  left: SttCapturePanelProps['refinePatchBins'],
  right: SttCapturePanelProps['refinePatchBins']
): boolean => {
  if (!left && !right) {
    return true;
  }
  if (!left || !right) {
    return false;
  }
  return (
    left.start === right.start &&
    left.end === right.end &&
    left.kind === right.kind &&
    left.seq === right.seq
  );
};

export const areSttCapturePanelPropsEqual = (
  prev: SttCapturePanelProps,
  next: SttCapturePanelProps
): boolean => {
  return (
    prev.level === next.level &&
    prev.bufferedSec === next.bufferedSec &&
    prev.windowSec === next.windowSec &&
    prev.cumulativeWaveform === next.cumulativeWaveform &&
    prev.liveWaveform === next.liveWaveform &&
    prev.speechActivity === next.speechActivity &&
    prev.stableWaveform === next.stableWaveform &&
    prev.pendingWaveform === next.pendingWaveform &&
    prev.commitInFlight === next.commitInFlight &&
    prev.commitFailed === next.commitFailed &&
    prev.sendEnabled === next.sendEnabled &&
    prev.autoCommitEnabled === next.autoCommitEnabled &&
    prev.autoCommitLabel === next.autoCommitLabel &&
    prev.previewPlayable === next.previewPlayable &&
    prev.detailsExpanded === next.detailsExpanded &&
    prev.previewPositionSec === next.previewPositionSec &&
    prev.previewDurationSec === next.previewDurationSec &&
    prev.previewPlaying === next.previewPlaying &&
    prev.previewErrorMessage === next.previewErrorMessage &&
    prev.refineState === next.refineState &&
    isRefinePatchBinsEqual(prev.refinePatchBins, next.refinePatchBins) &&
    prev.vadConfigSummary === next.vadConfigSummary &&
    prev.showRefineDiagnostics === next.showRefineDiagnostics &&
    prev.showDebugRefineButton === next.showDebugRefineButton &&
    prev.refineSummaryText === next.refineSummaryText &&
    prev.onDebugRefineNow === next.onDebugRefineNow &&
    prev.waveformRenderer === next.waveformRenderer &&
    prev.onClear === next.onClear &&
    prev.onToggleDetails === next.onToggleDetails &&
    prev.onPreviewPlayToggle === next.onPreviewPlayToggle &&
    prev.onPreviewPositionChange === next.onPreviewPositionChange &&
    prev.onToggleAutoCommit === next.onToggleAutoCommit &&
    prev.collapsed === next.collapsed &&
    prev.onToggleCollapse === next.onToggleCollapse
  );
};

const clampPercent = (value: number) =>
  Math.max(0, Math.min(100, Math.round(value * 100)));

const SttCapturePanelImpl = ({
  level: _level,
  bufferedSec,
  windowSec,
  cumulativeWaveform,
  liveWaveform,
  speechActivity = [],
  stableWaveform = [],
  pendingWaveform = [],
  commitInFlight: _commitInFlight,
  commitFailed: _commitFailed,
  sendEnabled: _sendEnabled,
  autoCommitEnabled = false,
  autoCommitLabel = STT_CAPTURE_PANEL_TEXT.autoCommitLabel,
  previewPlayable,
  detailsExpanded,
  previewPositionSec,
  previewDurationSec,
  previewPlaying,
  previewErrorMessage = null,
  refineState = 'idle',
  refinePatchBins,
  vadConfigSummary,
  showRefineDiagnostics = false,
  showDebugRefineButton = false,
  refineSummaryText,
  onDebugRefineNow,
  waveformRenderer = 'auto',
  onClear,
  onToggleDetails,
  onPreviewPlayToggle,
  onPreviewPositionChange,
  onToggleAutoCommit,
  collapsed = false,
  onToggleCollapse,
}: SttCapturePanelProps) => {
  const { t } = useTranslation('interview');
  const effectiveWaveformRenderer =
    waveformRenderer === 'auto'
      ? resolveAutoWaveformRenderer()
      : waveformRenderer;
  const effectiveRefineState = refineState;
  const effectiveRefinePatchBins = refinePatchBins;
  const bufferPercent = clampPercent(bufferedSec / Math.max(1, windowSec));
  const refineStatusClass =
    effectiveRefineState === 'running'
      ? 'bg-[var(--ui-status-success)]'
      : effectiveRefineState === 'patched'
        ? 'bg-[var(--ui-status-success)]'
        : effectiveRefineState === 'degraded'
          ? 'bg-[var(--ui-status-warning)]'
          : 'bg-[var(--ui-surface-raised)]';
  const isAudioLampActive =
    _level > 0.025 || liveWaveform.some(value => value > 0.025);
  // Level-driven lamp: outer halo expands with volume, inner dot fixed.
  const lampLevel = Math.max(0, Math.min(1, _level));
  const lampOuterSize = 12 + lampLevel * 14;
  const lampColor = isAudioLampActive
    ? 'var(--ui-status-success)'
    : 'var(--ui-text-subtle)';
  const lampTransition =
    'width 120ms linear, height 120ms linear, opacity 120ms linear, background-color 120ms linear';
  const waveformShadowClass = isAudioLampActive
    ? 'shadow-[inset_0_0_0_1px_var(--ui-status-success-border),inset_0_0_20px_var(--ui-status-success-surface),var(--ui-panel-shadow)]'
    : 'shadow-[inset_0_0_0_1px_var(--ui-border),var(--ui-panel-shadow)]';
  const refineStatusText =
    effectiveRefineState === 'running'
      ? STT_CAPTURE_PANEL_TEXT.refineRunning
      : effectiveRefineState === 'patched'
        ? STT_CAPTURE_PANEL_TEXT.refinePatched
        : effectiveRefineState === 'degraded'
          ? STT_CAPTURE_PANEL_TEXT.refineDegraded
          : STT_CAPTURE_PANEL_TEXT.refineLabel;

  return (
    <div data-testid="pending-stt-capture-panel" className="px-1 py-0.5">
      {collapsed ? (
        <div className="flex h-11 items-center gap-2.5">
          <span
            className="relative inline-flex items-center justify-center shrink-0"
            style={{ width: 26, height: 26 }}
          >
            <span
              className="absolute rounded-full"
              style={{
                width: lampOuterSize,
                height: lampOuterSize,
                backgroundColor: `color-mix(in srgb, ${lampColor} ${(isAudioLampActive ? 0.6 + lampLevel * 0.3 : 0.35) * 100}%, transparent)`,
                opacity: isAudioLampActive ? 0.25 + lampLevel * 0.55 : 0.5,
                transition: lampTransition,
              }}
            />
            <span
              className="relative inline-block rounded-full"
              style={{
                width: 7,
                height: 7,
                backgroundColor: isAudioLampActive
                  ? 'color-mix(in srgb, var(--ui-status-success) 90%, transparent)'
                  : 'color-mix(in srgb, var(--ui-text-subtle) 65%, transparent)',
                transition: 'background-color 120ms linear',
              }}
            />
          </span>
          <span className="text-[length:var(--ui-font-size-11px)] font-semibold font-mono tabular-nums text-muted-foreground">
            {STT_CAPTURE_PANEL_TEXT.windowLabel(
              bufferedSec,
              windowSec,
              bufferPercent
            )}
          </span>
          <div className="flex-1 h-1 rounded-full bg-[var(--ui-surface-raised)] overflow-hidden min-w-0">
            <div
              className="h-full rounded-full bg-[var(--ui-status-success)] transition-all duration-300"
              style={{ width: `${bufferPercent}%` }}
            />
          </div>
          <span className="text-[length:var(--ui-font-size-10px)] font-mono tabular-nums text-muted-foreground/50 w-8 text-right">
            {bufferPercent}%
          </span>
          <button
            type="button"
            onClick={() => onToggleAutoCommit?.(!autoCommitEnabled)}
            className={[
              'rounded-full p-1 transition',
              autoCommitEnabled
                ? 'text-[var(--ui-action)] bg-[var(--ui-selected-surface)]'
                : 'text-[var(--ui-text-subtle)] hover:text-[var(--ui-text-primary)] hover:bg-[var(--ui-neutral-hover)]',
            ].join(' ')}
            aria-pressed={autoCommitEnabled}
            aria-label={autoCommitLabel}
          >
            <span className="inline-block h-2.5 w-2.5 rounded-full border border-current">
              {autoCommitEnabled && (
                <span className="block h-full w-full rounded-full bg-[var(--ui-action)]" />
              )}
            </span>
          </button>
          <button
            type="button"
            onClick={onClear}
            className="rounded-full p-1 text-[var(--ui-text-subtle)] transition hover:text-[var(--ui-text-primary)] hover:bg-[var(--ui-neutral-hover)]"
            aria-label={STT_CAPTURE_PANEL_TEXT.clearBuffer}
          >
            <Paintbrush size={12} />
          </button>
          <button
            type="button"
            onClick={onToggleCollapse}
            className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[length:var(--ui-font-size-5px)] text-muted-foreground/40 transition hover:text-muted-foreground/70 hover:bg-[var(--ui-neutral-hover)]"
          >
            <ChevronUp size={10} />
          </button>
        </div>
      ) : (
        <>
          <div
            data-testid="pending-stt-status-row"
            className="mb-1.5 flex items-center gap-2"
          >
            <div
              data-testid="pending-stt-status-strip"
              className="inline-flex h-[22px] items-center gap-2 rounded-full bg-[var(--ui-surface-card)] px-2.5 shadow-[inset_0_0_0_1px_var(--ui-border)]"
            >
              <span
                data-testid="pending-stt-status-dot"
                className="relative inline-flex items-center justify-center shrink-0"
                style={{ width: 26, height: 26 }}
                aria-label={STT_CAPTURE_PANEL_TEXT.audioLamp}
                title={STT_CAPTURE_PANEL_TEXT.audioLamp}
                aria-hidden
              >
                <span
                  data-testid="pending-stt-status-dot-outer"
                  className="absolute rounded-full"
                  style={{
                    width: lampOuterSize,
                    height: lampOuterSize,
                    backgroundColor: `color-mix(in srgb, ${lampColor} ${(isAudioLampActive ? 0.6 + lampLevel * 0.3 : 0.35) * 100}%, transparent)`,
                    opacity: isAudioLampActive ? 0.25 + lampLevel * 0.55 : 0.5,
                    transition: lampTransition,
                  }}
                />
                <span
                  data-testid="pending-stt-status-dot-inner"
                  className="relative inline-block rounded-full"
                  style={{
                    width: 7,
                    height: 7,
                    backgroundColor: isAudioLampActive
                      ? 'color-mix(in srgb, var(--ui-status-success) 90%, transparent)'
                      : 'color-mix(in srgb, var(--ui-text-subtle) 65%, transparent)',
                    transition: 'background-color 120ms linear',
                  }}
                />
              </span>
              <span
                data-testid="pending-stt-status-window"
                className="text-[length:var(--ui-font-size-11px)] font-semibold tracking-[0.01em] text-muted-foreground font-mono tabular-nums"
              >
                {STT_CAPTURE_PANEL_TEXT.windowLabel(
                  bufferedSec,
                  windowSec,
                  bufferPercent
                )}
              </span>
              <span
                data-testid="pending-stt-status-refine"
                className="inline-flex items-center gap-1 text-[length:var(--ui-font-size-11px)] text-muted-foreground/80"
              >
                {effectiveRefineState === 'running' && (
                  <Loader2 size={10} className="animate-spin" aria-hidden />
                )}
                {refineStatusText}
              </span>
            </div>
            <div className="flex-1" />
            <div
              data-testid="pending-stt-action-group"
              className="flex items-center gap-1.5"
            >
              <button
                type="button"
                data-testid="pending-stt-auto-commit-toggle"
                onClick={() => onToggleAutoCommit?.(!autoCommitEnabled)}
                className={[
                  'rounded-full border px-2.5 py-1.5 text-[length:var(--ui-font-size-10px)] font-medium transition',
                  autoCommitEnabled
                    ? 'border-[var(--ui-selected-border)] bg-[var(--ui-selected-surface)] text-[var(--ui-action)]'
                    : 'border-[var(--ui-border)] bg-[var(--ui-surface-card)] text-[var(--ui-text-primary)]',
                ].join(' ')}
                aria-pressed={autoCommitEnabled}
                aria-label={autoCommitLabel}
                title={autoCommitLabel}
              >
                <span className="inline-flex items-center gap-1.5">
                  {autoCommitEnabled && (
                    <span
                      className="inline-block h-2 w-2 rounded-full bg-[var(--ui-action)]"
                      aria-hidden
                    />
                  )}
                  {STT_CAPTURE_PANEL_TEXT.autoCommitShort}
                </span>
              </button>
              <button
                type="button"
                onClick={onClear}
                className="rounded-full border border-transparent bg-transparent p-2 text-foreground/70 transition hover:bg-[var(--ui-neutral-hover)] hover:text-foreground"
                aria-label={STT_CAPTURE_PANEL_TEXT.clearBuffer}
                title={STT_CAPTURE_PANEL_TEXT.clearBuffer}
              >
                <Paintbrush
                  size={14}
                  className="lucide-brush-cleaning"
                  aria-hidden
                />
              </button>
              <button
                type="button"
                onClick={onToggleCollapse}
                className="rounded-full border border-transparent bg-transparent p-2 text-foreground/70 transition hover:bg-[var(--ui-neutral-hover)] hover:text-foreground"
                aria-label={STT_CAPTURE_PANEL_TEXT.minimizeSttPanel}
                title={STT_CAPTURE_PANEL_TEXT.minimizeSttPanel}
              >
                <ChevronDown size={14} />
              </button>
            </div>
          </div>
          <div
            data-testid="pending-stt-waveform"
            className={`flex h-[80px] items-end gap-[1px] rounded-2xl bg-gradient-to-b from-[var(--ui-surface-card)] to-[var(--ui-surface-base)] px-0 py-0 ${waveformShadowClass}`}
          >
            <WaveformDisplay
              renderer={effectiveWaveformRenderer}
              cumulativeWaveform={cumulativeWaveform}
              liveWaveform={liveWaveform}
              speechActivity={speechActivity}
              stableWaveform={stableWaveform}
              pendingWaveform={pendingWaveform}
              refineState={effectiveRefineState}
              refinePatchBins={effectiveRefinePatchBins}
            />
          </div>
          <button
            type="button"
            data-testid="pending-stt-details-toggle"
            onClick={onToggleDetails}
            className="mt-0.5 flex w-full items-center justify-center gap-1 bg-transparent text-[length:var(--ui-font-size-10px)] text-muted-foreground/35 transition hover:text-muted-foreground/60"
            aria-label={
              detailsExpanded
                ? STT_CAPTURE_PANEL_TEXT.previewHide
                : STT_CAPTURE_PANEL_TEXT.previewShow
            }
            title={
              detailsExpanded
                ? STT_CAPTURE_PANEL_TEXT.previewHide
                : STT_CAPTURE_PANEL_TEXT.previewShow
            }
          >
            {detailsExpanded ? (
              <ChevronUp size={8} aria-hidden />
            ) : (
              <>
                <span className="text-[length:var(--ui-font-size-6px)] text-muted-foreground/40">
                  {STT_CAPTURE_PANEL_TEXT.detailsLabel}
                </span>
                <ChevronDown size={6} aria-hidden />
              </>
            )}
          </button>
          <div
            data-testid="pending-stt-details-panel"
            className="mt-1 overflow-hidden rounded-md bg-[var(--ui-surface-card)] px-2 py-1.5 transition-[max-height,opacity] duration-[120ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] max-h-[220px] opacity-100"
            hidden={!detailsExpanded}
          >
            <div className="mb-1.5 flex items-center gap-1.5">
              <span
                data-testid="pending-stt-refine-indicator"
                data-refine-state={effectiveRefineState}
                className={[
                  'inline-block h-2 w-2 rounded-full',
                  refineStatusClass,
                  effectiveRefineState === 'running' ? 'animate-pulse' : '',
                ].join(' ')}
                aria-hidden
              />
              <span className="text-[length:var(--ui-font-size-10px)] text-muted-foreground">
                {refineStatusText}
              </span>
            </div>
            <p className="mb-1 text-[length:var(--ui-font-size-10px)] text-muted-foreground">
              {STT_CAPTURE_PANEL_TEXT.windowLabel(
                bufferedSec,
                windowSec,
                bufferPercent
              )}
            </p>
            {effectiveRefinePatchBins ? (
              <p
                data-testid="pending-stt-refine-patch-info"
                className="mb-1 text-[length:var(--ui-font-size-10px)] text-muted-foreground"
              >
                {STT_CAPTURE_PANEL_TEXT.refinePatchInfo(
                  effectiveRefinePatchBins.kind,
                  effectiveRefinePatchBins.start,
                  effectiveRefinePatchBins.end,
                  effectiveRefinePatchBins.seq
                )}
              </p>
            ) : null}
            {refineSummaryText ? (
              <p
                data-testid="pending-stt-refine-summary"
                className="mb-1 text-[length:var(--ui-font-size-10px)] text-muted-foreground"
              >
                {refineSummaryText}
              </p>
            ) : null}
            {vadConfigSummary ? (
              <p
                data-testid="pending-stt-vad-config"
                className="mb-2 text-[length:var(--ui-font-size-10px)] text-muted-foreground"
              >
                {vadConfigSummary}
              </p>
            ) : null}
            {showDebugRefineButton && showRefineDiagnostics ? (
              <button
                type="button"
                data-testid="pending-stt-debug-refine-button"
                onClick={onDebugRefineNow}
                className="mb-2 rounded-md border border-border/60 bg-muted/30 px-2 py-1.5 text-[length:var(--ui-font-size-11px)] text-foreground transition hover:bg-muted/50"
                aria-label={STT_CAPTURE_PANEL_TEXT.debugRefine}
                title={STT_CAPTURE_PANEL_TEXT.debugRefine}
              >
                {t('display.silero')}
              </button>
            ) : null}
            <AudioPreviewControl
              previewPlayable={previewPlayable}
              previewPlaying={previewPlaying}
              previewPositionSec={previewPositionSec}
              previewDurationSec={previewDurationSec}
              bufferedSec={bufferedSec}
              previewErrorMessage={previewErrorMessage}
              onPreviewPlayToggle={onPreviewPlayToggle}
              onPreviewPositionChange={onPreviewPositionChange}
            />
          </div>
        </>
      )}
    </div>
  );
};

export const SttCapturePanel = React.memo(
  SttCapturePanelImpl,
  areSttCapturePanelPropsEqual
);
SttCapturePanel.displayName = 'SttCapturePanel';
