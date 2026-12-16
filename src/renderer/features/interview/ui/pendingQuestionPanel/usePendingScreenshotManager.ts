import * as React from 'react';
import type { OcrImageInput } from 'shared/ocr/types';
import { saveScreenshot } from './saveScreenshot';

export type PendingScreenshotMode = 'multimodal_direct' | 'ocr_then_text';

type CapturedScreenshot = {
  id: string;
  previewUrl: string;
  savedUrl?: string;
  payload: OcrImageInput;
};

const buildDataUrlFromBytes = (
  bytes: Uint8Array,
  format: OcrImageInput['format']
): string => {
  let binary = '';
  for (const value of bytes) {
    binary += String.fromCharCode(value);
  }
  return `data:${format};base64,${btoa(binary)}`;
};

const createPreviewUrl = (payload: OcrImageInput): string =>
  buildDataUrlFromBytes(payload.image, payload.format);

export const usePendingScreenshotManager = () => {
  const [screenshotMode, setScreenshotMode] =
    React.useState<PendingScreenshotMode>('multimodal_direct');
  const [capturedScreenshots, setCapturedScreenshots] = React.useState<
    CapturedScreenshot[]
  >([]);

  const appendScreenshot = React.useCallback(
    async (payload: OcrImageInput) => {
      const previewUrl = createPreviewUrl(payload);
      // Preview only — persistence happens on send via persistScreenshots
      setCapturedScreenshots(current => [
        ...current,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          previewUrl,
          savedUrl: undefined,
          payload,
        },
      ]);
    },
    []
  );

  const persistScreenshots = React.useCallback(
    async (sessionId: string): Promise<Map<string, string>> => {
      const savedUrlMap = new Map<string, string>();
      // Persist all unsaved screenshots to disk
      const results = await Promise.all(
        capturedScreenshots.map(async (ss) => {
          if (ss.savedUrl) return ss.savedUrl;
          const result = await saveScreenshot(sessionId, ss.payload);
          return result.savedUrl;
        })
      );
      // Build mapping of id → savedUrl
      capturedScreenshots.forEach((ss, i) => {
        if (results[i]) {
          savedUrlMap.set(ss.id, results[i]);
        }
      });
      // Batch update all savedUrl at once
      setCapturedScreenshots(prev =>
        prev.map((item, i) => ({
          ...item,
          savedUrl: results[i] ?? item.savedUrl,
        }))
      );
      return savedUrlMap;
    },
    [capturedScreenshots]
  );

  const removeScreenshot = React.useCallback((id: string) => {
    setCapturedScreenshots(current => {
      return current.filter(item => item.id !== id);
    });
  }, []);

  const clearScreenshots = React.useCallback(() => {
    setCapturedScreenshots([]);
  }, []);

  return {
    screenshotMode,
    setScreenshotMode,
    capturedScreenshots,
    removeScreenshot,
    appendScreenshot,
    persistScreenshots,
    clearScreenshots,
  };
};
