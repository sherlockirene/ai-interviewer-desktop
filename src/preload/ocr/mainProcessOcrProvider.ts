// preload 到主进程 OCR Provider 的协议适配器。

import { ipcRenderer } from 'electron';

import { createClientTraceId } from 'preload/ai/request/aiRequestHelpers';
import type {
  OcrProviderIpcRequest,
  OcrProviderIpcResponse,
} from 'shared/ocr/ipc';
import { OCR_IPC_CHANNELS } from 'shared/ocr/ipc';
import type {
  OcrImageInput,
  OcrProvider,
  OcrProviderExecutionOptions,
} from 'shared/ocr/types';

/**
 * 中文：把 OCR Provider 调用转发到主进程；不在 preload 创建 Tesseract Worker。
 * 该适配器只负责 IPC 协议，结果归一化仍由 preload 的 OcrService 完成。
 */
export class MainProcessOcrProvider implements OcrProvider {
  constructor(
    /** 中文：设置路由冻结的 Provider 标识。 */
    private readonly providerId: string
  ) {}

  async recognize(
    /** 中文：待识别的统一截图输入。 */
    input: OcrImageInput,
    /** 中文：公共执行层传入的取消和请求身份。 */
    options?: OcrProviderExecutionOptions
  ): Promise<OcrProviderIpcResponse> {
    const requestId = options?.requestId ?? createClientTraceId();
    const cancel = () => {
      void ipcRenderer
        .invoke(OCR_IPC_CHANNELS.cancel, {
          /** 中文：取消请求固定使用当前适配器的 Provider 身份。 */
          providerId: this.providerId,
          /** 中文：取消请求固定使用当前识别的跨进程身份。 */
          requestId,
        })
        .catch(() => undefined);
    };
    if (options?.signal?.aborted) {
      cancel();
      throw new DOMException('OCR recognition cancelled', 'AbortError');
    }
    options?.signal?.addEventListener('abort', cancel, { once: true });
    const request: OcrProviderIpcRequest = {
      /** 中文：把当前冻结的 Provider 身份传给主进程。 */
      providerId: this.providerId,
      /** 中文：把公共请求身份传给主进程以支持精确取消。 */
      requestId,
      /** 中文：把统一截图输入传给主进程。 */
      input,
    };
    try {
      return (await ipcRenderer.invoke(
        OCR_IPC_CHANNELS.recognize,
        request
      )) as OcrProviderIpcResponse;
    } finally {
      options?.signal?.removeEventListener('abort', cancel);
    }
  }
}
