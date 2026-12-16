/** 中文：云端 OCR 声明与运行时均支持时冻结精确来源，不改截图业务。 */
import { expect, it } from 'vitest';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { resolveOcrCapabilityRoute } from '../ocrCapabilityRoute';
it('freezes declared BYOK credentials and rejects undeclared Server', () => {
  const binding = createCapabilityBinding({ domain: 'ocr', providerId: 'fixture', serviceId: 'ocr',
    source: 'byok', modelId: 'vision', secretsProfileId: 'profile', credentialId: 'key', validation: 'valid' });
  const settings = { capabilityBinding: binding, capabilitySelection: { domain: 'ocr' as const, bindingId: binding.bindingId },
    runtimeAvailableProviders: ['fixture'], providerSources: { fixture: ['byok'] as const }, providerBaseUrl: 'https://ocr.test' };
  expect(resolveOcrCapabilityRoute(settings)).toMatchObject({ status: 'available', route: {
    source: 'byok', secretsProfileId: 'profile', credentialId: 'key', baseUrl: 'https://ocr.test', model: 'vision',
  } });
  expect(resolveOcrCapabilityRoute({ ...settings, providerSources: { fixture: ['local'] } })).toMatchObject({ status: 'unavailable' });
});
