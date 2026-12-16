// 中文：界面字体偏好随设置版本迁移、白名单持久化，并独立于业务配置。
import { describe, expect, it } from 'vitest';
import { createSettingsActions } from '../settingsStore.actions';
import { DEFAULT_SETTINGS, migrateSettingsSnapshot } from '../settingsStoreDefaults';
import {
  partializeSettingsSnapshot,
  resolveSettingsStorage,
} from '../settingsStorePersist';
import { useSettingsStore } from '../useSettingsStore';

describe('界面字体偏好', () => {
  it('新安装使用系统默认字体，旧设置迁移时保留合法字体', () => {
    expect(DEFAULT_SETTINGS.uiFontFamily).toBeNull();
    expect(migrateSettingsSnapshot({ uiFontFamily: '  Avenir Next ' }).uiFontFamily).toBe('Avenir Next');
    expect(migrateSettingsSnapshot({}).uiFontFamily).toBeNull();
  });

  it('清理非法字体值，并通过持久化白名单往返保存', () => {
    expect(migrateSettingsSnapshot({ uiFontFamily: '  ' }).uiFontFamily).toBeNull();
    const migrated = migrateSettingsSnapshot({ uiFontFamily: 'PingFang SC' });
    const persisted = partializeSettingsSnapshot(migrated);
    expect(persisted.uiFontFamily).toBe('PingFang SC');
    expect(migrateSettingsSnapshot(JSON.parse(JSON.stringify(persisted))).uiFontFamily).toBe('PingFang SC');
  });

  it('专用设置动作只更新界面字体偏好', () => {
    const patches: unknown[] = [];
    const actions = createSettingsActions(patch => { patches.push(patch); });

    actions.setUiFontFamily('Avenir Next');
    expect(patches).toEqual([{ uiFontFamily: 'Avenir Next' }]);
  });

  it('同版本恢复后保留已选字体和 Store 动作', async () => {
    await useSettingsStore.persist.rehydrate();
    const original = useSettingsStore.getState();
    try {
      await resolveSettingsStorage().setItem(
        'settings.v1',
        JSON.stringify({ version: 22, state: { uiFontFamily: 'Georgia' } })
      );
      await useSettingsStore.persist.rehydrate();

      expect(useSettingsStore.getState().uiFontFamily).toBe('Georgia');
      expect(useSettingsStore.getState().setUiFontFamily).toBe(
        original.setUiFontFamily
      );
    } finally {
      useSettingsStore.setState(original, true);
      await useSettingsStore.persist.clearStorage();
    }
  });

  it('同版本恢复显式系统默认值时不会把空值误当成字段缺失', async () => {
    await useSettingsStore.persist.rehydrate();
    const original = useSettingsStore.getState();
    try {
      useSettingsStore.setState({ uiFontFamily: 'Avenir Next' });
      await resolveSettingsStorage().setItem(
        'settings.v1',
        JSON.stringify({ version: 22, state: { uiFontFamily: null } })
      );
      await useSettingsStore.persist.rehydrate();

      expect(useSettingsStore.getState().uiFontFamily).toBeNull();
    } finally {
      useSettingsStore.setState(original, true);
      await useSettingsStore.persist.clearStorage();
    }
  });
});

describe('全局字号偏好', () => {
  it('新安装使用 100%，旧三档迁移为对应比例并持久化数字值', () => {
    expect(DEFAULT_SETTINGS.uiFontScale).toBe(100);
    expect(migrateSettingsSnapshot({ uiFontScale: 'compact' }).uiFontScale).toBe(
      90
    );
    expect(migrateSettingsSnapshot({ uiFontScale: 'standard' }).uiFontScale).toBe(
      100
    );
    expect(migrateSettingsSnapshot({ uiFontScale: 'large' }).uiFontScale).toBe(
      110
    );
    expect(migrateSettingsSnapshot({ uiFontScale: 'unknown' }).uiFontScale).toBe(
      100
    );
    expect(partializeSettingsSnapshot({
      ...DEFAULT_SETTINGS,
      uiFontScale: 125,
    }).uiFontScale).toBe(125);
  });

  it('专用设置动作只更新全局字号偏好', () => {
    const patches: unknown[] = [];
    const actions = createSettingsActions(patch => {
      patches.push(patch);
    });

    actions.setUiFontScale(115);
    expect(patches).toEqual([{ uiFontScale: 115 }]);
  });

  it('从旧版本恢复后将旧字号转成数字比例并保留 Store 动作', async () => {
    await useSettingsStore.persist.rehydrate();
    const original = useSettingsStore.getState();
    try {
      await resolveSettingsStorage().setItem(
        'settings.v1',
        JSON.stringify({ version: 23, state: { uiFontScale: 'large' } })
      );
      await useSettingsStore.persist.rehydrate();

      expect(useSettingsStore.getState().uiFontScale).toBe(110);
      expect(useSettingsStore.getState().setUiFontScale).toBe(
        original.setUiFontScale
      );
    } finally {
      useSettingsStore.setState(original, true);
      await useSettingsStore.persist.clearStorage();
    }
  });
});
