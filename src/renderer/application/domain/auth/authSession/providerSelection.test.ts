// Unit tests for provider selection recovery after authenticated catalog sync.
import { describe, expect, it } from 'vitest';

import {
  resolveEmbeddingSelectionAfterLogin,
  resolveProviderSelectionAfterLogin,
  resolveSttCapabilitySelectionAfterLogin,
} from './providerSelection';
import type {
  CapabilityBinding,
  CapabilitySelection,
} from 'shared/capabilities/capabilitySelection';

describe('resolveProviderSelectionAfterLogin', () => {
  it('preserves a configured preferred BYOK model when another provider has newer validation', () => {
    const result = resolveProviderSelectionAfterLogin({
      aiAvailableProviders: ['ollama', 'deepseek'],
      aiServerManagedProviders: [],
      aiLastValidatedAt: { ollama: null, deepseek: 123 },
      aiProviderSource: { ollama: 'byok', deepseek: 'byok' },
      activeProvider: 'ollama',
      lastAuthenticatedProvider: null,
      lastAuthenticatedProviderSource: null,
      modelState: { ollama: 'gemma3:4b', deepseek: 'deepseek-chat' },
    });
    expect(result.provider).toBe('ollama');
  });
  it('prefers remembered selection for authenticated user before stale active state', () => {
    const result = resolveProviderSelectionAfterLogin({
      aiAvailableProviders: ['ollama', 'aliyun'],
      aiServerManagedProviders: ['aliyun'],
      aiLastValidatedAt: {
        openai: null,
        claude: null,
        aliyun: null,
        ollama: 1_700_000_000_000,
      },
      aiProviderSource: {
        openai: 'byok',
        claude: 'byok',
        aliyun: 'server',
        ollama: 'byok',
      },
      activeProvider: 'ollama',
      lastAuthenticatedProvider: 'aliyun',
      lastAuthenticatedProviderSource: 'server',
      modelState: {
        ollama: 'llama3.1',
        aliyun: 'qwen-plus',
      },
    });

    expect(result).toEqual({
      provider: 'aliyun',
      source: 'server',
      requiresModelSelection: false,
      shouldShowNoProviderFallback: false,
    });
  });

  it('restores aliyun server when backend still exposes it', () => {
    const result = resolveProviderSelectionAfterLogin({
      aiAvailableProviders: ['aliyun'],
      aiServerManagedProviders: ['aliyun'],
      aiLastValidatedAt: {
        openai: 1_700_000_000_000,
        claude: null,
        aliyun: null,
        ollama: null,
      },
      aiProviderSource: {
        openai: 'byok',
        claude: 'byok',
        aliyun: 'server',
        ollama: 'byok',
      },
      activeProvider: 'aliyun',
      lastAuthenticatedProvider: null,
      lastAuthenticatedProviderSource: null,
      modelState: {
        openai: '',
        claude: '',
        aliyun: '',
      },
    });

    expect(result).toEqual({
      provider: 'aliyun',
      source: 'server',
      requiresModelSelection: true,
      shouldShowNoProviderFallback: false,
    });
  });

  it('falls back to byok when backend no longer exposes server provider', () => {
    const result = resolveProviderSelectionAfterLogin({
      aiAvailableProviders: ['aliyun', 'openai'],
      aiServerManagedProviders: [],
      aiLastValidatedAt: {
        openai: 1_700_000_000_000,
        claude: null,
        aliyun: 1_700_000_000_500,
        ollama: null,
      },
      aiProviderSource: {
        openai: 'byok',
        claude: 'byok',
        /** 中文：这里验证的是 Aliyun 的 BYOK 已验证能力。 */
        aliyun: 'byok',
        ollama: 'byok',
      },
      activeProvider: 'aliyun',
      lastAuthenticatedProvider: null,
      lastAuthenticatedProviderSource: null,
      modelState: {
        openai: 'gpt-4o-mini',
        aliyun: 'qwen-flash',
      },
    });

    expect(result).toEqual({
      provider: 'aliyun',
      source: 'byok',
      requiresModelSelection: false,
      shouldShowNoProviderFallback: false,
    });
  });

  it('does not restore server for client-unsupported provider even if backend exposes it', () => {
    const result = resolveProviderSelectionAfterLogin({
      aiAvailableProviders: ['openai'],
      aiServerManagedProviders: ['openai'],
      aiLastValidatedAt: {
        openai: 1_700_000_000_000,
        claude: null,
        aliyun: null,
        ollama: null,
      },
      aiProviderSource: {
        openai: 'byok',
        claude: 'byok',
        aliyun: 'byok',
        ollama: 'server',
      },
      activeProvider: null,
      lastAuthenticatedProvider: 'openai',
      lastAuthenticatedProviderSource: 'server',
      modelState: {
        openai: 'gpt-4o-mini',
        claude: '',
        ollama: 'llama3.1',
      },
    });

    expect(result).toEqual({
      provider: 'openai',
      source: 'byok',
      requiresModelSelection: false,
      shouldShowNoProviderFallback: false,
    });
  });

  it('returns fallback state when no server and no byok provider is available', () => {
    const result = resolveProviderSelectionAfterLogin({
      aiAvailableProviders: [],
      aiServerManagedProviders: [],
      aiLastValidatedAt: {
        openai: null,
        claude: null,
        aliyun: null,
        ollama: null,
      },
      aiProviderSource: {
        openai: 'byok',
        claude: 'byok',
        aliyun: 'byok',
        ollama: 'server',
      },
      activeProvider: 'ollama',
      lastAuthenticatedProvider: null,
      lastAuthenticatedProviderSource: null,
      modelState: {
        openai: '',
        claude: '',
        ollama: '',
      },
    });

    expect(result).toEqual({
      provider: null,
      source: null,
      requiresModelSelection: false,
      shouldShowNoProviderFallback: true,
    });
  });

  it('does not auto-select ollama server unless backend explicitly exposes it', () => {
    const result = resolveProviderSelectionAfterLogin({
      aiAvailableProviders: ['ollama', 'openai'],
      aiServerManagedProviders: [],
      aiLastValidatedAt: {
        openai: 1_700_000_000_000,
        claude: null,
        aliyun: null,
        ollama: null,
      },
      aiProviderSource: {
        openai: 'byok',
        claude: 'byok',
        aliyun: 'byok',
        ollama: 'server',
      },
      activeProvider: null,
      lastAuthenticatedProvider: 'ollama',
      lastAuthenticatedProviderSource: 'server',
      modelState: {
        openai: 'gpt-4o-mini',
        claude: '',
        ollama: 'llama3.1',
      },
    });

    expect(result).toEqual({
      provider: 'openai',
      source: 'byok',
      requiresModelSelection: false,
      shouldShowNoProviderFallback: false,
    });
  });

  it('retains the configured remembered BYOK provider when validation is unavailable', () => {
    const result = resolveProviderSelectionAfterLogin({
      aiAvailableProviders: ['aliyun', 'ollama', 'openai'],
      aiServerManagedProviders: ['aliyun'],
      aiLastValidatedAt: {
        openai: 1_700_000_000_000,
        claude: null,
        aliyun: null,
        ollama: null,
      },
      aiProviderSource: {
        openai: 'byok',
        claude: 'byok',
        aliyun: 'server',
        ollama: 'byok',
      },
      activeProvider: 'aliyun',
      lastAuthenticatedProvider: 'ollama',
      lastAuthenticatedProviderSource: 'byok',
      modelState: {
        ollama: 'llama3.1',
        aliyun: 'qwen-plus',
        openai: 'gpt-4o-mini',
      },
    });

    expect(result).toEqual({
      provider: 'ollama',
      source: 'byok',
      requiresModelSelection: false,
      shouldShowNoProviderFallback: false,
    });
  });

  it('prefers another server when remembered server is unavailable, before active byok', () => {
    const result = resolveProviderSelectionAfterLogin({
      aiAvailableProviders: ['aliyun', 'ollama', 'openai'],
      aiServerManagedProviders: ['ollama'],
      aiLastValidatedAt: {
        openai: null,
        ollama: null,
      },
      aiProviderSource: {
        openai: 'server',
        aliyun: 'server',
        ollama: 'server',
      },
      activeProvider: 'openai',
      lastAuthenticatedProvider: 'aliyun',
      lastAuthenticatedProviderSource: 'server',
      modelState: {
        aliyun: 'qwen-plus',
        openai: 'gpt-4o-mini',
        ollama: 'llama3.1',
      },
    });

    expect(result).toEqual({
      provider: 'ollama',
      source: 'server',
      requiresModelSelection: false,
      shouldShowNoProviderFallback: false,
    });
  });

  it('does not reuse a Server validation timestamp as a BYOK capability', () => {
    const result = resolveProviderSelectionAfterLogin({
      aiAvailableProviders: ['aliyun'],
      aiServerManagedProviders: [],
      aiLastValidatedAt: {
        aliyun: 1_700_000_000_000,
      },
      aiProviderSource: {
        aliyun: 'server',
      },
      activeProvider: 'aliyun',
      lastAuthenticatedProvider: 'aliyun',
      lastAuthenticatedProviderSource: 'server',
      modelState: {
        aliyun: 'qwen-plus',
      },
    });

    expect(result).toEqual({
      provider: null,
      source: null,
      requiresModelSelection: false,
      shouldShowNoProviderFallback: true,
    });
  });
});

