// Types for focus-mode layout orchestration.
import type {
  FocusModeSettings,
  FocusModeWindowBounds,
} from 'renderer/store/settings/settingsStoreDefaults';
import type { TeleprompterSettings } from 'renderer/store/settings/settingsStore.types';

export type FocusModeEntrySnapshot = {
  windowBounds: FocusModeWindowBounds;
  overlayOpacity: number;
  alwaysOnTop: boolean;
  replayListCollapsed: boolean;
  sidebarWidthPercent: number;
  interviewContextCollapsed: boolean;
  quickControlsCollapsed: boolean;
};

export type FocusModeCurrentState = {
  windowBounds: FocusModeWindowBounds;
  overlayOpacity: number;
  teleprompterSettings: TeleprompterSettings;
};

export type FocusModeWindowAdapter = {
  getBounds: () => Promise<FocusModeWindowBounds | null>;
  getOpacity?: () => Promise<number | null>;
  setBounds: (bounds: FocusModeWindowBounds) => Promise<void>;
  setOpacity: (value: number) => Promise<void>;
  setAlwaysOnTop: (value: boolean) => Promise<void>;
};

export type FocusModeEntryEffects = {
  windowBounds: FocusModeWindowBounds;
  overlayOpacity: number;
  alwaysOnTop: true;
  replayListCollapsed: true;
  interviewContextCollapsed: true;
  quickControlsCollapsed: true;
  teleprompterSettings: TeleprompterSettings;
};

export type FocusModeExitEffects = {
  persistPatch: Partial<FocusModeSettings>;
  restore: FocusModeEntrySnapshot;
};
