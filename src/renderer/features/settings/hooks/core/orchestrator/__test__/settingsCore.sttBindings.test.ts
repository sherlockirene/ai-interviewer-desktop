import { describe, expect, it, vi } from 'vitest';

import { createSttSelectionBindings } from '../settingsCore.sttBindings';
import type { CapabilityBinding } from 'shared/capabilities/capabilitySelection';

const tencentSentenceBinding: CapabilityBinding = {
  /** 中文：测试用的完整 Tencent 一句话 BYOK 能力绑定。 */
  bindingId: 'stt:tencent-asr:tencent-sentence:byok:account-a:key-a',
  domain: 'stt',
  providerId: 'tencent-asr',
  serviceId: 'tencent-sentence',
  source: 'byok',
  secretsProfileId: 'account-a',
  credentialId: 'key-a',
  validation: 'valid',
};

const tencentSentenceBindingB: CapabilityBinding = {
  /** 中文：测试用的第二套 Tencent 一句话 BYOK 凭据绑定。 */
  bindingId: 'stt:tencent-asr:tencent-sentence:byok:account-b:key-b',
  domain: 'stt',
  providerId: 'tencent-asr',
  serviceId: 'tencent-sentence',
  source: 'byok',
  secretsProfileId: 'account-b',
  credentialId: 'key-b',
  validation: 'valid',
};

describe('createSttSelectionBindings', () => {
  it('只暴露正式能力绑定选择入口，不再暴露旧的 Provider/Source 选择入口', () => {
    const bindings = createSttSelectionBindings({
      persistSttSelection: vi.fn(),
    });

    expect(Object.hasOwn(bindings, 'onSttProviderChange')).toBe(false);
    expect(Object.hasOwn(bindings, 'onSttProviderSourceChange')).toBe(false);
  });

  it('commits one complete capability selection for a service card', () => {
    const setCapabilitySelection = vi.fn();
    const persistSttSelection = vi.fn();
    const bindings = createSttSelectionBindings({
      persistSttSelection,
      capabilityBindingsById: {
        [tencentSentenceBinding.bindingId]: tencentSentenceBinding,
      },
      setCapabilitySelection,
    });

    bindings.onSttCapabilitySelect(
      'tencent-asr',
      'tencent-sentence',
      'byok'
    );

    expect(setCapabilitySelection).toHaveBeenCalledOnce();
    expect(setCapabilitySelection).toHaveBeenCalledWith({
      domain: 'stt',
      bindingId: tencentSentenceBinding.bindingId,
    });
    expect(persistSttSelection).toHaveBeenCalledOnce();
    expect(persistSttSelection).toHaveBeenCalledWith();
  });

  it('commits the exact binding selected when one Service has multiple credentials', () => {
    const setCapabilitySelection = vi.fn();
    const bindings = createSttSelectionBindings({
      persistSttSelection: vi.fn(),
      capabilityBindingsById: {
        [tencentSentenceBinding.bindingId]: tencentSentenceBinding,
        [tencentSentenceBindingB.bindingId]: tencentSentenceBindingB,
      },
      setCapabilitySelection,
    });

    bindings.onSttCapabilitySelect(
      'tencent-asr',
      'tencent-sentence',
      'byok',
      tencentSentenceBindingB.bindingId
    );

    expect(setCapabilitySelection).toHaveBeenCalledOnce();
    expect(setCapabilitySelection).toHaveBeenCalledWith({
      domain: 'stt',
      bindingId: tencentSentenceBindingB.bindingId,
    });
  });
});
