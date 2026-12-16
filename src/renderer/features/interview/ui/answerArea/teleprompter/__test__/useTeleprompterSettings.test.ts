// @vitest-environment jsdom
// TDD Tests for useTeleprompterSettings hook (store actions)
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import type {
  TeleprompterFontSize,
  TeleprompterLineHeight,
} from '../useTeleprompterSettings';
import { useTeleprompterSettings } from '../useTeleprompterSettings';

describe('useTeleprompterSettings', () => {
  beforeEach(() => {
    useSettingsStore.persist.clearStorage();
    useSettingsStore.setState({
      teleprompterSettings: {
        enabled: false,
        width: 280,
        fontSize: 'base',
        lineHeight: 'comfortable',
        autoScroll: false,
        scrollSpeed: 5,
        focusMode: false,
        panelWidthPercent: 30,
        repeatScroll: false,
        repeatDelay: 4,
      },
    });
  });

  it('returns current teleprompter settings', () => {
    const settings = useSettingsStore.getState().teleprompterSettings;

    expect(settings.enabled).toBe(false);
    expect(settings.width).toBe(280);
    expect(settings.fontSize).toBe('base');
    expect(settings.lineHeight).toBe('comfortable');
    expect(settings.autoScroll).toBe(false);
    expect(settings.scrollSpeed).toBe(5);
    expect(settings.focusMode).toBe(false);
  });

  it('provides setTeleprompterEnabled setter', () => {
    useSettingsStore.getState().setTeleprompterSetting('enabled', true);

    expect(useSettingsStore.getState().teleprompterSettings.enabled).toBe(true);
  });

  it('provides setTeleprompterWidth setter', () => {
    useSettingsStore.getState().setTeleprompterSetting('width', 350);

    expect(useSettingsStore.getState().teleprompterSettings.width).toBe(350);
  });

  it('provides setTeleprompterFontSize setter', () => {
    useSettingsStore.getState().setTeleprompterSetting('fontSize', 'lg');

    expect(useSettingsStore.getState().teleprompterSettings.fontSize).toBe('lg');
  });

  it('provides setTeleprompterLineHeight setter', () => {
    useSettingsStore.getState().setTeleprompterSetting('lineHeight', 'compact');

    expect(useSettingsStore.getState().teleprompterSettings.lineHeight).toBe(
      'compact'
    );
  });

  it('provides setTeleprompterAutoScroll setter', () => {
    useSettingsStore.getState().setTeleprompterSetting('autoScroll', true);

    expect(useSettingsStore.getState().teleprompterSettings.autoScroll).toBe(
      true
    );
  });

  it('provides setTeleprompterScrollSpeed setter', () => {
    useSettingsStore.getState().setTeleprompterSetting('scrollSpeed', 8);

    expect(useSettingsStore.getState().teleprompterSettings.scrollSpeed).toBe(8);
  });

  it('provides setTeleprompterFocusMode setter', () => {
    useSettingsStore.getState().setTeleprompterSetting('focusMode', true);

    expect(useSettingsStore.getState().teleprompterSettings.focusMode).toBe(true);
  });

  it('persists settings changes to localStorage', () => {
    useSettingsStore.getState().setTeleprompterSetting('enabled', true);
    useSettingsStore.getState().setTeleprompterSetting('width', 300);
    useSettingsStore.getState().setTeleprompterSetting('fontSize', 'sm');
    useSettingsStore.getState().setTeleprompterSetting('autoScroll', true);

    const partialize = useSettingsStore.persist.getOptions().partialize;
    if (!partialize) {
      throw new Error('settings store partialize is required');
    }

    const persisted = partialize(useSettingsStore.getState()) as {
      teleprompterSettings: {
        enabled: boolean;
        width: number;
        fontSize: TeleprompterFontSize;
        lineHeight: TeleprompterLineHeight;
        autoScroll: boolean;
        scrollSpeed: number;
        focusMode: boolean;
      };
    };

    expect(persisted.teleprompterSettings.enabled).toBe(true);
    expect(persisted.teleprompterSettings.width).toBe(300);
    expect(persisted.teleprompterSettings.fontSize).toBe('sm');
    expect(persisted.teleprompterSettings.autoScroll).toBe(true);
  });

  it('handles multiple consecutive updates', () => {
    useSettingsStore.getState().setTeleprompterSetting('enabled', true);
    useSettingsStore.getState().setTeleprompterSetting('width', 320);
    useSettingsStore.getState().setTeleprompterSetting('fontSize', 'lg');
    useSettingsStore.getState().setTeleprompterSetting('lineHeight', 'relaxed');
    useSettingsStore.getState().setTeleprompterSetting('autoScroll', true);
    useSettingsStore.getState().setTeleprompterSetting('scrollSpeed', 10);
    useSettingsStore.getState().setTeleprompterSetting('focusMode', true);

    const state = useSettingsStore.getState().teleprompterSettings;
    expect(state.enabled).toBe(true);
    expect(state.width).toBe(320);
    expect(state.fontSize).toBe('lg');
    expect(state.lineHeight).toBe('relaxed');
    expect(state.autoScroll).toBe(true);
    expect(state.scrollSpeed).toBe(10);
    expect(state.focusMode).toBe(true);
  });

  it('has correct font size type constraints', () => {
    // Valid font sizes
    useSettingsStore.getState().setTeleprompterSetting('fontSize', 'sm');
    expect(useSettingsStore.getState().teleprompterSettings.fontSize).toBe('sm');

    useSettingsStore.getState().setTeleprompterSetting('fontSize', 'base');
    expect(useSettingsStore.getState().teleprompterSettings.fontSize).toBe('base');

    useSettingsStore.getState().setTeleprompterSetting('fontSize', 'lg');
    expect(useSettingsStore.getState().teleprompterSettings.fontSize).toBe('lg');
  });

  it('has correct line height type constraints', () => {
    // Valid line heights
    useSettingsStore.getState().setTeleprompterSetting('lineHeight', 'compact');
    expect(useSettingsStore.getState().teleprompterSettings.lineHeight).toBe('compact');

    useSettingsStore.getState().setTeleprompterSetting('lineHeight', 'comfortable');
    expect(useSettingsStore.getState().teleprompterSettings.lineHeight).toBe('comfortable');

    useSettingsStore.getState().setTeleprompterSetting('lineHeight', 'relaxed');
    expect(useSettingsStore.getState().teleprompterSettings.lineHeight).toBe('relaxed');
  });

  it('supports batch update via setTeleprompterSettings', () => {
    useSettingsStore.getState().setTeleprompterSettings({
      enabled: true,
      width: 300,
      fontSize: 'lg',
    });

    const state = useSettingsStore.getState().teleprompterSettings;
    expect(state.enabled).toBe(true);
    expect(state.width).toBe(300);
    expect(state.fontSize).toBe('lg');
    // Other fields should remain unchanged
    expect(state.lineHeight).toBe('comfortable');
    expect(state.autoScroll).toBe(false);
  });

  it('writes teleprompter changes to focus profile in focus mode', () => {
    useSettingsStore.setState({
      teleprompterSettings: DEFAULT_SETTINGS.teleprompterSettings,
      focusModeSettings: DEFAULT_SETTINGS.focusModeSettings,
    });

    const { result } = renderHook(() =>
      useTeleprompterSettings({ profile: 'focus' })
    );

    act(() => {
      result.current.setTeleprompterFontSize('lg');
    });

    expect(
      useSettingsStore.getState().focusModeSettings.teleprompterSettings.fontSize
    ).toBe('lg');
    expect(useSettingsStore.getState().teleprompterSettings.fontSize).toBe(
      'base'
    );
  });
});
