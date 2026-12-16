import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { bindSelectedCapabilityFeedback } from '../capabilityAvailabilityFeedback';

describe('capability availability feedback', () => {
  it('reports an invalid selected TTS capability at startup', () => {
    const binding = createCapabilityBinding({ domain: 'tts', providerId: 'aliyun', serviceId: 'qwen-tts', source: 'byok', secretsProfileId: 'default', credentialId: 'key', modelId: 'qwen-tts', validation: 'invalid', validationReason: 'service_unreachable' });
    const state = { ...structuredClone(DEFAULT_SETTINGS), capabilityBindingsById: { [binding.bindingId]: binding }, capabilitySelectionByDomain: { tts: { domain: 'tts' as const, bindingId: binding.bindingId } } };
    const notify = vi.fn();
    const bindingHandle = bindSelectedCapabilityFeedback({ getState: () => state, subscribe: () => () => {} } as never, { notify } as never);
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ capabilityContext: expect.objectContaining({ domain: 'tts', providerId: 'aliyun' }) }));
    bindingHandle.dispose();
  });
});
