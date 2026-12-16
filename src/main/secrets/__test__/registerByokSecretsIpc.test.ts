// Unit tests for BYOK secrets IPC handler registration.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BYOK_SECRETS_IPC_CHANNELS } from 'shared/secrets/ipc';
import { registerByokSecretsIpc } from '../registerByokSecretsIpc';

const handlers = new Map<string, (...args: unknown[]) => unknown>();

const serviceMock = {
  listCredentialSummaries: vi.fn(),
  createCredentialPayload: vi.fn(),
  updateCredentialPayload: vi.fn(),
  revealCredentialField: vi.fn(),
  resolveAiRuntimeCredential: vi.fn(),
  resolveProviderRuntimeCredential: vi.fn(),
  removeCredential: vi.fn(),
  readDefaultCredentialValue: vi.fn(),
  getLastUsedCredentialId: vi.fn(),
  setLastUsedCredentialId: vi.fn(),
  listProfileProviderSnapshots: vi.fn(),
  listProfiles: vi.fn(),
  addProfile: vi.fn(),
  renameProfile: vi.fn(),
  removeProfile: vi.fn(),
};

vi.mock('electron', () => ({
  ipcMain: {
    handle: (channel: string, handler: (...args: unknown[]) => unknown) => {
      handlers.set(channel, handler);
    },
  },
}));

vi.mock('../mainByokSecretsService', () => ({
  createMainByokSecretsService: () => serviceMock,
}));

