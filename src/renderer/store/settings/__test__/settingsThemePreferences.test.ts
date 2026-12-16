// 主题设置的默认值、迁移、白名单与正式动作回归。
import { describe, expect, it } from 'vitest';
import { createSettingsActions } from '../settingsStore.actions';
import { DEFAULT_SETTINGS, migrateSettingsSnapshot } from '../settingsStoreDefaults';
import { partializeSettingsSnapshot, resolveSettingsStorage } from '../settingsStorePersist';
import { useSettingsStore } from '../useSettingsStore';

describe('主题偏好持久化', () => {
  it('同版本恢复也校验主题，同时保留其他设置与动作', async () => {
    await useSettingsStore.persist.rehydrate();
    const original = useSettingsStore.getState();
    try {
      await resolveSettingsStorage().setItem('settings.v1', JSON.stringify({
        version: 22,
        state: { themePreferences: { mode: 'invalid', accent: 'blue' }, overlayOpacity: 61 },
      }));
      await useSettingsStore.persist.rehydrate();
      expect(useSettingsStore.getState().themePreferences).toEqual({ mode: 'dark', accent: 'blue' });
      expect(useSettingsStore.getState().overlayOpacity).toBe(61);
      expect(useSettingsStore.getState().setThemePreferences).toBe(original.setThemePreferences);
    } finally {
      useSettingsStore.setState(original, true);
      await useSettingsStore.persist.clearStorage();
    }
  });

  it('旧设置缺少主题时使用深色薄荷绿，不修改已有界面设置', () => {
    const state = migrateSettingsSnapshot({ language: 'en', overlayOpacity: 61 });
    expect(state.themePreferences).toEqual({ mode: 'dark', accent: 'mint' });
    expect(state.language).toBe('en');
    expect(state.overlayOpacity).toBe(61);
    expect(DEFAULT_SETTINGS.themePreferences).toEqual({ mode: 'dark', accent: 'mint' });
  });

  it('迁移保留跟随系统的偏好，而非当前系统明暗', () => {
    const state = migrateSettingsSnapshot({ themePreferences: { mode: 'system', accent: 'violet' } });
    expect(state.themePreferences).toEqual({ mode: 'system', accent: 'violet' });
  });

  it('非法字段独立回退，并剔除外部多余字段', () => {
    const state = migrateSettingsSnapshot({ themePreferences: { mode: 'invalid', accent: 'blue', systemDark: true } });
    expect(state.themePreferences).toEqual({ mode: 'dark', accent: 'blue' });
    const badAccent = migrateSettingsSnapshot({ themePreferences: { mode: 'light', accent: 'invalid' } });
    expect(badAccent.themePreferences).toEqual({ mode: 'light', accent: 'mint' });
  });

  it('持久化白名单包含偏好，恢复后保持原值', () => {
    const original = migrateSettingsSnapshot({ themePreferences: { mode: 'light', accent: 'blue' }, overlayOpacity: 61 });
    const persisted = partializeSettingsSnapshot(original);
    expect(persisted.themePreferences).toEqual({ mode: 'light', accent: 'blue' });
    const restored = migrateSettingsSnapshot(JSON.parse(JSON.stringify(persisted)));
    expect(restored.themePreferences).toEqual(original.themePreferences);
    expect(restored.overlayOpacity).toBe(61);
  });

  it('正式动作只提交经校验的主题偏好，不触碰业务字段', () => {
    const patches: unknown[] = [];
    const actions = createSettingsActions(patch => { patches.push(patch); });
    expect(typeof actions.setThemePreferences).toBe('function');
    actions.setThemePreferences({ mode: 'system', accent: 'violet' });
    expect(patches).toEqual([{ themePreferences: { mode: 'system', accent: 'violet' } }]);
  });
});