describe('resolveSttCapabilitySelectionAfterLogin', () => {
  const createBinding = (input: {
    /** 中文：测试绑定所属的 Provider。 */
    providerId: string;
    /** 中文：测试绑定的 Service；每个 Service 都必须独立可验证。 */
    serviceId: string;
    /** 中文：测试绑定的来源，用于验证降级和计费边界。 */
    source: 'byok' | 'server' | 'local';
    /** 中文：BYOK 绑定冻结的安全档案；其他来源为空。 */
    secretsProfileId?: string;
    /** 中文：BYOK 绑定冻结的具体凭据；其他来源为空。 */
    credentialId?: string;
    /** 中文：验证状态；恢复逻辑只能选择 valid。 */
    validation?: 'valid' | 'invalid' | 'unknown';
  }): CapabilityBinding => ({
    bindingId: `stt:${input.providerId}:${input.serviceId}:${input.source}:${input.secretsProfileId ?? (input.source === 'byok' ? 'profile-default' : '')}:${input.credentialId ?? (input.source === 'byok' ? 'credential-default' : '')}`,
    domain: 'stt',
    providerId: input.providerId,
    serviceId: input.serviceId,
    source: input.source,
    ...(input.secretsProfileId || input.source === 'byok'
      ? { secretsProfileId: input.secretsProfileId ?? 'profile-default' }
      : {}),
    ...(input.credentialId || input.source === 'byok'
      ? { credentialId: input.credentialId ?? 'credential-default' }
      : {}),
    validation: input.validation ?? 'valid',
  });

  it('uses the formal STT selection and ignores legacy provider/source mirrors', () => {
    const tencentBinding: CapabilityBinding = {
      /** 中文：测试用的已验证 Tencent BYOK 持续识别绑定。 */
      bindingId: 'stt:tencent-asr:tencent-realtime:byok:profile-a:credential-a',
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-realtime',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'credential-a',
      validation: 'valid',
    };
    const macosBinding: CapabilityBinding = {
      /** 中文：测试用的本地 STT 绑定；只用于制造旧字段冲突。 */
      bindingId: 'stt:macos:macos-native:local::',
      domain: 'stt',
      providerId: 'macos',
      serviceId: 'macos-native',
      source: 'local',
      validation: 'valid',
    };
    const activeSelection: CapabilitySelection = {
      /** 中文：正式选择指向 Tencent，旧字段可以故意仍指向 macOS。 */
      domain: 'stt',
      bindingId: tencentBinding.bindingId,
    };

    expect(
      resolveSttCapabilitySelectionAfterLogin({
        bindings: [tencentBinding, macosBinding],
        availableProviders: ['macos', 'tencent-asr'],
        serverManagedProviders: [],
        lastValidatedAt: { 'tencent-asr': 1_700_000_000_000 },
        activeSelection,
        rememberedProvider: null,
        rememberedSource: null,
      })
    ).toEqual(activeSelection);
  });

  it('falls back to another Server binding before local when remembered Server is unavailable', () => {
    const rememberedServer = createBinding({
      providerId: 'tencent-asr',
      serviceId: 'tencent-realtime',
      source: 'server',
      validation: 'invalid',
    });
    const availableServer = createBinding({
      providerId: 'aliyun-stt-mock',
      serviceId: 'aliyun-realtime',
      source: 'server',
    });
    const localBinding = createBinding({
      providerId: 'macos',
      serviceId: 'macos-native',
      source: 'local',
    });

    expect(
      resolveSttCapabilitySelectionAfterLogin({
        bindings: [rememberedServer, availableServer, localBinding],
        availableProviders: ['tencent-asr', 'aliyun-stt-mock', 'macos'],
        serverManagedProviders: ['aliyun-stt-mock'],
        lastValidatedAt: {},
        activeSelection: null,
        rememberedProvider: 'tencent-asr',
        rememberedSource: 'server',
      })
    ).toEqual({
      domain: 'stt',
      bindingId: availableServer.bindingId,
    });
  });

  it('falls back to another BYOK binding before Server when remembered BYOK is unavailable', () => {
    const rememberedByok = createBinding({
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'byok',
      secretsProfileId: 'profile-invalid',
      credentialId: 'credential-invalid',
      validation: 'invalid',
    });
    const availableByok = createBinding({
      providerId: 'openai',
      serviceId: 'openai-sentence',
      source: 'byok',
      secretsProfileId: 'profile-valid',
      credentialId: 'credential-valid',
    });
    const serverBinding = createBinding({
      providerId: 'aliyun-stt-mock',
      serviceId: 'aliyun-realtime',
      source: 'server',
    });
    const localBinding = createBinding({
      providerId: 'macos',
      serviceId: 'macos-native',
      source: 'local',
    });

    expect(
      resolveSttCapabilitySelectionAfterLogin({
        bindings: [rememberedByok, availableByok, serverBinding, localBinding],
        availableProviders: [
          'tencent-asr',
          'openai',
          'aliyun-stt-mock',
          'macos',
        ],
        serverManagedProviders: ['aliyun-stt-mock'],
        lastValidatedAt: { openai: 1_700_000_000_000 },
        activeSelection: null,
        rememberedProvider: 'tencent-asr',
        rememberedSource: 'byok',
      })
    ).toEqual({
      domain: 'stt',
      bindingId: availableByok.bindingId,
    });
  });

  it('uses Server before local when no other BYOK binding remains', () => {
    const rememberedByok = createBinding({
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'byok',
      secretsProfileId: 'profile-invalid',
      credentialId: 'credential-invalid',
      validation: 'invalid',
    });
    const serverBinding = createBinding({
      providerId: 'aliyun-stt-mock',
      serviceId: 'aliyun-realtime',
      source: 'server',
    });
    const localBinding = createBinding({
      providerId: 'macos',
      serviceId: 'macos-native',
      source: 'local',
    });

    expect(
      resolveSttCapabilitySelectionAfterLogin({
        bindings: [rememberedByok, serverBinding, localBinding],
        availableProviders: ['tencent-asr', 'aliyun-stt-mock', 'macos'],
        serverManagedProviders: ['aliyun-stt-mock'],
        lastValidatedAt: {},
        activeSelection: null,
        rememberedProvider: 'tencent-asr',
        rememberedSource: 'byok',
      })
    ).toEqual({
      domain: 'stt',
      bindingId: serverBinding.bindingId,
    });
  });
});

