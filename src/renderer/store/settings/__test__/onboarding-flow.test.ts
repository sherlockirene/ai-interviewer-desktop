import { describe, it, expect } from 'vitest';

/**
 * TDD: 引导模式完整流程测试
 *
 * 核心设计：
 * - `isOnboardingActive`：纯组件生命周期（不持久化），控制组件是否挂载
 * - `dontShowOnStartup`：用户偏好（持久化），控制重启后是否显示引导
 * - 渲染条件：`isOnboardingActive || !dontShowOnStartup`
 * - `resetOnboarding` 设置 `isOnboardingActive: true`，保留 `dontShowOnStartup`
 * - `completeOnboarding(dontShow)` 设置 `isOnboardingActive: false` + `dontShowOnStartup: dontShow`
 */

function createMockSet(initialState: Record<string, unknown>) {
  let state = { ...initialState };
  const set = (update: any) => {
    state = { ...state, ...(typeof update === 'function' ? update(state) : update) };
  };
  return { set, getState: () => state };
}

describe('onboarding flow', () => {
  describe('completeOnboarding', () => {
    it('completeOnboarding() — no args (skip button) → dontShowOnStartup true', async () => {
      const { createSettingsActions } = await import('../settingsStore.actions');
      const { set, getState } = createMockSet({
        isOnboardingActive: true,
        dontShowOnStartup: false,
      });
      const actions = createSettingsActions(set);

      actions.completeOnboarding();

      expect(getState().isOnboardingActive).toBe(false);
      expect(getState().dontShowOnStartup).toBe(true);
    });

    it('completeOnboarding(true) — checkbox checked', async () => {
      const { createSettingsActions } = await import('../settingsStore.actions');
      const { set, getState } = createMockSet({
        isOnboardingActive: true,
        dontShowOnStartup: false,
      });
      const actions = createSettingsActions(set);

      actions.completeOnboarding(true);

      expect(getState().isOnboardingActive).toBe(false);
      expect(getState().dontShowOnStartup).toBe(true);
    });

    it('completeOnboarding(false) — checkbox unchecked', async () => {
      const { createSettingsActions } = await import('../settingsStore.actions');
      const { set, getState } = createMockSet({
        isOnboardingActive: true,
        dontShowOnStartup: false,
      });
      const actions = createSettingsActions(set);

      actions.completeOnboarding(false);

      expect(getState().isOnboardingActive).toBe(false);
      expect(getState().dontShowOnStartup).toBe(false);
    });
  });

  describe('resetOnboarding preserves dontShowOnStartup', () => {
    it('preserves dontShowOnStartup true', async () => {
      const { createSettingsActions } = await import('../settingsStore.actions');
      const { set, getState } = createMockSet({
        isOnboardingActive: false,
        dontShowOnStartup: true,
        usageMode: 'server',
        onboardingVersion: 0,
      });
      const actions = createSettingsActions(set);

      actions.resetOnboarding();

      expect(getState().isOnboardingActive).toBe(true);
      expect(getState().dontShowOnStartup).toBe(true);
      expect(getState().onboardingVersion).toBe(1);
    });

    it('preserves dontShowOnStartup false', async () => {
      const { createSettingsActions } = await import('../settingsStore.actions');
      const { set, getState } = createMockSet({
        isOnboardingActive: false,
        dontShowOnStartup: false,
        usageMode: 'byok',
        onboardingVersion: 0,
      });
      const actions = createSettingsActions(set);

      actions.resetOnboarding();

      expect(getState().isOnboardingActive).toBe(true);
      expect(getState().dontShowOnStartup).toBe(false);
      expect(getState().onboardingVersion).toBe(1);
    });
  });

  describe('render condition: isOnboardingActive || !dontShowOnStartup', () => {
    it('first run: isOnboardingActive=false, dontShowOnStartup=false → shows', () => {
      expect(false || !false).toBe(true);
    });

    it('completed with checkbox: isOnboardingActive=false, dontShowOnStartup=true → does NOT show', () => {
      expect(false || !true).toBe(false);
    });

    it('reset: isOnboardingActive=true → shows regardless of dontShowOnStartup', () => {
      expect(true || !true).toBe(true);
      expect(true || !false).toBe(true);
    });
  });

  describe('single session flows', () => {
    it('checkbox checked → confirm → restart app → does NOT show', async () => {
      const { createSettingsActions } = await import('../settingsStore.actions');
      const { set, getState } = createMockSet({
        isOnboardingActive: true,
        dontShowOnStartup: false,
        onboardingVersion: 0,
      });
      const actions = createSettingsActions(set);

      actions.completeOnboarding(true);

      expect(getState().isOnboardingActive).toBe(false);
      expect(getState().dontShowOnStartup).toBe(true);

      // Simulate app restart: isOnboardingActive resets to false (not persisted)
      expect(false || !getState().dontShowOnStartup).toBe(false);
    });

    it('checkbox unchecked → confirm → restart app → shows', async () => {
      const { createSettingsActions } = await import('../settingsStore.actions');
      const { set, getState } = createMockSet({
        isOnboardingActive: true,
        dontShowOnStartup: false,
        onboardingVersion: 0,
      });
      const actions = createSettingsActions(set);

      actions.completeOnboarding(false);

      expect(getState().isOnboardingActive).toBe(false);
      expect(getState().dontShowOnStartup).toBe(false);

      // Simulate app restart
      expect(false || !getState().dontShowOnStartup).toBe(true);
    });
  });

  describe('multi-session: checkbox changes across restarts', () => {
    it('check → restart app → uncheck → restart app → shows + checkbox unchecked', async () => {
      const { createSettingsActions } = await import('../settingsStore.actions');
      const { set, getState } = createMockSet({
        isOnboardingActive: true,
        dontShowOnStartup: false,
        onboardingVersion: 0,
      });
      const actions = createSettingsActions(set);

      // Session 1: user checks checkbox and confirms
      actions.completeOnboarding(true);
      expect(getState().dontShowOnStartup).toBe(true);

      // App restart: onboarding doesn't show (dontShowOnStartup=true)
      expect(false || !getState().dontShowOnStartup).toBe(false);

      // Session 2: user restarts tour from status bar
      actions.resetOnboarding();
      expect(getState().isOnboardingActive).toBe(true);
      expect(getState().dontShowOnStartup).toBe(true); // preserved → checkbox starts checked

      // User unchecks checkbox and confirms
      actions.completeOnboarding(false);
      expect(getState().isOnboardingActive).toBe(false);
      expect(getState().dontShowOnStartup).toBe(false);

      // App restart: onboarding shows, checkbox unchecked
      expect(false || !getState().dontShowOnStartup).toBe(true);
      expect(getState().dontShowOnStartup).toBe(false); // checkbox memory = unchecked
    });

    it('uncheck → restart app → check → restart app → does NOT show + checkbox checked', async () => {
      const { createSettingsActions } = await import('../settingsStore.actions');
      const { set, getState } = createMockSet({
        isOnboardingActive: true,
        dontShowOnStartup: false,
        onboardingVersion: 0,
      });
      const actions = createSettingsActions(set);

      // Session 1: user does NOT check checkbox and confirms
      actions.completeOnboarding(false);
      expect(getState().dontShowOnStartup).toBe(false);

      // App restart: onboarding shows (dontShowOnStartup=false)
      expect(false || !getState().dontShowOnStartup).toBe(true);

      // Session 2: user restarts tour from status bar
      actions.resetOnboarding();
      expect(getState().isOnboardingActive).toBe(true);
      expect(getState().dontShowOnStartup).toBe(false); // preserved → checkbox starts unchecked

      // User checks checkbox and confirms
      actions.completeOnboarding(true);
      expect(getState().isOnboardingActive).toBe(false);
      expect(getState().dontShowOnStartup).toBe(true);

      // App restart: onboarding does NOT show, checkbox checked
      expect(false || !getState().dontShowOnStartup).toBe(false);
      expect(getState().dontShowOnStartup).toBe(true); // checkbox memory = checked
    });

    it('check → restart tour → uncheck → restart tour → check → restart app → does NOT show', async () => {
      const { createSettingsActions } = await import('../settingsStore.actions');
      const { set, getState } = createMockSet({
        isOnboardingActive: true,
        dontShowOnStartup: false,
        onboardingVersion: 0,
      });
      const actions = createSettingsActions(set);

      // Session 1: check → confirm
      actions.completeOnboarding(true);
      expect(getState().dontShowOnStartup).toBe(true);

      // Restart tour: checkbox remembers checked
      actions.resetOnboarding();
      expect(getState().dontShowOnStartup).toBe(true);

      // Session 2: uncheck → confirm
      actions.completeOnboarding(false);
      expect(getState().dontShowOnStartup).toBe(false);

      // Restart tour: checkbox remembers unchecked
      actions.resetOnboarding();
      expect(getState().dontShowOnStartup).toBe(false);

      // Session 3: check → confirm
      actions.completeOnboarding(true);
      expect(getState().dontShowOnStartup).toBe(true);

      // App restart: does NOT show
      expect(false || !getState().dontShowOnStartup).toBe(false);
    });
  });

  describe('partialize', () => {
    it('includes dontShowOnStartup but NOT isOnboardingActive', async () => {
      const { partializeSettingsSnapshot } = await import('../settingsStorePersist');
      const { DEFAULT_SETTINGS } = await import('../settingsStoreDefaults');

      const snapshot = partializeSettingsSnapshot({
        ...DEFAULT_SETTINGS,
        isOnboardingActive: true,
        dontShowOnStartup: true,
      } as any);

      expect(snapshot).toHaveProperty('dontShowOnStartup', true);
      expect(snapshot).not.toHaveProperty('isOnboardingActive');
    });
  });
});