describe('registerByokSecretsIpc', () => {
  beforeEach(() => {
    serviceMock.listCredentialSummaries.mockResolvedValue([
      {
        credentialId: 'primary',
        label: 'prod',
        displayMask: '****abcd',
        createdAt: 1,
        updatedAt: 2,
        lastVerifiedAt: 3,
      },
    ]);
    serviceMock.createCredentialPayload.mockResolvedValue(undefined);
    serviceMock.updateCredentialPayload.mockResolvedValue(undefined);
    serviceMock.revealCredentialField.mockResolvedValue({
      value: 'sk-live-secret',
    });
    serviceMock.resolveAiRuntimeCredential.mockResolvedValue({
      apiKey: 'sk-live-secret',
      baseUrl: 'https://openai.example/v1',
    });
    serviceMock.resolveProviderRuntimeCredential.mockResolvedValue({
      credentialFields: { keyId: 'fixture-id', signingSecret: 'fixture-secret' },
      baseUrl: 'https://fixture.example/v1',
    });
    serviceMock.removeCredential.mockResolvedValue(undefined);
    serviceMock.readDefaultCredentialValue.mockResolvedValue({
      value: 'sk-live-secret',
    });
    serviceMock.getLastUsedCredentialId.mockResolvedValue('primary');
    serviceMock.setLastUsedCredentialId.mockResolvedValue(undefined);
    serviceMock.listProfileProviderSnapshots.mockResolvedValue([]);
    serviceMock.listProfiles.mockResolvedValue(['default']);
    serviceMock.addProfile.mockResolvedValue(undefined);
    serviceMock.renameProfile.mockResolvedValue(undefined);
    serviceMock.removeProfile.mockResolvedValue(undefined);
    registerByokSecretsIpc();
  });

  afterEach(() => {
    handlers.clear();
    vi.clearAllMocks();
  });

  it('does not register the legacy overwrite-capable BYOK write channel', () => {
    expect(handlers.has('byok-secrets:upsert-key')).toBe(false);
  });

  it('requires an explicit profile for credential reads and exposes no active-profile IPC', async () => {
    const listHandler = handlers.get(
      BYOK_SECRETS_IPC_CHANNELS.listCredentialSummaries
    );

    await expect(listHandler?.({}, 'openai')).rejects.toMatchObject({
      code: 'invalid_args',
    });
    expect(serviceMock.listCredentialSummaries).not.toHaveBeenCalled();
    expect(BYOK_SECRETS_IPC_CHANNELS).not.toHaveProperty('getActiveProfileId');
    expect(BYOK_SECRETS_IPC_CHANNELS).not.toHaveProperty('setActiveProfileId');
  });

  it('supports listCredentialSummaries and revealCredentialField', async () => {
    const listHandler = handlers.get(
      BYOK_SECRETS_IPC_CHANNELS.listCredentialSummaries
    );
    const revealHandler = handlers.get(
      BYOK_SECRETS_IPC_CHANNELS.revealCredentialField
    );
    const listResult = await listHandler?.({}, 'openai', 'default');
    const revealResult = await revealHandler?.(
      {},
      'openai',
      'primary',
      'apiKey',
      'default'
    );

    expect(serviceMock.listCredentialSummaries).toHaveBeenCalledWith(
      'openai',
      'default'
    );
    expect(serviceMock.revealCredentialField).toHaveBeenCalledWith(
      'openai',
      'primary',
      'apiKey',
      'default'
    );
    expect(listResult).toEqual([
      {
        credentialId: 'primary',
        label: 'prod',
        displayMask: '****abcd',
        createdAt: 1,
        updatedAt: 2,
        lastVerifiedAt: 3,
      },
    ]);
    expect(revealResult).toEqual({ value: 'sk-live-secret' });
  });

  it('按冻结的凭据引用解析 AI 运行参数，并只把旧地址作为一次性迁移输入', async () => {
    const handler = handlers.get(
      BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential
    );
    const result = await handler?.(
      {},
      'openai',
      'primary',
      'https://legacy.example/v1',
      'profile-a'
    );

    expect(serviceMock.resolveAiRuntimeCredential).toHaveBeenCalledWith(
      'openai',
      'primary',
      'https://legacy.example/v1',
      'profile-a'
    );
    expect(result).toEqual({
      apiKey: 'sk-live-secret',
      baseUrl: 'https://openai.example/v1',
    });
  });

  it('按冻结的凭据引用解析 Provider 声明的多字段运行凭据', async () => {
    const handler = handlers.get(
      'byok-secrets:resolve-provider-runtime-credential'
    );
    const result = await handler?.(
      {},
      'fixture-provider',
      'credential-a',
      'https://legacy.example/v1',
      'profile-a'
    );

    expect(serviceMock.resolveProviderRuntimeCredential).toHaveBeenCalledWith(
      'fixture-provider',
      'credential-a',
      'https://legacy.example/v1',
      'profile-a'
    );
    expect(result).toEqual({
      credentialFields: {
        keyId: 'fixture-id',
        signingSecret: 'fixture-secret',
      },
      baseUrl: 'https://fixture.example/v1',
    });
  });

  it('删除、复制与最近选择均走凭据语义的专用 IPC', async () => {
    const removeHandler = handlers.get(
      BYOK_SECRETS_IPC_CHANNELS.removeCredential
    );
    const copyHandler = handlers.get(
      BYOK_SECRETS_IPC_CHANNELS.readDefaultCredentialValue
    );
    const getHandler = handlers.get(
      BYOK_SECRETS_IPC_CHANNELS.getLastUsedCredentialId
    );
    const setHandler = handlers.get(
      BYOK_SECRETS_IPC_CHANNELS.setLastUsedCredentialId
    );

    const selected = await getHandler?.({}, 'openai', 'default');
    await removeHandler?.({}, 'openai', 'primary', 'default');
    const copied = await copyHandler?.({}, 'openai', 'primary', 'default');
    await setHandler?.({}, 'openai', 'primary', 'default');

    expect(selected).toBe('primary');
    expect(serviceMock.removeCredential).toHaveBeenCalledWith(
      'openai',
      'primary',
      'default'
    );
    expect(copied).toEqual({ value: 'sk-live-secret' });
    expect(serviceMock.getLastUsedCredentialId).toHaveBeenCalledWith(
      'openai',
      'default'
    );
    expect(serviceMock.setLastUsedCredentialId).toHaveBeenCalledWith(
      'openai',
      'primary',
      'default'
    );
  });

  it('lists provider snapshots for a profile in one call', async () => {
    serviceMock.listProfileProviderSnapshots.mockResolvedValue([
      {
        providerId: 'ollama',
        lastUsedCredentialId: 'default',
        credentialSummaries: [
          {
            credentialId: 'default',
            displayMask: '****1234',
            createdAt: 1,
            updatedAt: 2,
          },
        ],
      },
    ]);
    const handler = handlers.get(
      BYOK_SECRETS_IPC_CHANNELS.listProfileProviderSnapshots
    );
    const result = await handler?.({}, 'default');
    expect(serviceMock.listProfileProviderSnapshots).toHaveBeenCalledWith(
      'default'
    );
    expect(result).toEqual([
      {
        providerId: 'ollama',
        lastUsedCredentialId: 'default',
        credentialSummaries: [
          {
            credentialId: 'default',
            displayMask: '****1234',
            createdAt: 1,
            updatedAt: 2,
          },
        ],
      },
    ]);
  });

  it('supports profile create/rename/delete operations', async () => {
    const createHandler = handlers.get(BYOK_SECRETS_IPC_CHANNELS.createProfile);
    const renameHandler = handlers.get(BYOK_SECRETS_IPC_CHANNELS.renameProfile);
    const deleteHandler = handlers.get(BYOK_SECRETS_IPC_CHANNELS.deleteProfile);

    await createHandler?.({}, 'work');
    await renameHandler?.({}, 'work', 'work-2');
    await deleteHandler?.({}, 'work-2');

    expect(serviceMock.addProfile).toHaveBeenCalledWith('work');
    expect(serviceMock.renameProfile).toHaveBeenCalledWith('work', 'work-2');
    expect(serviceMock.removeProfile).toHaveBeenCalledWith('work-2');
  });
});
