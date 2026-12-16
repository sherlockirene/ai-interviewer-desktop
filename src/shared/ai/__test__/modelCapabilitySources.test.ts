import { describe, expect, it } from 'vitest';
import {
  mergeModelCapabilityForSource,
  mergeDiscoveredModelCapabilitiesForSource,
  replaceModelCapabilitiesForSource,
  resolveModelCapabilitiesForSource,
  type AiModelCapabilitiesBySource,
} from 'shared/ai/modelCapabilities';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';

describe('model capability source snapshots', () => {
  it('发现阶段缺失字段或缺失快照不能删除已确认能力', () => {
    const credential = { secretsProfileId: 'profile', credentialId: 'key' };
    const initial = replaceModelCapabilitiesForSource({ providerId: 'ollama', source: 'byok', credential, capabilities: { model: { inputModalities: ['text', 'image'], reasoning: { supported: true, defaultEnabled: false } } } });
    const next = mergeDiscoveredModelCapabilitiesForSource({ current: initial, providerId: 'ollama', source: 'byok', credential, capabilities: { model: { reasoning: { maxBudgetTokens: 1024 } } } });
    expect(resolveModelCapabilitiesForSource({ modelCapabilitiesBySource: next, providerId: 'ollama', source: 'byok', credential })?.model).toMatchObject({ inputModalities: ['text', 'image'], reasoning: { supported: true, defaultEnabled: false, maxBudgetTokens: 1024 } });
    expect(mergeDiscoveredModelCapabilitiesForSource({ current: next, providerId: 'ollama', source: 'byok', credential, capabilities: null })).toEqual(next);
  });
  it('isolates BYOK model capabilities by credential and clears only the failed credential', () => {
    /** 中文：同一 Provider 下凭据 A 声明不支持思考。 */
    const credentialA = { secretsProfileId: 'profile-a', credentialId: 'key-a' };
    /** 中文：同一 Provider 下凭据 B 声明支持思考。 */
    const credentialB = { secretsProfileId: 'profile-a', credentialId: 'key-b' };
    const serverCapabilities = {
      'qwen-server': { reasoning: { supported: true } },
    };
    let snapshots: AiModelCapabilitiesBySource = {};
    snapshots = replaceModelCapabilitiesForSource({
      current: snapshots,
      providerId: 'aliyun',
      source: 'byok',
      credential: credentialA,
      capabilities: { 'qwen-a': { reasoning: { supported: false } } },
    });
    snapshots = replaceModelCapabilitiesForSource({
      current: snapshots,
      providerId: 'aliyun',
      source: 'byok',
      credential: credentialB,
      capabilities: { 'qwen-b': { reasoning: { supported: true } } },
    });
    snapshots = replaceModelCapabilitiesForSource({
      current: snapshots,
      providerId: 'aliyun',
      source: 'server',
      capabilities: serverCapabilities,
    });

    const afterCredentialAFails = replaceModelCapabilitiesForSource({
      current: snapshots,
      providerId: 'aliyun',
      source: 'byok',
      credential: credentialA,
      capabilities: null,
    });

    expect(
      resolveModelCapabilitiesForSource({
        modelCapabilitiesBySource: afterCredentialAFails,
        providerId: 'aliyun',
        source: 'byok',
        credential: credentialA,
      })
    ).toBeUndefined();
    expect(
      resolveModelCapabilitiesForSource({
        modelCapabilitiesBySource: afterCredentialAFails,
        providerId: 'aliyun',
        source: 'byok',
        credential: credentialB,
      })
    ).toEqual({ 'qwen-b': { reasoning: { supported: true } } });
    expect(
      resolveModelCapabilitiesForSource({
        modelCapabilitiesBySource: afterCredentialAFails,
        providerId: 'aliyun',
        source: 'server',
      })
    ).toEqual(serverCapabilities);
  });

  it('keeps BYOK and Server capabilities for the same provider independent', () => {
    /** 中文：BYOK 能力快照必须精确关联已验证凭据。 */
    const credential = { secretsProfileId: 'profile-a', credentialId: 'key-a' };
    const credentialKey = createCapabilityCredentialKey(credential);
    const byokCapabilities = {
      'qwen-byok': { reasoning: { supported: false } },
    };
    const serverCapabilities = {
      'qwen-server': { reasoning: { supported: true } },
    };

    let snapshots: AiModelCapabilitiesBySource = {};
    snapshots = replaceModelCapabilitiesForSource({
      current: snapshots,
      providerId: 'aliyun',
      source: 'byok',
      credential,
      capabilities: byokCapabilities,
    });
    snapshots = replaceModelCapabilitiesForSource({
      current: snapshots,
      providerId: 'aliyun',
      source: 'server',
      capabilities: serverCapabilities,
    });

    expect(
      resolveModelCapabilitiesForSource({
        modelCapabilitiesBySource: snapshots,
        providerId: 'aliyun',
        source: 'byok',
        credential,
      })
    ).toEqual(byokCapabilities);
    expect(
      resolveModelCapabilitiesForSource({
        modelCapabilitiesBySource: snapshots,
        providerId: 'aliyun',
        source: 'server',
      })
    ).toEqual(serverCapabilities);
  });

  it('clears only the selected source snapshot', () => {
    const current: AiModelCapabilitiesBySource = {
      aliyun: {
        byok: {
          [createCapabilityCredentialKey({
            secretsProfileId: 'profile-a',
            credentialId: 'key-a',
          })]: {
            'qwen-byok': { reasoning: { supported: false } },
          },
        },
        server: { 'qwen-server': { reasoning: { supported: true } } },
      },
    };

    const next = replaceModelCapabilitiesForSource({
      current,
      providerId: 'aliyun',
      source: 'server',
      capabilities: null,
    });

    expect(next).toEqual({
      aliyun: {
        byok: {
          [createCapabilityCredentialKey({
            secretsProfileId: 'profile-a',
            credentialId: 'key-a',
          })]: {
            'qwen-byok': { reasoning: { supported: false } },
          },
        },
      },
    });
  });

  it('merges one newly discovered model without dropping other models', () => {
    const current: AiModelCapabilitiesBySource = {
      ollama: {
        byok: {
          [createCapabilityCredentialKey({
            secretsProfileId: 'profile-a',
            credentialId: 'ollama-key-a',
          })]: {
            'llama3:8b': { reasoning: { supported: false } },
          },
        },
      },
    };

    const next = mergeModelCapabilityForSource({
      current,
      providerId: 'ollama',
      source: 'byok',
      credential: {
        secretsProfileId: 'profile-a',
        credentialId: 'ollama-key-a',
      },
      model: 'qwen3:8b',
      capability: { reasoning: { supported: true, defaultEnabled: true } },
    });

    expect(next).toEqual({
      ollama: {
        byok: {
          [createCapabilityCredentialKey({
            secretsProfileId: 'profile-a',
            credentialId: 'ollama-key-a',
          })]: {
            'llama3:8b': { reasoning: { supported: false } },
            'qwen3:8b': {
              reasoning: { supported: true, defaultEnabled: true },
            },
          },
        },
      },
    });
  });
});
