import { describe, expect, it } from 'vitest';
import { createSoftwareTrialStore } from '../softwareTrialStore';

const DAY_MS = 24 * 60 * 60 * 1000;
const createMemoryStorage = () => {
  let value: string | null = null;
  return {
    read: async () => value,
    write: async (next: string) => { value = next; },
  };
};

describe('本机软件试用记录', () => {
  it('同一版本首次启动开始 90 天试用，重启不重置到期时间', async () => {
    const storage = createMemoryStorage();
    let now = 1_800_000_000_000;
    const firstLaunch = createSoftwareTrialStore({ version: '1.2.3', storage, now: () => now });
    const first = await firstLaunch.getStatus();
    now += 10 * DAY_MS;
    const afterRestart = await createSoftwareTrialStore({ version: '1.2.3', storage, now: () => now }).getStatus();

    expect(first.expiresAt - first.startedAt).toBe(90 * DAY_MS);
    expect(afterRestart.startedAt).toBe(first.startedAt);
    expect(afterRestart.expiresAt).toBe(first.expiresAt);
    expect(afterRestart.isExpired).toBe(false);
  });

  it('版本升级开启新的试用窗口，回退版本仍使用旧记录', async () => {
    const storage = createMemoryStorage();
    let now = 1_800_000_000_000;
    const oldVersion = await createSoftwareTrialStore({ version: '1.2.3', storage, now: () => now }).getStatus();
    now += 100 * DAY_MS;
    const newVersion = await createSoftwareTrialStore({ version: '1.2.4', storage, now: () => now }).getStatus();
    const downgraded = await createSoftwareTrialStore({ version: '1.2.3', storage, now: () => now }).getStatus();

    expect(oldVersion.isExpired).toBe(false);
    expect(newVersion.isExpired).toBe(false);
    expect(newVersion.startedAt).toBe(now);
    expect(downgraded.isExpired).toBe(true);
  });

  it('时间回拨不会延长已记录的试用时间', async () => {
    const storage = createMemoryStorage();
    const start = 1_800_000_000_000;
    await createSoftwareTrialStore({ version: '1.2.3', storage, now: () => start }).getStatus();
    const elapsed = start + 91 * DAY_MS;
    await createSoftwareTrialStore({ version: '1.2.3', storage, now: () => elapsed }).getStatus();
    const clockRolledBack = await createSoftwareTrialStore({ version: '1.2.3', storage, now: () => start + DAY_MS }).getStatus();

    expect(clockRolledBack.isExpired).toBe(true);
  });
});
