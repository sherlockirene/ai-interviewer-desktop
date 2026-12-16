import { afterEach, describe, expect, it, vi } from 'vitest';
import i18n from 'i18n';
import { formatLastSync } from '../model/sessionViewModel';

describe('formatLastSync', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('按当前界面语言显示最近同步时间', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-13T08:00:00.000Z'));

    await i18n.changeLanguage('zh-CN');
    expect(formatLastSync(Date.now() - 5_000)).toBe('5秒钟前');

    await i18n.changeLanguage('en');
    expect(formatLastSync(Date.now() - 5_000)).toBe('5 seconds ago');
  });
});
