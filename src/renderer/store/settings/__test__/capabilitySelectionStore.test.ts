import { describe, expect, it } from 'vitest';

import {
  createCapabilityBinding,
  type CapabilityBinding,
} from 'shared/capabilities/capabilitySelection';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';
import { createSettingsActions } from '../settingsStore.actions';
import { DEFAULT_SETTINGS, type SettingsSnapshot } from '../settingsStoreDefaults';

const binding: CapabilityBinding = {
  bindingId: 'stt:tencent-asr:tencent-sentence:byok:account-a:tencent-account-a:',
  domain: 'stt',
  providerId: 'tencent-asr',
  serviceId: 'tencent-sentence',
  source: 'byok',
  secretsProfileId: 'account-a',
  credentialId: 'tencent-account-a',
  validation: 'valid',
};

/** 中文：构造正式路由指向 OpenAI、非活动 Provider 偏好指向 Ollama 的快照。 */
const createModelRouteWithStaleProviderMirror = (
  /** 中文：需要验证写入边界的模型能力域。 */
  domain: 'ai' | 'embedding'
): { state: SettingsSnapshot; binding: CapabilityBinding } => {
  const modelId = domain === 'ai' ? 'gpt-4o' : 'text-embedding-3-small';
  const staleModelId = domain === 'ai' ? 'gemma3:4b' : 'embeddinggemma';
  const binding = createCapabilityBinding({
    domain,
    providerId: 'openai',
    serviceId: domain === 'ai' ? 'llm' : 'embedding',
    source: 'byok',
    secretsProfileId: 'account-a',
    credentialId: 'openai-key-a',
    modelId,
    validation: 'valid',
  });

  return {
    binding,
    state: {
      ...DEFAULT_SETTINGS,
      byokActiveProfileId: 'account-a',
      availableProvidersByDomain: {
        ...DEFAULT_SETTINGS.availableProvidersByDomain,
        [domain]: ['openai', 'ollama'],
      },
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        [domain]: { openai: 'byok', ollama: 'byok' },
      },
      selectedModelByDomain: {
        ...DEFAULT_SETTINGS.selectedModelByDomain,
        [domain]: { openai: modelId, ollama: staleModelId },
      },
      capabilityBindingsById: {
        [binding.bindingId]: binding,
      },
      capabilitySelectionByDomain: {
        ...DEFAULT_SETTINGS.capabilitySelectionByDomain,
        [domain]: { domain, bindingId: binding.bindingId, modelId },
      },
    },
  };
};

/** 中文：用生产设置动作工厂更新内存快照，验证真实 Store 写入语义。 */
const createSettingsActionHarness = (
  /** 中文：测试开始时的完整设置快照。 */
  initialState: SettingsSnapshot
) => {
  let state = initialState;
  const actions = createSettingsActions(updater => {
    const next =
      typeof updater === 'function' ? updater(state as never) : updater;
    state = { ...state, ...next };
  });
  return {
    actions,
    getState: () => state,
  };
};

/** 中文：构造同一 Provider 在 BYOK/Server 间切换时的正式 AI 路由快照。 */
const createAiSourceRouteState = (input: {
  /** 中文：测试开始时唯一当前选中的完整路由。 */
  currentBinding: CapabilityBinding;
  /** 中文：设置中当前激活的 BYOK 档案，用于精确匹配目标凭据 Binding。 */
  byokActiveProfileId?: string;
  /** 中文：已分别保存的其他来源 Binding。 */
  otherBindings: CapabilityBinding[];
  /** 中文：BYOK 来源的准确模型目录。 */
  byokModels: string[];
  /** 中文：Server 来源的准确模型目录。 */
  serverModels: string[];
  /** 中文：目标 Server 来源是否存在于服务端能力目录。 */
  serverManaged?: boolean;
}): SettingsSnapshot => {
  const { currentBinding } = input;
  if (
    currentBinding.domain !== 'ai' ||
    (currentBinding.source !== 'byok' && currentBinding.source !== 'server')
  ) {
    throw new Error('AI 来源路由夹具只接受 BYOK 或 Server Binding');
  }
  const providerId = currentBinding.providerId;
  /** 中文：来源目录必须绑定候选 BYOK Binding 的具体档案和凭据。 */
  const byokBinding = [currentBinding, ...input.otherBindings].find(
    candidate =>
      candidate.domain === 'ai' &&
      candidate.providerId === providerId &&
      candidate.source === 'byok' &&
      Boolean(candidate.secretsProfileId?.trim()) &&
      Boolean(candidate.credentialId?.trim())
  );
  const byokCredentialKey = byokBinding
    ? createCapabilityCredentialKey({
        secretsProfileId: byokBinding.secretsProfileId!,
        credentialId: byokBinding.credentialId!,
      })
    : null;
  return {
    ...DEFAULT_SETTINGS,
    byokActiveProfileId:
      input.byokActiveProfileId ??
      currentBinding.secretsProfileId ??
      'default',
    availableProvidersByDomain: {
      ...DEFAULT_SETTINGS.availableProvidersByDomain,
      ai: [providerId],
    },
    serverManagedProvidersByDomain: {
      ...DEFAULT_SETTINGS.serverManagedProvidersByDomain,
      ai: input.serverManaged ? [providerId] : [],
    },
    providerSourceByDomain: {
      ...DEFAULT_SETTINGS.providerSourceByDomain,
      ai: { [providerId]: currentBinding.source },
    },
    selectedModelByDomain: {
      ...DEFAULT_SETTINGS.selectedModelByDomain,
      ai: { [providerId]: currentBinding.modelId ?? '' },
    },
    capabilityModelCatalogs: {
      ...DEFAULT_SETTINGS.capabilityModelCatalogs,
      ai: {
        [providerId]: {
          ...(byokCredentialKey
            ? { byok: { [byokCredentialKey]: input.byokModels } }
            : {}),
          server: input.serverModels,
        },
      },
    },
    capabilityBindingsById: Object.fromEntries(
      [currentBinding, ...input.otherBindings].map(binding => [
        binding.bindingId,
        binding,
      ])
    ),
    capabilitySelectionByDomain: {
      ...DEFAULT_SETTINGS.capabilitySelectionByDomain,
      ai: {
        domain: 'ai',
        bindingId: currentBinding.bindingId,
        ...(currentBinding.modelId ? { modelId: currentBinding.modelId } : {}),
      },
    },
  };
};

