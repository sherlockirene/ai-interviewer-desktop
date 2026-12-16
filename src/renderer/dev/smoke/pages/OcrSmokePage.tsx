// Dev-only page to manually verify screenshot capture and OCR output.
import { useCallback, useEffect, useMemo, useState } from 'react';

import { getOcrRuntime } from 'renderer/application/runtime/bootstrap/ocrRuntime';

import type { OcrImageInput, OcrResult } from 'shared/ocr/types';

type OcrStatus = 'idle' | 'capturing' | 'recognizing' | 'done' | 'error';

type OcrApi = {
  captureScreenshot?: () => Promise<OcrImageInput>;
};

const { App } = window;

export function OcrSmokePage() {
  const [status, setStatus] = useState<OcrStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [result, setResult] = useState<OcrResult | null>(null);

  const ocrApi = (App?.ocr ?? {}) as OcrApi;
  const logger = App?.logger;
  const runtime = useMemo(() => getOcrRuntime(), []);

  useEffect(() => {
    return () => {
      if (imageUrl) {
        URL.revokeObjectURL(imageUrl);
      }
    };
  }, [imageUrl]);

  const formatError = (err: unknown) => {
    if (err instanceof Error) {
      return err.message || err.name;
    }
    if (err && typeof err === 'object') {
      const name =
        'name' in err && typeof err.name === 'string' ? err.name : '';
      const message =
        'message' in err && typeof err.message === 'string' ? err.message : '';
      if (name || message) {
        return [name, message].filter(Boolean).join(': ');
      }
    }
    try {
      return JSON.stringify(err);
    } catch {
      return String(err);
    }
  };

  const handleCapture = useCallback(async () => {
    if (!ocrApi.captureScreenshot) {
      return;
    }
    setError(null);
    setResult(null);
    setStatus('capturing');

    try {
      logger?.info('[ocr-smoke] capturing screenshot');
      const imageInput = await ocrApi.captureScreenshot();
      logger?.info('[ocr-smoke] screenshot captured', {
        format: imageInput.format,
        width: imageInput.width,
        height: imageInput.height,
        source: imageInput.source,
        bytes: imageInput.image.length,
      });
      const blobBytes = Uint8Array.from(imageInput.image);
      const blob = new Blob([blobBytes], { type: imageInput.format });
      const nextUrl = URL.createObjectURL(blob);

      setImageUrl(previous => {
        if (previous) {
          URL.revokeObjectURL(previous);
        }
        return nextUrl;
      });

      setStatus('recognizing');
      logger?.info('[ocr-smoke] running OCR');
      const ocrResult = await runtime.recognizeScreenshot(imageInput);
      logger?.info('[ocr-smoke] OCR complete', {
        textLength: ocrResult.text.length,
        blockCount: ocrResult.blocks.length,
      });
      setResult(ocrResult);
      setStatus('done');
    } catch (err) {
      logger?.error('[ocr-smoke] OCR failed', { error: err });
      setStatus('error');
      setError(formatError(err));
    }
  }, [logger, ocrApi, runtime]);

  const isReady = Boolean(ocrApi.captureScreenshot);

  return (
    <div className="p-6 text-sm">
      <h1 className="text-base font-semibold">OCR Smoke Test</h1>
      <p className="mt-2 text-xs text-[var(--ui-text-subtle)]">
        Dev-only page to capture a screenshot and run OCR locally.
      </p>

      <div className="mt-4 space-y-4">
        <button
          className="rounded border px-3 py-1 disabled:opacity-50"
          onClick={handleCapture}
          type="button"
          disabled={
            !isReady || status === 'capturing' || status === 'recognizing'
          }
        >
          Capture &amp; Recognize
        </button>

        {!isReady ? <div>OCR API not available.</div> : null}
        {error ? (
          <div className="text-[var(--ui-status-error)]">Error: {error}</div>
        ) : null}

        <div className="text-xs">Status: {status}</div>

        {imageUrl ? (
          <div className="space-y-2">
            <div className="text-xs text-[var(--ui-text-subtle)]">
              Screenshot preview
            </div>
            <img
              className="max-h-64 rounded border"
              src={imageUrl}
              alt="Captured screenshot"
            />
          </div>
        ) : null}

        <div className="space-y-2">
          <div className="text-xs text-[var(--ui-text-subtle)]">
            Recognized text
          </div>
          <textarea
            className="min-h-[160px] w-full rounded border p-2 text-xs"
            readOnly
            value={result?.text ?? ''}
            placeholder="OCR output will appear here"
          />
        </div>
      </div>
    </div>
  );
}
