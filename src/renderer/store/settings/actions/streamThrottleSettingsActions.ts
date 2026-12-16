// src/renderer/store/settings/actions/streamThrottleSettingsActions.ts
import type { StreamThrottleSettings } from 'lib/ai/stream/streamThrottleConfig';
import type { SettingsState } from '../settingsStore.types';

type SettingsUpdater =
  | SettingsState
  | Partial<SettingsState>
  | ((state: SettingsState) => SettingsState | Partial<SettingsState>);

type SettingsSet = (updater: SettingsUpdater, replace?: false) => void;

export type StreamThrottleSettingsActions = {
  updateStreamThrottleSettings: (settings: Partial<StreamThrottleSettings>) => void;
  setStreamThrottleEnabled: (enabled: boolean) => void;
  setStreamThrottleContentInterval: (interval: number) => void;
  setStreamThrottleReasoningInterval: (interval: number) => void;
};

export const createStreamThrottleSettingsActions = (
  set: SettingsSet
): StreamThrottleSettingsActions => ({
  updateStreamThrottleSettings: (settings: Partial<StreamThrottleSettings>) => {
    set((state: SettingsState) => ({
      ...state,
      streamThrottleSettings: {
        ...state.streamThrottleSettings,
        ...settings,
      },
    }));
  },
  setStreamThrottleEnabled: (enabled: boolean) => {
    set((state: SettingsState) => ({
      ...state,
      streamThrottleSettings: {
        ...state.streamThrottleSettings,
        enabled,
      },
    }));
  },
  setStreamThrottleContentInterval: (interval: number) => {
    set((state: SettingsState) => ({
      ...state,
      streamThrottleSettings: {
        ...state.streamThrottleSettings,
        contentBaseInterval: interval,
      },
    }));
  },
  setStreamThrottleReasoningInterval: (interval: number) => {
    set((state: SettingsState) => ({
      ...state,
      streamThrottleSettings: {
        ...state.streamThrottleSettings,
        reasoningBaseInterval: interval,
      },
    }));
  },
});