/** 中文：构造 AI/Embedding 模型型能力在一个明确来源目录中的路由快照。 */
const createModelRouteState = (
  /** 中文：测试开始时唯一当前选中的模型 Binding。 */
  binding: CapabilityBinding,
  /** 中文：该 Binding 的精确 Provider+来源模型目录。 */
  models: string[]
): SettingsSnapshot => {
  if (
    (binding.domain !== 'ai' && binding.domain !== 'embedding') ||
    (binding.source !== 'byok' && binding.source !== 'server')
  ) {
    throw new Error('模型路由夹具只接受 AI/Embedding 的 BYOK 或 Server Binding');
  }
  return {
    ...DEFAULT_SETTINGS,
    byokActiveProfileId: binding.secretsProfileId ?? 'default',
    availableProvidersByDomain: {
      ...DEFAULT_SETTINGS.availableProvidersByDomain,
      [binding.domain]: [binding.providerId],
    },
    providerSourceByDomain: {
      ...DEFAULT_SETTINGS.providerSourceByDomain,
      [binding.domain]: {
        [binding.providerId]: binding.source,
      },
    },
    capabilityModelCatalogs: {
      ...DEFAULT_SETTINGS.capabilityModelCatalogs,
      [binding.domain]: {
        [binding.providerId]: {
          ...(binding.source === 'server'
            ? { server: models }
            : {
                byok: {
                  [createCapabilityCredentialKey({
                    secretsProfileId: binding.secretsProfileId!,
                    credentialId: binding.credentialId!,
                  })]: models,
                },
              }),
        },
      },
    },
    selectedModelByDomain: {
      ...DEFAULT_SETTINGS.selectedModelByDomain,
      [binding.domain]: {
        [binding.providerId]: binding.modelId ?? '',
      },
    },
    capabilityBindingsById: {
      [binding.bindingId]: binding,
    },
    capabilitySelectionByDomain: {
      ...DEFAULT_SETTINGS.capabilitySelectionByDomain,
      [binding.domain]: {
        domain: binding.domain,
        bindingId: binding.bindingId,
        ...(binding.modelId ? { modelId: binding.modelId } : {}),
      },
    },
  };
};

