// Screenshot capture using Electron's desktopCapturer API.

import { desktopCapturer, screen } from 'electron';

import { normalizeScreenshotInput } from '../../lib/ocr/capture/normalizeScreenshot';
import type { OcrImageInput } from '../../shared/ocr/types';
import { preloadLogger } from '../logger';

/**
 * Capture the primary display using Electron's desktopCapturer.
 */
export const captureScreenshotViaDesktop = async (): Promise<OcrImageInput> => {
  preloadLogger.info('[ocr] using desktopCapturer for screenshot capture');
  const size = screen.getPrimaryDisplay().size;
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: { width: size.width, height: size.height },
  });
  const source = sources[0];

  if (!source) {
    throw new Error('No screen sources available for screenshot capture');
  }

  const thumbnail = source.thumbnail;
  const imageBuffer = thumbnail.toPNG();
  const imageSize = thumbnail.getSize();

  return normalizeScreenshotInput({
    buffer: new Uint8Array(imageBuffer),
    format: 'image/png',
    width: imageSize.width,
    height: imageSize.height,
    source: 'system',
  });
};
