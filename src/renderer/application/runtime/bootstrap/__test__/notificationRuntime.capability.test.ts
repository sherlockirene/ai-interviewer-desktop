import { afterEach, describe, expect, it } from 'vitest';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { getNotificationRuntime, resetNotificationRuntimeForStories } from '../notificationRuntime';
import { createEmbeddingHandlers } from 'renderer/features/settings/hooks/core/mappers/useSettingScreenState.helpers';
import { createSttSelectionBindings } from 'renderer/features/settings/hooks/core/orchestrator/settingsCore.sttBindings';

const initialState = useSettingsStore.getState();

afterEach(() => {
  resetNotificationRuntimeForStories();
  useSettingsStore.setState(initialState, true);
});

describe('选中能力的失效反馈', () => {
  it('启动不误报有同凭据验证证据且模型仍在目录中的旧缺验证状态', () => {
    const embedding = createCapabilityBinding({ domain: 'embedding', providerId: 'aliyun', serviceId: 'embedding', source: 'byok', secretsProfileId: 'profile', credentialId: 'key', modelId: 'vector', validation: 'invalid', validationReason: 'validation_required' });
    const ai = createCapabilityBinding({ ...embedding, domain: 'ai', serviceId: 'llm', modelId: 'chat', validation: 'valid', validationReason: undefined });
    useSettingsStore.setState({ capabilityBindingsById: { [embedding.bindingId]: embedding, [ai.bindingId]: ai }, capabilitySelectionByDomain: { embedding: { domain: 'embedding', bindingId: embedding.bindingId, modelId: 'vector' } }, capabilityModelCatalogs: {}, providerHealthByDomain: { ai: {}, embedding: {}, stt: {}, tts: {},
                                                                                                                                                                                                                                                                                                                                 ocr: {} } });
    useSettingsStore.getState().setCapabilityModelCatalog('embedding', 'aliyun', 'byok', ['vector'], { secretsProfileId: 'profile', credentialId: 'key' });
    expect(getNotificationRuntime().center.getState().messages).toHaveLength(0);
  });
  it('精确凭据目录刷新即可发现失效，不依赖设置页额外更新健康状态', () => {
    const binding = createCapabilityBinding({ domain: 'embedding', providerId: 'aliyun', serviceId: 'embedding', source: 'byok', secretsProfileId: 'profile', credentialId: 'a', modelId: 'vector', validation: 'valid' });
    useSettingsStore.setState({ capabilityBindingsById: { [binding.bindingId]: binding }, capabilitySelectionByDomain: { embedding: { domain: 'embedding', bindingId: binding.bindingId, modelId: 'vector' } }, capabilityModelCatalogs: {}, providerHealthByDomain: { ai: {}, embedding: {}, stt: {}, tts: {},
                                                                                                                                                                                                                                                                                                       ocr: {} } });
    const center = getNotificationRuntime().center;
    useSettingsStore.getState().setCapabilityModelCatalog('embedding', 'aliyun', 'byok', [], { secretsProfileId: 'profile', credentialId: 'b' });
    useSettingsStore.getState().setCapabilityModelCatalog('embedding', 'aliyun', 'server', []);
    expect(center.getState().messages).toHaveLength(0);
    useSettingsStore.getState().setCapabilityModelCatalog('embedding', 'aliyun', 'byok', [], { secretsProfileId: 'profile', credentialId: 'a' });
    expect(center.getState().messages).toHaveLength(1);
    expect(useSettingsStore.getState().capabilitySelectionByDomain.embedding?.modelId).toBe('vector');
  });
  it('另一份凭据或 STT 服务失效不通知当前有效的选择', () => {
    const selected = createCapabilityBinding({ domain: 'stt', providerId: 'tencent-asr', serviceId: 'tencent-sentence', source: 'byok', secretsProfileId: 'profile', credentialId: 'a', validation: 'valid' });
    const other = createCapabilityBinding({ ...selected, serviceId: 'tencent-realtime', credentialId: 'b', validation: 'valid' });
    useSettingsStore.setState({ capabilityBindingsById: { [selected.bindingId]: selected, [other.bindingId]: other }, capabilitySelectionByDomain: { stt: { domain: 'stt', bindingId: selected.bindingId } }, providerHealthByDomain: { ai: {}, embedding: {}, stt: {}, tts: {},
                                                                                                                                                                                                                                                                        ocr: {} } });
    const center = getNotificationRuntime().center;
    useSettingsStore.setState({ capabilityBindingsById: { [selected.bindingId]: selected, [other.bindingId]: { ...other, validation: 'invalid' } } });
    useSettingsStore.getState().setDomainProviderHealth('stt', 'tencent-asr', { status: 'invalid', code: 'validation_required', source: 'byok', canRevalidate: true, canDelete: true });
    expect(center.getState().messages).toHaveLength(0);
  });

  it('健康恢复后再次失效会重新通知，重复刷新与关闭消息不会重复发布', () => {
    const binding = createCapabilityBinding({ domain: 'ai', providerId: 'aliyun', serviceId: 'llm', source: 'server', modelId: 'chat', validation: 'valid' });
    useSettingsStore.setState({ capabilityBindingsById: { [binding.bindingId]: binding }, capabilitySelectionByDomain: { ai: { domain: 'ai', bindingId: binding.bindingId } }, providerHealthByDomain: { ai: {}, embedding: {}, stt: {}, tts: {},
                                                                                                                                                                                                                                         ocr: {} } });
    const center = getNotificationRuntime().center;
    getNotificationRuntime().setCapabilityFeedbackAuthenticated(true);
    const fail = () => useSettingsStore.getState().setDomainProviderHealth('ai', 'aliyun', { status: 'invalid', code: 'catalog_empty', source: 'server', canRevalidate: false, canDelete: false });
    fail();
    expect(center.getState().messages[0]?.capabilityContext?.source).toBe('server');
    center.dismiss(center.getState().messages[0]!.id);
    fail();
    expect(center.getState().messages).toHaveLength(0);
    useSettingsStore.getState().setDomainProviderHealth('ai', 'aliyun', null);
    fail();
    expect(center.getState().history[0]?.occurrences).toBe(2);
  });
  it('STT 未验证的具体服务选择失败提供定位反馈', () => {
    const center = getNotificationRuntime().center;
    const handlers = createSttSelectionBindings({ persistSttSelection: () => undefined });
    handlers.onSttCapabilitySelect('tencent-asr', 'tencent-realtime', 'byok');
    expect(center.getState().messages).toHaveLength(1);
    expect(center.getState().messages[0]?.action?.settingsTarget).toMatchObject({ domain: 'stt', providerId: 'tencent-asr', serviceId: 'tencent-realtime' });
  });

  it('模型验证失败不清空已冻结的 Embedding 模型并通知', async () => {
    const center = getNotificationRuntime().center;
    let remembered = 'original-vector';
    const handlers = createEmbeddingHandlers({
      embeddingAvailableProviders: ['ollama'], embeddingProvider: 'ollama',
      selectedEmbeddingModels: { ollama: remembered }, setEmbeddingCapabilityRoute: () => false,
      setEmbeddingModel: value => { remembered = value; },
      setDomainSelectedModel: (_domain, _provider, value) => { remembered = value; },
      setEmbeddingModelErrorCode: () => undefined,
      validateModelByProvider: { ollama: async () => ({ ok: false, errorCode: 'provider_not_configured' }) },
    });
    handlers.handleEmbeddingModelSelect('ollama', 'broken-vector');
    await Promise.resolve();
    await Promise.resolve();
    expect(remembered).toBe('original-vector');
    expect(center.getState().messages).toHaveLength(1);
  });
  it.each(['ollama', 'aliyun', 'openai'] as const)('点击不可用的 %s 卡片会收到设置通知', providerId => {
    const before = useSettingsStore.getState().capabilitySelectionByDomain;
    const center = getNotificationRuntime().center;
    const handlers = createEmbeddingHandlers({
      embeddingAvailableProviders: [], embeddingProvider: null,
      selectedEmbeddingModels: {}, setEmbeddingCapabilityRoute: () => false,
      setEmbeddingModel: () => undefined, setDomainSelectedModel: () => undefined,
      setEmbeddingModelErrorCode: () => undefined, validateModelByProvider: {},
    });
    handlers.handleEmbeddingProviderSelect(providerId);
    expect(center.getState().messages).toHaveLength(1);
    expect(center.getState().messages[0]?.action?.settingsTarget).toMatchObject({ domain: 'embedding', providerId });
    expect(useSettingsStore.getState().capabilitySelectionByDomain).toEqual(before);
    center.dismiss(center.getState().messages[0]!.id);
    handlers.handleEmbeddingProviderSelect(providerId);
    expect(center.getState().messages).toHaveLength(1);
  });
  it.each(['ollama', 'aliyun', 'openai'])('通知 %s 的 Embedding 失效且保留冻结路由', providerId => {
    const binding = createCapabilityBinding({
      domain: 'embedding', providerId, serviceId: 'embedding', source: 'byok',
      secretsProfileId: 'test-profile', credentialId: 'credential-a',
      modelId: 'vector-model', validation: 'valid',
    });
    const selection = { domain: 'embedding' as const, bindingId: binding.bindingId, modelId: binding.modelId };
    useSettingsStore.setState({
      capabilityBindingsById: { [binding.bindingId]: binding },
      capabilitySelectionByDomain: { ...initialState.capabilitySelectionByDomain, embedding: selection },
      providerHealthByDomain: { ai: {}, embedding: {}, stt: {}, tts: {},
                                                                ocr: {} },
    });
    const center = getNotificationRuntime().center;
    const health = { status: 'invalid' as const, code: 'model_unavailable' as const, source: 'byok' as const, canRevalidate: true, canDelete: true };
    useSettingsStore.getState().setDomainProviderHealth('embedding', providerId, health);
    expect(center.getState().messages).toHaveLength(1);
    expect(center.getState().messages[0]?.action?.settingsTarget).toMatchObject({ domain: 'embedding', providerId });
    expect(useSettingsStore.getState().capabilitySelectionByDomain.embedding).toEqual(selection);
    useSettingsStore.getState().setDomainProviderHealth('embedding', providerId, { ...health });
    expect(center.getState().history[0]?.occurrences).toBe(1);
    expect(JSON.stringify(center.getState())).not.toContain('credential-a');
    expect(JSON.stringify(center.getState())).not.toContain('test-profile');
  });
});