describe('resolveEmbeddingSelectionAfterLogin', () => {
  it('prefers remembered embedding selection before stale active provider', () => {
    const result = resolveEmbeddingSelectionAfterLogin({
      availableProviders: ['aliyun', 'ollama'],
      serverManagedProviders: ['aliyun'],
      lastValidatedAt: {
        aliyun: null,
        ollama: 1_700_000_000_000,
      },
      providerSource: {
        aliyun: 'server',
        ollama: 'byok',
      },
      selectedModelByProvider: {
        aliyun: 'text-embedding-v4',
        ollama: 'embeddinggemma',
      },
      activeProvider: 'aliyun',
      lastAuthenticatedProvider: 'ollama',
      lastAuthenticatedProviderSource: 'byok',
    });

    expect(result).toEqual({
      provider: 'ollama',
      source: 'byok',
    });
  });

  it('falls back to server embedding provider when remembered byok is unavailable', () => {
    const result = resolveEmbeddingSelectionAfterLogin({
      availableProviders: ['aliyun'],
      serverManagedProviders: ['aliyun'],
      lastValidatedAt: {
        aliyun: null,
      },
      providerSource: {
        aliyun: 'server',
      },
      selectedModelByProvider: {
        aliyun: 'text-embedding-v4',
      },
      activeProvider: null,
      lastAuthenticatedProvider: 'ollama',
      lastAuthenticatedProviderSource: 'byok',
    });

    expect(result).toEqual({
      provider: 'aliyun',
      source: 'server',
    });
  });

  it('retains the configured remembered embedding provider when validation is unavailable', () => {
    const result = resolveEmbeddingSelectionAfterLogin({
      availableProviders: ['aliyun', 'ollama', 'openai'],
      serverManagedProviders: ['aliyun'],
      lastValidatedAt: {
        aliyun: null,
        ollama: null,
        openai: 1_700_000_000_000,
      },
      providerSource: {
        aliyun: 'server',
        ollama: 'byok',
        openai: 'byok',
      },
      selectedModelByProvider: {
        aliyun: 'text-embedding-v4',
        ollama: 'embeddinggemma',
        openai: 'text-embedding-3-small',
      },
      activeProvider: 'aliyun',
      lastAuthenticatedProvider: 'ollama',
      lastAuthenticatedProviderSource: 'byok',
    });

    expect(result).toEqual({
      provider: 'ollama',
      source: 'byok',
    });
  });
});
