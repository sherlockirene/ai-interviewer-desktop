import { describe, expect, it, vi } from 'vitest';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { logCapabilitySelectionChange } from '../capabilitySelectionAudit';

describe('capability selection audit', () => {
  it('records only changed routes without credentials or endpoint data', () => {
    const info = vi.fn();
    const previous = createCapabilityBinding({ domain: 'ai', providerId: 'ollama', serviceId: 'llm', source: 'byok', secretsProfileId: 'secret-profile', credentialId: 'secret-id', modelId: 'model-a', validation: 'valid' });
    const next = createCapabilityBinding({ domain: 'ai', providerId: 'deepseek', serviceId: 'llm', source: 'server', modelId: 'model-b', validation: 'valid' });
    logCapabilitySelectionChange(info, previous, next, 'account_restore');
    expect(info).toHaveBeenCalledWith('capability.selection.changed', expect.objectContaining({ domain: 'ai', origin: 'account_restore', previous: { provider: 'ollama', service: 'llm', source: 'byok', model: 'model-a' }, next: { provider: 'deepseek', service: 'llm', source: 'server', model: 'model-b' } }));
    expect(JSON.stringify(info.mock.calls)).not.toContain('secret-id');
    info.mockClear();
    logCapabilitySelectionChange(info, next, next, 'account_restore');
    expect(info).not.toHaveBeenCalled();
  });
});
