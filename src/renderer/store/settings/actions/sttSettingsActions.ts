// STT related settings actions
import { normalizeSttTuningConfig } from 'shared/stt/sttTuningConfig';
import {
  STT_TUNING_PRESETS,
  type SttTuningPresetResolvedId,
} from 'shared/stt/sttTuningPresets';
import type { SettingsState } from '../settingsStore.types';

type SettingsUpdater =
  | SettingsState
  | Partial<SettingsState>
  | ((state: SettingsState) => SettingsState | Partial<SettingsState>);

type SettingsSet = (updater: SettingsUpdater, replace?: false) => void;

export type SttSettingsActions = {
  setSttAutoCommitSilenceMs: (value: number) => void;
  setSttAutoCommitMinChars: (value: number) => void;
  setSttSentenceWindowSec: (value: number) => void;
  setSttSentenceTrimLeadingSilence: (value: boolean) => void;
  setSttSentenceMinSpeechMs: (value: number) => void;
  setSttVadEngine: (value: SettingsState['sttVadEngine']) => void;
  setSttVadCompactEnabled: (value: boolean) => void;
  setSttTuningConfig: (
    value: Partial<SettingsState['sttTuningConfig']>
  ) => void;
  setSttTuningPresetSelection: (value: SttTuningPresetResolvedId) => void;
  setSttTuningCustomSnapshot: (
    value: Partial<SettingsState['sttTuningCustomSnapshot']>
  ) => void;
  resetSttTuningActivePreset: () => void;
  setSttLastValidatedAt: (
    value: Partial<Record<string, number | null>>
  ) => void;
  setTencentAsrAppId: (value: string) => void;
  setTencentAsrSecretId: (value: string) => void;
  setTencentAsrSecretKey: (value: string) => void;
};

export const createSttSettingsActions = (
  set: SettingsSet
): SttSettingsActions => ({
  setSttAutoCommitSilenceMs: value => set({ sttAutoCommitSilenceMs: value }),
  setSttAutoCommitMinChars: value => set({ sttAutoCommitMinChars: value }),
  setSttSentenceWindowSec: value => set({ sttSentenceWindowSec: value }),
  setSttSentenceTrimLeadingSilence: value =>
    set({ sttSentenceTrimLeadingSilence: value }),
  setSttSentenceMinSpeechMs: value => set({ sttSentenceMinSpeechMs: value }),
  setSttVadEngine: value => set({ sttVadEngine: value }),
  setSttVadCompactEnabled: value => set({ sttVadCompactEnabled: value }),
  setSttTuningConfig: value =>
    set(state => {
      const nextConfig = normalizeSttTuningConfig({
        ...state.sttTuningConfig,
        ...value,
      });
      const selection = state.sttTuningPresetSelection;
      return {
        sttTuningConfig: nextConfig,
        sttTuningProfileSnapshots: {
          ...state.sttTuningProfileSnapshots,
          [selection]: nextConfig,
        },
        sttTuningCustomSnapshot:
          selection === 'custom' ? nextConfig : state.sttTuningCustomSnapshot,
      };
    }),
  setSttTuningPresetSelection: value =>
    set(state => ({
      sttTuningPresetSelection: value as SttTuningPresetResolvedId,
      sttTuningConfig:
        state.sttTuningProfileSnapshots[value as SttTuningPresetResolvedId] ??
        state.sttTuningConfig,
    })),
  setSttTuningCustomSnapshot: value =>
    set(state => ({
      sttTuningCustomSnapshot: normalizeSttTuningConfig({
        ...state.sttTuningCustomSnapshot,
        ...value,
      }),
      sttTuningProfileSnapshots: {
        ...state.sttTuningProfileSnapshots,
        custom: normalizeSttTuningConfig({
          ...state.sttTuningCustomSnapshot,
          ...value,
        }),
      },
    })),
  resetSttTuningActivePreset: () =>
    set(state => {
      const selection = state.sttTuningPresetSelection;
      const presetDefaults =
        selection === 'custom'
          ? STT_TUNING_PRESETS.balanced
          : STT_TUNING_PRESETS[selection];
      const normalizedPresetDefaults = normalizeSttTuningConfig(presetDefaults);
      return {
        sttTuningConfig: normalizedPresetDefaults,
        sttTuningCustomSnapshot:
          selection === 'custom'
            ? normalizedPresetDefaults
            : state.sttTuningCustomSnapshot,
        sttTuningProfileSnapshots: {
          ...state.sttTuningProfileSnapshots,
          [selection]: normalizedPresetDefaults,
          ...(selection === 'custom'
            ? { custom: normalizedPresetDefaults }
            : {}),
        },
      };
    }),
  setSttLastValidatedAt: value =>
    set(state => ({
      sttLastValidatedAt: value,
      lastValidatedAtByDomain: {
        ...state.lastValidatedAtByDomain,
        stt: {
          ...state.lastValidatedAtByDomain.stt,
          ...value,
        } as Record<string, number | null>,
      },
    })),
  setTencentAsrAppId: value => set({ tencentAsrAppId: value }),
  setTencentAsrSecretId: value => set({ tencentAsrSecretId: value }),
  setTencentAsrSecretKey: value => set({ tencentAsrSecretKey: value }),
});
