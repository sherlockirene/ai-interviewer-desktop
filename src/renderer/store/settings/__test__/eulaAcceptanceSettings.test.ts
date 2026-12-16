import { describe, expect, it } from 'vitest';

import {
  DEFAULT_SETTINGS,
  migrateSettingsSnapshot,
} from '../settingsStoreDefaults';
import { partializeSettingsSnapshot } from '../settingsStorePersist';

describe('EULA acceptance settings', () => {
  it('旧设置迁移后默认要求用户确认许可协议', () => {
    expect(DEFAULT_SETTINGS.acceptedEulaVersion).toBeNull();
    expect(migrateSettingsSnapshot({ language: 'zh-CN' }).acceptedEulaVersion).toBeNull();
  });

  it('将用户确认的协议版本写入持久化快照', () => {
    const snapshot = partializeSettingsSnapshot({
      ...DEFAULT_SETTINGS,
      acceptedEulaVersion: '1.0',
    });

    expect(snapshot.acceptedEulaVersion).toBe('1.0');
  });
});
