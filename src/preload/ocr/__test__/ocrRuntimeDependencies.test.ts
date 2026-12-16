/** 中文：生产 OCR 装配使用共用控制面，摘要绑定图像，计费消费原生回执。 */
import { expect, it, vi } from 'vitest';
import { createOcrRuntimeDependencies } from '../ocrRuntimeDependencies';
import type { OcrProviderResult, OcrRecognitionRequest } from 'shared/ocr/types';
const adapter = vi.hoisted(() => vi.fn());
vi.mock('preload/controlPlane/metered/meteredControlPlaneAdapter', () => ({ createMeteredControlPlaneAdapter: adapter }));
it('passes account dependencies, stable image digest and actual usage to shared control plane', () => {
  const request: OcrRecognitionRequest & { requestKey: string } = { requestKey: 'key',
    route: { domain: 'ocr', providerId: 'fixture', source: 'server', model: 'vision', selectionKey: 'fixture', fallbackReason: null },
    input: { image: new Uint8Array([1]), format: 'image/png', width: 1, height: 1, source: 'region' } };
  let receipt: OcrProviderResult | undefined;
  const dependencies = createOcrRuntimeDependencies({});
  dependencies.createControlPlane!({ request, getReceipt: () => receipt });
  const config = adapter.mock.calls[0][0];
  expect(config.clientTraceId).toBe('key');
  expect(config.getUsage()).toBeUndefined();
  const firstDigest = config.createRequestDigest({ usageIntentId: 'intent' });
  request.input.image[0] = 2;
  expect(config.createRequestDigest({ usageIntentId: 'intent' })).not.toBe(firstDigest);
  receipt = { usage: { inputTokens: 10, outputTokens: 2 }, providerRequestId: 'native' };
  expect(config.getUsage()).toEqual({ imageInputTokens: 10, outputQuantity: 2 });
  expect(config.getOutcomeMetadata()).toEqual({ providerRequestId: 'native', providerRequestIdSource: 'provider_native', usageSource: 'provider_response' });
});
