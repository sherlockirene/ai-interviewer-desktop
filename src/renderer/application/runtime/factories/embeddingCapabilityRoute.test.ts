import { describe, expect, it } from 'vitest';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { resolveEmbeddingExecutionRoute } from './embeddingCapabilityRoute';

describe('异常选择的 Embedding 执行边界', () => {
  it.each(['service_unreachable', 'catalog_refresh_failed', 'model_unavailable', 'catalog_empty'])('%s 不能发请求或回退', validationReason => {
    /** 中文：用户已经明确选择的完整 BYOK 身份；目录仍保留上次有效缓存。 */
    const binding = createCapabilityBinding({ domain: 'embedding', providerId: 'ollama', serviceId: 'embedding', source: 'byok', secretsProfileId: 'work', credentialId: 'key-a', modelId: 'embeddinggemma', validation: 'invalid', validationReason });
    const result = resolveEmbeddingExecutionRoute({ capabilityBinding: binding,
      capabilitySelection: { domain: 'embedding', bindingId: binding.bindingId, modelId: binding.modelId },
      runtimeAvailableProviders: ['ollama', 'aliyun'], providerBaseUrl: 'http://localhost:11434',
      ollamaServerBaseUrl: '', serverManagedProviders: 'aliyun', availableModels: ['embeddinggemma'] });
    expect(result).toEqual({ status: 'unavailable', error: { code: 'provider_not_configured' } });
  });
});
