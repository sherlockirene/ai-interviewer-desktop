import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_FOCUS_MODE_HEIGHT_RATIO,
  DEFAULT_FOCUS_MODE_WIDTH_RATIO,
  DEFAULT_SETTINGS,
  getDefaultFocusModeWindowBounds,
} from '../settingsStoreDefaults';
import { partializeSettingsSnapshot } from '../settingsStorePersist';
import { useSettingsStore } from '../useSettingsStore';

describe('focusModeSettings', () => {
  beforeEach(() => {
    useSettingsStore.persist.clearStorage();
    useSettingsStore.setState({
      focusModeSettings: DEFAULT_SETTINGS.focusModeSettings,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('initializes focus mode settings with compact defaults', () => {
    const state = useSettingsStore.getState();

    expect(state.focusModeSettings).toMatchObject({
      overlayOpacity: 100,
      windowBounds: {
        width: getDefaultFocusModeWindowBounds().width,
        height: getDefaultFocusModeWindowBounds().height,
      },
      teleprompterSettings: DEFAULT_SETTINGS.teleprompterSettings,
    });
  });

  it('uses screen ratios for the default focus bounds', () => {
    vi.stubGlobal('window', {
      screen: {
        availWidth: 1600,
        availHeight: 1000,
      },
    });

    expect(getDefaultFocusModeWindowBounds()).toMatchObject({
      width: Math.round(1600 * DEFAULT_FOCUS_MODE_WIDTH_RATIO),
      height: Math.round(1000 * DEFAULT_FOCUS_MODE_HEIGHT_RATIO),
    });
  });

  // v14：聚焦窗口加宽 1.3 倍（0.25→0.325），让操作按钮一行放得下不换行。
  it('widens the focus window ratio to 0.325 (1.3x)', () => {
    expect(DEFAULT_FOCUS_MODE_WIDTH_RATIO).toBe(0.325);
  });

  it('falls back to the widened 546px window without screen info', () => {
    vi.stubGlobal('window', {});

    expect(getDefaultFocusModeWindowBounds()).toMatchObject({ width: 546 });
  });

  it('updates only the provided focus mode settings fields', () => {
    useSettingsStore.getState().setFocusModeSettings({
      overlayOpacity: 72,
      windowBounds: { width: 500, height: 640 },
    });

    expect(useSettingsStore.getState().focusModeSettings).toMatchObject({
      overlayOpacity: 72,
      windowBounds: { width: 500, height: 640 },
      teleprompterSettings: DEFAULT_SETTINGS.teleprompterSettings,
    });
  });

  it('persists focus mode settings as a non-sensitive preference', () => {
    useSettingsStore.getState().setFocusModeSettings({
      overlayOpacity: 76,
    });

    const persisted = partializeSettingsSnapshot(
      useSettingsStore.getState()
    ) as { focusModeSettings?: unknown };

    expect(persisted.focusModeSettings).toMatchObject({
      overlayOpacity: 76,
    });
  });

  it('does not persist legacy STT provider mirrors', () => {
    const persisted = partializeSettingsSnapshot(
      useSettingsStore.getState()
    ) as Record<string, unknown>;

    expect(persisted).not.toHaveProperty('sttProvider');
    expect(persisted).not.toHaveProperty('sttProviderSource');
    expect(persisted).not.toHaveProperty('sttAvailableProviders');
    expect(persisted).not.toHaveProperty('selectedProviderByDomain');
    expect(persisted.providerSourceByDomain).toBeDefined();
    expect(persisted.availableProvidersByDomain).toBeDefined();
  });
});
