/** 中文：独立 OCR 进程协议，路径由主进程产生，不暴露给 Renderer。 */
import type { OcrImageInput, OcrProviderResult } from 'shared/ocr/types';
export interface LocalOcrWorkerRequest {
  /** 中文：跨进程任务身份。 */ requestId: string;
  /** 中文：受信注册的 Provider。 */ providerId: string;
  /** 中文：主进程资源管理器给出的部署目录。 */ modelRoot: string;
  /** 中文：业务截图的标准输入。 */ input: OcrImageInput;
}
export type LocalOcrWorkerResponse = {
  /** 中文：对应请求身份。 */ requestId: string;
} & (
  | {
      /** 中文：识别成功。 */ ok: true /** 中文：待公共层归一化结果。 */;
      result: OcrProviderResult;
    }
  | {
      /** 中文：识别失败。 */ ok: false /** 中文：不含路径或原文的稳定错误码。 */;
      reason: string;
    }
);
/** 中文：Electron utilityProcess 的最小可替换端口。 */
export interface LocalOcrWorker {
  /** 中文：进程就绪或退出回调。 */ on(
    event: 'spawn' | 'exit' | 'error',
    listener: () => void
  ): unknown;
  /** 中文：只接收带请求身份的识别响应。 */ on(
    event: 'message',
    listener: (response: LocalOcrWorkerResponse) => void
  ): unknown;
  /** 中文：向子进程发送受控输入。 */ postMessage(
    request: LocalOcrWorkerRequest
  ): void;
  /** 中文：立即释放推理和模型内存。 */ kill(): unknown;
}
