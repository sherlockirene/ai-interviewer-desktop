import { describe, expect, it } from 'vitest';

import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import {
  createCapabilityBinding,
} from 'shared/capabilities/capabilitySelection';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';
import {
  projectFormalBindingCredentialSelection,
  resolveAiCapabilityRouteDecision,
  resolveEmbeddingCapabilityRouteDecision,
  resolveSelectedByokCredentialBinding,
} from '../settingsCore.capabilityRouteSelection';
import type { CapabilityRouteSettings } from '../settingsCore.capabilityRouteSelection';

const createSettings = (
  /** 中文：测试所需覆盖的非敏感设置快照字段。 */
  overrides: Partial<CapabilityRouteSettings> = {}
): CapabilityRouteSettings => ({
  ...DEFAULT_SETTINGS,
  ...overrides,
});

describe('settings capability route selection policy', () => {
  it.each(['ai', 'embedding'] as const)('用户可选择有完整身份但连接失效的 %s 卡片，不借用其他凭据', (domain) => {
    const binding = createCapabilityBinding({ domain, providerId: 'ollama', serviceId: domain === 'ai' ? 'llm' : 'embedding', source: 'byok', secretsProfileId: 'default', credentialId: 'saved', modelId: 'saved-model', validation: 'invalid', validationReason: 'service_unreachable' });
    const settings = createSettings({ capabilityBindingsById: { [binding.bindingId]: binding }, capabilityModelCatalogs: { [domain]: { ollama: { byok: { [createCapabilityCredentialKey({ secretsProfileId: 'default', credentialId: 'saved' })]: [] } } } }, providerSourceByDomain: { ...DEFAULT_SETTINGS.providerSourceByDomain, [domain]: { ollama: 'byok' } }, selectedModelByDomain: { ...DEFAULT_SETTINGS.selectedModelByDomain, [domain]: { ollama: 'saved-model' } } });
    const decision = domain === 'ai'
      ? resolveAiCapabilityRouteDecision({ settings, providerId: 'ollama', activeProvider: 'aliyun', activeSource: 'byok', credentialId: 'saved' })
      : resolveEmbeddingCapabilityRouteDecision({ settings, providerId: 'ollama', modelId: 'saved-model', credentialId: 'saved' });
    expect(decision).toMatchObject({ kind: 'select', binding: { bindingId: binding.bindingId, validation: 'invalid', validationReason: 'service_unreachable' } });
  });
  it('Embedding 空目录返回具体选择失败原因，而不是只返回空绑定', () => {
    const settings = createSettings({ capabilityModelCatalogs: { embedding: { ollama: { byok: { [createCapabilityCredentialKey({ secretsProfileId: 'default', credentialId: 'test' })]: [] } } } }, providerSourceByDomain: { ...DEFAULT_SETTINGS.providerSourceByDomain, embedding: { ollama: 'byok' } } });
    expect(resolveEmbeddingCapabilityRouteDecision({ settings, providerId: 'ollama', modelId: 'vector', credentialId: 'test' })).toMatchObject({ kind: 'unavailable', reason: 'catalog_empty' });
  });
  it('旧 Embedding 仅缺验证事实时使用同一精确凭据的已验证文本 Binding，不必切换模型', () => {
    const embedding = createCapabilityBinding({ domain: 'embedding', providerId: 'aliyun', serviceId: 'embedding', source: 'byok', secretsProfileId: 'default', credentialId: 'key', modelId: 'vector', validation: 'invalid', validationReason: 'validation_required' });
    const ai = createCapabilityBinding({ ...embedding, domain: 'ai', serviceId: 'llm', modelId: 'chat', validation: 'valid', validationReason: undefined });
    const settings = createSettings({ capabilityBindingsById: { [embedding.bindingId]: embedding, [ai.bindingId]: ai }, capabilityModelCatalogs: { embedding: { aliyun: { byok: { [createCapabilityCredentialKey({ secretsProfileId: 'default', credentialId: 'key' })]: ['vector'] } } } }, providerSourceByDomain: { ...DEFAULT_SETTINGS.providerSourceByDomain, embedding: { aliyun: 'byok' } } });
    const restored = resolveEmbeddingCapabilityRouteDecision({ settings, providerId: 'aliyun', modelId: 'vector', credentialId: 'key' });
    expect(restored).toMatchObject({ kind: 'select', binding: { bindingId: embedding.bindingId, modelId: 'vector', validation: 'valid' } });
    expect(restored.kind !== 'unavailable' && restored.binding.validationReason).toBeUndefined();
    expect(settings.capabilityBindingsById[embedding.bindingId]?.validation).toBe('invalid');
  });
  it('Embedding 已知目录移除模型后拒绝重新构造有效路由', () => {
    const settings = createSettings({ byokActiveProfileId: 'default', capabilityModelCatalogs: {}, providerSourceByDomain: { ...DEFAULT_SETTINGS.providerSourceByDomain, embedding: { ollama: 'byok' } } });
    settings.capabilityModelCatalogs = { embedding: { ollama: { byok: { [createCapabilityCredentialKey({ secretsProfileId: 'default', credentialId: 'test' })]: ['other-vector'] } } } };
    expect(resolveEmbeddingCapabilityRouteDecision({ settings, providerId: 'ollama', modelId: 'removed-vector', credentialId: 'test' })).toMatchObject({ kind: 'unavailable', reason: 'model_unavailable' });
  });
  it('保留已失效的当前 Binding，不把保留路由误作验证成功', () => {
    const binding = createCapabilityBinding({ domain: 'ai', providerId: 'ollama', serviceId: 'llm', source: 'byok', secretsProfileId: 'default', credentialId: 'test', modelId: 'chat', validation: 'invalid', validationReason: 'validation_required' });
    const settings = createSettings({
      capabilityBindingsById: { [binding.bindingId]: binding },
      capabilitySelectionByDomain: { ai: { domain: 'ai', bindingId: binding.bindingId, modelId: 'chat' } },
      providerSourceByDomain: { ...DEFAULT_SETTINGS.providerSourceByDomain, ai: { ollama: 'byok' } },
    });
    expect(resolveAiCapabilityRouteDecision({ settings, providerId: 'ollama', activeProvider: 'ollama', activeSource: 'byok', credentialId: 'test', secretsProfileId: 'default' })).toMatchObject({ kind: 'preserve', binding: { validation: 'invalid' } });
    expect(settings.capabilitySelectionByDomain.ai?.bindingId).toBe(binding.bindingId);
  });
  it('正式 BYOK Binding 覆盖设置摘要中的旧凭据选中值', () => {
    const binding = createCapabilityBinding({
      /** 中文：投影测试使用 AI 能力域。 */
      domain: 'ai',
      /** 中文：正式 Binding 中被冻结的 Provider。 */
      providerId: 'ollama',
      /** 中文：AI 请求使用 LLM Service。 */
      serviceId: 'llm',
      /** 中文：测试活动 Provider 使用 BYOK 来源。 */
      source: 'byok',
      /** 中文：凭据所在的活动档案。 */
      secretsProfileId: 'profile-a',
      /** 中文：正式路由冻结的凭据身份。 */
      credentialId: 'credential-a',
      /** 中文：正式路由冻结的模型。 */
      modelId: 'openbmb/minicpm5:latest',
      /** 中文：测试中正式路由已通过验证。 */
      validation: 'valid',
    });

    const selected = projectFormalBindingCredentialSelection({
      /** 中文：当前 UI 正在展示 AI 能力域。 */
      domain: 'ai',
      /** 中文：安全凭据摘要中残留的旧选择。 */
      selectedIds: { ollama: 'credential-old' },
      /** 中文：当前活动凭据档案。 */
      activeProfileId: 'profile-a',
      /** 中文：正式 AI 路由 Binding。 */
      binding,
      /** 中文：仅当正式凭据仍存在于摘要时才投影。 */
      credentialExists: (providerId, credentialId) =>
        providerId === 'ollama' && credentialId === 'credential-a',
    });

    expect(selected).toEqual({ ollama: 'credential-a' });
  });

  it('正式凭据不在当前档案摘要中时清除过期 UI 选中值', () => {
    const binding = createCapabilityBinding({
      /** 中文：投影测试使用 Embedding 能力域。 */
      domain: 'embedding',
      /** 中文：正式 Binding 中被冻结的 Provider。 */
      providerId: 'aliyun',
      /** 中文：Embedding 请求使用 Embedding Service。 */
      serviceId: 'embedding',
      /** 中文：测试活动 Provider 使用 BYOK 来源。 */
      source: 'byok',
      /** 中文：正式凭据属于另一个档案。 */
      secretsProfileId: 'profile-a',
      /** 中文：正式路由冻结的凭据身份。 */
      credentialId: 'credential-a',
      /** 中文：正式路由冻结的模型。 */
      modelId: 'text-embedding-v4',
      /** 中文：测试中正式路由已通过验证。 */
      validation: 'valid',
    });

    const selected = projectFormalBindingCredentialSelection({
      /** 中文：当前 UI 正在展示 Embedding 能力域。 */
      domain: 'embedding',
      /** 中文：摘要选择中存在的其他凭据。 */
      selectedIds: { aliyun: 'credential-old' },
      /** 中文：当前活动档案与正式 Binding 一致。 */
      activeProfileId: 'profile-a',
      binding,
      /** 中文：测试摘要不含正式凭据。 */
      credentialExists: () => false,
    });

    expect(selected).toEqual({ aliyun: '' });
  });

  it('为 AI BYOK 选择精确凭据目录中的用户模型', () => {
    const credentialId = 'ollama-key-a';
    const modelId = 'openbmb/minicpm5:latest';
    const credentialKey = createCapabilityCredentialKey({
      /** 中文：模型目录所属的 BYOK 安全档案。 */
      secretsProfileId: 'profile-a',
      /** 中文：模型目录所属的精确凭据 ID。 */
      credentialId,
    });
    const settings = createSettings({
      byokActiveProfileId: 'profile-a',
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        ai: { ...DEFAULT_SETTINGS.providerSourceByDomain.ai, ollama: 'byok' },
      },
      selectedModelByDomain: {
        ...DEFAULT_SETTINGS.selectedModelByDomain,
        ai: { ...DEFAULT_SETTINGS.selectedModelByDomain.ai, ollama: modelId },
      },
      capabilityModelCatalogs: {
        ...DEFAULT_SETTINGS.capabilityModelCatalogs,
        ai: {
          ...DEFAULT_SETTINGS.capabilityModelCatalogs.ai,
          ollama: { byok: { [credentialKey]: [modelId] } },
        },
      },
    });

    const decision = resolveAiCapabilityRouteDecision({
      /** 中文：路由策略读取的全局设置快照。 */
      settings,
      /** 中文：用户在设置页点击的 AI Provider。 */
      providerId: 'ollama',
      /** 中文：当前正式 Binding 的 Provider；未选择时为空。 */
      activeProvider: null,
      /** 中文：当前正式 Binding 的来源；未选择时为空。 */
      activeSource: null,
      /** 中文：安全凭据摘要中该 Provider 当前被选中的凭据 ID。 */
      credentialId,
      /** 中文：本次设置页选择使用的安全凭据档案 ID。 */
      secretsProfileId: 'profile-a',
    });

    expect(decision).toMatchObject({
      kind: 'select',
      binding: {
        domain: 'ai',
        providerId: 'ollama',
        serviceId: 'llm',
        source: 'byok',
        secretsProfileId: 'profile-a',
        credentialId,
        modelId,
        validation: 'valid',
      },
    });
  });

  it('重复激活同一条 AI Binding 时保留用户已冻结模型', () => {
    const credentialId = 'ollama-key-a';
    const modelId = 'openbmb/minicpm5:latest';
    const binding = createCapabilityBinding({
      /** 中文：该选择属于 AI 能力域。 */
      domain: 'ai',
      /** 中文：测试中的活动 Provider。 */
      providerId: 'ollama',
      /** 中文：AI 文本生成使用 LLM Service。 */
      serviceId: 'llm',
      /** 中文：当前活动路由使用用户自有凭据。 */
      source: 'byok',
      /** 中文：当前凭据所在的安全档案。 */
      secretsProfileId: 'profile-a',
      /** 中文：当前正式路由冻结的安全凭据 ID。 */
      credentialId,
      /** 中文：当前用户已经选定的模型。 */
      modelId,
      /** 中文：该 Provider Service 已通过验证。 */
      validation: 'valid',
    });
    const settings = createSettings({
      byokActiveProfileId: 'profile-a',
      capabilitySelectionByDomain: {
        ...DEFAULT_SETTINGS.capabilitySelectionByDomain,
        ai: { domain: 'ai', bindingId: binding.bindingId, modelId },
      },
      capabilityBindingsById: {
        ...DEFAULT_SETTINGS.capabilityBindingsById,
        [binding.bindingId]: binding,
      },
      capabilityModelCatalogs: {},
    });

    const decision = resolveAiCapabilityRouteDecision({
      /** 中文：已存在正式路由的设置快照。 */
      settings,
      /** 中文：用户再次点击的 Provider。 */
      providerId: 'ollama',
      /** 中文：正式活动路由当前 Provider。 */
      activeProvider: 'ollama',
      /** 中文：正式活动路由当前来源。 */
      activeSource: 'byok',
      /** 中文：当前正式路由冻结的凭据 ID。 */
      credentialId,
      /** 中文：当前正式路由冻结的凭据档案。 */
      secretsProfileId: 'profile-a',
    });

    expect(decision).toEqual({ kind: 'preserve', binding });
  });

  it('Embedding BYOK 路由绑定设置页明确选中的凭据和模型', () => {
    const credentialId = 'aliyun-embedding-key';
    const modelId = 'text-embedding-v4';
    const settings = createSettings({
      byokActiveProfileId: 'profile-a',
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        embedding: {
          ...DEFAULT_SETTINGS.providerSourceByDomain.embedding,
          aliyun: 'byok',
        },
      },
    });

    const binding = resolveEmbeddingCapabilityRouteDecision({
      /** 中文：当前设置页的全局设置快照。 */
      settings,
      /** 中文：用户点击的 Embedding Provider。 */
      providerId: 'aliyun',
      /** 中文：设置页模型选择器当前显示的模型。 */
      modelId,
      /** 中文：设置页安全凭据摘要当前选择的凭据 ID。 */
      credentialId,
    });

    expect(binding.kind !== 'unavailable' && binding.binding).toMatchObject({
      domain: 'embedding',
      providerId: 'aliyun',
      serviceId: 'embedding',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId,
      modelId,
      validation: 'valid',
    });
  });

  it('缺少 Embedding BYOK 凭据时拒绝构造可执行 Binding', () => {
    const binding = resolveEmbeddingCapabilityRouteDecision({
      /** 中文：BYOK 来源已选但缺少凭据身份的设置快照。 */
      settings: createSettings({
        providerSourceByDomain: {
          ...DEFAULT_SETTINGS.providerSourceByDomain,
          embedding: {
            ...DEFAULT_SETTINGS.providerSourceByDomain.embedding,
            aliyun: 'byok',
          },
        },
      }),
      /** 中文：用户点击的 Embedding Provider。 */
      providerId: 'aliyun',
      /** 中文：用户界面当前选择的模型。 */
      modelId: 'text-embedding-v4',
      /** 中文：模拟没有可用凭据选择。 */
      credentialId: '',
    });

    expect(binding).toMatchObject({ kind: 'unavailable', reason: 'credential_unavailable' });
  });

  it('切换活动 BYOK 凭据只使用该凭据保存时的独立验证结果', () => {
    const currentBinding = createCapabilityBinding({
      /** 中文：当前活动路由所属能力域。 */
      domain: 'ai',
      /** 中文：目标凭据所属的 Provider。 */
      providerId: 'ollama',
      /** 中文：当前活动 AI Service。 */
      serviceId: 'llm',
      /** 中文：当前活动路由使用 BYOK。 */
      source: 'byok',
      /** 中文：当前活动凭据所在档案。 */
      secretsProfileId: 'profile-a',
      /** 中文：当前活动路由的原凭据 ID。 */
      credentialId: 'ollama-key-a',
      /** 中文：当前路由已冻结的模型 ID。 */
      modelId: 'openbmb/minicpm5:latest',
      /** 中文：当前活动凭据已经通过验证。 */
      validation: 'valid',
    });
    const settings = createSettings({
      byokActiveProfileId: 'profile-a',
      capabilitySelectionByDomain: {
        ...DEFAULT_SETTINGS.capabilitySelectionByDomain,
        ai: { domain: 'ai', bindingId: currentBinding.bindingId },
      },
      capabilityBindingsById: {
        ...DEFAULT_SETTINGS.capabilityBindingsById,
        [currentBinding.bindingId]: currentBinding,
      },
    });

    const verifiedBinding = resolveSelectedByokCredentialBinding({
      /** 中文：活动路由与候选凭据所在的设置快照。 */
      settings,
      /** 中文：本次要切换具体凭据的能力域。 */
      domain: 'ai',
      /** 中文：目标凭据所属 Provider。 */
      providerId: 'ollama',
      /** 中文：设置页用户明确选择的目标安全凭据 ID。 */
      credentialId: 'ollama-key-b',
      /** 中文：当前安全凭据档案 ID。 */
      activeProfileId: 'profile-a',
      /** 中文：目标凭据创建/更新时是否独立验证成功。 */
      credentialVerifiedWhenSaved: true,
    });

    expect(verifiedBinding).toMatchObject({
      providerId: 'ollama',
      credentialId: 'ollama-key-b',
      validation: 'valid',
      modelId: currentBinding.modelId,
    });

    const unverifiedBinding = resolveSelectedByokCredentialBinding({
      /** 中文：同一活动路由的只读设置快照。 */
      settings,
      /** 中文：目标能力域。 */
      domain: 'ai',
      /** 中文：目标 Provider。 */
      providerId: 'ollama',
      /** 中文：未经验证的新凭据 ID。 */
      credentialId: 'ollama-key-c',
      /** 中文：当前安全凭据档案 ID。 */
      activeProfileId: 'profile-a',
      /** 中文：该目标凭据尚无成功验证证据。 */
      credentialVerifiedWhenSaved: false,
    });
    expect(unverifiedBinding).toBeNull();
  });
});
