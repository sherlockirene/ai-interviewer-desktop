// Pure helpers for focus-mode layout transitions.
import type {
  FocusModeCurrentState,
  FocusModeEntryEffects,
  FocusModeEntrySnapshot,
  FocusModeExitEffects,
} from './focusModeLayoutTypes';
import type {
  FocusModeSettings,
  FocusModeWindowBounds,
} from 'renderer/store/settings/settingsStoreDefaults';

export const clampFocusWindowBounds = (
  bounds: FocusModeWindowBounds
): FocusModeWindowBounds => ({
  ...bounds,
  width: Math.max(320, Math.round(bounds.width)),
  height: Math.max(360, Math.round(bounds.height)),
});

export const buildFocusModeEntryEffects = (input: {
  focusModeSettings: FocusModeSettings;
}): FocusModeEntryEffects => ({
  windowBounds: clampFocusWindowBounds(input.focusModeSettings.windowBounds),
  overlayOpacity: input.focusModeSettings.overlayOpacity,
  alwaysOnTop: true,
  replayListCollapsed: true,
  interviewContextCollapsed: true,
  quickControlsCollapsed: true,
  teleprompterSettings: input.focusModeSettings.teleprompterSettings,
});

export const buildFocusModeExitEffects = (input: {
  entrySnapshot: FocusModeEntrySnapshot;
  currentFocusState: FocusModeCurrentState;
}): FocusModeExitEffects => ({
  persistPatch: {
    windowBounds: clampFocusWindowBounds(input.currentFocusState.windowBounds),
    overlayOpacity: input.currentFocusState.overlayOpacity,
    teleprompterSettings: input.currentFocusState.teleprompterSettings,
  },
  restore: input.entrySnapshot,
});
