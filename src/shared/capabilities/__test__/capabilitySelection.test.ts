import { describe, expect, it } from 'vitest';

import {
  createCapabilityBindingId,
  findUsableCapabilityBinding,
  isCapabilityBindingUsable,
  isCapabilitySelectionUsable,
  resolveCapabilitySelectionBinding,
  type CapabilityBinding,
} from '../capabilitySelection';

const validTencentSentenceBinding = (): CapabilityBinding => ({
  bindingId: 'stt:tencent-asr:tencent-sentence:byok:tencent-account-a',
  domain: 'stt',
  providerId: 'tencent-asr',
  serviceId: 'tencent-sentence',
  source: 'byok',
  secretsProfileId: 'secrets-account-a',
  credentialId: 'tencent-account-a',
  validation: 'valid',
});

describe('capability selection contract', () => {
  it('creates distinct binding identities for different BYOK profiles', () => {
    expect(
      createCapabilityBindingId({
        domain: 'stt',
        providerId: 'tencent-asr',
        serviceId: 'tencent-sentence',
        source: 'byok',
        secretsProfileId: 'secrets-account-a',
        credentialId: 'credential-a',
      })
    ).not.toBe(
      createCapabilityBindingId({
        domain: 'stt',
        providerId: 'tencent-asr',
        serviceId: 'tencent-sentence',
        source: 'byok',
        secretsProfileId: 'secrets-account-a',
        credentialId: 'credential-b',
      })
    );
  });

  it('requires an exact secrets profile and credential for every BYOK binding', () => {
    expect(
      isCapabilityBindingUsable({
        ...validTencentSentenceBinding(),
        secretsProfileId: undefined,
      })
    ).toBe(false);
    expect(
      isCapabilityBindingUsable({
        ...validTencentSentenceBinding(),
        credentialId: undefined,
      })
    ).toBe(false);
  });

  it('要求 AI、Embedding 和 STT 的 BYOK Binding 使用相同冻结契约', () => {
    const byokAiBinding: CapabilityBinding = {
      bindingId: 'ai:openai:llm:byok:default',
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'openai-key',
      modelId: 'gpt-4o-mini',
      validation: 'valid',
    };
    const byokEmbeddingBinding: CapabilityBinding = {
      ...byokAiBinding,
      bindingId: 'embedding:openai:embedding:byok:default',
      domain: 'embedding',
      serviceId: 'embedding',
      modelId: 'text-embedding-3-small',
      secretsProfileId: 'default',
      credentialId: 'openai-embedding-key',
    };

    expect(isCapabilityBindingUsable(byokAiBinding)).toBe(true);
    expect(isCapabilityBindingUsable(byokEmbeddingBinding)).toBe(true);
    expect(
      isCapabilityBindingUsable({ ...byokAiBinding, secretsProfileId: undefined })
    ).toBe(false);
    expect(
      isCapabilityBindingUsable({ ...byokEmbeddingBinding, credentialId: undefined })
    ).toBe(false);
    expect(isCapabilityBindingUsable(validTencentSentenceBinding())).toBe(true);
  });

  it('does not treat an invalid binding or missing binding as executable', () => {
    const binding = validTencentSentenceBinding();

    expect(
      isCapabilitySelectionUsable(
        { domain: 'stt', bindingId: binding.bindingId },
        [binding]
      )
    ).toBe(true);
    expect(
      isCapabilitySelectionUsable(
        { domain: 'stt', bindingId: binding.bindingId },
        [{ ...binding, validation: 'invalid' }]
      )
    ).toBe(false);
    expect(
      isCapabilitySelectionUsable(
        { domain: 'stt', bindingId: 'missing-binding' },
        [binding]
      )
    ).toBe(false);
  });

  it('keeps the preferred Service when resolving a Provider/source binding', () => {
    const sentence = validTencentSentenceBinding();
    const realtime: CapabilityBinding = {
      ...sentence,
      bindingId: 'stt:tencent-asr:tencent-realtime:byok:tencent-account-a',
      serviceId: 'tencent-realtime',
    };

    expect(
      findUsableCapabilityBinding({
        bindings: [sentence, realtime],
        domain: 'stt',
        providerId: 'tencent-asr',
        source: 'byok',
        preferredServiceId: 'tencent-realtime',
      })
    ).toEqual(realtime);
  });

  it('只解析 Selection 引用的同域有效 Binding', () => {
    const binding = validTencentSentenceBinding();
    const otherDomainBinding: CapabilityBinding = {
      ...binding,
      bindingId: 'ai:tencent-asr:llm:byok:tencent-account-a',
      domain: 'ai',
    };

    expect(
      resolveCapabilitySelectionBinding(
        {
          /** 中文：选择只允许引用自身能力域内的绑定。 */
          domain: 'stt',
          bindingId: binding.bindingId,
        },
        [binding, otherDomainBinding]
      )
    ).toEqual(binding);
    expect(
      resolveCapabilitySelectionBinding(
        {
          domain: 'stt',
          bindingId: otherDomainBinding.bindingId,
        },
        [binding, otherDomainBinding]
      )
    ).toBeNull();
  });
});
