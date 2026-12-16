// TDD Tests for TeleprompterSettings in settings store
import { beforeEach, describe, expect, it } from 'vitest';
import { useSettingsStore } from '../useSettingsStore';
import type { TeleprompterSettings } from '../settingsStore.types';

describe('TeleprompterSettings', () => {
  beforeEach(() => {
    useSettingsStore.persist.clearStorage();
    useSettingsStore.setState({
      teleprompterSettings: {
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
      },
    });
  });

  it('initializes with default teleprompter settings', () => {
    const state = useSettingsStore.getState();
    expect(state.teleprompterSettings).toMatchObject({
      enabled: false,
      width: 280,
      fontSize: 'base',
      lineHeight: 'comfortable',
      autoScroll: true,
      scrollSpeed: 5,
      focusMode: false,
    });
  });

  it('updates teleprompter enabled state', () => {
    useSettingsStore
      .getState()
      .setTeleprompterSetting('enabled', true);
    expect(useSettingsStore.getState().teleprompterSettings.enabled).toBe(true);
  });

  it('updates teleprompter width', () => {
    useSettingsStore
      .getState()
      .setTeleprompterSetting('width', 320);
    expect(useSettingsStore.getState().teleprompterSettings.width).toBe(320);
  });

  it('updates teleprompter font size', () => {
    useSettingsStore
      .getState()
      .setTeleprompterSetting('fontSize', 'lg');
    expect(useSettingsStore.getState().teleprompterSettings.fontSize).toBe('lg');
  });

  it('updates teleprompter line height', () => {
    useSettingsStore
      .getState()
      .setTeleprompterSetting('lineHeight', 'relaxed');
    expect(useSettingsStore.getState().teleprompterSettings.lineHeight).toBe('relaxed');
  });

  it('updates teleprompter auto scroll', () => {
    useSettingsStore
      .getState()
      .setTeleprompterSetting('autoScroll', true);
    expect(useSettingsStore.getState().teleprompterSettings.autoScroll).toBe(true);
  });

  it('updates teleprompter scroll speed', () => {
    useSettingsStore
      .getState()
      .setTeleprompterSetting('scrollSpeed', 8);
    expect(useSettingsStore.getState().teleprompterSettings.scrollSpeed).toBe(8);
  });

  it('updates teleprompter focus mode', () => {
    useSettingsStore
      .getState()
      .setTeleprompterSetting('focusMode', true);
    expect(useSettingsStore.getState().teleprompterSettings.focusMode).toBe(true);
  });

  it('updates multiple teleprompter settings', () => {
    const newSettings: Partial<TeleprompterSettings> = {
      enabled: true,
      width: 350,
      fontSize: 'sm',
      autoScroll: true,
    };
    useSettingsStore.getState().setTeleprompterSettings(newSettings);

    const state = useSettingsStore.getState().teleprompterSettings;
    expect(state.enabled).toBe(true);
    expect(state.width).toBe(350);
    expect(state.fontSize).toBe('sm');
    expect(state.autoScroll).toBe(true);
    expect(state.lineHeight).toBe('comfortable'); // unchanged
    expect(state.scrollSpeed).toBe(5); // unchanged
    expect(state.focusMode).toBe(false); // unchanged
  });

  it('persists teleprompter settings to localStorage', () => {
    useSettingsStore.getState().setTeleprompterSettings({
      enabled: true,
      width: 300,
      fontSize: 'lg',
      lineHeight: 'compact',
      autoScroll: true,
      scrollSpeed: 7,
      focusMode: true,
    });

    const partialize = useSettingsStore.persist.getOptions().partialize;
    if (!partialize) {
      throw new Error('settings store partialize is required');
    }

    const persisted = partialize(useSettingsStore.getState()) as {
      teleprompterSettings: TeleprompterSettings;
    };

    expect(persisted.teleprompterSettings).toEqual({
      enabled: true,
      width: 300,
      fontSize: 'lg',
      lineHeight: 'compact',
      autoScroll: true,
      scrollSpeed: 7,
      focusMode: true,
      panelWidthPercent: 30,
      repeatScroll: false,
      repeatDelay: 4,
    });
  });

  it('has correct TeleprompterSettings type constraints', () => {
    const validSettings: TeleprompterSettings = {
      enabled: true,
      width: 300,
      fontSize: 'sm',
      lineHeight: 'compact',
      autoScroll: true,
      scrollSpeed: 10,
      focusMode: false,
      panelWidthPercent: 30,
      repeatScroll: false,
      repeatDelay: 4,
    };
    expect(validSettings.fontSize).toBeOneOf(['sm', 'base', 'lg']);
    expect(validSettings.lineHeight).toBeOneOf(['compact', 'comfortable', 'relaxed']);
    expect(validSettings.scrollSpeed).toBeGreaterThanOrEqual(1);
    expect(validSettings.scrollSpeed).toBeLessThanOrEqual(10);
    expect(validSettings.width).toBeGreaterThanOrEqual(200);
    expect(validSettings.width).toBeLessThanOrEqual(400);
  });
});
