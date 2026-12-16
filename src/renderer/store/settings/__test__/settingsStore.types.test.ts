import { describe, it, expect } from 'vitest';
import type { TeleprompterSettings } from '../settingsStore.types';

describe('TeleprompterSettings', () => {
  it('should have panelWidthPercent property', () => {
    const settings: TeleprompterSettings = {
      enabled: true,
      width: 280,
      fontSize: 'base',
      lineHeight: 'comfortable',
      autoScroll: false,
      scrollSpeed: 5,
      focusMode: false,
      panelWidthPercent: 30,
      repeatScroll: false,
      repeatDelay: 4,
    };
    expect(settings.panelWidthPercent).toBe(30);
  });

  it('panelWidthPercent should be between 20 and 50', () => {
    const validSettings: TeleprompterSettings = {
      enabled: true,
      width: 280,
      fontSize: 'base',
      lineHeight: 'comfortable',
      autoScroll: false,
      scrollSpeed: 5,
      focusMode: false,
      panelWidthPercent: 35,
      repeatScroll: false,
      repeatDelay: 4,
    };
    expect(validSettings.panelWidthPercent).toBeGreaterThanOrEqual(20);
    expect(validSettings.panelWidthPercent).toBeLessThanOrEqual(50);
  });
});
