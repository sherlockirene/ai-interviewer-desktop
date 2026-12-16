import { describe, expect, it } from 'vitest';
import { migrateSettingsSnapshot } from '../settingsStoreDefaults';
import { partializeSettingsSnapshot } from '../settingsStorePersist';

describe('自动提问偏好', () => {
  it('独立保存自动提问等待时间，旧设置延续之前的实际等待时间', () => {
    const old = migrateSettingsSnapshot({ sttAutoCommitSilenceMs: 900 });
    expect(old.autoQuestionSilenceMs).toBe(2000);
    const updated = { ...old, autoQuestionSilenceMs: 900 };
    const stored = partializeSettingsSnapshot(updated);
    expect(migrateSettingsSnapshot(JSON.parse(JSON.stringify(stored))).autoQuestionSilenceMs).toBe(900);
    expect(migrateSettingsSnapshot({ sttAutoCommitSilenceMs: 3000 }).autoQuestionSilenceMs).toBe(3000);
  });
  it('旧设置默认关闭，保存后重启仍保持选择', () => {
    const old = migrateSettingsSnapshot({});
    expect(old.autoQuestionEnabled).toBe(false);
    const enabled = { ...old, autoQuestionEnabled: true };
    const stored = partializeSettingsSnapshot(enabled);
    expect(migrateSettingsSnapshot(JSON.parse(JSON.stringify(stored))).autoQuestionEnabled).toBe(true);
  });
  it('无效历史值不会启用自动 AI 请求', () => {
    expect(migrateSettingsSnapshot({ autoQuestionEnabled: 'true' } as never).autoQuestionEnabled).toBe(false);
  });
});
