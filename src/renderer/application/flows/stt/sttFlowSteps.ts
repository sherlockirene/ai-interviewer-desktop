import type { SttTuningConfig } from 'shared/stt/sttTuningConfig';
// Step helpers for STT flow orchestration.
import type {
  SttListenConfig,
  VadConfig,
} from 'shared/stt/types';

/**
 * Input for resolving STT listen config from UI selections.
 */
export type ResolveSttListenConfigInput = {
  silenceMs: number;
  minChars?: number;
  sentenceWindowSec?: number;
  sentenceTrimLeadingSilence?: boolean;
  sentenceMinSpeechMs?: number;
  vadEngine?: 'energy' | 'silero';
  vadCompactEnabled?: boolean;
  sttTuningConfig?: Partial<SttTuningConfig>;
};

/**
 * Resolves STT listen config from UI selections.
 */
export const resolveSttListenConfig = (
  input: ResolveSttListenConfigInput
): SttListenConfig => {
  const tuningConfig = input.sttTuningConfig ?? {};
  const hasTuningInput = input.sttTuningConfig !== undefined;
  const energyGateEnabled = tuningConfig.energyGateEnabled ?? true;
  const windowingEnabled = tuningConfig.windowingEnabled ?? true;
  const sileroRefineEnabled = tuningConfig.sileroRefineEnabled ?? true;
  return {
    autoCommitSilenceMs: input.silenceMs,
    sentenceWindowSec: windowingEnabled ? input.sentenceWindowSec : undefined,
    sentenceTrimLeadingSilence: windowingEnabled
      ? input.sentenceTrimLeadingSilence
      : undefined,
    sentenceMinSpeechMs: energyGateEnabled
      ? input.sentenceMinSpeechMs
      : undefined,
    vadEngine: sileroRefineEnabled ? input.vadEngine : 'energy',
    vadCompactEnabled: input.vadCompactEnabled,
    sttTuningConfig: hasTuningInput
      ? {
          ...tuningConfig,
          energyGateEnabled,
          windowingEnabled,
          sileroRefineEnabled,
          adaptiveGateEnabled: energyGateEnabled
            ? tuningConfig.adaptiveGateEnabled
            : false,
          eventDrivenEnabled: sileroRefineEnabled
            ? tuningConfig.eventDrivenEnabled
            : false,
          showRefineDiagnostics: sileroRefineEnabled
            ? tuningConfig.showRefineDiagnostics
            : false,
        }
      : undefined,
  };
};

/**
 * Builds VAD config from input.
 */
export const buildVadConfig = (input: {
  sentenceWindowSec?: number;
  sentenceTrimLeadingSilence?: boolean;
  sentenceMinSpeechMs?: number;
  vadEngine?: 'energy' | 'silero';
  vadCompactEnabled?: boolean;
}): VadConfig => {
  return {
    sentenceWindowSec: input.sentenceWindowSec,
    sentenceTrimLeadingSilence: input.sentenceTrimLeadingSilence,
    sentenceMinSpeechMs: input.sentenceMinSpeechMs,
    vadEngine: input.vadEngine,
    vadCompactEnabled: input.vadCompactEnabled,
  };
};

/**
 * Merges config parts into complete SttListenConfig.
 */
export const mergeSttListenConfig = (
  base: Partial<SttListenConfig>,
  vad?: Partial<VadConfig>
): SttListenConfig => {
  return {
    ...base,
    ...(vad ?? {}),
  };
};
