/** 中文：测试 Provider 的三来源复用公共 OCR 执行与计费终态，不注册生产卡片。 */
import { describe, expect, it, vi } from 'vitest';
import { createOcrProviderRegistry, executeOcrRecognition } from '../ocrExecution';
import type { OcrProvider, OcrRecognitionRequest } from 'shared/ocr/types';

const input = { image: new Uint8Array([1]), format: 'image/png' as const,
  width: 1, height: 1, source: 'region' as const };
const setup = (source: 'local' | 'byok' | 'server') => {
  const recognize = vi.fn().mockResolvedValue({ blocks: [{ text: '识别结果' }],
    usage: { inputTokens: 10, outputTokens: 2 }, providerRequestId: 'native-id' });
  const provider = { sources: ['local', 'byok', 'server'],
    estimateImageInputTokens: () => 15, recognize } as OcrProvider;
  const registry = createOcrProviderRegistry({ providerRegistrations: [{ providerId: 'fixture', entry: { provider } }] });
  const control = {
    reserve: vi.fn(async () => ({ usageIntentId: 'intent', traceId: 'trace' })),
    authorize: vi.fn(async () => ({ egressTicket: 'ticket', nonce: 'nonce', expiresAt: '2099-01-01',
      providerAuth: { delivery: 'headers' as const, headers: { Authorization: 'temporary' } },
      binding: { endpoint: 'https://server.test', provider: 'fixture', providerId: 'fixture',
        hash: 'hash', providerType: 'OCR', method: 'POST', path: '/', operation: 'recognize_screenshot', requestDigest: 'digest' } })),
    report: vi.fn(async () => ({ ok: true })), settle: vi.fn(async () => ({ ok: true })),
    cancel: vi.fn(async () => ({ ok: true })),
  };
  const resolveCredential = vi.fn(async () => ({ baseUrl: 'https://byok.test', credentialFields: { apiKey: 'own-key' } }));
  const createControlPlane = vi.fn(() => control);
  const request: OcrRecognitionRequest = { input, requestKey: 'ocr-fixture', route: {
    domain: 'ocr', providerId: 'fixture', source, model: 'ocr-model', selectionKey: 'fixture', fallbackReason: null,
    secretsProfileId: 'profile', credentialId: 'credential', baseUrl: 'https://original.test',
  } };
  return { request, recognize, control, resolveCredential, createControlPlane,
    dependencies: { registry, resolveCredential, createControlPlane } };
};

describe('OCR source extension', () => {
  it.each(['local', 'byok', 'server'] as const)('normalizes the same intent/result for %s', async source => {
    const f = setup(source);
    const result = await executeOcrRecognition(f.request, f.dependencies);
    expect(result.value.text).toBe('识别结果');
    expect(f.recognize).toHaveBeenCalledWith(input, expect.objectContaining({
      authentication: expect.objectContaining({ source }),
    }));
    expect(f.resolveCredential).toHaveBeenCalledTimes(source === 'byok' ? 1 : 0);
    expect(f.createControlPlane).toHaveBeenCalledTimes(source === 'server' ? 1 : 0);
    if (source === 'byok') {
      expect(f.resolveCredential).toHaveBeenCalledWith('fixture', 'profile', 'credential', 'https://original.test');
      expect(f.recognize.mock.calls[0][1]).toMatchObject({ route: { baseUrl: 'https://byok.test' }, authentication: { credentialFields: { apiKey: 'own-key' } } });
    }
    if (source === 'server') {
      expect(f.control.reserve).toHaveBeenCalledOnce();
      expect(f.control.authorize).toHaveBeenCalledOnce();
      expect(f.control.report).toHaveBeenCalledWith(expect.objectContaining({ finishReason: 'succeeded', providerRequestId: 'native-id' }));
      expect(f.control.settle).toHaveBeenCalledOnce();
      expect(f.recognize.mock.calls[0][1]).toMatchObject({ route: { baseUrl: 'https://server.test' }, authentication: { providerAuth: { headers: { Authorization: 'temporary' } } } });
    }
  });
  it.each(['failed', 'cancelled'] as const)('closes Server %s once', async reason => {
    const f = setup('server');
    const controller = new AbortController();
    f.recognize.mockImplementation(async () => {
      if (reason === 'cancelled') controller.abort();
      throw new Error('provider failed');
    });
    await expect(executeOcrRecognition({ ...f.request, signal: controller.signal }, f.dependencies)).rejects.toBeDefined();
    expect(f.control.report).toHaveBeenCalledWith(expect.objectContaining({ finishReason: reason }));
    expect(f.control.report).toHaveBeenCalledOnce();
    expect(f.control.settle).toHaveBeenCalledOnce();
  });
  it('rejects missing BYOK identity before credential access or provider invocation', async () => {
    const f = setup('byok');
    await expect(executeOcrRecognition({ ...f.request, route: { ...f.request.route, credentialId: undefined } }, f.dependencies))
      .rejects.toMatchObject({ reason: 'missing_frozen_byok_credential_reference' });
    expect(f.resolveCredential).not.toHaveBeenCalled();
    expect(f.recognize).not.toHaveBeenCalled();
  });
});