describe('settings capability selection state', () => {
  it.each(['ai', 'embedding'] as const)('完整的失效 %s Binding 可选择，但仍不可执行', (domain) => {
    const saved = createCapabilityBinding({ domain, providerId: 'ollama', serviceId: domain === 'ai' ? 'llm' : 'embedding', source: 'byok', secretsProfileId: 'default', credentialId: 'saved', modelId: 'saved-model', validation: 'invalid', validationReason: 'service_unreachable' });
    const harness = createSettingsActionHarness({ ...DEFAULT_SETTINGS, capabilityBindingsById: { [saved.bindingId]: saved }, capabilityModelCatalogs: { [domain]: { ollama: { byok: { [createCapabilityCredentialKey({ secretsProfileId: 'default', credentialId: 'saved' })]: [] } } } } });
    harness.actions.setCapabilityRoute(saved);
    expect(harness.getState().capabilitySelectionByDomain[domain]?.bindingId).toBe(saved.bindingId);
    expect(harness.getState().capabilityBindingsById[saved.bindingId].validation).toBe('invalid');
    harness.actions.clearCapabilitySelection(domain);
    harness.actions.setCapabilitySelection({ domain, bindingId: saved.bindingId });
    expect(harness.getState().capabilitySelectionByDomain[domain]?.bindingId).toBe(saved.bindingId);
  });
  it('按 Binding ID 精确移除目录失效的 Server Service 并清理其正式选择', () => {
    const serverBinding: CapabilityBinding = {
      bindingId: 'stt:tencent-asr:tencent-realtime:server:',
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-realtime',
      source: 'server',
      validation: 'valid',
    };
    const byokBinding: CapabilityBinding = {
      ...serverBinding,
      bindingId: 'stt:tencent-asr:tencent-realtime:byok:account-a:',
      source: 'byok',
      secretsProfileId: 'account-a',
    };
    const harness = createSettingsActionHarness({
      ...DEFAULT_SETTINGS,
      capabilityBindingsById: {
        [serverBinding.bindingId]: serverBinding,
        [byokBinding.bindingId]: byokBinding,
      },
      capabilitySelectionByDomain: {
        ...DEFAULT_SETTINGS.capabilitySelectionByDomain,
        stt: { domain: 'stt', bindingId: serverBinding.bindingId },
      },
    });

    harness.actions.removeCapabilityBindingsById([serverBinding.bindingId]);

    expect(harness.getState().capabilityBindingsById).toEqual({
      [byokBinding.bindingId]: byokBinding,
    });
    expect(
      harness.getState().capabilitySelectionByDomain.stt
    ).toBeUndefined();
    expect(
      harness.getState().providerSourceByDomain.stt['tencent-asr']
    ).toBeUndefined();
    expect(
      harness.getState().selectedServiceByDomain.stt['tencent-asr']
    ).toBeUndefined();
  });

  it('移除一个 STT Service 的 BYOK Binding 时保留同 Service 的 Server 和其正式选择', () => {
    const byokBinding = createCapabilityBinding({
      /** 中文：移除测试覆盖 STT 能力域。 */
      domain: 'stt',
      /** 中文：BYOK 与 Server 属于同一 Tencent Provider。 */
      providerId: 'tencent-asr',
      /** 中文：本次只移除一句话识别 Service。 */
      serviceId: 'tencent-sentence',
      /** 中文：待移除来源为用户凭据。 */
      source: 'byok',
      /** 中文：该服务卡引用独立 Tencent 凭据档案。 */
      secretsProfileId: 'account-a',
      credentialId: 'tencent-account-a',
      /** 中文：移除前该 Service 已通过验证。 */
      validation: 'valid',
    });
    const serverBinding = createCapabilityBinding({
      /** 中文：Server 绑定仍属于同一个 STT 能力域。 */
      domain: 'stt',
      /** 中文：Server 使用同一 Provider，但不引用 BYOK 凭据。 */
      providerId: 'tencent-asr',
      /** 中文：两种来源实现同一 Service。 */
      serviceId: 'tencent-sentence',
      /** 中文：Server 来源不可通过 BYOK 移除动作删除。 */
      source: 'server',
      /** 中文：Server Service 已被账户目录确认可用。 */
      validation: 'valid',
    });
    const harness = createSettingsActionHarness({
      ...DEFAULT_SETTINGS,
      capabilityBindingsById: {
        [byokBinding.bindingId]: byokBinding,
        [serverBinding.bindingId]: serverBinding,
      },
      /** 中文：用户当前选中 Server，删除 BYOK 不应改变实际生效路由。 */
      capabilitySelectionByDomain: {
        ...DEFAULT_SETTINGS.capabilitySelectionByDomain,
        stt: { domain: 'stt', bindingId: serverBinding.bindingId },
      },
    });

    harness.actions.removeCapabilityBindingsById([byokBinding.bindingId]);

    expect(harness.getState().capabilityBindingsById).toEqual({
      [serverBinding.bindingId]: serverBinding,
    });
    expect(harness.getState().capabilitySelectionByDomain.stt).toEqual({
      domain: 'stt',
      bindingId: serverBinding.bindingId,
    });
  });

  it('移除一个 STT Service 时保留其他 Service 对共享凭据的正式引用', () => {
    const sentenceBinding = createCapabilityBinding({
      /** 中文：当前待移除的一句话识别能力。 */
      domain: 'stt',
      /** 中文：共享 Tencent Provider。 */
      providerId: 'tencent-asr',
      /** 中文：本次移除目标 Service。 */
      serviceId: 'tencent-sentence',
      /** 中文：只移除该 Service 对 BYOK 的引用。 */
      source: 'byok',
      /** 中文：两个 Service 可以复用安全存储中的同一套凭据。 */
      secretsProfileId: 'account-a',
      credentialId: 'tencent-account-a',
      /** 中文：Binding 已验证。 */
      validation: 'valid',
    });
    const realtimeBinding = createCapabilityBinding({
      /** 中文：另一个仍需保留的持续识别 Service。 */
      domain: 'stt',
      /** 中文：它和一句话识别共享 Provider。 */
      providerId: 'tencent-asr',
      /** 中文：另一 Service 的 BYOK Binding 保持不变。 */
      serviceId: 'tencent-realtime',
      /** 中文：共享同一套 BYOK 凭据。 */
      source: 'byok',
      /** 中文：剩余 Binding 继续精确引用同一安全凭据。 */
      secretsProfileId: 'account-a',
      credentialId: 'tencent-account-a',
      /** 中文：Binding 已验证。 */
      validation: 'valid',
    });
    const harness = createSettingsActionHarness({
      ...DEFAULT_SETTINGS,
      capabilityBindingsById: {
        [sentenceBinding.bindingId]: sentenceBinding,
        [realtimeBinding.bindingId]: realtimeBinding,
      },
    });

    harness.actions.removeCapabilityBindingsById([sentenceBinding.bindingId]);

    expect(harness.getState().capabilityBindingsById).toEqual({
      [realtimeBinding.bindingId]: realtimeBinding,
    });
  });

  it('stores an independent service binding without duplicating credential metadata', () => {
    let state = {
      capabilityBindingsById: {
        [binding.bindingId]: binding,
      },
      capabilitySelectionByDomain: {},
    } as Pick<
      SettingsSnapshot,
      | 'capabilityBindingsById'
      | 'capabilitySelectionByDomain'
    >;
    const actions = createSettingsActions(updater => {
      const next =
        typeof updater === 'function' ? updater(state as never) : updater;
      state = { ...state, ...next };
    });

    actions.upsertCapabilityBinding(binding);

    expect(state.capabilityBindingsById[binding.bindingId]).toEqual(binding);
  });

  it('sets the complete capability selection atomically', () => {
    let state = {
      capabilityBindingsById: {
        [binding.bindingId]: binding,
      },
      capabilitySelectionByDomain: {},
      providerSourceByDomain: {
        ai: {},
        embedding: {},
        /** 中文：模拟旧 STT 镜像，正式选择写入后必须被清理。 */
        stt: { 'stale-provider': 'server' as const },
        tts: {},
        ocr: {},
      },
      selectedServiceByDomain: {
        ai: {},
        embedding: {},
        /** 中文：模拟旧 Service 镜像，不能和新的正式绑定并存。 */
        stt: { 'stale-provider': 'stale-service' },
        tts: {},
        ocr: {},
      },
      selectedModelByDomain: {
        ai: {},
        embedding: {},
        stt: {},
        tts: {},
        ocr: {},
      },
      availableProvidersByDomain: {
        ai: [],
        embedding: [],
        stt: [],
        tts: [],
        ocr: [],
      },
    } as Pick<
      SettingsSnapshot,
      | 'capabilityBindingsById'
      | 'capabilitySelectionByDomain'
      | 'providerSourceByDomain'
      | 'selectedServiceByDomain'
      | 'selectedModelByDomain'
      | 'availableProvidersByDomain'
    >;
    const actions = createSettingsActions(updater => {
      const next =
        typeof updater === 'function' ? updater(state as never) : updater;
      state = { ...state, ...next };
    });

    actions.setCapabilitySelection({
      domain: 'stt',
      bindingId: binding.bindingId,
    });

    expect(state.capabilitySelectionByDomain.stt).toEqual({
      domain: 'stt',
      bindingId: binding.bindingId,
    });
    expect(state.providerSourceByDomain.stt['tencent-asr']).toBe('byok');
    expect(state.providerSourceByDomain.stt['stale-provider']).toBeUndefined();
    expect(state.selectedServiceByDomain.stt['tencent-asr']).toBe(
      'tencent-sentence'
    );
    expect(state.selectedServiceByDomain.stt['stale-provider']).toBeUndefined();
  });

  it('clears the formal selection and its active provider mirror atomically', () => {
    let state = {
      capabilityBindingsById: {
        [binding.bindingId]: binding,
      },
      capabilitySelectionByDomain: {
        stt: {
          domain: 'stt' as const,
          bindingId: binding.bindingId,
        },
      },
      providerSourceByDomain: {
        ai: {},
        embedding: {},
        stt: { 'tencent-asr': 'byok' as const },
        tts: {},
        ocr: {},
      },
      selectedServiceByDomain: {
        ai: {},
        embedding: {},
        stt: { 'tencent-asr': 'tencent-sentence' },
        tts: {},
        ocr: {},
      },
    } as Pick<
      SettingsSnapshot,
      | 'capabilityBindingsById'
      | 'capabilitySelectionByDomain'
      | 'providerSourceByDomain'
      | 'selectedServiceByDomain'
    >;
    const actions = createSettingsActions(updater => {
      const next =
        typeof updater === 'function' ? updater(state as never) : updater;
      state = { ...state, ...next };
    });

    actions.clearCapabilitySelection('stt');

    expect(state.capabilitySelectionByDomain.stt).toBeUndefined();
    expect(state.providerSourceByDomain.stt['tencent-asr']).toBeUndefined();
    expect(state.selectedServiceByDomain.stt['tencent-asr']).toBeUndefined();
  });

  it('Embedding 模型变更只更新已有的完整 Binding', () => {
    const existingBinding = createCapabilityBinding({
      /** 中文：模型修改必须建立在设置页已经验证的完整 BYOK 绑定上。 */
      domain: 'embedding',
      providerId: 'aliyun',
      serviceId: 'embedding',
      source: 'byok',
      secretsProfileId: 'embedding-account-a',
      credentialId: 'aliyun-key-a',
      modelId: 'text-embedding-v3',
      validation: 'valid',
    });
    type EmbeddingActionState = Pick<
      SettingsSnapshot,
      | 'byokActiveProfileId'
      | 'capabilityBindingsById'
      | 'capabilitySelectionByDomain'
      | 'providerHealthByDomain'
      | 'providerSourceByDomain'
      | 'selectedServiceByDomain'
      | 'selectedModelByDomain'
      | 'availableProvidersByDomain'
      | 'serverManagedProvidersByDomain'
    >;
    let state: EmbeddingActionState = {
      byokActiveProfileId: 'embedding-account-a',
      capabilityBindingsById: { [existingBinding.bindingId]: existingBinding },
      capabilitySelectionByDomain: {
        embedding: {
          domain: 'embedding',
          bindingId: existingBinding.bindingId,
          modelId: existingBinding.modelId,
        },
      },
      providerHealthByDomain: {
        ai: {},
        embedding: {},
        stt: {},
        tts: {},
        ocr: {},
      },
      providerSourceByDomain: {
        ai: {},
        embedding: { aliyun: 'byok' },
        stt: {},
        tts: {},
        ocr: {},
      },
      selectedServiceByDomain: {
        ai: {},
        embedding: { aliyun: 'embedding' },
        stt: {},
        tts: {},
        ocr: {},
      },
      selectedModelByDomain: {
        ai: {},
        embedding: { aliyun: 'text-embedding-v3' },
        stt: {},
        tts: {},
        ocr: {},
      },
      availableProvidersByDomain: {
        ai: [],
        embedding: ['aliyun'],
        stt: [],
        tts: [],
        ocr: [],
      },
      serverManagedProvidersByDomain: {
        ai: [],
        embedding: [],
        stt: [],
        tts: [],
        ocr: [],
      },
    };
    const actions = createSettingsActions(updater => {
      const next =
        typeof updater === 'function' ? updater(state as never) : updater;
      state = { ...state, ...next };
    });

    actions.setDomainAvailableProviders('embedding', ['aliyun']);
    actions.setDomainProviderSource('embedding', 'aliyun', 'byok');
    actions.setCapabilityRoute(
      createCapabilityBinding({
        domain: 'embedding',
        providerId: 'aliyun',
        serviceId: 'embedding',
        source: 'byok',
        secretsProfileId: 'embedding-account-a',
        credentialId: 'aliyun-key-a',
        modelId: 'text-embedding-v4',
        validation: 'valid',
      })
    );
    actions.setDomainSelectedModel(
      'embedding',
      'aliyun',
      'text-embedding-v4'
    );

    const selection = state.capabilitySelectionByDomain.embedding;
    expect(selection).toBeDefined();
    expect(selection?.domain).toBe('embedding');
    const binding = selection
      ? state.capabilityBindingsById[selection.bindingId]
      : undefined;
    expect(binding).toMatchObject({
      domain: 'embedding',
      providerId: 'aliyun',
      serviceId: 'embedding',
      source: 'byok',
      secretsProfileId: 'embedding-account-a',
      credentialId: 'aliyun-key-a',
      modelId: 'text-embedding-v4',
      validation: 'valid',
    });
  });

  it('OCR 选择完成后写入正式本地 Binding 和 Selection', () => {
    let state: SettingsSnapshot = {
      ...DEFAULT_SETTINGS,
      capabilityBindingsById: {},
      capabilitySelectionByDomain: {},
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        ocr: { 'local-tesseract': 'local' },
      },
      availableProvidersByDomain: {
        ...DEFAULT_SETTINGS.availableProvidersByDomain,
        ocr: [],
      },
    };
    const actions = createSettingsActions(updater => {
      const next =
        typeof updater === 'function' ? updater(state as never) : updater;
      state = { ...state, ...next };
    });

    actions.setDomainAvailableProviders('ocr', ['local-tesseract']);
    actions.setCapabilityRoute(
      createCapabilityBinding({
        domain: 'ocr',
        providerId: 'local-tesseract',
        serviceId: 'ocr',
        source: 'local',
        validation: 'valid',
      })
    );

    const selection = state.capabilitySelectionByDomain.ocr;
    expect(selection).toBeDefined();
    const binding = selection
      ? state.capabilityBindingsById[selection.bindingId]
      : undefined;
    expect(binding).toMatchObject({
      domain: 'ocr',
      providerId: 'local-tesseract',
      serviceId: 'ocr',
      source: 'local',
      validation: 'valid',
    });
  });

  it('AI 模型变更只更新已有的完整 LLM Binding', () => {
    const existingBinding = createCapabilityBinding({
      /** 中文：模型修改必须建立在设置页已经验证的完整 BYOK 绑定上。 */
      domain: 'ai',
      providerId: 'ollama',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'ai-account-a',
      credentialId: 'ollama-key-a',
      modelId: 'qwen3:4b',
      validation: 'valid',
    });
    let state: SettingsSnapshot = {
      ...DEFAULT_SETTINGS,
      byokActiveProfileId: 'ai-account-a',
      capabilityBindingsById: { [existingBinding.bindingId]: existingBinding },
      capabilitySelectionByDomain: {
        ai: {
          domain: 'ai',
          bindingId: existingBinding.bindingId,
          modelId: existingBinding.modelId,
        },
      },
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        ai: { ollama: 'byok' },
      },
      selectedModelByDomain: {
        ...DEFAULT_SETTINGS.selectedModelByDomain,
        ai: { ollama: 'qwen3:4b' },
      },
      availableProvidersByDomain: {
        ...DEFAULT_SETTINGS.availableProvidersByDomain,
        ai: ['ollama'],
      },
    };
    const actions = createSettingsActions(updater => {
      const next =
        typeof updater === 'function' ? updater(state as never) : updater;
      state = { ...state, ...next };
    });

    actions.setDomainSelectedModel('ai', 'ollama', 'gemma3:4b');

    const selection = state.capabilitySelectionByDomain.ai;
    expect(selection).toBeDefined();
    const binding = selection
      ? state.capabilityBindingsById[selection.bindingId]
      : undefined;
    expect(binding).toMatchObject({
      /** 中文：AI 领域统一落到 LLM Service，不再由执行层猜 Service。 */
      domain: 'ai',
      providerId: 'ollama',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'ai-account-a',
      credentialId: 'ollama-key-a',
      modelId: 'gemma3:4b',
      validation: 'valid',
    });
  });

  it('切换活动 AI 来源时把当前 BYOK 凭据一并冻结到正式路由', () => {
    const serverBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'aliyun',
      serviceId: 'llm',
      source: 'server',
      modelId: 'qwen-plus',
      validation: 'valid',
    });
    const harness = createSettingsActionHarness({
      ...DEFAULT_SETTINGS,
      byokActiveProfileId: 'aliyun-profile',
      availableProvidersByDomain: {
        ...DEFAULT_SETTINGS.availableProvidersByDomain,
        ai: ['aliyun'],
      },
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        ai: { aliyun: 'server' },
      },
      capabilityModelCatalogs: {
        ...DEFAULT_SETTINGS.capabilityModelCatalogs,
        ai: {
          aliyun: {
            byok: {
              [createCapabilityCredentialKey({
                secretsProfileId: 'aliyun-profile',
                credentialId: 'aliyun-key-a',
              })]: ['qwen-plus'],
            },
          },
        },
      },
      capabilityBindingsById: {
        [serverBinding.bindingId]: serverBinding,
      },
      capabilitySelectionByDomain: {
        ...DEFAULT_SETTINGS.capabilitySelectionByDomain,
        ai: {
          domain: 'ai',
          bindingId: serverBinding.bindingId,
          modelId: 'qwen-plus',
        },
      },
    });

    harness.actions.setDomainProviderSource(
      'ai',
      'aliyun',
      'byok',
      'aliyun-key-a'
    );

    const state = harness.getState();
    const selection = state.capabilitySelectionByDomain.ai;
    const selectedBinding = selection
      ? state.capabilityBindingsById[selection.bindingId]
      : undefined;
    expect(selectedBinding).toMatchObject({
      domain: 'ai',
      providerId: 'aliyun',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'aliyun-profile',
      credentialId: 'aliyun-key-a',
      modelId: 'qwen-plus',
    });
    expect(state.providerSourceByDomain.ai.aliyun).toBe('byok');
  });

  it('来源目录未加载时保留当前 AI 路由，不把旧模型带到新来源', () => {
    const serverBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'aliyun',
      serviceId: 'llm',
      source: 'server',
      modelId: 'qwen-plus',
      validation: 'valid',
    });
    const harness = createSettingsActionHarness({
      ...DEFAULT_SETTINGS,
      byokActiveProfileId: 'aliyun-profile',
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        ai: { aliyun: 'server' },
      },
      capabilityModelCatalogs: {
        ...DEFAULT_SETTINGS.capabilityModelCatalogs,
        ai: { aliyun: { server: ['qwen-plus'] } },
      },
      capabilityBindingsById: {
        [serverBinding.bindingId]: serverBinding,
      },
      capabilitySelectionByDomain: {
        ...DEFAULT_SETTINGS.capabilitySelectionByDomain,
        ai: {
          domain: 'ai',
          bindingId: serverBinding.bindingId,
          modelId: 'qwen-plus',
        },
      },
    });

    harness.actions.setDomainProviderSource(
      'ai',
      'aliyun',
      'byok',
      'aliyun-key-a'
    );

    const state = harness.getState();
    expect(state.providerSourceByDomain.ai.aliyun).toBe('server');
    expect(state.capabilitySelectionByDomain.ai?.bindingId).toBe(
      serverBinding.bindingId
    );
  });

  it('来源目录不包含旧模型时清空模型绑定，要求用户从新目录选择', () => {
    const serverBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'aliyun',
      serviceId: 'llm',
      source: 'server',
      modelId: 'qwen-plus',
      validation: 'valid',
    });
    const harness = createSettingsActionHarness({
      ...DEFAULT_SETTINGS,
      byokActiveProfileId: 'aliyun-profile',
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        ai: { aliyun: 'server' },
      },
      capabilityModelCatalogs: {
        ...DEFAULT_SETTINGS.capabilityModelCatalogs,
        ai: {
          aliyun: {
            byok: {
              [createCapabilityCredentialKey({
                secretsProfileId: 'aliyun-profile',
                credentialId: 'aliyun-key-a',
              })]: ['deepseek-chat'],
            },
          },
        },
      },
      selectedModelByDomain: {
        ...DEFAULT_SETTINGS.selectedModelByDomain,
        ai: { aliyun: 'qwen-plus' },
      },
      capabilityBindingsById: {
        [serverBinding.bindingId]: serverBinding,
      },
      capabilitySelectionByDomain: {
        ...DEFAULT_SETTINGS.capabilitySelectionByDomain,
        ai: {
          domain: 'ai',
          bindingId: serverBinding.bindingId,
          modelId: 'qwen-plus',
        },
      },
    });

    harness.actions.setDomainProviderSource(
      'ai',
      'aliyun',
      'byok',
      'aliyun-key-a'
    );

    const state = harness.getState();
    const selection = state.capabilitySelectionByDomain.ai;
    const selectedBinding = selection
      ? state.capabilityBindingsById[selection.bindingId]
      : undefined;
    expect(selectedBinding).toMatchObject({
      domain: 'ai',
      providerId: 'aliyun',
      source: 'byok',
      credentialId: 'aliyun-key-a',
    });
    expect(selectedBinding?.modelId).toBeUndefined();
    expect(selection?.modelId).toBeUndefined();
    expect(state.selectedModelByDomain.ai.aliyun).toBeUndefined();
  });

  it('明确切换来源时选择目标失败 Binding，但不继承另一来源的验证成功', () => {
    const serverBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'aliyun',
      serviceId: 'llm',
      source: 'server',
      modelId: 'qwen-plus',
      validation: 'valid',
    });
    const invalidByokBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'aliyun',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'aliyun-profile',
      credentialId: 'aliyun-key-a',
      modelId: 'qwen-plus',
      validation: 'invalid',
      validationReason: 'validation_required',
    });
    const harness = createSettingsActionHarness(
      createAiSourceRouteState({
        currentBinding: serverBinding,
        byokActiveProfileId: 'aliyun-profile',
        otherBindings: [invalidByokBinding],
        byokModels: ['qwen-plus'],
        serverModels: ['qwen-plus'],
      })
    );

    harness.actions.setDomainProviderSource(
      'ai',
      'aliyun',
      'byok',
      'aliyun-key-a'
    );

    const state = harness.getState();
    expect(state.capabilitySelectionByDomain.ai?.bindingId).toBe(
      invalidByokBinding.bindingId
    );
    expect(state.providerSourceByDomain.ai.aliyun).toBe('byok');
    expect(state.capabilityBindingsById[invalidByokBinding.bindingId]).toEqual(
      invalidByokBinding
    );
  });

  it('切换来源时恢复目标来源自己的有效 Binding，不继承当前来源的失败状态', () => {
    const invalidByokBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'aliyun',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'aliyun-profile',
      credentialId: 'aliyun-key-a',
      modelId: 'qwen-plus',
      validation: 'invalid',
      validationReason: 'validation_required',
    });
    const validServerBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'aliyun',
      serviceId: 'llm',
      source: 'server',
      modelId: 'qwen-plus',
      validation: 'valid',
    });
    const harness = createSettingsActionHarness(
      createAiSourceRouteState({
        currentBinding: invalidByokBinding,
        otherBindings: [validServerBinding],
        byokModels: ['qwen-plus'],
        serverModels: ['qwen-plus'],
        serverManaged: true,
      })
    );

    harness.actions.setDomainProviderSource('ai', 'aliyun', 'server');

    const state = harness.getState();
    expect(state.capabilitySelectionByDomain.ai?.bindingId).toBe(
      validServerBinding.bindingId
    );
    expect(state.providerSourceByDomain.ai.aliyun).toBe('server');
    expect(state.capabilityBindingsById[validServerBinding.bindingId]).toEqual(
      validServerBinding
    );
  });

  it('模型不可用健康状态不污染凭据验证，选择目录内新模型可恢复旧模型失效路由', () => {
    const unavailableModelBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'openai-key-a',
      modelId: 'old-model',
      validation: 'valid',
    });
    const harness = createSettingsActionHarness(
      createModelRouteState(unavailableModelBinding, ['new-model'])
    );

    harness.actions.setDomainProviderHealth('ai', 'openai', {
      status: 'invalid',
      code: 'model_unavailable',
      source: 'byok',
      canRevalidate: false,
      canDelete: false,
    });
    expect(
      harness.getState().capabilityBindingsById[
        unavailableModelBinding.bindingId
      ]
    ).toEqual(unavailableModelBinding);
    harness.actions.setDomainSelectedModel('ai', 'openai', 'new-model');

    const state = harness.getState();
    const selection = state.capabilitySelectionByDomain.ai;
    const selectedBinding = selection
      ? state.capabilityBindingsById[selection.bindingId]
      : undefined;
    expect(state.providerHealthByDomain.ai.openai).toBeUndefined();
    expect(selection?.modelId).toBe('new-model');
    expect(selectedBinding).toMatchObject({
      modelId: 'new-model',
      validation: 'valid',
    });
    expect(selectedBinding?.validationReason).toBeUndefined();
  });

  it('模型不属于当前来源的已知目录时拒绝写入正式路由和模型镜像', () => {
    const embeddingBinding = createCapabilityBinding({
      domain: 'embedding',
      providerId: 'openai',
      serviceId: 'embedding',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'openai-key-a',
      modelId: 'embedding-model-a',
      validation: 'valid',
    });
    const harness = createSettingsActionHarness(
      createModelRouteState(embeddingBinding, ['embedding-model-a'])
    );

    harness.actions.setDomainSelectedModel(
      'embedding',
      'openai',
      'not-in-catalog'
    );

    const state = harness.getState();
    expect(state.capabilitySelectionByDomain.embedding).toEqual({
      domain: 'embedding',
      bindingId: embeddingBinding.bindingId,
      modelId: 'embedding-model-a',
    });
    expect(state.selectedModelByDomain.embedding.openai).toBe(
      'embedding-model-a'
    );
    expect(state.capabilityBindingsById[embeddingBinding.bindingId]).toEqual(
      embeddingBinding
    );
  });

  it('设置层直接提交的模型 Binding 也必须属于精确来源目录', () => {
    const existingBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'openai-key-a',
      modelId: 'model-a',
      validation: 'valid',
    });
    const harness = createSettingsActionHarness(
      createModelRouteState(existingBinding, ['model-a'])
    );
    const unknownModelBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'openai-key-a',
      modelId: 'model-from-another-source',
      validation: 'valid',
    });

    harness.actions.setCapabilityRoute(unknownModelBinding);

    const state = harness.getState();
    expect(state.capabilitySelectionByDomain.ai).toEqual({
      domain: 'ai',
      bindingId: existingBinding.bindingId,
      modelId: 'model-a',
    });
    expect(
      state.capabilityBindingsById[unknownModelBinding.bindingId]
    ).toBeUndefined();
  });

  it('活动 AI 路由切换到 BYOK 但没有凭据时不改 UI 来源或正式选择', () => {
    const serverBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'aliyun',
      serviceId: 'llm',
      source: 'server',
      modelId: 'qwen-plus',
      validation: 'valid',
    });
    const harness = createSettingsActionHarness({
      ...DEFAULT_SETTINGS,
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        ai: { aliyun: 'server' },
      },
      capabilityBindingsById: {
        [serverBinding.bindingId]: serverBinding,
      },
      capabilitySelectionByDomain: {
        ...DEFAULT_SETTINGS.capabilitySelectionByDomain,
        ai: {
          domain: 'ai',
          bindingId: serverBinding.bindingId,
          modelId: 'qwen-plus',
        },
      },
    });

    harness.actions.setDomainProviderSource('ai', 'aliyun', 'byok');

    const state = harness.getState();
    expect(state.providerSourceByDomain.ai.aliyun).toBe('server');
    expect(state.capabilitySelectionByDomain.ai?.bindingId).toBe(
      serverBinding.bindingId
    );
  });

  it('更新非活动 AI Provider 模型配置不会覆盖正式 Binding', () => {
    const { binding, state: initialState } =
      createModelRouteWithStaleProviderMirror('ai');
    const harness = createSettingsActionHarness(initialState);

    harness.actions.setProviderRuntimeConfigField(
      'ollama',
      'model',
      'gemma3:12b'
    );

    const state = harness.getState();
    expect(state.providerConfigs.ollama?.model).toBe('gemma3:12b');
    expect(state.capabilitySelectionByDomain.ai).toEqual({
      domain: 'ai',
      bindingId: binding.bindingId,
      modelId: binding.modelId,
    });
    expect(state.capabilityBindingsById[binding.bindingId]).toEqual(binding);
  });

  it('选择非活动 AI Provider 的模型不会覆盖正式 Binding', () => {
    const { binding, state: initialState } =
      createModelRouteWithStaleProviderMirror('ai');
    const harness = createSettingsActionHarness(initialState);

    harness.actions.setDomainSelectedModel('ai', 'ollama', 'gemma3:12b');

    const state = harness.getState();
    expect(state.selectedModelByDomain.ai.ollama).toBe('gemma3:12b');
    expect(state.capabilitySelectionByDomain.ai).toEqual({
      domain: 'ai',
      bindingId: binding.bindingId,
      modelId: binding.modelId,
    });
    expect(state.capabilityBindingsById[binding.bindingId]).toEqual(binding);
  });

  it('没有正式 Embedding Binding 时，模型偏好更新不会创建活动路由', () => {
    /** 中文：只有模型偏好、没有正式 Binding 时，不得创建可执行路由。 */
    const initialState: SettingsSnapshot = {
      ...DEFAULT_SETTINGS,
      selectedModelByDomain: {
        ...DEFAULT_SETTINGS.selectedModelByDomain,
        embedding: {
          ...DEFAULT_SETTINGS.selectedModelByDomain.embedding,
          ollama: 'nomic-embed-text',
        },
      },
    };
    const harness = createSettingsActionHarness(initialState);

    harness.actions.setEmbeddingModel('embeddinggemma:latest');

    const state = harness.getState();
    expect(state.selectedModelByDomain.embedding.ollama).toBe(
      'nomic-embed-text'
    );
    expect(state.capabilitySelectionByDomain.embedding).toBeUndefined();
  });

  it('刷新 AI Provider 可用目录不会从旧镜像重建正式路由', () => {
    const { binding, state: initialState } =
      createModelRouteWithStaleProviderMirror('ai');
    const harness = createSettingsActionHarness(initialState);

    harness.actions.setAiAvailableProviders(['openai', 'ollama']);

    const state = harness.getState();
    expect(state.capabilitySelectionByDomain.ai).toEqual({
      domain: 'ai',
      bindingId: binding.bindingId,
      modelId: binding.modelId,
    });
    expect(state.capabilityBindingsById[binding.bindingId]).toEqual(binding);
  });

  it('Embedding 模型写入跟随正式 Binding，而不推断其他 Provider 路由', () => {
    const { binding, state: initialState } =
      createModelRouteWithStaleProviderMirror('embedding');
    const harness = createSettingsActionHarness(initialState);

    harness.actions.setEmbeddingModel('text-embedding-v4');

    const state = harness.getState();
    expect(state.selectedModelByDomain.embedding.openai).toBe(
      'text-embedding-v4'
    );
    expect(state.capabilitySelectionByDomain.embedding).toMatchObject({
      domain: 'embedding',
      modelId: 'text-embedding-v4',
    });
    const selection = state.capabilitySelectionByDomain.embedding;
    const selectedBinding = selection
      ? state.capabilityBindingsById[selection.bindingId]
      : undefined;
    expect(selectedBinding).toMatchObject({
      domain: 'embedding',
      providerId: 'openai',
      serviceId: 'embedding',
      source: 'byok',
      secretsProfileId: 'account-a',
      credentialId: 'openai-key-a',
      modelId: 'text-embedding-v4',
    });
    expect(selectedBinding?.bindingId).not.toBe(binding.bindingId);
  });

  it('验证状态变化只更新对应 Binding，不改写正式 Selection 身份', () => {
    const aiBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'ai-account-a',
      /** 中文：验证状态变更测试使用完整冻结的 AI 凭据引用。 */
      credentialId: 'openai-key-a',
      modelId: 'gpt-4o',
      validation: 'valid',
    });
    let state: SettingsSnapshot = {
      ...DEFAULT_SETTINGS,
      capabilityBindingsById: { [aiBinding.bindingId]: aiBinding },
      capabilitySelectionByDomain: {
        ...DEFAULT_SETTINGS.capabilitySelectionByDomain,
        ai: {
          domain: 'ai',
          bindingId: aiBinding.bindingId,
          modelId: aiBinding.modelId,
        },
      },
    };
    const actions = createSettingsActions(updater => {
      const next =
        typeof updater === 'function' ? updater(state as never) : updater;
      state = { ...state, ...next };
    });

    actions.setDomainProviderHealth('ai', 'openai', {
      status: 'invalid',
      code: 'validation_required',
      source: 'byok',
      canRevalidate: true,
      canDelete: true,
    });

    expect(state.capabilitySelectionByDomain.ai).toEqual({
      domain: 'ai',
      bindingId: aiBinding.bindingId,
      modelId: aiBinding.modelId,
    });
    expect(state.capabilityBindingsById[aiBinding.bindingId]).toMatchObject({
      ...aiBinding,
      validation: 'invalid',
      validationReason: 'validation_required',
    });
  });

  it('验证健康状态只更新当前冻结的来源与凭据 Binding', () => {
    const serverBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'server',
      modelId: 'gpt-4o',
      validation: 'valid',
    });
    const byokBindingA = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'key-a',
      modelId: 'gpt-4o',
      validation: 'valid',
    });
    const byokBindingB = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-b',
      credentialId: 'key-b',
      modelId: 'gpt-4o',
      validation: 'valid',
    });
    let state: SettingsSnapshot = {
      ...DEFAULT_SETTINGS,
      capabilityBindingsById: {
        [serverBinding.bindingId]: serverBinding,
        [byokBindingA.bindingId]: byokBindingA,
        [byokBindingB.bindingId]: byokBindingB,
      },
      capabilitySelectionByDomain: {
        ...DEFAULT_SETTINGS.capabilitySelectionByDomain,
        ai: {
          domain: 'ai',
          bindingId: byokBindingA.bindingId,
          modelId: byokBindingA.modelId,
        },
      },
    };
    const actions = createSettingsActions(updater => {
      const next =
        typeof updater === 'function' ? updater(state as never) : updater;
      state = { ...state, ...next };
    });

    actions.setDomainProviderHealth('ai', 'openai', {
      status: 'invalid',
      code: 'validation_required',
      source: 'byok',
      canRevalidate: true,
      canDelete: true,
    });

    expect(state.capabilityBindingsById[byokBindingA.bindingId]).toMatchObject({
      validation: 'invalid',
      validationReason: 'validation_required',
    });
    expect(state.capabilityBindingsById[byokBindingB.bindingId]).toEqual(
      byokBindingB
    );
    expect(state.capabilityBindingsById[serverBinding.bindingId]).toEqual(
      serverBinding
    );

    actions.setDomainProviderHealth('ai', 'openai', {
      status: 'invalid',
      code: 'model_unavailable',
      source: 'server',
      canRevalidate: false,
      canDelete: false,
    });

    expect(state.capabilityBindingsById[byokBindingA.bindingId]).toMatchObject({
      validation: 'invalid',
      validationReason: 'validation_required',
    });
    expect(state.capabilityBindingsById[serverBinding.bindingId]).toEqual(
      serverBinding
    );

    actions.setDomainProviderHealth('ai', 'openai', null);

    expect(state.capabilityBindingsById[byokBindingA.bindingId]).toMatchObject({
      validation: 'valid',
      validationReason: undefined,
    });
    expect(state.capabilityBindingsById[byokBindingB.bindingId]).toEqual(
      byokBindingB
    );
    expect(state.capabilityBindingsById[serverBinding.bindingId]).toEqual(
      serverBinding
    );
  });

  it('STT Provider 汇总健康不能覆盖逐 Service 验证结果', () => {
    const failedSentenceBinding = createCapabilityBinding({
      /** 中文：该 Service 的独立验证失败，不能被 Provider 汇总状态重写。 */
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'sentence',
      source: 'byok',
      secretsProfileId: 'tencent-profile-a',
      validation: 'invalid',
      validationReason: 'sentence_validation_failed',
    });
    const validStreamingBinding = createCapabilityBinding({
      /** 中文：同凭据下另一个 Service 的独立验证成功。 */
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'streaming',
      source: 'byok',
      secretsProfileId: 'tencent-profile-a',
      validation: 'valid',
    });
    let state: SettingsSnapshot = {
      ...DEFAULT_SETTINGS,
      capabilityBindingsById: {
        [failedSentenceBinding.bindingId]: failedSentenceBinding,
        [validStreamingBinding.bindingId]: validStreamingBinding,
      },
      capabilitySelectionByDomain: {
        ...DEFAULT_SETTINGS.capabilitySelectionByDomain,
        stt: {
          domain: 'stt',
          bindingId: failedSentenceBinding.bindingId,
        },
      },
    };
    const actions = createSettingsActions(updater => {
      const next =
        typeof updater === 'function' ? updater(state as never) : updater;
      state = { ...state, ...next };
    });

    actions.setDomainProviderHealth(
      'stt',
      'tencent-asr',
      {
        status: 'valid',
        code: null,
        source: 'byok',
        canRevalidate: true,
        canDelete: true,
      }
    );

    expect(
      state.capabilityBindingsById[failedSentenceBinding.bindingId]
    ).toEqual(failedSentenceBinding);
    expect(
      state.capabilityBindingsById[validStreamingBinding.bindingId]
    ).toEqual(validStreamingBinding);
  });

  it('能力目录暂时缺少当前 Provider 时保留正式选择', () => {
    const aiBinding: CapabilityBinding = {
      bindingId: 'ai:openai:llm:byok:ai-account-a:gpt-4o',
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'ai-account-a',
      modelId: 'gpt-4o',
      validation: 'valid',
    };
    let state: SettingsSnapshot = {
      ...DEFAULT_SETTINGS,
      availableProvidersByDomain: {
        ...DEFAULT_SETTINGS.availableProvidersByDomain,
        ai: ['openai', 'ollama'],
      },
      capabilityBindingsById: { [aiBinding.bindingId]: aiBinding },
      capabilitySelectionByDomain: {
        ...DEFAULT_SETTINGS.capabilitySelectionByDomain,
        ai: { domain: 'ai', bindingId: aiBinding.bindingId, modelId: 'gpt-4o' },
      },
      capabilitySelectionByTask: {
        'interview-answer': { domain: 'ai', bindingId: aiBinding.bindingId, modelId: 'gpt-4o' },
      },
    };
    const actions = createSettingsActions(updater => {
      const next =
        typeof updater === 'function' ? updater(state as never) : updater;
      state = { ...state, ...next };
    });

    actions.setDomainAvailableProviders('ai', ['ollama']);

    expect(state.capabilitySelectionByDomain.ai).toEqual({ domain: 'ai', bindingId: aiBinding.bindingId, modelId: 'gpt-4o' });
    expect(state.capabilitySelectionByTask['interview-answer']?.bindingId).toBe(aiBinding.bindingId);
    expect(state.capabilityBindingsById[aiBinding.bindingId]).toEqual(aiBinding);
  });
});


