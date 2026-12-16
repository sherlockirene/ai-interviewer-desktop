import { describe, expect, it } from 'vitest';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { resolveEffectiveCapabilitySelection } from '../effectiveCapabilitySelection';

const preferred = createCapabilityBinding({ domain: 'ai', providerId: 'ollama', serviceId: 'llm', source: 'byok', secretsProfileId: 'p', credentialId: 'a', modelId: 'gemma3', validation: 'valid' });
const backup = createCapabilityBinding({ domain: 'ai', providerId: 'deepseek', serviceId: 'llm', source: 'byok', secretsProfileId: 'p', credentialId: 'b', modelId: 'deepseek-chat', validation: 'valid' });
const input = { domain: 'ai' as const, preferred, bindings: [preferred, backup], providerOrder: ['ollama', 'deepseek'], automatic: true, cloudAllowed: true, location: (id: string) => id === preferred.bindingId ? 'local' as const : 'remote' as const, health: (id: string) => id === preferred.bindingId ? 'unavailable' as const : 'healthy' as const };

describe('effective capability selection', () => {
  it('tries the next provider after the preferred one before wrapping to the start', () => {
    const third = createCapabilityBinding({ domain: 'ai', providerId: 'aliyun', serviceId: 'llm', source: 'server', modelId: 'model', validation: 'valid' });
    const result = resolveEffectiveCapabilitySelection({ ...input, bindings: [preferred, backup, third], providerOrder: ['aliyun', 'ollama', 'deepseek'] });
    expect(result).toMatchObject({ status: 'available', binding: backup, fallback: true });
  });
  it('returns a healthy backup without overwriting the preferred binding', () => {
    const result = resolveEffectiveCapabilitySelection(input);
    expect(result).toMatchObject({ status: 'available', binding: backup, fallback: true });
    expect(input.preferred).toEqual(preferred);
  });
  it('does not use a cloud backup without consent', () => {
    expect(resolveEffectiveCapabilitySelection({ ...input, cloudAllowed: false })).toEqual({ status: 'consent_required' });
  });
  it('does not switch to unknown or unverified candidates', () => {
    expect(resolveEffectiveCapabilitySelection({ ...input, health: id => id === preferred.bindingId ? 'unavailable' : 'unknown' })).toEqual({ status: 'unavailable', reason: 'no_compatible_candidate' });
  });
  it('uses user provider ordering and excludes other domains', () => {
    const third = createCapabilityBinding({ domain: 'ai', providerId: 'aliyun', serviceId: 'llm', source: 'server', modelId: 'model', validation: 'valid' });
    const result = resolveEffectiveCapabilitySelection({ ...input, bindings: [preferred, backup, third], providerOrder: ['aliyun', 'deepseek'] });
    expect(result).toMatchObject({ status: 'available', binding: third, fallback: true });
  });
});
