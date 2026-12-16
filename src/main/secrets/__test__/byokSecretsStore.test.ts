// Unit tests for BYOK secure secrets store behavior in main process.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockLogger } from 'lib/logger/__mocks__/mockLogger';
import {
  createMainByokSecretsService,
} from '../mainByokSecretsService';
import type { ByokSecretsStoreError } from '../byokSecretsErrors';

let persistedFile: string | null = null;
const readFileMock = vi.fn();
const writeFileMock = vi.fn();
const encryptStringMock = vi.fn();
const decryptStringMock = vi.fn();
const isEncryptionAvailableMock = vi.fn();

vi.mock('electron', () => ({
  app: {
    getPath: vi.fn().mockReturnValue('/tmp'),
  },
  safeStorage: {
    isEncryptionAvailable: () => isEncryptionAvailableMock(),
    encryptString: (value: string) => encryptStringMock(value),
    decryptString: (value: Buffer) => decryptStringMock(value),
  },
}));

vi.mock('node:fs/promises', () => ({
  readFile: (...args: unknown[]) => readFileMock(...args),
  writeFile: (...args: unknown[]) => writeFileMock(...args),
}));

describe('createMainByokSecretsService', () => {
  beforeEach(() => {
    persistedFile = null;
    isEncryptionAvailableMock.mockReturnValue(true);
    readFileMock.mockImplementation(async () => {
      if (persistedFile === null) {
        throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      }
      return persistedFile;
    });
    writeFileMock.mockImplementation(async (_path: string, data: string) => {
      persistedFile = data;
    });
    encryptStringMock.mockImplementation((value: string) =>
      Buffer.from(value, 'utf8')
    );
    decryptStringMock.mockImplementation((value: Buffer) =>
      value.toString('utf8')
    );
  });

  afterEach(() => {
    delete process.env.INTERVIEW_REAL_BYOK_FIXTURE_FILE;
    readFileMock.mockReset();
    writeFileMock.mockReset();
    encryptStringMock.mockReset();
    decryptStringMock.mockReset();
    isEncryptionAvailableMock.mockReset();
  });

  it('本机 Ollama 连续性实测使用仅含本地地址的临时凭据快照，不触发 macOS Keychain', async () => {
    const previousNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    process.env.INTERVIEW_REAL_BYOK_FIXTURE_FILE =
      '/tmp/debug/interview-real-byok.fixture.json';
    persistedFile = JSON.stringify({
      schemaVersion: 3,
      profiles: {
        default: {
          providers: {
            ollama: {
              byokCredentials: {
                'local-ai': {
                  payload: {
                    apiKey: '',
                    baseUrl: 'http://127.0.0.1:11434',
                  },
                  createdAt: 1,
                  updatedAt: 1,
                },
              },
              lastUsedCredentialId: 'local-ai',
            },
          },
        },
      },
    });
    isEncryptionAvailableMock.mockImplementation(() => {
      throw new Error('实测不应访问 Keychain');
    });

    try {
      const store = createMainByokSecretsService();
      await expect(
        store.resolveAiRuntimeCredential(
          'ollama',
          'local-ai',
          'http://127.0.0.1:11434',
          'default'
        )
      ).resolves.toEqual({
        apiKey: '',
        baseUrl: 'http://127.0.0.1:11434',
      });
      expect(isEncryptionAvailableMock).not.toHaveBeenCalled();
      expect(readFileMock).toHaveBeenCalledWith(
        '/tmp/debug/interview-real-byok.fixture.json',
        'utf8'
      );
    } finally {
      if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previousNodeEnv;
    }
  });

  it('本机 Ollama 实测夹具只供运行时解析使用，不替换设置页凭据清单', async () => {
    const previousNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    process.env.INTERVIEW_REAL_BYOK_FIXTURE_FILE =
      '/tmp/debug/interview-real-byok.fixture.json';
    const actualState = {
      schemaVersion: 3,
      profiles: {
        default: {
          providers: {
            ollama: {
              byokCredentials: {
                'saved-ai': {
                  payload: {
                    apiKey: 'local-user-key',
                    baseUrl: 'http://127.0.0.1:11434',
                  },
                  createdAt: 1,
                  updatedAt: 1,
                },
              },
            },
          },
        },
      },
    };
    persistedFile = Buffer.from(JSON.stringify(actualState)).toString('base64');

    try {
      const store = createMainByokSecretsService();
      await expect(
        store.listCredentialSummaries('ollama', 'default')
      ).resolves.toMatchObject([{ credentialId: 'saved-ai' }]);
      expect(readFileMock).toHaveBeenCalledWith(
        '/tmp/byok.secrets.secure',
        'utf8'
      );
    } finally {
      if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previousNodeEnv;
    }
  });

  it('本机 Ollama 实测期间设置页仍可写入原有加密凭据文件', async () => {
    const previousNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    process.env.INTERVIEW_REAL_BYOK_FIXTURE_FILE =
      '/tmp/debug/interview-real-byok.fixture.json';

    try {
      const store = createMainByokSecretsService();
      await expect(
        store.saveState({
          schemaVersion: 3,
          profiles: { default: { providers: {} } },
        })
      ).resolves.toBeUndefined();
      expect(writeFileMock).toHaveBeenCalledWith(
        '/tmp/byok.secrets.secure',
        expect.any(String),
        'utf8'
      );
    } finally {
      if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previousNodeEnv;
    }
  });

  it('supports create list reveal and delete flow without exposing value in list', async () => {
    const store = createMainByokSecretsService({ now: () => 1000 });

    await store.createCredentialPayload('openai', 'primary', {
      apiKey: ' sk-test ',
    }, {
      label: 'prod',
      lastVerifiedAt: 900,
      profileId: 'default',
    });

    const listed = await store.listCredentialSummaries('openai', 'default');
    expect(listed).toEqual([
      {
        credentialId: 'primary',
        label: 'prod',
        displayMask: '****test',
        createdAt: 1000,
        updatedAt: 1000,
        lastVerifiedAt: 900,
      },
    ]);
    expect(JSON.stringify(listed)).not.toContain('sk-test');

    const revealed = await store.readDefaultCredentialValue(
      'openai',
      ' primary ',
      'default'
    );
    expect(revealed).toEqual({ value: 'sk-test' });

    await store.removeCredential('openai', 'primary', 'default');
    expect(await store.listCredentialSummaries('openai', 'default')).toEqual([]);
    await expect(store.readDefaultCredentialValue('openai', 'primary', 'default')).rejects.toMatchObject({
      code: 'not_found',
    });
  });

  it('读取默认凭据字段时只从安全存储加载一次状态', async () => {
    const store = createMainByokSecretsService({ now: () => 1000 });
    await store.createCredentialPayload('openai', 'primary', {
      apiKey: 'sk-test',
    }, { profileId: 'default' });
    readFileMock.mockClear();

    await expect(
      store.readDefaultCredentialValue('openai', 'primary', 'default')
    ).resolves.toEqual({ value: 'sk-test' });

    expect(readFileMock).toHaveBeenCalledTimes(1);
  });

  it('按冻结凭据解析并一次性迁移旧地址，不串用同 Provider 的其他凭据', async () => {
    const store = createMainByokSecretsService({ now: () => 1250 });
    await store.createCredentialPayload('openai', 'credential-a', {
      apiKey: 'key-a',
    }, { profileId: 'default' });
    await store.createCredentialPayload('openai', 'credential-b', {
      apiKey: 'key-b',
      baseUrl: 'https://credential-b.example/v1',
    }, { profileId: 'default' });

    await expect(
      store.resolveAiRuntimeCredential(
        'openai',
        'credential-a',
        'https://legacy.example/v1',
        'default'
      )
    ).resolves.toEqual({
      apiKey: 'key-a',
      baseUrl: 'https://legacy.example/v1',
    });
    await expect(
      store.resolveAiRuntimeCredential(
        'openai',
        'credential-a',
        'https://changed-global.example/v1',
        'default'
      )
    ).resolves.toEqual({
      apiKey: 'key-a',
      baseUrl: 'https://legacy.example/v1',
    });
    await expect(
      store.resolveAiRuntimeCredential(
        'openai',
        'credential-b',
        'https://legacy.example/v1',
        'default'
      )
    ).resolves.toEqual({
      apiKey: 'key-b',
      baseUrl: 'https://credential-b.example/v1',
    });
  });

  it('仅向 Preload 返回清单声明的多字段凭据，不返回存储中的额外秘密', async () => {
    const store = createMainByokSecretsService({ now: () => 1300 });
    await store.createCredentialPayload(
      'tencent-asr',
      'multi-field',
      {
        secretId: 'fixture-id',
        secretKey: 'fixture-key',
        undeclaredAppId: 'must-not-be-returned',
        undeclaredSecret: 'must-not-be-returned',
      },
      { profileId: 'default' }
    );

    await expect(
      store.resolveProviderRuntimeCredential(
        'tencent-asr',
        'multi-field',
        'https://speech.example/v1',
        'default'
      )
    ).resolves.toEqual({
      credentialFields: {
        secretId: 'fixture-id',
        secretKey: 'fixture-key',
      },
      baseUrl: 'https://speech.example/v1',
    });
  });

  it('编辑凭据只替换目标凭据的密钥与地址', async () => {
    const store = createMainByokSecretsService({ now: () => 1260 });
    await store.createCredentialPayload('openai', 'credential-a', {
      apiKey: 'key-a',
      baseUrl: 'https://a.example/v1',
    }, { profileId: 'default' });
    await store.createCredentialPayload('openai', 'credential-b', {
      apiKey: 'key-b',
      baseUrl: 'https://b.example/v1',
    }, { profileId: 'default' });

    await store.updateCredentialPayload(
      'openai',
      'credential-a',
      { apiKey: 'key-a-edited', baseUrl: 'https://a-next.example/v1' },
      { profileId: 'default' }
    );

    await expect(
      store.resolveAiRuntimeCredential(
        'openai',
        'credential-a',
        'https://ignored.example/v1',
        'default'
      )
    ).resolves.toEqual({
      apiKey: 'key-a-edited',
      baseUrl: 'https://a-next.example/v1',
    });
    await expect(
      store.resolveAiRuntimeCredential(
        'openai',
        'credential-b',
        'https://ignored.example/v1',
        'default'
      )
    ).resolves.toEqual({
      apiKey: 'key-b',
      baseUrl: 'https://b.example/v1',
    });
  });

  it('解密已有凭据库失败时拒绝新增，且不覆盖原文件', async () => {
    const store = createMainByokSecretsService({ now: () => 1200 });
    await store.createCredentialPayload('openai', 'existing', {
      apiKey: 'existing-secret',
    }, { profileId: 'default' });
    writeFileMock.mockClear();
    decryptStringMock.mockImplementationOnce(() => {
      throw new Error('decrypt failed');
    });

    await expect(
      store.createCredentialPayload('openai', 'new', {
        apiKey: 'new-secret',
      }, { profileId: 'default' })
    ).rejects.toMatchObject({ code: 'io_error' });

    expect(writeFileMock).not.toHaveBeenCalled();
  });

  it('并发新增与删除不会互相覆盖凭据库更新', async () => {
    const store = createMainByokSecretsService({ now: () => 1300 });
    await store.createCredentialPayload('openai', 'existing', {
      apiKey: 'existing-secret',
    }, { profileId: 'default' });

    readFileMock.mockImplementation(async () => {
      const snapshot = persistedFile;
      await new Promise(resolve => setTimeout(resolve, 0));
      if (snapshot === null) {
        throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      }
      return snapshot;
    });

    await Promise.all([
      store.createCredentialPayload('openai', 'new', {
        apiKey: 'new-secret',
      }, { profileId: 'default' }),
      store.removeCredential('openai', 'existing', 'default'),
    ]);

    readFileMock.mockImplementation(async () => {
      if (persistedFile === null) {
        throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      }
      return persistedFile;
    });

    await expect(store.listCredentialSummaries('openai', 'default')).resolves.toEqual(
      [expect.objectContaining({ credentialId: 'new' })]
    );
  });

  it('supports heterogeneous payload and field-level reveal', async () => {
    const store = createMainByokSecretsService({ now: () => 1500 });

    await store.createCredentialPayload(
      'tencent-asr',
      'primary',
      {
        secretId: 'AKIDTEST',
        secretKey: 'secret-key-001',
      },
      {
        lastVerifiedAt: 1499,
        profileId: 'default',
      }
    );

    const summaries = await store.listCredentialSummaries('tencent-asr', 'default');
    expect(summaries).toEqual([
      {
        credentialId: 'primary',
        displayMask: '****TEST',
        createdAt: 1500,
        updatedAt: 1500,
        lastVerifiedAt: 1499,
      },
    ]);

    const revealed = await store.revealCredentialField(
      'tencent-asr',
      'primary',
      'secretKey',
      'default'
    );
    expect(revealed).toEqual({ value: 'secret-key-001' });
  });

  it('允许编辑未填写可选 API Key 的 Ollama 凭据', async () => {
    const store = createMainByokSecretsService({ now: () => 1600 });
    await store.createCredentialPayload('ollama', 'local-runtime', {
      baseUrl: 'http://localhost:11434',
    }, { profileId: 'default' });

    await expect(
      store.revealCredentialField('ollama', 'local-runtime', 'apiKey', 'default')
    ).resolves.toEqual({ value: '' });
    await expect(
      store.revealCredentialField('ollama', 'local-runtime', 'baseUrl', 'default')
    ).resolves.toEqual({ value: 'http://localhost:11434' });
  });

  it('Ollama 必填字段缺失时仍拒绝读取', async () => {
    const store = createMainByokSecretsService({ now: () => 1650 });
    await store.createCredentialPayload('ollama', 'missing-base-url', {
      apiKey: 'optional-test-key',
    }, { profileId: 'default' });

    await expect(
      store.revealCredentialField('ollama', 'missing-base-url', 'baseUrl', 'default')
    ).rejects.toMatchObject({ code: 'not_found' });
  });

  it('拒绝新增覆盖同 ID 凭据，并保留原有秘密', async () => {
    const store = createMainByokSecretsService({ now: () => 1800 });

    await store.createCredentialPayload('openai', 'credential-a', {
      apiKey: 'original-secret',
    }, { profileId: 'default' });

    await expect(
      store.createCredentialPayload('openai', 'credential-a', {
        apiKey: 'replacement-secret',
      }, { profileId: 'default' })
    ).rejects.toMatchObject({ code: 'already_exists' });
    await expect(
      store.revealCredentialField('openai', 'credential-a', 'apiKey', 'default')
    ).resolves.toEqual({ value: 'original-secret' });
  });

  it('并发新增同一 ID 时仅允许一个写入成功', async () => {
    const store = createMainByokSecretsService({ now: () => 1850 });
    const results = await Promise.allSettled([
      store.createCredentialPayload('openai', 'credential-race', {
        apiKey: 'secret-first',
      }, { profileId: 'default' }),
      store.createCredentialPayload('openai', 'credential-race', {
        apiKey: 'secret-second',
      }, { profileId: 'default' }),
    ]);

    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(
      1
    );
    expect(results.filter(result => result.status === 'rejected')).toHaveLength(
      1
    );
    await expect(
      store.listCredentialSummaries('openai', 'default')
    ).resolves.toHaveLength(1);
  });

  it('编辑只能更新已存在的精确凭据，不会隐式创建其他 ID', async () => {
    const store = createMainByokSecretsService({ now: () => 1900 });
    await store.createCredentialPayload('tencent-asr', 'account-a', {
      appId: '1001',
      secretId: 'secret-id-a',
      secretKey: 'secret-key-a',
    }, { profileId: 'default' });
    await store.createCredentialPayload('tencent-asr', 'account-b', {
      appId: '2001',
      secretId: 'secret-id-c',
      secretKey: 'secret-key-c',
    }, { profileId: 'default' });
    await store.setLastUsedCredentialId('tencent-asr', 'account-b', 'default');

    await store.updateCredentialPayload('tencent-asr', 'account-a', {
      appId: '1002',
      secretId: 'secret-id-b',
      secretKey: 'secret-key-b',
    }, { profileId: 'default' });
    await expect(
      store.updateCredentialPayload('tencent-asr', 'missing-account', {
        appId: '9999',
      }, { profileId: 'default' })
    ).rejects.toMatchObject({ code: 'not_found' });

    await expect(
      store.revealCredentialField('tencent-asr', 'account-a', 'appId', 'default')
    ).resolves.toEqual({ value: '1002' });
    await expect(
      store.getLastUsedCredentialId('tencent-asr', 'default')
    ).resolves.toBe('account-b');
    await expect(
      store.listCredentialSummaries('tencent-asr', 'default')
    ).resolves.toHaveLength(2);
  });

  it('migrates v1 credentials and ignores its former active-profile field', async () => {
    persistedFile = Buffer.from(
      JSON.stringify({
        version: 1,
        activeProfileId: 'default',
        profiles: {
          default: {
            providers: {
              openai: {
                byokKeys: {
                  primary: {
                    value: 'sk-v1',
                    createdAt: 12,
                    updatedAt: 34,
                  },
                },
                lastUsedKeyId: 'primary',
              },
            },
          },
        },
      }),
      'utf8'
    ).toString('base64');
    const store = createMainByokSecretsService();

    const state = await store.loadState();
    expect(state.schemaVersion).toBe(3);
    expect(state).not.toHaveProperty('activeProfileId');
    expect(
      state.profiles.default.providers.openai.byokCredentials.primary.payload
    ).toEqual({ apiKey: 'sk-v1' });
    expect(state.profiles.default.providers.openai.lastUsedCredentialId).toBe(
      'primary'
    );
  });

  it('migrates v2 profiles and credentials while ignoring stored active profile', async () => {
    persistedFile = Buffer.from(
      JSON.stringify({
        schemaVersion: 2,
        activeProfileId: 'work',
        profiles: {
          default: {
            providers: {
              openai: {
                byokCredentials: {
                  primary: {
                    payload: { apiKey: 'default-secret' },
                    createdAt: 10,
                    updatedAt: 11,
                  },
                },
              },
            },
          },
          work: {
            providers: {
              ollama: {
                byokCredentials: {
                  local: {
                    payload: { baseUrl: 'http://localhost:11434' },
                    createdAt: 20,
                    updatedAt: 21,
                  },
                },
              },
            },
          },
        },
      }),
      'utf8'
    ).toString('base64');
    const store = createMainByokSecretsService();

    const state = await store.loadState();

    expect(state.schemaVersion).toBe(3);
    expect(state).not.toHaveProperty('activeProfileId');
    expect(Object.keys(state.profiles)).toEqual(['default', 'work']);
    expect(
      state.profiles.default.providers.openai.byokCredentials.primary.payload
    ).toEqual({ apiKey: 'default-secret' });
    expect(
      state.profiles.work.providers.ollama.byokCredentials.local.payload
    ).toEqual({ baseUrl: 'http://localhost:11434' });
  });

  it('maps legacy custom provider bucket to ollama on load', async () => {
    persistedFile = Buffer.from(
      JSON.stringify({
        schemaVersion: 2,
        activeProfileId: 'default',
        profiles: {
          default: {
            providers: {
              custom: {
                byokCredentials: {
                  default: {
                    payload: {
                      apiKey: 'legacy-token',
                      baseUrl: 'http://localhost:11434',
                    },
                    createdAt: 10,
                    updatedAt: 11,
                  },
                },
                lastUsedCredentialId: 'default',
              },
            },
          },
        },
      }),
      'utf8'
    ).toString('base64');
    const store = createMainByokSecretsService();

    const summaries = await store.listCredentialSummaries('ollama', 'default');
    expect(summaries).toHaveLength(1);
    expect(summaries[0]?.credentialId).toBe('default');
    expect(await store.getLastUsedCredentialId('ollama', 'default')).toBe('default');
  });

  it('manages available profiles without an active-profile API', async () => {
    const store = createMainByokSecretsService();
    await store.addProfile('work');

    expect(await store.listProfiles()).toEqual(
      expect.arrayContaining(['default', 'work'])
    );
    expect(store).not.toHaveProperty('getActiveProfile');
    expect(store).not.toHaveProperty('switchActiveProfile');
  });

  it('renames a profile without changing its stored credentials', async () => {
    const store = createMainByokSecretsService();
    await store.addProfile('work');
    await store.createCredentialPayload(
      'ollama',
      'local',
      { baseUrl: 'http://localhost:11434' },
      { profileId: 'work' }
    );

    await store.renameProfile('work', 'work-renamed');

    expect(await store.listProfiles()).toEqual(
      expect.arrayContaining(['default', 'work-renamed'])
    );
    await expect(
      store.listCredentialSummaries('ollama', 'work-renamed')
    ).resolves.toHaveLength(1);
  });

  it('allows renaming the default profile without recording active state', async () => {
    const store = createMainByokSecretsService();

    await store.renameProfile('default', 'personal');

    expect(await store.listProfiles()).toEqual(
      expect.arrayContaining(['default', 'personal'])
    );
    expect(await store.loadState()).not.toHaveProperty('activeProfileId');
  });

  it('writes and preserves lastVerifiedAt metadata', async () => {
    const store = createMainByokSecretsService({ now: () => 2000 });

    await store.createCredentialPayload('ollama', 'lab', {
      apiKey: 'token-1',
    }, {
      lastVerifiedAt: 1999,
      profileId: 'default',
    });
    const first = await store.listCredentialSummaries('ollama', 'default');
    expect(first[0]?.lastVerifiedAt).toBe(1999);

    await store.updateCredentialPayload('ollama', 'lab', {
      apiKey: 'token-2',
    }, { profileId: 'default' });
    const second = await store.listCredentialSummaries('ollama', 'default');
    expect(second[0]?.lastVerifiedAt).toBe(1999);
  });

  it('persists last used credential selection by provider and profile', async () => {
    const store = createMainByokSecretsService({ now: () => 4000 });
    await store.createCredentialPayload('ollama', 'alpha', {
      apiKey: 'token-alpha',
    }, { profileId: 'default' });
    await store.createCredentialPayload('ollama', 'beta', {
      apiKey: 'token-beta',
    }, { profileId: 'default' });

    expect(await store.getLastUsedCredentialId('ollama', 'default')).toBe('beta');

    await store.setLastUsedCredentialId('ollama', 'alpha', 'default');
    expect(await store.getLastUsedCredentialId('ollama', 'default')).toBe('alpha');

    await store.removeCredential('ollama', 'alpha', 'default');
    expect(await store.getLastUsedCredentialId('ollama', 'default')).toBe('beta');

    await store.removeCredential('ollama', 'beta', 'default');
    expect(await store.getLastUsedCredentialId('ollama', 'default')).toBeNull();
  });

  it('loads profile provider snapshots in a single read', async () => {
    const store = createMainByokSecretsService({ now: () => 5000 });
    await store.createCredentialPayload('openai', 'alpha', {
      apiKey: 'sk-alpha',
    }, { profileId: 'default' });
    await store.createCredentialPayload('ollama', 'default', {
      apiKey: 'token-1',
    }, { profileId: 'default' });
    await store.setLastUsedCredentialId('openai', 'alpha', 'default');

    const snapshots = await store.listProfileProviderSnapshots('default');
    expect(snapshots).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          providerId: 'openai',
          lastUsedCredentialId: 'alpha',
          credentialSummaries: [
            expect.objectContaining({
              credentialId: 'alpha',
            }),
          ],
        }),
        expect.objectContaining({
          providerId: 'ollama',
          lastUsedCredentialId: 'default',
          credentialSummaries: [
            expect.objectContaining({
              credentialId: 'default',
            }),
          ],
        }),
      ])
    );
  });

  it('logs profile and provider list when loading provider snapshots', async () => {
    const logger = createMockLogger();
    const store = createMainByokSecretsService({ logger, now: () => 5100 });
    await store.createCredentialPayload('ollama', 'default', {
      apiKey: 'token-1',
    }, { profileId: 'default' });

    await store.listProfiles();
    await store.listProfileProviderSnapshots('default');

    expect(logger.info).toHaveBeenCalledWith(
      '[byok-secrets] operation ok',
      expect.objectContaining({
        op: 'listProfiles',
        profileCount: 1,
        profileIds: ['default'],
        ok: true,
      })
    );
    expect(logger.info).toHaveBeenCalledWith(
      '[byok-secrets] operation ok',
      expect.objectContaining({
        op: 'listProfileProviderSnapshots',
        profileId: 'default',
        providerCount: 1,
        providerIds: ['ollama'],
        ok: true,
      })
    );
  });

  it('throws encryption_unavailable when safeStorage cannot encrypt', async () => {
    isEncryptionAvailableMock.mockReturnValue(false);
    const store = createMainByokSecretsService();

    await expect(store.loadState()).rejects.toMatchObject({
      code: 'encryption_unavailable',
    } satisfies Partial<ByokSecretsStoreError>);
  });

  it('never logs secret value', async () => {
    const logger = createMockLogger();
    const store = createMainByokSecretsService({
      logger,
      now: () => 3000,
    });
    await store.createCredentialPayload('openai', 'primary', {
      apiKey: 'sk-live-keep-hidden',
    }, { profileId: 'default' });

    const logPayloads = logger.info.mock.calls
      .concat(logger.warn.mock.calls)
      .map(item => JSON.stringify(item));
    expect(logPayloads.join('|')).not.toContain('sk-live-keep-hidden');
  });
});
