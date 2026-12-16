/** 中文：验证开发试用控制命令生成的记录可被正式试用存储读取。 */
import { describe, expect, it } from 'vitest';
import {
  applyDevSoftwareTrialState,
  parseDevSoftwareTrialMode,
  resolveDevSoftwareTrialFilePath,
} from '../softwareTrialDevControl';
import {
  createSoftwareTrialStore,
  SOFTWARE_TRIAL_DURATION_MS,
  type SoftwareTrialStorage,
} from '../../src/main/softwareTrial/softwareTrialStore';

/** 中文：创建可检查内容的内存存储，避免测试触碰用户目录。 */
const createMemoryStorage = (initial: string | null = null) => {
  let content = initial;
  const storage: SoftwareTrialStorage = {
    read: async () => content,
    write: async next => {
      content = next;
    },
  };
  return { storage, read: () => content };
};

describe('开发版试用状态控制命令', () => {
  it('接受 pnpm 传入的参数分隔符或已剥离分隔符的状态参数', () => {
    expect(parseDevSoftwareTrialMode(['expired'])).toBe('expired');
    expect(parseDevSoftwareTrialMode(['--', 'active'])).toBe('active');
    expect(parseDevSoftwareTrialMode(['unknown'])).toBeNull();
    expect(parseDevSoftwareTrialMode(['active', 'extra'])).toBeNull();
  });

  it('将当前版本设为有效并保留其他版本记录', async () => {
    const now = 1_800_000_000_000;
    const initial = JSON.stringify({
      versions: {
        '0.2.14': { startedAt: 1, expiresAt: 2, lastSeenAt: 1 },
      },
    });
    const memory = createMemoryStorage(initial);

    await applyDevSoftwareTrialState({
      mode: 'active',
      version: '0.2.15',
      storage: memory.storage,
      now: () => now,
    });
    const versions = JSON.parse(memory.read() ?? '{}').versions;
    const trial = versions['0.2.15'];

    expect(versions['0.2.14']).toEqual({
      startedAt: 1,
      expiresAt: 2,
      lastSeenAt: 1,
    });
    expect(trial).toEqual({
      startedAt: now,
      expiresAt: now + SOFTWARE_TRIAL_DURATION_MS,
      lastSeenAt: now,
    });
    await expect(
      createSoftwareTrialStore({
        version: '0.2.15',
        storage: memory.storage,
        now: () => now,
      }).getStatus()
    ).resolves.toMatchObject({ isExpired: false });
  });

  it('将当前版本设为到期且仍生成可被正式读取的记录', async () => {
    const now = 1_800_000_000_000;
    const memory = createMemoryStorage();

    await applyDevSoftwareTrialState({
      mode: 'expired',
      version: '0.2.15',
      storage: memory.storage,
      now: () => now,
    });
    const status = await createSoftwareTrialStore({
      version: '0.2.15',
      storage: memory.storage,
      now: () => now,
    }).getStatus();

    expect(status.isExpired).toBe(true);
    expect(status.expiresAt).toBeLessThan(now);
  });

  it('将命令固定到隔离开发档案，不触碰正式版数据目录', () => {
    expect(
      resolveDevSoftwareTrialFilePath({
        platform: 'darwin',
        homeDirectory: '/Users/demo',
        environment: {},
      })
    ).toBe(
      '/Users/demo/Library/Application Support/ai-interviewer-dev/software-trial.json'
    );
    expect(
      resolveDevSoftwareTrialFilePath({
        platform: 'win32',
        homeDirectory: 'C:\\Users\\demo',
        environment: {
          APPDATA: 'C:\\Users\\demo\\AppData\\Roaming',
        },
      })
    ).toBe(
      'C:\\Users\\demo\\AppData\\Roaming\\ai-interviewer-dev\\software-trial.json'
    );
  });
});
