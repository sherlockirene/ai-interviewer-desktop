// Main-process fallback screenshot capture for OCR pipelines.

import { ipcRenderer } from 'electron';
import { isScreenshotCaptureCancelled } from 'shared/screenshot/captureCancellation';

import { normalizeScreenshotInput } from '../../lib/ocr/capture/normalizeScreenshot';
import type { OcrImageInput } from '../../shared/ocr/types';
import { preloadLogger } from '../logger';

/**
 * Capture a screenshot via the main-process dev IPC bridge.
 */
export const captureScreenshotViaMain = async (): Promise<OcrImageInput> => {
  const startedAt = Date.now();
  preloadLogger.info('[ocr] requesting main-process interactive capture');
  try {
    const payload = (await ipcRenderer.invoke('ocr:capture-region')) as {
      /** 中文：主进程返回的截图字节，不记录具体图像内容。 */
      buffer: Uint8Array;
      /** 中文：截图宽度，单位为像素。 */
      width: number;
      /** 中文：截图高度，单位为像素。 */
      height: number;
      /** 中文：主进程截图格式。 */
      format: 'image/png';
      source?: 'window' | 'region';
    };

    if (!payload?.buffer) {
      throw new Error('Main-process screenshot capture unavailable');
    }

    const normalized = normalizeScreenshotInput({
      buffer: new Uint8Array(payload.buffer),
      format: payload.format,
      width: payload.width,
      height: payload.height,
      source: payload.source ?? 'window',
    });
    preloadLogger.info('[ocr] main-process interactive capture completed', {
      /** 中文：只记录截图元数据，避免日志泄露截图内容。 */
      byteLength: normalized.image.byteLength,
      width: normalized.width,
      height: normalized.height,
      elapsedMs: Date.now() - startedAt,
    });
    return normalized;
  } catch (error) {
    if (isScreenshotCaptureCancelled(error)) {
      preloadLogger.info('[ocr] interactive capture cancelled', {
        elapsedMs: Date.now() - startedAt,
      });
      throw error;
    }
    preloadLogger.warn('[ocr] main-process interactive capture failed', {
      /** 中文：保留可读错误原因，便于区分取消、权限和 IPC 失败。 */
      errorMessage: error instanceof Error ? error.message : String(error),
      elapsedMs: Date.now() - startedAt,
    });
    throw error;
  }
};
