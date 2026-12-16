// Unified OCR screenshot capture strategy with fallbacks.

import { desktopCapturer } from 'electron';
import { isScreenshotCaptureCancelled } from 'shared/screenshot/captureCancellation';

import type { OcrImageInput } from '../../shared/ocr/types';
import { preloadLogger } from '../logger';
import { captureScreenshotViaDesktop } from './captureViaDesktop';
import { captureScreenshotViaDisplayMedia } from './captureViaDisplayMedia';
import { captureScreenshotViaMain } from './captureViaMain';

/**
 * Capture a screenshot for OCR using the prioritized strategy chain.
 */
export const captureScreenshot = async (): Promise<
  OcrImageInput | undefined
> => {
  if (process.platform === 'darwin' || process.platform === 'win32') {
    try {
      preloadLogger.info('[ocr] using interactive region capture');
      return await captureScreenshotViaMain();
    } catch (error) {
      if (isScreenshotCaptureCancelled(error)) return undefined;
      preloadLogger.warn('[ocr] interactive capture failed', {
        platform: process.platform,
        errorMessage: error instanceof Error ? error.message : String(error),
      });
      /** 中文：macOS 的交互截图失败或取消时直接结束，不能改走整屏显示器选择。 */
      throw error;
    }
  }

  if (!desktopCapturer?.getSources) {
    preloadLogger.warn(
      '[ocr] desktopCapturer missing, using displayMedia fallback'
    );
    try {
      return await captureScreenshotViaDisplayMedia();
    } catch (error) {
      preloadLogger.warn(
        '[ocr] displayMedia failed, using main-process fallback',
        { error }
      );
      return captureScreenshotViaMain();
    }
  }

  return captureScreenshotViaDesktop();
};
