// React orchestration hook for applying and restoring focus-mode layout.
import * as React from 'react';
import type { TeleprompterViewMode } from '../../ui/answerArea/teleprompter/TeleprompterViewToggle';
import type {
  FocusModeSettings,
  FocusModeWindowBounds,
} from 'renderer/store/settings/settingsStoreDefaults';
import type { TeleprompterSettings } from 'renderer/store/settings/settingsStore.types';
import {
  buildFocusModeEntryEffects,
  buildFocusModeExitEffects,
} from './focusModeLayoutController';
import type {
  FocusModeEntrySnapshot,
  FocusModeWindowAdapter,
} from './focusModeLayoutTypes';

type FocusModeLayoutControllerInput = {
  viewMode: TeleprompterViewMode;
  focusModeSettings: FocusModeSettings;
  setFocusModeSettings: (settings: Partial<FocusModeSettings>) => void;
  windowAdapter?: FocusModeWindowAdapter | null;
  overlayOpacity: number;
  alwaysOnTop: boolean;
  replayListCollapsed: boolean;
  sidebarWidthPercent: number;
  interviewContextCollapsed: boolean;
  quickControlsCollapsed: boolean;
  teleprompterSettings: TeleprompterSettings;
  setOverlayOpacity: (value: number) => void;
  setAlwaysOnTop: (value: boolean) => void;
  setReplayListCollapsed: (value: boolean) => void;
  setSidebarWidthPercent: (value: number) => void;
  setInterviewContextCollapsed: (value: boolean) => void;
  setQuickControlsCollapsed: (value: boolean) => void;
};

export const useFocusModeLayoutController = ({
  viewMode,
  focusModeSettings,
  setFocusModeSettings,
  windowAdapter,
  overlayOpacity,
  alwaysOnTop,
  replayListCollapsed,
  sidebarWidthPercent,
  interviewContextCollapsed,
  quickControlsCollapsed,
  teleprompterSettings,
  setOverlayOpacity,
  setAlwaysOnTop,
  setReplayListCollapsed,
  setSidebarWidthPercent,
  setInterviewContextCollapsed,
  setQuickControlsCollapsed,
}: FocusModeLayoutControllerInput) => {
  const entrySnapshotRef = React.useRef<FocusModeEntrySnapshot | null>(null);

  React.useEffect(() => {
    let cancelled = false;

    const enterFocusMode = async () => {
      if (viewMode !== 'focus' || entrySnapshotRef.current) {
        return;
      }
      const currentBounds = (await windowAdapter?.getBounds?.()) ?? {
        width: focusModeSettings.windowBounds.width,
        height: focusModeSettings.windowBounds.height,
      };
      if (cancelled) {
        return;
      }
      entrySnapshotRef.current = {
        windowBounds: currentBounds,
        overlayOpacity,
        alwaysOnTop,
        replayListCollapsed,
        sidebarWidthPercent,
        interviewContextCollapsed,
        quickControlsCollapsed,
      };
      const effects = buildFocusModeEntryEffects({ focusModeSettings });
      setReplayListCollapsed(effects.replayListCollapsed);
      setInterviewContextCollapsed(effects.interviewContextCollapsed);
      setQuickControlsCollapsed(effects.quickControlsCollapsed);
      setOverlayOpacity(effects.overlayOpacity);
      setAlwaysOnTop(effects.alwaysOnTop);
      await windowAdapter?.setBounds?.(effects.windowBounds);
      await windowAdapter?.setOpacity?.(effects.overlayOpacity);
      await windowAdapter?.setAlwaysOnTop?.(effects.alwaysOnTop);
    };

    const exitFocusMode = async () => {
      const entrySnapshot = entrySnapshotRef.current;
      if (viewMode === 'focus' || !entrySnapshot) {
        return;
      }
      const currentBounds: FocusModeWindowBounds =
        (await windowAdapter?.getBounds?.()) ?? focusModeSettings.windowBounds;
      const currentOpacity =
        (await windowAdapter?.getOpacity?.()) ?? overlayOpacity;
      if (cancelled) {
        return;
      }
      const effects = buildFocusModeExitEffects({
        entrySnapshot,
        currentFocusState: {
          windowBounds: currentBounds,
          overlayOpacity: currentOpacity,
          teleprompterSettings,
        },
      });
      entrySnapshotRef.current = null;
      setFocusModeSettings(effects.persistPatch);
      setReplayListCollapsed(effects.restore.replayListCollapsed);
      setSidebarWidthPercent(effects.restore.sidebarWidthPercent);
      setInterviewContextCollapsed(effects.restore.interviewContextCollapsed);
      setQuickControlsCollapsed(effects.restore.quickControlsCollapsed);
      setOverlayOpacity(effects.restore.overlayOpacity);
      setAlwaysOnTop(effects.restore.alwaysOnTop);
      await windowAdapter?.setBounds?.(effects.restore.windowBounds);
      await windowAdapter?.setOpacity?.(effects.restore.overlayOpacity);
      await windowAdapter?.setAlwaysOnTop?.(effects.restore.alwaysOnTop);
    };

    void enterFocusMode();
    void exitFocusMode();

    return () => {
      cancelled = true;
    };
  }, [
    alwaysOnTop,
    focusModeSettings,
    interviewContextCollapsed,
    overlayOpacity,
    quickControlsCollapsed,
    replayListCollapsed,
    setAlwaysOnTop,
    setFocusModeSettings,
    setInterviewContextCollapsed,
    setOverlayOpacity,
    setQuickControlsCollapsed,
    setReplayListCollapsed,
    setSidebarWidthPercent,
    sidebarWidthPercent,
    teleprompterSettings,
    viewMode,
    windowAdapter,
  ]);
};
