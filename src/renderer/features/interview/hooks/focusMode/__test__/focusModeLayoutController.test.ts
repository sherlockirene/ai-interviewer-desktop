import { describe, expect, it } from 'vitest';
import type { TeleprompterSettings } from 'renderer/store/settings/settingsStore.types';
import {
  buildFocusModeEntryEffects,
  buildFocusModeExitEffects,
  clampFocusWindowBounds,
} from '../focusModeLayoutController';

const createTeleprompterFixture = (
  patch: Partial<TeleprompterSettings> = {}
): TeleprompterSettings => ({
  enabled: false,
  width: 280,
  fontSize: 'base',
  lineHeight: 'comfortable',
  autoScroll: true,
  scrollSpeed: 5,
  focusMode: false,
  panelWidthPercent: 30,
  repeatScroll: false,
  repeatDelay: 4,
  ...patch,
});

describe('focusModeLayoutController', () => {
  it('clamps focus window bounds to usable dimensions', () => {
    expect(clampFocusWindowBounds({ width: 120, height: 100 })).toEqual({
      width: 320,
      height: 360,
    });
  });

  it('builds entry effects from the focus profile', () => {
    const effects = buildFocusModeEntryEffects({
      focusModeSettings: {
        overlayOpacity: 85,
        windowBounds: { width: 420, height: 720 },
        teleprompterSettings: createTeleprompterFixture({ fontSize: 'lg' }),
      },
    });

    expect(effects).toMatchObject({
      overlayOpacity: 85,
      alwaysOnTop: true,
      replayListCollapsed: true,
      interviewContextCollapsed: true,
      quickControlsCollapsed: true,
      windowBounds: { width: 420, height: 720 },
    });
  });

  it('builds persisted focus patch and restore effects on exit', () => {
    const effects = buildFocusModeExitEffects({
      entrySnapshot: {
        windowBounds: { width: 1000, height: 800 },
        overlayOpacity: 91,
        alwaysOnTop: false,
        replayListCollapsed: false,
        sidebarWidthPercent: 24,
        interviewContextCollapsed: false,
        quickControlsCollapsed: false,
      },
      currentFocusState: {
        windowBounds: { width: 500, height: 640 },
        overlayOpacity: 78,
        teleprompterSettings: createTeleprompterFixture({ fontSize: 'sm' }),
      },
    });

    expect(effects.persistPatch).toMatchObject({
      overlayOpacity: 78,
      windowBounds: { width: 500, height: 640 },
      teleprompterSettings: { fontSize: 'sm' },
    });
    expect(effects.restore).toMatchObject({
      overlayOpacity: 91,
      alwaysOnTop: false,
      replayListCollapsed: false,
      sidebarWidthPercent: 24,
    });
  });
});
