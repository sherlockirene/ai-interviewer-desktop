// preload OCR IPC 适配器测试，验证 Provider 调用只跨进程转发一次。
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
}));

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: mocks.invoke,
  },
}));

import { OCR_IPC_CHANNELS } from 'shared/ocr/ipc';
import type { OcrImageInput } from 'shared/ocr/types';
import { MainProcessOcrProvider } from '../mainProcessOcrProvider';

const image: OcrImageInput = {
  /** 中文：测试用的统一截图字节。 */
  image: new Uint8Array([4, 5]),
  /** 中文：截图 MIME 类型。 */
  format: 'image/png',
  /** 中文：截图宽度，单位为像素。 */
  width: 2,
  /** 中文：截图高度，单位为像素。 */
  height: 1,
  /** 中文：截图来源。 */
  source: 'region',
};

describe('MainProcessOcrProvider', () => {
  beforeEach(() => {
    mocks.invoke.mockReset();
  });

  it('按冻结 Provider 身份把识别请求转发到主进程', async () => {
    const providerResult = { text: 'recognized', blocks: [] };
    mocks.invoke.mockResolvedValue(providerResult);
    const provider = new MainProcessOcrProvider('local-tesseract');

    await expect(provider.recognize(image)).resolves.toEqual(providerResult);
    expect(mocks.invoke).toHaveBeenCalledWith(
      OCR_IPC_CHANNELS.recognize,
      expect.objectContaining({
      /** 中文：识别请求固定使用设置层冻结的 Provider。 */
        providerId: 'local-tesseract',
      /** 中文：识别请求使用统一截图输入。 */
        input: image,
        /** 中文：识别请求必须携带可跨 IPC 取消的请求身份。 */
        requestId: expect.any(String),
      })
    );
  });

  it('收到取消信号后只取消对应的主进程识别请求', async () => {
    let resolveRecognition: ((value: unknown) => void) | undefined;
    mocks.invoke.mockImplementation((channel: string) => {
      if (channel === OCR_IPC_CHANNELS.recognize) {
        return new Promise(resolve => {
          resolveRecognition = resolve;
        });
      }
      return Promise.resolve({ cancelled: true });
    });

    const controller = new AbortController();
    const provider = new MainProcessOcrProvider('local-tesseract');
    const recognition = provider.recognize(image, {
      /** 中文：把测试取消信号绑定到当前 OCR 请求。 */
      signal: controller.signal,
      /** 中文：跨 IPC 关联主进程正在执行的同一请求。 */
      requestId: 'ocr-cancel-1',
    });

    await vi.waitFor(() => {
      expect(mocks.invoke).toHaveBeenCalledWith(
        OCR_IPC_CHANNELS.recognize,
        expect.objectContaining({ requestId: 'ocr-cancel-1' })
      );
    });
    controller.abort();

    await vi.waitFor(() => {
      expect(mocks.invoke).toHaveBeenCalledWith(OCR_IPC_CHANNELS.cancel, {
        /** 中文：取消请求必须使用相同的 Provider 身份。 */
        providerId: 'local-tesseract',
        /** 中文：取消请求必须使用相同的请求身份。 */
        requestId: 'ocr-cancel-1',
      });
    });

    resolveRecognition?.({ text: 'cancelled after cleanup' });
    await expect(recognition).resolves.toEqual({ text: 'cancelled after cleanup' });
  });
});
