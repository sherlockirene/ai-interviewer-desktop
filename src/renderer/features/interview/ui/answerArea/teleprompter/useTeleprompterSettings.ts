// Hook for accessing and modifying teleprompter settings
import { useCallback } from 'react';
import {
  useSettingsStore,
  type TeleprompterSettings,
} from 'renderer/store/settings/useSettingsStore';

export type TeleprompterFontSize = TeleprompterSettings['fontSize'];
export type TeleprompterLineHeight = TeleprompterSettings['lineHeight'];

export interface UseTeleprompterSettingsResult {
  // Current settings values
  enabled: boolean;
  width: number;
  fontSize: TeleprompterFontSize;
  lineHeight: TeleprompterLineHeight;
  autoScroll: boolean;
  scrollSpeed: number;
  focusMode: boolean;
  panelWidthPercent: number;
  // Individual setters
  setTeleprompterEnabled: (enabled: boolean) => void;
  setTeleprompterWidth: (width: number) => void;
  setTeleprompterFontSize: (fontSize: TeleprompterFontSize) => void;
  setTeleprompterLineHeight: (lineHeight: TeleprompterLineHeight) => void;
  setTeleprompterAutoScroll: (autoScroll: boolean) => void;
  setTeleprompterScrollSpeed: (scrollSpeed: number) => void;
  setTeleprompterFocusMode: (focusMode: boolean) => void;
  setTeleprompterPanelWidthPercent: (panelWidthPercent: number) => void;
  repeatScroll: boolean;
  repeatDelay: number;
  setTeleprompterRepeatScroll: (repeatScroll: boolean) => void;
  setTeleprompterRepeatDelay: (repeatDelay: number) => void;
  // Batch setter
  updateTeleprompterSettings: (settings: Partial<TeleprompterSettings>) => void;
}

export type TeleprompterSettingsProfile = 'normal' | 'focus';

export interface UseTeleprompterSettingsInput {
  profile?: TeleprompterSettingsProfile;
}

export function useTeleprompterSettings({
  profile = 'normal',
}: UseTeleprompterSettingsInput = {}): UseTeleprompterSettingsResult {
  const settings = useSettingsStore(state =>
    profile === 'focus'
      ? state.focusModeSettings.teleprompterSettings
      : state.teleprompterSettings
  );
  const setTeleprompterSetting = useSettingsStore(
    state => state.setTeleprompterSetting
  );
  const setTeleprompterSettings = useSettingsStore(
    state => state.setTeleprompterSettings
  );
  const setFocusModeSettings = useSettingsStore(
    state => state.setFocusModeSettings
  );

  const setTeleprompterProfileSetting = useCallback(
    <K extends keyof TeleprompterSettings>(
      key: K,
      value: TeleprompterSettings[K]
    ) => {
      if (profile === 'focus') {
        setFocusModeSettings({
          teleprompterSettings: {
            ...settings,
            [key]: value,
          },
        });
        return;
      }

      setTeleprompterSetting(key, value);
    },
    [profile, setFocusModeSettings, setTeleprompterSetting, settings]
  );

  const setTeleprompterEnabled = useCallback(
    (enabled: boolean) => {
      setTeleprompterProfileSetting('enabled', enabled);
    },
    [setTeleprompterProfileSetting]
  );

  const setTeleprompterWidth = useCallback(
    (width: number) => {
      setTeleprompterProfileSetting('width', width);
    },
    [setTeleprompterProfileSetting]
  );

  const setTeleprompterFontSize = useCallback(
    (fontSize: TeleprompterFontSize) => {
      setTeleprompterProfileSetting('fontSize', fontSize);
    },
    [setTeleprompterProfileSetting]
  );

  const setTeleprompterLineHeight = useCallback(
    (lineHeight: TeleprompterLineHeight) => {
      setTeleprompterProfileSetting('lineHeight', lineHeight);
    },
    [setTeleprompterProfileSetting]
  );

  const setTeleprompterAutoScroll = useCallback(
    (autoScroll: boolean) => {
      setTeleprompterProfileSetting('autoScroll', autoScroll);
    },
    [setTeleprompterProfileSetting]
  );

  const setTeleprompterScrollSpeed = useCallback(
    (scrollSpeed: number) => {
      setTeleprompterProfileSetting('scrollSpeed', scrollSpeed);
    },
    [setTeleprompterProfileSetting]
  );

  const setTeleprompterFocusMode = useCallback(
    (focusMode: boolean) => {
      setTeleprompterProfileSetting('focusMode', focusMode);
    },
    [setTeleprompterProfileSetting]
  );

  const setTeleprompterPanelWidthPercent = useCallback(
    (panelWidthPercent: number) => {
      setTeleprompterProfileSetting('panelWidthPercent', panelWidthPercent);
    },
    [setTeleprompterProfileSetting]
  );

  const setTeleprompterRepeatScroll = useCallback(
    (repeatScroll: boolean) => {
      setTeleprompterProfileSetting('repeatScroll', repeatScroll);
    },
    [setTeleprompterProfileSetting]
  );

  const setTeleprompterRepeatDelay = useCallback(
    (repeatDelay: number) => {
      setTeleprompterProfileSetting('repeatDelay', repeatDelay);
    },
    [setTeleprompterProfileSetting]
  );

  const updateTeleprompterSettings = useCallback(
    (newSettings: Partial<TeleprompterSettings>) => {
      if (profile === 'focus') {
        setFocusModeSettings({
          teleprompterSettings: {
            ...settings,
            ...newSettings,
          },
        });
        return;
      }

      setTeleprompterSettings(newSettings);
    },
    [profile, setFocusModeSettings, setTeleprompterSettings, settings]
  );

  return {
    enabled: settings.enabled,
    width: settings.width,
    fontSize: settings.fontSize,
    lineHeight: settings.lineHeight,
    autoScroll: settings.autoScroll,
    scrollSpeed: settings.scrollSpeed,
    focusMode: settings.focusMode,
    panelWidthPercent: settings.panelWidthPercent,
    repeatScroll: settings.repeatScroll,
    repeatDelay: settings.repeatDelay,
    setTeleprompterEnabled,
    setTeleprompterWidth,
    setTeleprompterFontSize,
    setTeleprompterLineHeight,
    setTeleprompterAutoScroll,
    setTeleprompterScrollSpeed,
    setTeleprompterFocusMode,
    setTeleprompterPanelWidthPercent,
    setTeleprompterRepeatScroll,
    setTeleprompterRepeatDelay,
    updateTeleprompterSettings,
  };
}
