import { describe, expect, it, vi } from 'vitest';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { publishModelCatalogProbe } from '../providerHealthState';

describe('目录探测健康隔离', () => {
  it('单域目录结果不修改未包含域的绑定或健康', () => {
    const ai = createCapabilityBinding({ domain: 'ai', providerId: 'aliyun', serviceId: 'llm', source: 'byok', secretsProfileId: 'work', credentialId: 'key-a', modelId: 'chat', validation: 'valid' });
    const embedding = createCapabilityBinding({ domain: 'embedding', providerId: 'aliyun', serviceId: 'embedding', source: 'byok', secretsProfileId: 'work', credentialId: 'key-a', modelId: 'vector', validation: 'valid' });
    const upsertCapabilityBinding = vi.fn(); const setDomainProviderHealth = vi.fn();
    publishModelCatalogProbe({ settings: { capabilityBindingsById: { [ai.bindingId]: ai, [embedding.bindingId]: embedding }, capabilitySelectionByDomain: { ai: { domain: 'ai', bindingId: ai.bindingId }, embedding: { domain: 'embedding', bindingId: embedding.bindingId } }, upsertCapabilityBinding, setDomainProviderHealth }, providerId: 'aliyun', credential: { secretsProfileId: 'work', credentialId: 'key-a' }, catalogs: { ai: ['chat'] } });
    expect(upsertCapabilityBinding).toHaveBeenCalledTimes(1);
    expect(upsertCapabilityBinding).toHaveBeenCalledWith(expect.objectContaining({ bindingId: ai.bindingId }));
    expect(setDomainProviderHealth).not.toHaveBeenCalledWith('embedding', expect.anything(), expect.anything());
  });
  it('非选中历史模型失效不得覆盖同凭据当前有效模型的健康', () => {
    /** 中文：同凭据有两个历史绑定；用户实际选择仍存在的模型。 */
    const active = createCapabilityBinding({ domain: 'ai', providerId: 'ollama', serviceId: 'llm', source: 'byok', secretsProfileId: 'work', credentialId: 'key-a', modelId: 'present', validation: 'valid' });
    const old = createCapabilityBinding({ ...active, modelId: 'removed' });
    const setDomainProviderHealth = vi.fn();
    publishModelCatalogProbe({ settings: {
      capabilityBindingsById: { [active.bindingId]: active, [old.bindingId]: old },
      capabilitySelectionByDomain: { ai: { domain: 'ai', bindingId: active.bindingId, modelId: 'present' } },
      upsertCapabilityBinding: vi.fn(), setDomainProviderHealth,
    }, providerId: 'ollama', credential: { secretsProfileId: 'work', credentialId: 'key-a' }, catalogs: { ai: ['present'] } });
    expect(setDomainProviderHealth).toHaveBeenLastCalledWith('ai', 'ollama', expect.objectContaining({ status: 'valid' }));
  });
  it.each(['server', 'other-key'] as const)('探测不能污染当前 %s 路由', mode => {
    /** 中文：目标 BYOK 与当前同服务商的另一来源或凭据并存。 */
    const target = createCapabilityBinding({ domain: 'ai', providerId: 'aliyun', serviceId: 'llm', source: 'byok', secretsProfileId: 'work', credentialId: 'key-a', modelId: 'chat', validation: 'valid' });
    const selected = createCapabilityBinding({ ...target, source: mode === 'server' ? 'server' : 'byok', credentialId: 'key-b' });
    const setDomainProviderHealth = vi.fn(); const upsertCapabilityBinding = vi.fn();
    publishModelCatalogProbe({ settings: { capabilityBindingsById: { [target.bindingId]: target, [selected.bindingId]: selected }, capabilitySelectionByDomain: { ai: { domain: 'ai', bindingId: selected.bindingId } }, upsertCapabilityBinding, setDomainProviderHealth }, providerId: 'aliyun', credential: { secretsProfileId: 'work', credentialId: 'key-a' }, failure: 'service_unreachable' });
    expect(setDomainProviderHealth).not.toHaveBeenCalled();
    expect(upsertCapabilityBinding).toHaveBeenCalledOnce();
    expect(upsertCapabilityBinding).toHaveBeenCalledWith(expect.objectContaining({ bindingId: target.bindingId, validation: 'invalid' }));
  });
});
