// Interview context related settings actions.
import type { SettingsState } from '../settingsStore.types';

type SettingsUpdater =
  | SettingsState
  | Partial<SettingsState>
  | ((state: SettingsState) => SettingsState | Partial<SettingsState>);

type SettingsSet = (updater: SettingsUpdater, replace?: false) => void;

export type InterviewContextSettingsActions = {
  setInterviewContextEnabled: (value: boolean) => void;
  setInterviewContextAutoExtract: (value: boolean) => void;
};

export const createInterviewContextSettingsActions = (
  set: SettingsSet
): InterviewContextSettingsActions => ({
  setInterviewContextEnabled: value => set({ interviewContextEnabled: value }),
  setInterviewContextAutoExtract: value => set({ interviewContextAutoExtract: value }),
});