describe('TTS model settings', () => {
  it('切换模型时原子更新正式 TTS Binding，并拒绝目录外模型', () => {
    const { actions, getState } = createSettingsActionHarness(structuredClone(DEFAULT_SETTINGS));
    const binding = createCapabilityBinding({ domain: 'tts', providerId: 'aliyun',
      serviceId: 'qwen-tts', source: 'server', modelId: 'qwen3-tts-flash', validation: 'valid' });
    actions.setCapabilityModelCatalog('tts', 'aliyun', 'server', ['qwen3-tts-flash', 'qwen3-tts-flash-2025-11-27']);
    actions.setCapabilityRoute(binding);
    actions.setDomainSelectedModel('tts', 'aliyun', 'qwen3-tts-flash-2025-11-27');
    const selection = getState().capabilitySelectionByDomain.tts;
    expect(getState().capabilityBindingsById[selection!.bindingId].modelId).toBe('qwen3-tts-flash-2025-11-27');
    actions.setDomainSelectedModel('tts', 'aliyun', 'qwen-plus');
    expect(getState().selectedModelByDomain.tts.aliyun).toBe('qwen3-tts-flash-2025-11-27');
  });

  it('删除精确凭据时清除该凭据的 TTS 目录，保留其他凭据', () => {
    const { actions, getState } = createSettingsActionHarness(structuredClone(DEFAULT_SETTINGS));
    const a = { secretsProfileId: 'default', credentialId: 'key-a' };
    const b = { secretsProfileId: 'default', credentialId: 'key-b' };
    actions.setCapabilityModelCatalog('tts', 'aliyun', 'byok', ['qwen3-tts-flash'], a);
    actions.setCapabilityModelCatalog('tts', 'aliyun', 'byok', ['qwen3-tts-flash'], b);
    actions.removeByokCredentialReferences('aliyun', a);
    const catalogs = getState().capabilityModelCatalogs.tts?.aliyun?.byok;
    expect(catalogs?.[createCapabilityCredentialKey(a)]).toBeUndefined();
    expect(catalogs?.[createCapabilityCredentialKey(b)]).toEqual(['qwen3-tts-flash']);
  });
});


it('TTS 音色动作仅写对应服务偏好，并拒绝未知音色', () => {
  const { actions, getState } = createSettingsActionHarness(structuredClone(DEFAULT_SETTINGS));
  expect(typeof actions.setTtsVoice).toBe('function');
  actions.setTtsVoice('aliyun', 'qwen-tts', 'Ethan');
  actions.setTtsVoice('local-kokoro', 'kokoro-v1_1', '3');
  actions.setTtsVoice('aliyun', 'qwen-tts', 'unsupported');
  expect(getState().ttsVoiceByService).toEqual({
    [JSON.stringify(['aliyun', 'qwen-tts'])]: 'Ethan',
    [JSON.stringify(['local-kokoro', 'kokoro-v1_1'])]: '3',
  });
  expect(getState().capabilitySelectionByDomain).toEqual(DEFAULT_SETTINGS.capabilitySelectionByDomain);
});
