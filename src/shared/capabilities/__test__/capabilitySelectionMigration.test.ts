import { describe, expect, it } from 'vitest';

import {
  migrateLegacyCapabilityBindingReferences,
  migrateLegacyCapabilitySelectionState,
  type LegacyCapabilitySelectionSnapshot,
} from '../capabilitySelectionMigration';

describe('legacy capability selection migration', () => {
  it('migrates a local STT selection into a valid binding and selection', () => {
    const result = migrateLegacyCapabilitySelectionState({
      selectedProviderByDomain: { stt: 'macos' },
      selectedServiceByDomain: { stt: { macos: 'macos-native' } },
      providerSourceByDomain: { stt: { macos: 'local' } },
    });

    const binding = Object.values(result.capabilityBindingsById)[0];
    expect(binding).toMatchObject({
      domain: 'stt',
      providerId: 'macos',
      serviceId: 'macos-native',
      source: 'local',
      validation: 'valid',
    });
    expect(result.capabilitySelectionByDomain.stt).toEqual({
      domain: 'stt',
      bindingId: binding?.bindingId,
    });
  });

  it('does not claim legacy BYOK executable without a frozen credential ID', () => {
    const result = migrateLegacyCapabilitySelectionState({
      selectedProviderByDomain: { stt: 'tencent-asr' },
      selectedServiceByDomain: {
        stt: { 'tencent-asr': 'tencent-sentence' },
      },
      providerSourceByDomain: { stt: { 'tencent-asr': 'byok' } },
      providerHealthByDomain: {
        stt: { 'tencent-asr': { status: 'valid' } },
      },
      byokActiveProfileId: 'account-a',
    });

    const binding = Object.values(result.capabilityBindingsById)[0];
    expect(binding?.secretsProfileId).toBe('account-a');
    expect(binding?.credentialId).toBeUndefined();
    expect(binding?.validation).toBe('invalid');
    expect(result).not.toHaveProperty('byokProfilesById');
    expect(result.capabilitySelectionByDomain.stt).toBeUndefined();
  });

  it('does not invent a Service when the legacy selection has none', () => {
    const input: LegacyCapabilitySelectionSnapshot = {
      selectedProviderByDomain: { stt: 'tencent-asr' },
      providerSourceByDomain: { stt: { 'tencent-asr': 'byok' } },
    };

    const result = migrateLegacyCapabilitySelectionState(input);

    expect(result.capabilityBindingsById).toEqual({});
    expect(result.capabilitySelectionByDomain).toEqual({});
  });

  it('只在一次性迁移边界为旧 Embedding 选择补齐明确的领域 Service', () => {
    const result = migrateLegacyCapabilitySelectionState({
      selectedProviderByDomain: { embedding: 'aliyun' },
      providerSourceByDomain: { embedding: { aliyun: 'byok' } },
      selectedModelByDomain: {
        embedding: { aliyun: 'text-embedding-v4' },
      },
      availableProvidersByDomain: { embedding: ['aliyun'] },
      defaultServiceIdByDomain: { embedding: 'embedding' },
      byokActiveProfileId: 'account-a',
    });

    const binding = Object.values(result.capabilityBindingsById)[0];
    expect(binding).toMatchObject({
      domain: 'embedding',
      providerId: 'aliyun',
      serviceId: 'embedding',
      source: 'byok',
      modelId: 'text-embedding-v4',
      validation: 'invalid',
    });
    expect(binding?.secretsProfileId).toBe('account-a');
    expect(result.capabilitySelectionByDomain.embedding).toBeUndefined();
  });

  it('只在一次性迁移边界恢复旧 OCR 的本地 Service', () => {
    const result = migrateLegacyCapabilitySelectionState({
      selectedProviderByDomain: { ocr: 'local-tesseract' },
      providerSourceByDomain: { ocr: { 'local-tesseract': 'local' } },
      availableProvidersByDomain: { ocr: ['local-tesseract'] },
      defaultServiceIdByDomain: { ocr: 'ocr' },
    });

    const binding = Object.values(result.capabilityBindingsById)[0];
    expect(binding).toMatchObject({
      domain: 'ocr',
      providerId: 'local-tesseract',
      serviceId: 'ocr',
      source: 'local',
      validation: 'valid',
    });
    expect(result.capabilitySelectionByDomain.ocr).toEqual({
      domain: 'ocr',
      bindingId: binding?.bindingId,
    });
  });

  it('把 AI/Embedding 旧绑定档案与 STT 旧合成引用迁移为统一冻结身份并重映射选择', () => {
    const legacyAi = {
      bindingId: 'old-ai-binding',
      domain: 'ai' as const,
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok' as const,
      credentialProfileId: 'profile-work',
      modelId: 'gpt-4o-mini',
      validation: 'valid' as const,
    };
    const legacyStt = {
      bindingId: 'old-stt-binding',
      domain: 'stt' as const,
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'byok' as const,
      credentialProfileId: 'byok:tencent-asr:credential-b',
      validation: 'valid' as const,
    };

    const result = migrateLegacyCapabilityBindingReferences({
      bindingsById: {
        [legacyAi.bindingId]: legacyAi,
        [legacyStt.bindingId]: legacyStt,
      },
      selectionByDomain: {
        ai: { domain: 'ai', bindingId: legacyAi.bindingId },
        stt: { domain: 'stt', bindingId: legacyStt.bindingId },
      },
      selectionByTask: {
        qa: { domain: 'ai', bindingId: legacyAi.bindingId },
      },
      byokActiveProfileId: 'profile-current',
      resolvedCredentialIdsByBindingId: {
        [legacyAi.bindingId]: 'key-a',
      },
    });

    const migratedAi = Object.values(result.bindingsById).find(
      binding => binding.domain === 'ai'
    );
    const migratedStt = Object.values(result.bindingsById).find(
      binding => binding.domain === 'stt'
    );
    expect(migratedAi).toMatchObject({
      secretsProfileId: 'profile-work',
      credentialId: 'key-a',
      validation: 'valid',
    });
    expect(migratedStt).toMatchObject({
      secretsProfileId: 'profile-current',
      credentialId: 'credential-b',
      validation: 'valid',
    });
    expect(result.selectionByDomain.ai?.bindingId).toBe(migratedAi?.bindingId);
    expect(result.selectionByDomain.stt?.bindingId).toBe(migratedStt?.bindingId);
    expect(result.selectionByTask.qa?.bindingId).toBe(migratedAi?.bindingId);
  });

  it('无法提取旧 STT 凭据身份时将绑定置为不可用并清除正式选择', () => {
    const legacyBinding = {
      bindingId: 'old-stt-binding',
      domain: 'stt' as const,
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'byok' as const,
      credentialProfileId: 'legacy:tencent-asr:profile-only',
      validation: 'valid' as const,
    };
    const result = migrateLegacyCapabilityBindingReferences({
      bindingsById: { [legacyBinding.bindingId]: legacyBinding },
      selectionByDomain: {
        stt: { domain: 'stt', bindingId: legacyBinding.bindingId },
      },
      selectionByTask: {},
      byokActiveProfileId: 'profile-current',
    });

    expect(Object.values(result.bindingsById)[0]?.validation).toBe('invalid');
    expect(result.selectionByDomain.stt).toBeUndefined();
  });
});
