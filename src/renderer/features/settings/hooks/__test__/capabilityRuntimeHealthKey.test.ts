import { describe, expect, it } from 'vitest';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { capabilityRuntimeHealthKey } from '../capabilityRuntimeHealthKey';

describe('capability runtime health key', () => {
  it('uses the selected provider address rather than the Ollama address', () => {
    const binding = createCapabilityBinding({ domain: 'ai', providerId: 'deepseek', serviceId: 'llm', source: 'byok', secretsProfileId: 'p', credentialId: 'c', modelId: 'deepseek-chat', validation: 'valid' });
    expect(capabilityRuntimeHealthKey(binding, 'deepseek-chat', { deepseek: { baseUrl: 'https://api.deepseek.com' }, ollama: { baseUrl: 'http://localhost:11434' } })).toBe(JSON.stringify([binding.bindingId, 'deepseek-chat', 'https://api.deepseek.com']));
  });
  it('uses the manifest address when no address is saved', () => {
    const binding = createCapabilityBinding({ domain: 'ai', providerId: 'ollama', serviceId: 'llm', source: 'byok', secretsProfileId: 'p', credentialId: 'c', modelId: 'gemma', validation: 'valid' });
    expect(capabilityRuntimeHealthKey(binding, 'gemma', {})).toContain('11434');
  });
});
