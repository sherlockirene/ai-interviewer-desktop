// Pipeline-oriented STT tuning panel for SettingsBehaviorSection.
import { useTranslation } from 'react-i18next';
import { GroupTitle } from 'renderer/shared/ui/shared/ui/GroupTitle';
import type { SttTuningConfig } from 'shared/stt/sttTuningConfig';
import { STT_TUNING_DEFAULTS } from 'shared/stt/sttTuningConfig';
import {
  STT_TUNING_PRESETS,
  type SttTuningPresetResolvedId,
} from 'shared/stt/sttTuningPresets';

import { SETTINGS_PAGE_TEXT } from '../../../text/settingsPageText';
import { SttPresetBar } from './SttPresetBar';
import { SttStageCapturePanel } from './SttStageCapturePanel';
import { SttStageCommitDiagnosticsPanel } from './SttStageCommitDiagnosticsPanel';
import { SttStageRefinePanel } from './SttStageRefinePanel';
import { SttStageWindowingPanel } from './SttStageWindowingPanel';

type SttTuningText = {
  sttTuningHeading?: string;
  sttTuningDescription?: string;
  sttTuningResetButton?: string;
  sttTuningPreset?: {
    heading: string;
    customLabel: string;
    options: {
      balanced: string;
      'noisy-room': string;
      'soft-voice': string;
      'low-latency': string;
    };
    resetStageButtons: {
      capture: string;
      windowing: string;
      refine: string;
      commitDiagnostics: string;
    };
  };
  sttTuningStageStatus?: {
    enabled: string;
    disabled: string;
  };
  sttTuningLabels?: {
    energyGateEnabled?: string;
    adaptiveGateEnabled?: string;
    windowingEnabled?: string;
    sileroRefineEnabled?: string;
    captureWindowSec: string;
    preRollMs?: string;
    hangoverMs?: string;
    mergeGapMs?: string;
    rightEdgeProtectionSec: string;
    minSpeechMs: string;
    eventDrivenEnabled: string;
    fallbackIntervalSec: string;
    refineSliceSec: string;
    minUnrefinedSec: string;
    maxQueuePending: string;
    degradeFailThreshold: string;
    recoverProbeSec: string;
    sendRefineWaitMs?: string;
    patchHighlightMs: string;
    showRefineDiagnostics: string;
  };
  sttTuningGroupLabels?: {
    capture: string;
    windowing: string;
    refine: string;
    commitDiagnostics: string;
  };
  sttTuningGroupDescriptions?: {
    capture?: string;
    windowing?: string;
    refine?: string;
    commitDiagnostics?: string;
  };
  sttTuningLabelTooltips?: Partial<Record<keyof SttTuningConfig, string>>;
};

type SettingsSttTuningPipelineProps = {
  /** 中文：预设保持可见，专业阶段单层折叠且控件持续挂载。 */
  progressiveDisclosure?: boolean;
  text: SttTuningText;
  sttTuningConfig: SttTuningConfig;
  sttTuningPresetSelection: SttTuningPresetResolvedId;
  windowingEnabled: boolean;
  sileroRefineEnabled: boolean;
  onSttTuningConfigChange?: (value: Partial<SttTuningConfig>) => void;
  onSttTuningPresetSelectionChange?: (value: SttTuningPresetResolvedId) => void;
  onSttTuningCustomSnapshotChange?: (value: Partial<SttTuningConfig>) => void;
  onResetSttTuningConfig?: () => void;
};

