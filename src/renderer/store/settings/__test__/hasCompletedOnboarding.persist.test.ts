import { describe, it, expect } from 'vitest';

/**
 * TDD: onboarding 持久化行为测试
 *
 * 验证：
 * 1. isOnboardingActive 不持久化（重启后为 false）
 * 2. dontShowOnStartup 持久化
 * 3. 迁移：v6 快照 → 迁移后状态正确
 */

describe('onboarding persistence', () => {
  it('migration sets dontShowOnStartup true for v6 snapshots with overlayOpacity', async () => {
    const { migrateSettingsSnapshot } = await import('../settingsStoreDefaults');
    const migrated = migrateSettingsSnapshot({
      overlayOpacity: 80,
      alwaysOnTop: false,
      language: 'zh-CN',
    });
    expect(migrated.dontShowOnStartup).toBe(true);
    expect(migrated.isOnboardingActive).toBe(false);
    expect(migrated.usageMode).toBeDefined();
  });

  it('migration keeps dontShowOnStartup false for empty snapshots', async () => {
    const { migrateSettingsSnapshot } = await import('../settingsStoreDefaults');
    const migrated = migrateSettingsSnapshot({});
    expect(migrated.dontShowOnStartup).toBe(false);
    expect(migrated.isOnboardingActive).toBe(false);
  });

  it('partialize includes dontShowOnStartup but NOT isOnboardingActive', async () => {
    const { partializeSettingsSnapshot } = await import('../settingsStorePersist');
    const { DEFAULT_SETTINGS } = await import('../settingsStoreDefaults');

    const snapshot = partializeSettingsSnapshot({
      ...DEFAULT_SETTINGS,
      isOnboardingActive: true,
      dontShowOnStartup: true,
      usageMode: 'server',
    } as any);

    expect(snapshot).toHaveProperty('dontShowOnStartup', true);
    expect(snapshot).toHaveProperty('usageMode', 'server');
    expect(snapshot).not.toHaveProperty('isOnboardingActive');
  });

  it('completeOnboarding sets isOnboardingActive false + dontShowOnStartup', async () => {
    const { createSettingsActions } = await import('../settingsStore.actions');
    let state: any = { isOnboardingActive: true, dontShowOnStartup: false };
    const set = (update: any) => { state = { ...state, ...(typeof update === 'function' ? update(state) : update) }; };
    const actions = createSettingsActions(set);
    actions.completeOnboarding();
    expect(state.isOnboardingActive).toBe(false);
    expect(state.dontShowOnStartup).toBe(true);
  });

  it('resetOnboarding sets isOnboardingActive true, preserves dontShowOnStartup', async () => {
    const { createSettingsActions } = await import('../settingsStore.actions');
    let state: any = { isOnboardingActive: false, dontShowOnStartup: true, onboardingVersion: 0 };
    const set = (update: any) => { state = { ...state, ...(typeof update === 'function' ? update(state) : update) }; };
    const actions = createSettingsActions(set);
    actions.resetOnboarding();
    expect(state.isOnboardingActive).toBe(true);
    expect(state.dontShowOnStartup).toBe(true);
  });
});
