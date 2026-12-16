// 注册主进程 OCR Provider IPC，避免本地 OCR Worker 运行在 preload。

import { ipcMain } from 'electron';

import type { Logger } from 'lib/logger/Logger';
import {
  OCR_IPC_CHANNELS,
  type OcrProviderIpcCancelRequest,
  type OcrProviderIpcCancelResponse,
  type OcrProviderIpcRequest,
} from 'shared/ocr/ipc';
import type { OcrImageInput, OcrProvider } from 'shared/ocr/types';

type OcrProviderRegistration = {
  /** 中文：Provider 在设置路由中使用的稳定标识。 */
  providerId: string;
  /** 中文：运行在主进程中的 OCR 协议适配器。 */
  provider: OcrProvider;
};

type UnknownOcrProviderIpcRequest = {
  /** 中文：preload 传入的冻结 Provider 标识。 */
  providerId?: unknown;
  /** 中文：preload 传入的跨进程识别请求身份。 */
  requestId?: unknown;
  /** 中文：preload 传入的截图输入。 */
  input?: unknown;
};

type UnknownOcrProviderIpcCancelRequest = {
  /** 中文：preload 传入的待取消 Provider 标识。 */
  providerId?: unknown;
  /** 中文：preload 传入的待取消请求身份。 */
  requestId?: unknown;
};

const normalizeProviderId = (value: string): string =>
  value.trim().toLowerCase();

const isOcrImageInput = (value: unknown): value is OcrImageInput => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const input = value as Partial<OcrImageInput>;
  return (
    input.image instanceof Uint8Array &&
    (input.format === 'image/png' || input.format === 'image/jpeg') &&
    Number.isFinite(input.width) &&
    Number.isFinite(input.height) &&
    (input.source === 'system' ||
      input.source === 'window' ||
      input.source === 'region' ||
      input.source === 'file' ||
      input.source === 'document')
  );
};

const parseOcrProviderRequest = (
  /** 中文：来自 Renderer IPC 的未知值，必须先通过边界校验。 */
  value: unknown
): OcrProviderIpcRequest => {
  if (typeof value !== 'object' || value === null) {
    throw new Error('ocr_request_invalid');
  }
  const request = value as UnknownOcrProviderIpcRequest;
  if (typeof request.providerId !== 'string') {
    throw new Error('ocr_provider_not_configured');
  }
  if (typeof request.requestId !== 'string' || !request.requestId.trim()) {
    throw new Error('ocr_request_invalid');
  }
  const providerId = normalizeProviderId(request.providerId);
  if (!providerId || !isOcrImageInput(request.input)) {
    throw new Error('ocr_request_invalid');
  }
  return {
    providerId,
    requestId: request.requestId.trim(),
    input: request.input,
  };
};

const parseOcrProviderCancelRequest = (
  /** 中文：来自 Renderer IPC 的未知取消值，必须先通过边界校验。 */
  value: unknown
): OcrProviderIpcCancelRequest => {
  if (typeof value !== 'object' || value === null) {
    throw new Error('ocr_cancel_request_invalid');
  }
  const request = value as UnknownOcrProviderIpcCancelRequest;
  if (
    typeof request.providerId !== 'string' ||
    typeof request.requestId !== 'string' ||
    !request.providerId.trim() ||
    !request.requestId.trim()
  ) {
    throw new Error('ocr_cancel_request_invalid');
  }
  return {
    providerId: normalizeProviderId(request.providerId),
    requestId: request.requestId.trim(),
  };
};

const createOcrRequestKey = (
  /** 中文：当前请求所属的 Provider 稳定标识。 */
  providerId: string,
  /** 中文：当前请求的跨进程关联身份。 */
  requestId: string
): string => JSON.stringify([providerId, requestId]);

/**
 * 中文：注册主进程 OCR Provider IPC；OCR 领域结果仍由 preload 的 OcrService 统一归一化。
 */
export const registerOcrIpc = (
  /** 中文：主进程 OCR 诊断日志器，可省略以保持测试装配轻量。 */
  logger?: Logger,
  /** 中文：测试或未来本地 OCR Provider 的追加注册项。 */
  registrations: readonly OcrProviderRegistration[] = []
): void => {
  const providers = new Map<string, OcrProvider>();
  /** 中文：只保存主进程当前请求，取消按 Provider 和请求身份精确匹配。 */
  const inFlightRequests = new Map<string, AbortController>();
  for (const registration of registrations) {
    const providerId = normalizeProviderId(registration.providerId);
    if (!providerId) {
      throw new Error('ocr_provider_id_cannot_be_empty');
    }
    if (providers.has(providerId)) {
      throw new Error(`Duplicate OCR provider registration: ${providerId}`);
    }
    providers.set(providerId, registration.provider);
  }

  ipcMain.handle(OCR_IPC_CHANNELS.recognize, async (_event, value: unknown) => {
    const { providerId, requestId, input } = parseOcrProviderRequest(value);
    const provider = providers.get(providerId);
    if (!provider) {
      throw new Error(`ocr_provider_not_configured:${providerId}`);
    }
    logger?.info('[ocr] main-process recognition requested', {
      /** 中文：记录 Provider 身份，不记录截图内容。 */
      providerId,
      /** 中文：只记录截图元数据，便于定位 IPC 边界问题。 */
      byteLength: input.image.byteLength,
      width: input.width,
      height: input.height,
    });
    const requestKey = createOcrRequestKey(providerId, requestId);
    if (inFlightRequests.has(requestKey))
      throw new Error('ocr_request_duplicate');
    const controller = new AbortController();
    inFlightRequests.set(requestKey, controller);
    try {
      return await provider.recognize(input, {
        /** 中文：主进程控制当前请求的取消/超时信号。 */
        signal: controller.signal,
        /** 中文：向 Provider 透传当前跨进程请求身份。 */
        requestId,
      });
    } finally {
      if (inFlightRequests.get(requestKey) === controller) {
        inFlightRequests.delete(requestKey);
      }
    }
  });

  ipcMain.handle(
    OCR_IPC_CHANNELS.cancel,
    async (_event, value: unknown): Promise<OcrProviderIpcCancelResponse> => {
      const { providerId, requestId } = parseOcrProviderCancelRequest(value);
      const controller = inFlightRequests.get(
        createOcrRequestKey(providerId, requestId)
      );
      if (!controller) {
        return { cancelled: false };
      }
      controller.abort();
      return { cancelled: true };
    }
  );
};
