// Unit tests for BYOK secrets preload API bridge.
import { describe, expect, it, vi } from 'vitest';
import { BYOK_SECRETS_IPC_CHANNELS } from 'shared/secrets/ipc';
import { createByokSecretsAPI } from '../byokSecretsAPI';

let invokeMock: ReturnType<typeof vi.fn>;

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: (...args: unknown[]) => invokeMock(...args),
  },
}));

describe('createByokSecretsAPI', () => {
  it('不再暴露可覆盖既有凭据的旧 upsert 写入口', () => {
    const api = createByokSecretsAPI();

    expect(api).not.toHaveProperty('upsertKey');
    expect(BYOK_SECRETS_IPC_CHANNELS).not.toHaveProperty('upsertKey');
    expect(api).not.toHaveProperty('listKeys');
    expect(api).not.toHaveProperty('deleteKey');
    expect(api).not.toHaveProperty('revealOnce');
    expect(api).not.toHaveProperty('getLastUsedKeyId');
    expect(api).not.toHaveProperty('setLastUsedKeyId');
    expect(BYOK_SECRETS_IPC_CHANNELS).not.toHaveProperty('listKeys');
    expect(BYOK_SECRETS_IPC_CHANNELS).not.toHaveProperty('deleteKey');
    expect(BYOK_SECRETS_IPC_CHANNELS).not.toHaveProperty('revealOnce');
  });

  it('does not expose a second active-profile selection API', () => {
    const api = createByokSecretsAPI();

    expect(api).not.toHaveProperty('getActiveProfileId');
    expect(api).not.toHaveProperty('setActiveProfileId');
    expect(BYOK_SECRETS_IPC_CHANNELS).not.toHaveProperty('getActiveProfileId');
    expect(BYOK_SECRETS_IPC_CHANNELS).not.toHaveProperty('setActiveProfileId');
  });

  it('forwards byok secret operations through IPC', async () => {
    invokeMock = vi.fn().mockResolvedValue(undefined);
    const api = createByokSecretsAPI();

    await api.listCredentialSummaries('openai', 'default');
    await api.createCredentialPayload(
      'openai',
      'primary',
      { apiKey: 'sk' },
      { label: 'prod' },
      'default'
    );
    await api.updateCredentialPayload(
      'openai',
      'primary',
      { apiKey: 'sk-new' },
      { label: 'prod' },
      'default'
    );
    await api.revealCredentialField(
      'openai',
      'primary',
      'apiKey',
      'default'
    );
    await api.resolveAiRuntimeCredential(
      'openai',
      'primary',
      'https://legacy.example/v1',
      'default'
    );
    await api.removeCredential('openai', 'primary', 'default');
    await api.readDefaultCredentialValue('openai', 'primary', 'default');
    await api.getLastUsedCredentialId('openai', 'default');
    await api.setLastUsedCredentialId('openai', 'primary', 'default');
    await api.listProfileProviderSnapshots('default');
    await api.listProfiles();
    await api.createProfile('work');
    await api.renameProfile('work', 'work-2');
    await api.deleteProfile('work');

    expect(invokeMock).toHaveBeenCalledWith(
      BYOK_SECRETS_IPC_CHANNELS.listCredentialSummaries,
      'openai',
      'default'
    );
    expect(invokeMock).toHaveBeenCalledWith(
      BYOK_SECRETS_IPC_CHANNELS.createCredentialPayload,
      'openai',
      'primary',
      { apiKey: 'sk' },
      { label: 'prod' },
      'default'
    );
    expect(invokeMock).toHaveBeenCalledWith(
      BYOK_SECRETS_IPC_CHANNELS.updateCredentialPayload,
      'openai',
      'primary',
      { apiKey: 'sk-new' },
      { label: 'prod' },
      'default'
    );
    expect(invokeMock).toHaveBeenCalledWith(
      BYOK_SECRETS_IPC_CHANNELS.revealCredentialField,
      'openai',
      'primary',
      'apiKey',
      'default'
    );
    expect(invokeMock).toHaveBeenCalledWith(
      BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential,
      'openai',
      'primary',
      'https://legacy.example/v1',
      'default'
    );
    expect(invokeMock).toHaveBeenCalledWith(
      BYOK_SECRETS_IPC_CHANNELS.removeCredential,
      'openai',
      'primary',
      'default'
    );
    expect(invokeMock).toHaveBeenCalledWith(
      BYOK_SECRETS_IPC_CHANNELS.readDefaultCredentialValue,
      'openai',
      'primary',
      'default'
    );
    expect(invokeMock).toHaveBeenCalledWith(
      BYOK_SECRETS_IPC_CHANNELS.getLastUsedCredentialId,
      'openai',
      'default'
    );
    expect(invokeMock).toHaveBeenCalledWith(
      BYOK_SECRETS_IPC_CHANNELS.setLastUsedCredentialId,
      'openai',
      'primary',
      'default'
    );
    expect(invokeMock).toHaveBeenCalledWith(
      BYOK_SECRETS_IPC_CHANNELS.listProfileProviderSnapshots,
      'default'
    );
    expect(invokeMock).toHaveBeenCalledWith(
      BYOK_SECRETS_IPC_CHANNELS.listProfiles
    );
    expect(invokeMock).toHaveBeenCalledWith(
      BYOK_SECRETS_IPC_CHANNELS.createProfile,
      'work'
    );
    expect(invokeMock).toHaveBeenCalledWith(
      BYOK_SECRETS_IPC_CHANNELS.renameProfile,
      'work',
      'work-2'
    );
    expect(invokeMock).toHaveBeenCalledWith(
      BYOK_SECRETS_IPC_CHANNELS.deleteProfile,
      'work'
    );
  });
});
