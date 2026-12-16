// 共享 OCR IPC 通道与主进程识别请求契约。

import type { OcrImageInput, OcrProviderResult } from './types';

/** 中文：主进程 OCR 能力使用的稳定 IPC 通道。 */
export const OCR_IPC_CHANNELS = {
  /** 中文：把截图交给主进程中的本地 OCR Provider。 */
  recognize: 'ocr:recognize',
  /** 中文：取消主进程中指定 Provider 的指定 OCR 请求。 */
  cancel: 'ocr:cancel',
} as const;

/** 中文：preload 调用主进程 OCR Provider 的最小请求，不包含业务任务语义。 */
export type OcrProviderIpcRequest = {
  /** 中文：设置路由冻结的 Provider 稳定标识。 */
  providerId: string;
  /** 中文：跨进程关联当前识别请求的稳定身份。 */
  requestId: string;
  /** 中文：已经统一格式化的截图输入。 */
  input: OcrImageInput;
};

/** 中文：Preload 请求主进程取消指定 OCR 识别。 */
export type OcrProviderIpcCancelRequest = {
  /** 中文：待取消请求所属的 Provider 稳定标识。 */
  providerId: string;
  /** 中文：待取消请求的跨进程关联身份。 */
  requestId: string;
};

/** 中文：主进程报告是否找到并中止了指定 OCR 请求。 */
export type OcrProviderIpcCancelResponse = {
  /** 中文：true 表示主进程找到了该请求并发出了中止信号。 */
  cancelled: boolean;
};

/** 中文：主进程 OCR IPC 返回待公共 OCR 服务归一化的 Provider 结果。 */
export type OcrProviderIpcResponse = OcrProviderResult;
