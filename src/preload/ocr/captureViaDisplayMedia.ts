// Fallback screenshot capture using getDisplayMedia and in-page rendering.

import { normalizeScreenshotInput } from '../../lib/ocr/capture/normalizeScreenshot';
import type { OcrImageInput } from '../../shared/ocr/types';
import { preloadLogger } from '../logger';

type DrawImageContext =
  | CanvasRenderingContext2D
  | OffscreenCanvasRenderingContext2D;

const resolveDrawImageContext = (
  canvas: OffscreenCanvas | HTMLCanvasElement
): DrawImageContext => {
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof (ctx as DrawImageContext).drawImage !== 'function') {
    throw new Error('Canvas context unavailable for screenshot capture');
  }
  return ctx as DrawImageContext;
};

/**
 * Capture the primary display via getDisplayMedia for OCR workflows.
 */
export const captureScreenshotViaDisplayMedia = async (): Promise<OcrImageInput> => {
  preloadLogger.info('[ocr] fallback to getDisplayMedia screenshot capture');
  if (!navigator.mediaDevices?.getDisplayMedia) {
    throw new Error('displayMedia unavailable for screenshot capture');
  }

  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
  const track = stream.getVideoTracks()[0];

  if (!track) {
    for (const activeTrack of stream.getTracks()) {
      activeTrack.stop();
    }
    throw new Error('No video track available for screenshot capture');
  }

  const captureFrame = async (): Promise<{
    width: number;
    height: number;
    canvas: OffscreenCanvas | HTMLCanvasElement;
  }> => {
    if ('ImageCapture' in window) {
      try {
        preloadLogger.info('[ocr] using ImageCapture.grabFrame');
        const imageCapture = new ImageCapture(track);
        const frame = await (
          imageCapture as unknown as {
            grabFrame: () => Promise<ImageBitmap>;
          }
        ).grabFrame();
        const canvas =
          typeof OffscreenCanvas !== 'undefined'
            ? new OffscreenCanvas(frame.width, frame.height)
            : document?.createElement('canvas');

        if (!canvas) {
          throw new Error('Canvas unavailable for screenshot capture');
        }

        canvas.width = frame.width;
        canvas.height = frame.height;

        const ctx = resolveDrawImageContext(canvas);
        ctx.drawImage(frame, 0, 0);
        return { width: frame.width, height: frame.height, canvas };
      } catch (error) {
        preloadLogger.warn('[ocr] ImageCapture failed, falling back to video', {
          error,
        });
      }
    }

    preloadLogger.info('[ocr] using video element frame capture');
    const video = document?.createElement('video');
    if (!video) {
      throw new Error('Video element unavailable for screenshot capture');
    }

    video.srcObject = stream;
    video.muted = true;
    await video.play();

    const width = video.videoWidth || 0;
    const height = video.videoHeight || 0;

    if (!width || !height) {
      throw new Error('Video frame unavailable for screenshot capture');
    }

    const canvas =
      typeof OffscreenCanvas !== 'undefined'
        ? new OffscreenCanvas(width, height)
        : document?.createElement('canvas');

    if (!canvas) {
      throw new Error('Canvas unavailable for screenshot capture');
    }

    canvas.width = width;
    canvas.height = height;

    const ctx = resolveDrawImageContext(canvas);
    ctx.drawImage(video, 0, 0, width, height);
    return { width, height, canvas };
  };

  try {
    const { canvas, width, height } = await captureFrame();
    const blob =
      'convertToBlob' in canvas
        ? await (canvas as OffscreenCanvas).convertToBlob({
            type: 'image/png',
          })
        : await new Promise<Blob>((resolve, reject) => {
            (canvas as HTMLCanvasElement).toBlob((value) => {
              if (!value) {
                reject(new Error('Failed to create screenshot blob'));
                return;
              }
              resolve(value);
            }, 'image/png');
          });

    const buffer = new Uint8Array(await blob.arrayBuffer());

    return normalizeScreenshotInput({
      buffer,
      format: 'image/png',
      width,
      height,
      source: 'system',
    });
  } catch (error) {
    preloadLogger.error('[ocr] displayMedia capture failed', { error });
    throw error;
  } finally {
    for (const activeTrack of stream.getTracks()) {
      activeTrack.stop();
    }
  }
};
