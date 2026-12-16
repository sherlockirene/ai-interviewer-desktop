import { describe, expect, it, vi } from 'vitest';

import {
  createAvailableProviderRemovalHandler,
  deleteAllByokCredentialsForProvider,
  mergeAvailableAiProviders,
} from '../byokProviderStateFns';

describe('mergeAvailableAiProviders', () => {
  it('keeps existing providers when byok snapshot is temporarily empty', () => {
    const merged = mergeAvailableAiProviders({
      currentAvailableProviders: ['openai', 'ollama'],
      serverManagedProviders: ['ollama'],
      byokProviders: [],
    });

    expect(merged.sort()).toEqual(['ollama', 'openai']);
  });

  it('adds new byok providers into current list', () => {
    const merged = mergeAvailableAiProviders({
      currentAvailableProviders: ['ollama'],
      serverManagedProviders: ['ollama'],
      byokProviders: ['openai'],
    });

    expect(merged.sort()).toEqual(['ollama', 'openai']);
  });

  it('rebuilds providers from snapshot when profile switches', () => {
    const merged = mergeAvailableAiProviders({
      currentAvailableProviders: ['openai', 'ollama'],
      serverManagedProviders: ['ollama'],
      byokProviders: [],
      resetToSnapshot: true,
    });

    expect(merged).toEqual(['ollama']);
  });
});

describe('deleteAllByokCredentialsForProvider', () => {
  it('deletes every credential summary for provider in current profile', async () => {
    const listCredentialSummaries = vi.fn().mockResolvedValue([
      { credentialId: 'k1' },
      { credentialId: 'k2' },
    ]);
    const removeCredential = vi.fn().mockResolvedValue(undefined);

    await deleteAllByokCredentialsForProvider({
      providerId: 'ollama',
      profileId: 'default',
      byokSecretsApi: {
        listCredentialSummaries,
        removeCredential,
      } as never,
    });

    expect(listCredentialSummaries).toHaveBeenCalledWith('ollama', 'default');
    expect(removeCredential).toHaveBeenNthCalledWith(
      1,
      'ollama',
      'k1',
      'default'
    );
    expect(removeCredential).toHaveBeenNthCalledWith(
      2,
      'ollama',
      'k2',
      'default'
    );
  });

  it('每条凭据成功删除后立即回调，失败时仅报告已成功删除的凭据', async () => {
    const listCredentialSummaries = vi.fn().mockResolvedValue([
      { credentialId: 'k1' },
      { credentialId: 'k2' },
    ]);
    const removeCredential = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('secure store unavailable'));
    const onCredentialDeleted = vi.fn();

    await expect(
      deleteAllByokCredentialsForProvider({
        providerId: 'ollama',
        profileId: 'default',
        byokSecretsApi: { listCredentialSummaries, removeCredential } as never,
        onCredentialDeleted,
      })
    ).rejects.toThrow('secure store unavailable');

    expect(onCredentialDeleted).toHaveBeenCalledOnce();
    expect(onCredentialDeleted).toHaveBeenCalledWith('k1');
    expect(removeCredential).toHaveBeenCalledTimes(2);
  });

  it('缺少安全凭据接口时显式失败，不当作已删除', async () => {
    await expect(
      deleteAllByokCredentialsForProvider({
        providerId: 'ollama',
        profileId: 'default',
      })
    ).rejects.toThrow('byok_secrets_unavailable');
  });
});

describe('createAvailableProviderRemovalHandler', () => {
  it('删除 BYOK 凭据后清理路由引用并刷新摘要', async () => {
    const listCredentialSummaries = vi
      .fn()
      .mockResolvedValue([{ credentialId: 'key-a' }]);
    const removeCredential = vi.fn().mockResolvedValue(undefined);
    const onCredentialDeleted = vi.fn();
    const onAvailableProviderRemove = vi.fn();
    const onByokKeysRefresh = vi.fn();
    const remove = createAvailableProviderRemovalHandler({
      /** 中文：测试同时具备 BYOK 与 Server 的 Provider。 */
      sourceCapabilities: { ollama: { byok: true, server: true } },
      /** 中文：测试当前档案下已有一条可删除的 BYOK 凭据。 */
      keySummaries: { ollama: [{ credentialId: 'key-a' }] },
      /** 中文：删除仅限当前凭据档案。 */
      profileId: 'profile-a',
      /** 中文：模拟安全凭据仓库。 */
      byokSecretsApi: { listCredentialSummaries, removeCredential } as never,
      /** 中文：模拟用户确认删除。 */
      confirmRemoval: () => true,
      onCredentialDeleted,
      onAvailableProviderRemove,
      onByokKeysRefresh,
    });

    await remove('ollama');

    expect(removeCredential).toHaveBeenCalledWith(
      'ollama',
      'key-a',
      'profile-a'
    );
    expect(onCredentialDeleted).toHaveBeenCalledWith(
      'ollama',
      'profile-a',
      'key-a'
    );
    expect(onAvailableProviderRemove).toHaveBeenCalledWith('ollama');
    expect(onByokKeysRefresh).toHaveBeenCalledOnce();
  });

  it('无 BYOK 凭据且仍有 Server 能力时不触发移除', async () => {
    const onAvailableProviderRemove = vi.fn();
    const onByokKeysRefresh = vi.fn();
    const remove = createAvailableProviderRemovalHandler({
      /** 中文：测试只提供 Server 能力的 Provider。 */
      sourceCapabilities: { ollama: { byok: false, server: true } },
      /** 中文：当前档案下没有 BYOK 凭据。 */
      keySummaries: { ollama: [] },
      profileId: 'profile-a',
      onAvailableProviderRemove,
      onByokKeysRefresh,
      onCredentialDeleted: vi.fn(),
    });

    await remove('ollama');

    expect(onAvailableProviderRemove).not.toHaveBeenCalled();
    expect(onByokKeysRefresh).not.toHaveBeenCalled();
  });

  it('部分删除失败时刷新凭据摘要并保留错误', async () => {
    const listCredentialSummaries = vi
      .fn()
      .mockResolvedValue([{ credentialId: 'key-a' }]);
    const removeCredential = vi
      .fn()
      .mockRejectedValue(new Error('secure store unavailable'));
    const onAvailableProviderRemove = vi.fn();
    const onByokKeysRefresh = vi.fn();
    const remove = createAvailableProviderRemovalHandler({
      /** 中文：测试凭据存在且没有 Server 兜底的 Provider。 */
      sourceCapabilities: { ollama: { byok: true, server: false } },
      keySummaries: { ollama: [{ credentialId: 'key-a' }] },
      profileId: 'profile-a',
      byokSecretsApi: { listCredentialSummaries, removeCredential } as never,
      confirmRemoval: () => true,
      onCredentialDeleted: vi.fn(),
      onAvailableProviderRemove,
      onByokKeysRefresh,
    });

    await expect(remove('ollama')).rejects.toThrow('secure store unavailable');

    expect(onByokKeysRefresh).toHaveBeenCalledOnce();
    expect(onAvailableProviderRemove).not.toHaveBeenCalled();
  });
});
