// 主进程 OCR IPC 注册测试，验证本地 Tesseract 不在 preload 创建 Worker。
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  handle: vi.fn(),
  recognize: vi.fn(),
}));

vi.mock('electron', () => ({
  ipcMain: {
    handle: mocks.handle,
  },
}));

vi.mock('lib/ocr/providers/TesseractOcrProvider', () => ({
  TesseractOcrProvider: class {
    recognize = mocks.recognize;
  },
}));

import { OCR_IPC_CHANNELS } from 'shared/ocr/ipc';
import type { OcrImageInput } from 'shared/ocr/types';
import { registerOcrIpc } from '../registerOcrIpc';

const image: OcrImageInput = {
  /** 中文：主进程测试使用的截图字节。 */
  image: new Uint8Array([1, 2, 3]),
  /** 中文：截图的统一 MIME 类型。 */
  format: 'image/png',
  /** 中文：截图宽度，单位为像素。 */
  width: 1,
  /** 中文：截图高度，单位为像素。 */
  height: 1,
  /** 中文：截图来源。 */
  source: 'region',
};

describe('registerOcrIpc', () => {
  beforeEach(() => {
    mocks.handle.mockReset();
    mocks.recognize.mockReset();
  });

  it('在主进程注册本地 Tesseract 识别入口并返回统一结果', async () => {
    const providerResult = {
      /** 中文：模拟 Tesseract Provider 的待归一化全文。 */
      text: '主进程识别结果',
    };
    mocks.recognize.mockResolvedValue(providerResult);

    registerOcrIpc(undefined,[{providerId:'local-tesseract',provider:{recognize:mocks.recognize}}]);

    const recognizeHandler = mocks.handle.mock.calls.find(
      ([channel]) => channel === OCR_IPC_CHANNELS.recognize
    )?.[1] as
      | ((
          event: unknown,
          request: {
            /** 中文：preload 传入的冻结 Provider 标识。 */
            providerId: string;
            /** 中文：跨进程取消所需的当前识别请求身份。 */
            requestId: string;
            /** 中文：preload 传入的统一截图输入。 */
            input: OcrImageInput;
          }
        ) => Promise<unknown>)
      | undefined;

    expect(recognizeHandler).toBeTypeOf('function');
    await expect(
      recognizeHandler?.(undefined, {
        /** 中文：本地 Tesseract 的稳定 Provider 标识。 */
        providerId: 'local-tesseract',
        /** 中文：当前 OCR 请求的跨进程关联身份。 */
        requestId: 'ocr-main-1',
        /** 中文：当前 OCR 请求的截图输入。 */
        input: image,
      })
    ).resolves.toEqual(providerResult);
    expect(mocks.recognize).toHaveBeenCalledWith(
      image,
      expect.objectContaining({
        /** 中文：主进程 Provider 收到同一个请求身份。 */
        requestId: 'ocr-main-1',
        /** 中文：主进程为当前请求创建独立取消信号。 */
        signal: expect.any(AbortSignal),
      })
    );
  });

  it.each(['file', 'document'])('文档来源 %s 沿用同一主进程识别边界', async source => {
    mocks.recognize.mockResolvedValue({ text: '文档结果' });
    registerOcrIpc(undefined, [{ providerId: 'local-tesseract', provider: { recognize: mocks.recognize } }]);
    const handler = mocks.handle.mock.calls.find(([channel]) => channel === OCR_IPC_CHANNELS.recognize)?.[1];
    await expect(handler(undefined, { providerId: 'local-tesseract', requestId: source, input: { ...image, source } })).resolves.toEqual({ text: '文档结果' });
  });

  it('未注册 Provider 时显式失败且不偷偷改用本地实现', async () => {
    registerOcrIpc(undefined,[{providerId:'local-tesseract',provider:{recognize:mocks.recognize}}]);

    const recognizeHandler = mocks.handle.mock.calls.find(
      ([channel]) => channel === OCR_IPC_CHANNELS.recognize
    )?.[1] as ((event: unknown, request: unknown) => Promise<unknown>) | undefined;

    await expect(
      recognizeHandler?.(undefined, {
        /** 中文：故意传入不存在的 Provider 标识。 */
        providerId: 'missing-ocr-provider',
        /** 中文：未知 Provider 也携带完整的边界请求身份。 */
        requestId: 'ocr-missing-1',
        /** 中文：即使输入有效也不能绕过 Provider 选择。 */
        input: image,
      })
    ).rejects.toThrow('ocr_provider_not_configured:missing-ocr-provider');
    expect(mocks.recognize).not.toHaveBeenCalled();
  });

  it('取消请求只中止同一 Provider 和请求身份的主进程识别', async () => {
    let providerSignal: AbortSignal | undefined;
    let resolveRecognition: ((value: unknown) => void) | undefined;
    mocks.recognize.mockImplementation(
      (_input: OcrImageInput, options?: { signal?: AbortSignal }) => {
        providerSignal = options?.signal;
        return new Promise(resolve => {
          resolveRecognition = resolve;
        });
      }
    );

    registerOcrIpc(undefined,[{providerId:'local-tesseract',provider:{recognize:mocks.recognize}}]);
    const recognizeHandler = mocks.handle.mock.calls.find(
      ([channel]) => channel === OCR_IPC_CHANNELS.recognize
    )?.[1] as (event: unknown, request: unknown) => Promise<unknown>;
    const cancelHandler = mocks.handle.mock.calls.find(
      ([channel]) => channel === OCR_IPC_CHANNELS.cancel
    )?.[1] as (event: unknown, request: unknown) => Promise<unknown>;

    const recognition = recognizeHandler(undefined, {
      /** 中文：当前运行中的 OCR Provider。 */
      providerId: 'local-tesseract',
      /** 中文：当前运行中的 OCR 请求身份。 */
      requestId: 'ocr-main-cancel-1',
      /** 中文：当前识别使用的统一截图输入。 */
      input: image,
    });
    await vi.waitFor(() => expect(providerSignal).toBeDefined());

    await expect(
      cancelHandler(undefined, {
        /** 中文：取消请求匹配原 Provider。 */
        providerId: 'local-tesseract',
        /** 中文：取消请求匹配原识别身份。 */
        requestId: 'ocr-main-cancel-1',
      })
    ).resolves.toEqual({ cancelled: true });
    expect(providerSignal?.aborted).toBe(true);

    resolveRecognition?.({ text: 'released' });
    await expect(recognition).resolves.toEqual({ text: 'released' });
  });
});
it('拒绝重复请求身份，保留原请求的取消控制器',async()=>{
 mocks.handle.mockReset();mocks.recognize.mockReset();
 let release:(value:unknown)=>void=()=>{};
 mocks.recognize.mockImplementationOnce(()=>new Promise(resolve=>{release=resolve;})).mockResolvedValue({text:'duplicate'});
 registerOcrIpc(undefined,[{providerId:'local-tesseract',provider:{recognize:mocks.recognize}}]);
 const recognize=mocks.handle.mock.calls.find(([channel])=>channel===OCR_IPC_CHANNELS.recognize)![1];
 const request={providerId:'local-tesseract',requestId:'same',input:image};
 const first=recognize(null,request);
 await expect(recognize(null,request)).rejects.toThrow('ocr_request_duplicate');
 expect(mocks.recognize).toHaveBeenCalledTimes(1);release({text:'first'});await first;
});
