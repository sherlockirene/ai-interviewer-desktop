// 中文：文档页与截图复用同一 OCR 执行器，取消传递到底层信号。
import { describe, expect, it, vi } from 'vitest';
import { createOcrAPI } from '../ocrAPI';
import { createAiCapabilityRuntime } from 'preload/ai/aiCapabilityRuntime';
vi.mock('electron', () => ({ ipcRenderer: { invoke: vi.fn() } }));
const request = {
  route: { domain: 'ocr', providerId: 'local-tesseract', source: 'local', model: null, selectionKey: 'local', fallbackReason: null },
  input: { image: new Uint8Array([1]), format: 'image/png', width: 1, height: 1, source: 'document' },
  requestKey: 'document:1:page:2',
} as const;

describe('文档 OCR 取消', () => {
  it('按请求身份取消正在执行的文档页，后续页不复用取消信号', async () => {
    let signal: AbortSignal | undefined;
    const recognize = vi.fn().mockImplementation((input: { signal?: AbortSignal }) => new Promise((_resolve, reject) => {
      signal = input.signal;
      signal?.addEventListener('abort', () => reject(new Error('aborted')));
    }));
    const api = createOcrAPI({} as never, { registry: createAiCapabilityRuntime().ocrProviderRegistry, recognizeScreenshot: recognize });
    const pending = api.recognizeScreenshot(request as never);
    const rejection = expect(pending).rejects.toThrow('aborted');
    expect(signal).toBeInstanceOf(AbortSignal);
    const cancel = (api as unknown as { cancelRecognition?: (key: string) => Promise<boolean> }).cancelRecognition;
    expect(cancel).toBeTypeOf('function');
    await expect(cancel!(request.requestKey)).resolves.toBe(true);
    await rejection;
    expect(signal?.aborted).toBe(true);
    await expect(cancel!(request.requestKey)).resolves.toBe(false);
  });
});