export const SettingsSttTuningPipeline = ({
  progressiveDisclosure = false,
  text,
  sttTuningConfig,
  sttTuningPresetSelection,
  windowingEnabled,
  sileroRefineEnabled,
  onSttTuningConfigChange,
  onSttTuningPresetSelectionChange,
  onSttTuningCustomSnapshotChange,
  onResetSttTuningConfig,
}: SettingsSttTuningPipelineProps) => {
  const { t } = useTranslation('settings');
  const StagesContainer = progressiveDisclosure ? 'details' : 'div';
  const activePresetId = sttTuningPresetSelection;
  const presetText = text.sttTuningPreset;
  const applyTuningConfigChange = (value: Partial<SttTuningConfig>) => {
    onSttTuningConfigChange?.(value);
    if (sttTuningPresetSelection === 'custom') {
      onSttTuningCustomSnapshotChange?.(value);
    }
  };
  const presetBaseline =
    sttTuningPresetSelection === 'custom'
      ? STT_TUNING_DEFAULTS
      : STT_TUNING_PRESETS[sttTuningPresetSelection];

  const resetCaptureStage = () => {
    applyTuningConfigChange({
      energyGateEnabled: presetBaseline.energyGateEnabled,
      minSpeechMs: presetBaseline.minSpeechMs,
      adaptiveGateEnabled: presetBaseline.adaptiveGateEnabled,
      preRollMs: presetBaseline.preRollMs,
      hangoverMs: presetBaseline.hangoverMs,
      mergeGapMs: presetBaseline.mergeGapMs,
    });
  };
  const resetWindowingStage = () => {
    applyTuningConfigChange({
      windowingEnabled: presetBaseline.windowingEnabled,
      captureWindowSec: presetBaseline.captureWindowSec,
      rightEdgeProtectionSec: presetBaseline.rightEdgeProtectionSec,
    });
  };
  const resetRefineStage = () => {
    applyTuningConfigChange({
      sileroRefineEnabled: presetBaseline.sileroRefineEnabled,
      refineSliceSec: presetBaseline.refineSliceSec,
      fallbackIntervalSec: presetBaseline.fallbackIntervalSec,
      minUnrefinedSec: presetBaseline.minUnrefinedSec,
      maxQueuePending: presetBaseline.maxQueuePending,
      degradeFailThreshold: presetBaseline.degradeFailThreshold,
      recoverProbeSec: presetBaseline.recoverProbeSec,
      eventDrivenEnabled: presetBaseline.eventDrivenEnabled,
    });
  };
  const resetCommitDiagnosticsStage = () => {
    applyTuningConfigChange({
      sendRefineWaitMs: presetBaseline.sendRefineWaitMs,
      patchHighlightMs: presetBaseline.patchHighlightMs,
      showRefineDiagnostics: presetBaseline.showRefineDiagnostics,
    });
  };
  const stageCardClassName = 'space-y-2 border-t border-[var(--ui-border)] pt-2';
  const stageTitleWrapClassName = 'flex items-center gap-2';
  const stageTitleClassName =
    'select-text text-[length:var(--ui-font-size-13px)] font-semibold leading-5 text-foreground';
  const stageBarClassName =
    'inline-block h-4 w-1.5 shrink-0 rounded-full bg-[var(--ui-action)]';

  return (
    <section className="space-y-2 md:col-span-2">
      <div className="flex items-start justify-between gap-2">
        <GroupTitle
          title={text.sttTuningHeading ?? 'STT Tuning'}
          description={
            text.sttTuningDescription ?? 'Refine scheduling parameters.'
          }
        />
        <button
          className={[
            'rounded-md border px-2 py-1 text-xs transition',
            'border-[var(--ui-border)] text-foreground hover:bg-[var(--ui-neutral-hover)]',
          ].join(' ')}
          type="button"
          onClick={() => {
            onResetSttTuningConfig?.();
          }}
        >
          {text.sttTuningResetButton ?? 'Reset tuning'}
        </button>
      </div>
      <div data-settings-module-card="voice-preset" className="space-y-2">
        <SttPresetBar
          heading={presetText?.heading ?? 'Preset'}
          customLabel={presetText?.customLabel ?? 'Custom'}
          activePresetId={activePresetId}
          options={
            presetText?.options ?? {
              balanced: 'Balanced',
              'noisy-room': 'Noisy Room',
              'soft-voice': 'Soft Voice',
              'low-latency': 'Low Latency',
            }
          }
          onSelectPreset={(presetId, _presetConfig) => {
            onSttTuningPresetSelectionChange?.(presetId);
          }}
          onSelectCustom={() => {
            onSttTuningPresetSelectionChange?.('custom');
          }}
        />
        <StagesContainer
          className={
            progressiveDisclosure
              ? 'settings-disclosure space-y-2'
              : 'space-y-2'
          }
        >
          {progressiveDisclosure ? (
            <summary>
              {SETTINGS_PAGE_TEXT.progressive.professionalHeading}
              <small data-testid="stt-tuning-summary">
                {activePresetId === 'custom'
                  ? presetText?.customLabel
                  : presetText?.options[activePresetId]}
              </small>
            </summary>
          ) : null}
          <section
            className={stageCardClassName}
            data-testid="stt-stage-card-capture"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className={stageTitleWrapClassName}>
                  <span className={stageBarClassName} data-group-title-marker="" />
                  <h4 className={stageTitleClassName}>
                    {text.sttTuningGroupLabels?.capture ??
                      'Capture (Energy Gate)'}
                  </h4>
                </div>
                <p className="mt-1 select-text text-[length:var(--ui-font-size-11px)] text-muted-foreground">
                  {text.sttTuningGroupDescriptions?.capture ??
                    'Controls speech boundary detection and continuity.'}
                </p>
              </div>
              <button
                className="rounded-md border border-[var(--ui-border)] px-2 py-1 text-[length:var(--ui-font-size-10px)] text-foreground transition hover:bg-[var(--ui-neutral-hover)]"
                type="button"
                onClick={resetCaptureStage}
              >
                {presetText?.resetStageButtons.capture ?? 'Reset capture'}
              </button>
            </div>
            <SttStageCapturePanel
              text={{
                adaptiveGateEnabled: text.sttTuningLabels?.adaptiveGateEnabled,
                minSpeechMs: text.sttTuningLabels?.minSpeechMs,
                preRollMs: text.sttTuningLabels?.preRollMs,
                hangoverMs: text.sttTuningLabels?.hangoverMs,
                mergeGapMs: text.sttTuningLabels?.mergeGapMs,
                adaptiveGateEnabledTooltip:
                  text.sttTuningLabelTooltips?.adaptiveGateEnabled,
                minSpeechMsTooltip: text.sttTuningLabelTooltips?.minSpeechMs,
                preRollMsTooltip: text.sttTuningLabelTooltips?.preRollMs,
                hangoverMsTooltip: text.sttTuningLabelTooltips?.hangoverMs,
                mergeGapMsTooltip: text.sttTuningLabelTooltips?.mergeGapMs,
              }}
              sttTuningConfig={sttTuningConfig}
              onSttTuningConfigChange={applyTuningConfigChange}
            />
          </section>
          <section
            className={stageCardClassName}
            data-testid="stt-stage-card-windowing"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className={stageTitleWrapClassName}>
                  <span className={stageBarClassName} data-group-title-marker="" />
                  <h4 className={stageTitleClassName}>
                    {text.sttTuningGroupLabels?.windowing ?? 'Windowing'}
                  </h4>
                </div>
                <p className="mt-1 select-text text-[length:var(--ui-font-size-11px)] text-muted-foreground">
                  {text.sttTuningGroupDescriptions?.windowing ??
                    'Controls 60-second sentence window buffering behavior.'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="relative inline-flex items-center">
                  <input
                    type="checkbox"
                    aria-label={t('aria.windowingGate')}
                    checked={windowingEnabled}
                    onChange={event =>
                      applyTuningConfigChange({
                        windowingEnabled: event.target.checked,
                      })
                    }
                    className="peer sr-only"
                  />
                  <span className="h-5 w-9 rounded-full bg-[var(--ui-control-track)] peer-checked:bg-[var(--ui-action)]" />
                  <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-[var(--ui-control-thumb)] peer-checked:translate-x-4" />
                </label>
                <button
                  className="rounded-md border border-[var(--ui-border)] px-2 py-1 text-[length:var(--ui-font-size-10px)] text-foreground transition hover:bg-[var(--ui-neutral-hover)]"
                  type="button"
                  onClick={resetWindowingStage}
                >
                  {presetText?.resetStageButtons.windowing ?? 'Reset windowing'}
                </button>
              </div>
            </div>
            {windowingEnabled ? (
              <SttStageWindowingPanel
                text={{
                  captureWindowSec: text.sttTuningLabels?.captureWindowSec,
                  rightEdgeProtectionSec:
                    text.sttTuningLabels?.rightEdgeProtectionSec,
                  captureWindowSecTooltip:
                    text.sttTuningLabelTooltips?.captureWindowSec,
                  rightEdgeProtectionSecTooltip:
                    text.sttTuningLabelTooltips?.rightEdgeProtectionSec,
                }}
                sttTuningConfig={sttTuningConfig}
                onSttTuningConfigChange={applyTuningConfigChange}
              />
            ) : null}
          </section>
          <section
            className={stageCardClassName}
            data-testid="stt-stage-card-refine"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className={stageTitleWrapClassName}>
                  <span className={stageBarClassName} data-group-title-marker="" />
                  <h4 className={stageTitleClassName}>
                    {text.sttTuningGroupLabels?.refine ?? 'Refine (Silero)'}
                  </h4>
                </div>
                <p className="mt-1 select-text text-[length:var(--ui-font-size-11px)] text-muted-foreground">
                  {text.sttTuningGroupDescriptions?.refine ??
                    'Controls async refine queue and fallback cadence.'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="relative inline-flex items-center">
                  <input
                    type="checkbox"
                    aria-label={t('aria.refineSileroGate')}
                    checked={sileroRefineEnabled}
                    onChange={event =>
                      applyTuningConfigChange({
                        sileroRefineEnabled: event.target.checked,
                      })
                    }
                    className="peer sr-only"
                  />
                  <span className="h-5 w-9 rounded-full bg-[var(--ui-control-track)] peer-checked:bg-[var(--ui-action)]" />
                  <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-[var(--ui-control-thumb)] peer-checked:translate-x-4" />
                </label>
                <button
                  className="rounded-md border border-[var(--ui-border)] px-2 py-1 text-[length:var(--ui-font-size-10px)] text-foreground transition hover:bg-[var(--ui-neutral-hover)]"
                  type="button"
                  onClick={resetRefineStage}
                >
                  {presetText?.resetStageButtons.refine ?? 'Reset refine'}
                </button>
              </div>
            </div>
            {sileroRefineEnabled ? (
              <SttStageRefinePanel
                text={{
                  refineSliceSec: text.sttTuningLabels?.refineSliceSec,
                  fallbackIntervalSec:
                    text.sttTuningLabels?.fallbackIntervalSec,
                  minUnrefinedSec: text.sttTuningLabels?.minUnrefinedSec,
                  maxQueuePending: text.sttTuningLabels?.maxQueuePending,
                  degradeFailThreshold:
                    text.sttTuningLabels?.degradeFailThreshold,
                  recoverProbeSec: text.sttTuningLabels?.recoverProbeSec,
                  eventDrivenEnabled: text.sttTuningLabels?.eventDrivenEnabled,
                  refineSliceSecTooltip:
                    text.sttTuningLabelTooltips?.refineSliceSec,
                  fallbackIntervalSecTooltip:
                    text.sttTuningLabelTooltips?.fallbackIntervalSec,
                  minUnrefinedSecTooltip:
                    text.sttTuningLabelTooltips?.minUnrefinedSec,
                  maxQueuePendingTooltip:
                    text.sttTuningLabelTooltips?.maxQueuePending,
                  degradeFailThresholdTooltip:
                    text.sttTuningLabelTooltips?.degradeFailThreshold,
                  recoverProbeSecTooltip:
                    text.sttTuningLabelTooltips?.recoverProbeSec,
                  eventDrivenEnabledTooltip:
                    text.sttTuningLabelTooltips?.eventDrivenEnabled,
                }}
                sttTuningConfig={sttTuningConfig}
                onSttTuningConfigChange={applyTuningConfigChange}
              />
            ) : null}
          </section>
          <section
            className={stageCardClassName}
            data-testid="stt-stage-card-commit"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className={stageTitleWrapClassName}>
                  <span className={stageBarClassName} data-group-title-marker="" />
                  <h4 className={stageTitleClassName}>
                    {text.sttTuningGroupLabels?.commitDiagnostics ??
                      'Commit & Diagnostics'}
                  </h4>
                </div>
                <p className="mt-1 select-text text-[length:var(--ui-font-size-11px)] text-muted-foreground">
                  {text.sttTuningGroupDescriptions?.commitDiagnostics ??
                    'Controls commit delay and diagnostics rendering.'}
                </p>
              </div>
              <button
                className="rounded-md border border-[var(--ui-border)] px-2 py-1 text-[length:var(--ui-font-size-10px)] text-foreground transition hover:bg-[var(--ui-neutral-hover)]"
                type="button"
                onClick={resetCommitDiagnosticsStage}
              >
                {presetText?.resetStageButtons.commitDiagnostics ??
                  'Reset diagnostics'}
              </button>
            </div>
            {sileroRefineEnabled ? (
              <SttStageCommitDiagnosticsPanel
                text={{
                  patchHighlightMs: text.sttTuningLabels?.patchHighlightMs,
                  sendRefineWaitMs: text.sttTuningLabels?.sendRefineWaitMs,
                  showRefineDiagnostics:
                    text.sttTuningLabels?.showRefineDiagnostics,
                  sendRefineWaitMsTooltip:
                    text.sttTuningLabelTooltips?.sendRefineWaitMs,
                  patchHighlightMsTooltip:
                    text.sttTuningLabelTooltips?.patchHighlightMs,
                  showRefineDiagnosticsTooltip:
                    text.sttTuningLabelTooltips?.showRefineDiagnostics,
                }}
                sttTuningConfig={sttTuningConfig}
                onSttTuningConfigChange={applyTuningConfigChange}
              />
            ) : null}
          </section>
        </StagesContainer>
      </div>
    </section>
  );
};
