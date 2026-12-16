import { describe, expect, it } from 'vitest';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { capabilityHealthRegistry } from '../capabilityHealthRegistry';
import { recordAiRequestHealth } from '../aiRequestHealth';

describe('实际请求健康结果', () => {
  const binding = createCapabilityBinding({ domain: 'ai', providerId: 'deepseek', serviceId: 'llm', source: 'byok', secretsProfileId: 'p', credentialId: 'real-request-key', modelId: 'chat', validation: 'valid' });
  const input = { question: 'test', selectionSnapshot: { binding, baseUrl: 'https://api.deepseek.com' } };
  const key = JSON.stringify([binding.bindingId, binding.modelId, input.selectionSnapshot.baseUrl]);
  it('服务失败只记录请求冻结的绑定', () => {
    recordAiRequestHealth(input, { code: 'retryable', reason: 'network_error' }, 1000);
    expect(capabilityHealthRegistry.get(key, 1000).status).toBe('unavailable');
  });
  it('用户取消不标记服务故障', () => {
    recordAiRequestHealth(input, { code: 'retryable', reason: 'cancelled' }, 2000);
    expect(capabilityHealthRegistry.get(key, 2000).status).toBe('unavailable');
  });
});
