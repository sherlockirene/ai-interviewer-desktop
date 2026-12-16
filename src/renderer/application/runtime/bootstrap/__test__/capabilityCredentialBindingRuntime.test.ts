import { describe, expect, it, vi } from 'vitest';

import {
  createCapabilityBinding,
  type CapabilityBinding,
} from 'shared/capabilities/capabilitySelection';
import type { MigratedCapabilityBindingReferences } from 'shared/capabilities/capabilitySelectionMigration';
import { migrateLegacyByokCredentialReferences } from '../capabilityCredentialBindingRuntime';

const legacyBinding = (input: {
  bindingId: string;
  domain: 'ai' | 'embedding';
  providerId: string;
  serviceId: string;
  credentialProfileId: string;
  modelId: string;
}): CapabilityBinding =>
  ({
    ...input,
    source: 'byok',
    validation: 'valid',
  }) as unknown as CapabilityBinding;

describe('迁移旧 BYOK 能力绑定的凭据引用', () => {
  it('按旧 Binding 档案和 Provider 恢复凭据，并一次性重映射域与任务选择', async () => {
    const aiBinding = legacyBinding({
      bindingId: 'old-ai-binding',
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      credentialProfileId: 'profile-ai',
      modelId: 'gpt-4o-mini',
    });
    const embeddingBinding = legacyBinding({
      bindingId: 'old-embedding-binding',
      domain: 'embedding',
      providerId: 'ollama',
      serviceId: 'embedding',
      credentialProfileId: 'profile-embedding',
      modelId: 'embeddinggemma:latest',
    });
    const applyMigration = vi.fn(
      (_migration: MigratedCapabilityBindingReferences) => undefined
    );
    const listProfileProviderSnapshots = vi.fn(async (profileId: string) =>
      profileId === 'profile-ai'
        ? [
            {
              providerId: 'openai',
              lastUsedCredentialId: 'openai-key',
              credentialSummaries: [
                {
                  credentialId: 'openai-key',
                  displayMask: 'sk-…',
                  createdAt: 1,
                  updatedAt: 1,
                },
              ],
            },
            {
              providerId: 'ollama',
              lastUsedCredentialId: 'wrong-profile-key',
              credentialSummaries: [
                {
                  credentialId: 'wrong-profile-key',
                  displayMask: 'sk-…',
                  createdAt: 1,
                  updatedAt: 1,
                },
              ],
            },
          ]
        : [
            {
              providerId: 'ollama',
              lastUsedCredentialId: 'embedding-key',
              credentialSummaries: [
                {
                  credentialId: 'embedding-key',
                  displayMask: 'sk-…',
                  createdAt: 1,
                  updatedAt: 1,
                },
              ],
            },
          ]
    );

    await migrateLegacyByokCredentialReferences({
      byokActiveProfileId: 'unrelated-active-profile',
      selectionByDomain: {
        ai: {
          domain: 'ai',
          bindingId: aiBinding.bindingId,
          modelId: aiBinding.modelId,
        },
        embedding: {
          domain: 'embedding',
          bindingId: embeddingBinding.bindingId,
          modelId: embeddingBinding.modelId,
        },
      },
      selectionByTask: {
        qa: { domain: 'ai', bindingId: aiBinding.bindingId },
      },
      bindingsById: {
        [aiBinding.bindingId]: aiBinding,
        [embeddingBinding.bindingId]: embeddingBinding,
      },
      listProfileProviderSnapshots,
      applyMigration,
    });

    expect(listProfileProviderSnapshots).toHaveBeenNthCalledWith(1, 'profile-ai');
    expect(listProfileProviderSnapshots).toHaveBeenNthCalledWith(
      2,
      'profile-embedding'
    );
    expect(applyMigration).toHaveBeenCalledOnce();
    const migrated = applyMigration.mock.calls[0]?.[0];
    const migratedAi = Object.values(migrated.bindingsById).find(
      binding => binding.domain === 'ai'
    );
    const migratedEmbedding = Object.values(migrated.bindingsById).find(
      binding => binding.domain === 'embedding'
    );
    expect(migratedAi).toMatchObject({
      secretsProfileId: 'profile-ai',
      credentialId: 'openai-key',
      modelId: 'gpt-4o-mini',
    });
    expect(migratedEmbedding).toMatchObject({
      secretsProfileId: 'profile-embedding',
      credentialId: 'embedding-key',
      modelId: 'embeddinggemma:latest',
    });
    expect(migrated.selectionByDomain.ai?.bindingId).toBe(
      migratedAi?.bindingId
    );
    expect(migrated.selectionByDomain.embedding?.bindingId).toBe(
      migratedEmbedding?.bindingId
    );
    expect(migrated.selectionByTask.qa?.bindingId).toBe(migratedAi?.bindingId);
  });

  it('已冻结凭据、Server 路由不读取凭据目录，也不改写', async () => {
    const frozen = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'selected-key',
      modelId: 'gpt-4o-mini',
      validation: 'valid',
    });
    const server = createCapabilityBinding({
      domain: 'embedding',
      providerId: 'aliyun',
      serviceId: 'embedding',
      source: 'server',
      validation: 'valid',
    });
    const applyMigration = vi.fn(
      (_migration: MigratedCapabilityBindingReferences) => undefined
    );
    const listProfileProviderSnapshots = vi.fn(async () => []);

    await migrateLegacyByokCredentialReferences({
      byokActiveProfileId: 'profile-a',
      selectionByDomain: {
        ai: { domain: 'ai', bindingId: frozen.bindingId },
        embedding: { domain: 'embedding', bindingId: server.bindingId },
      },
      selectionByTask: {},
      bindingsById: {
        [frozen.bindingId]: frozen,
        [server.bindingId]: server,
      },
      listProfileProviderSnapshots,
      applyMigration,
    });

    expect(listProfileProviderSnapshots).not.toHaveBeenCalled();
    expect(applyMigration).not.toHaveBeenCalled();
  });
});
