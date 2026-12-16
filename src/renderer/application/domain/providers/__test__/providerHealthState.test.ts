import { describe, expect, it } from 'vitest';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';

import {
  resolveAiProviderHealth,
  resolveEmbeddingProviderHealth,
} from '../providerHealthState';

describe('resolveAiProviderHealth', () => {
  it('marks a frozen Server model unavailable after the refreshed catalog removes it', () => {
    const result = resolveAiProviderHealth({
      providerId: 'aliyun-mock',
      source: 'server',
      selectedModel: 'qwen-vl-max',
      availableModels: ['qwen-vl-plus'],
      lastValidatedAt: null,
      serverManagedProviders: ['aliyun-mock'],
    });

    expect(result).toMatchObject({
      status: 'invalid',
      code: 'model_unavailable',
      source: 'server',
    });
  });

  it('does not call a frozen Server model unavailable before its catalog is discovered', () => {
    const result = resolveAiProviderHealth({
      providerId: 'aliyun-mock',
      source: 'server',
      selectedModel: 'qwen-vl-max',
      availableModels: undefined,
      lastValidatedAt: null,
      serverManagedProviders: ['aliyun-mock'],
    });

    expect(result).toMatchObject({ status: 'valid', source: 'server' });
  });
});

describe('resolveEmbeddingProviderHealth', () => {
  /** 中文：模拟旧配置丢失 Embedding 时间戳，但同一精确凭据的文本绑定仍已验证。 */
  const embedding = createCapabilityBinding({ domain: 'embedding', providerId: 'aliyun', serviceId: 'embedding', source: 'byok', secretsProfileId: 'work', credentialId: 'key-a', modelId: 'vector', validation: 'invalid', validationReason: 'validation_required' });
  const verifiedText = createCapabilityBinding({ ...embedding, domain: 'ai', serviceId: 'llm', modelId: 'chat', validation: 'valid', validationReason: undefined });
  it('同一精确凭据的验证事实不受另一能力域空时间戳影响', () => {
    expect(resolveEmbeddingProviderHealth({ providerId: 'aliyun', source: 'byok', selectedModel: 'vector', availableModels: ['vector'], lastValidatedAt: null, serverManagedProviders: [], binding: embedding, credentialBindings: [verifiedText] })).toMatchObject({ status: 'valid', code: null });
  });
  it.each([
    { credentialId: 'key-b' }, { secretsProfileId: 'other' }, { providerId: 'openai' }, { source: 'server' as const },
  ])('不借用其他凭据、档案、Provider 或来源的验证事实：%j', override => {
    expect(resolveEmbeddingProviderHealth({ providerId: 'aliyun', source: 'byok', selectedModel: 'vector', availableModels: ['vector'], lastValidatedAt: 123, serverManagedProviders: [], binding: embedding, credentialBindings: [{ ...verifiedText, ...override }] })).toMatchObject({ status: 'invalid', code: 'validation_required' });
  });
  it('真实凭据失败不能被同凭据的历史有效模型覆盖', () => {
    expect(resolveEmbeddingProviderHealth({ providerId: 'aliyun', source: 'byok', selectedModel: 'vector', availableModels: ['vector'], lastValidatedAt: 123, serverManagedProviders: [], binding: { ...embedding, validationReason: 'provider_auth_failed' }, credentialBindings: [verifiedText] })).toMatchObject({ status: 'invalid' });
  });
  it('凭据已验证也不能忽略当前能力的空目录', () => {
    expect(resolveEmbeddingProviderHealth({ providerId: 'aliyun', source: 'byok', selectedModel: 'vector', availableModels: [], lastValidatedAt: null, serverManagedProviders: [], binding: embedding, credentialBindings: [verifiedText] })).toMatchObject({ status: 'invalid', code: 'catalog_empty' });
  });
  it('marks a frozen Server model unavailable after the refreshed catalog removes it', () => {
    const result = resolveEmbeddingProviderHealth({
      providerId: 'aliyun',
      source: 'server',
      selectedModel: 'text-embedding-v4',
      availableModels: ['text-embedding-v3'],
      lastValidatedAt: null,
      serverManagedProviders: ['aliyun'],
    });

    expect(result).toMatchObject({
      status: 'invalid',
      code: 'model_unavailable',
      source: 'server',
    });
  });

  it('does not call a frozen Server model unavailable before its catalog is discovered', () => {
    const result = resolveEmbeddingProviderHealth({
      providerId: 'aliyun',
      source: 'server',
      selectedModel: 'text-embedding-v4',
      availableModels: undefined,
      lastValidatedAt: null,
      serverManagedProviders: ['aliyun'],
    });

    expect(result).toMatchObject({ status: 'valid', source: 'server' });
  });
});
