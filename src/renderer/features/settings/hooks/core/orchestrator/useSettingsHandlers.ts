// useSettingsHandlers groups UI-only settings state handlers.
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';

export type SettingsHandlersResult = {
  longTermMemoryEnabled: boolean;
  autoSendEnabled: boolean;
  /** 中文：自动提问静音等待时间，单位毫秒。 */
  autoQuestionSilenceMs: number;
  /** 中文：更新自动提问静音等待时间。 */
  setAutoQuestionSilenceMs: (value: number) => void;
  shortTermMemoryEnabled: boolean;
  shortTermMemoryCount: number;
  longTermMemoryTopK: number;
  toggleLongTermMemory: () => void;
  toggleShortTermMemory: () => void;
  toggleAutoSend: () => void;
  setShortTermMemoryCount: (value: number) => void;
  setLongTermMemoryTopK: (value: number) => void;
};

/**
 * Provides UI-only settings toggles and validation provider state.
 */
export const useSettingsHandlers = (): SettingsHandlersResult => {
  const longTermMemoryEnabled = useSettingsStore(
    state => state.longTermMemoryEnabled
  );
  const setLongTermMemoryEnabled = useSettingsStore(
    state => state.setLongTermMemoryEnabled
  );
  const shortTermMemoryEnabled = useSettingsStore(
    state => state.shortTermMemoryEnabled
  );
  const setShortTermMemoryEnabled = useSettingsStore(
    state => state.setShortTermMemoryEnabled
  );
  const shortTermMemoryCount = useSettingsStore(
    state => state.shortTermMemoryCount
  );
  const setShortTermMemoryCount = useSettingsStore(
    state => state.setShortTermMemoryCount
  );
  const longTermMemoryTopK = useSettingsStore(
    state => state.longTermMemoryTopK
  );
  const setLongTermMemoryTopK = useSettingsStore(
    state => state.setLongTermMemoryTopK
  );
  const autoSendEnabled = useSettingsStore(state => state.autoQuestionEnabled);
  const autoQuestionSilenceMs = useSettingsStore(
    state => state.autoQuestionSilenceMs
  );
  const setAutoQuestionSilenceMs = useSettingsStore(
    state => state.setAutoQuestionSilenceMs
  );
  const setAutoSendEnabled = useSettingsStore(
    state => state.setAutoQuestionEnabled
  );

  const toggleLongTermMemory = () => {
    setLongTermMemoryEnabled(!longTermMemoryEnabled);
  };

  const toggleShortTermMemory = () => {
    setShortTermMemoryEnabled(!shortTermMemoryEnabled);
  };

  const toggleAutoSend = () => {
    setAutoSendEnabled(!autoSendEnabled);
  };

  return {
    longTermMemoryEnabled,
    autoSendEnabled,
    autoQuestionSilenceMs,
    setAutoQuestionSilenceMs,
    shortTermMemoryEnabled,
    shortTermMemoryCount,
    longTermMemoryTopK,
    toggleLongTermMemory,
    toggleShortTermMemory,
    toggleAutoSend,
    setShortTermMemoryCount,
    setLongTermMemoryTopK,
  };
};
