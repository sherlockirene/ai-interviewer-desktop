// 截图交互流程：取消静默结束，采集错误进入消息中心，OCR 错误由运行时统一通知。
import { useCallback, useRef, useState } from 'react';
import {
  SCREEN_CAPTURE_FAILED_NOTIFICATION,
  SCREEN_CAPTURE_PERMISSION_DENIED_NOTIFICATION,
} from 'renderer/application/domain/notification/mappings/shared/notificationMappingCatalog';
import { OCR_PROVIDER_NOT_CONFIGURED_NOTIFICATION } from 'renderer/application/domain/notification/mappings/shared/ocrNotifications';
import { getNotificationRuntime } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import type { OcrImageInput, OcrResult } from 'shared/ocr/types';
import { isScreenshotCaptureCancelled } from 'shared/screenshot/captureCancellation';
import { PENDING_QUESTION_PANEL_TEXT } from './pendingQuestionPanelText';
import type { PendingScreenshotMode } from './usePendingScreenshotManager';

interface PendingScreenshotCaptureOptions {
  onCaptureScreenshot?: () =>
    | OcrImageInput
    | undefined
    | Promise<OcrImageInput | undefined>;
  onRecognizeScreenshot?: (input: OcrImageInput) => Promise<OcrResult>;
  appendScreenshot: (input: OcrImageInput) => Promise<unknown>;
  screenshotMode: PendingScreenshotMode;
  directImageSupported: boolean;
  ocrAvailable?: boolean;
  notifyDirectImageUnsupported: () => void;
  draftText: string;
  setDraftTextValue: (text: string) => void;
}

/** 中文：只编排截图回调，不选择 Provider，也不重复发送 OCR 运行时的错误通知。 */
export const usePendingScreenshotCapture = ({
  onCaptureScreenshot,
  onRecognizeScreenshot,
  appendScreenshot,
  screenshotMode,
  directImageSupported,
  ocrAvailable = true,
  notifyDirectImageUnsupported,
  draftText,
  setDraftTextValue,
}: PendingScreenshotCaptureOptions) => {
  const [captureFeedback, setCaptureFeedback] = useState<string | null>(null);
  const isCapturing = useRef(false);
  const handleCaptureScreenshot = useCallback(async () => {
    if (!onCaptureScreenshot || isCapturing.current) return;
    if (screenshotMode === 'ocr_then_text' && !ocrAvailable) {
      getNotificationRuntime().center.notify(OCR_PROVIDER_NOT_CONFIGURED_NOTIFICATION);
      return;
    }
    if (!directImageSupported && screenshotMode === 'multimodal_direct') {
      notifyDirectImageUnsupported();
      return;
    }
    isCapturing.current = true;
    let stage: 'capture' | 'recognition' = 'capture';
    try {
      setCaptureFeedback(null);
      const captured = await onCaptureScreenshot();
      // 中文：undefined 是 preload 的明确用户取消结果。
      if (!captured) return;
      if (!captured.image?.byteLength) throw new Error('capture_empty');
      if (screenshotMode === 'multimodal_direct') {
        await appendScreenshot(captured);
        return;
      }
      if (!onRecognizeScreenshot) {
        getNotificationRuntime().center.notify(
          OCR_PROVIDER_NOT_CONFIGURED_NOTIFICATION
        );
        return;
      }
      stage = 'recognition';
      const recognized = await onRecognizeScreenshot(captured);
      const text = recognized.text.trim();
      if (!text) {
        setCaptureFeedback(PENDING_QUESTION_PANEL_TEXT.actions.ocrEmptyResult);
        return;
      }
      setDraftTextValue(draftText.trim() ? `${draftText}\n${text}` : text);
    } catch (error) {
      if (isScreenshotCaptureCancelled(error) || stage === 'recognition')
        return;
      const message = error instanceof Error ? error.message : String(error);
      getNotificationRuntime().center.notify(
        message.includes('permission')
          ? SCREEN_CAPTURE_PERMISSION_DENIED_NOTIFICATION
          : SCREEN_CAPTURE_FAILED_NOTIFICATION
      );
    } finally {
      isCapturing.current = false;
    }
  }, [
    appendScreenshot,
    directImageSupported,
    ocrAvailable,
    draftText,
    notifyDirectImageUnsupported,
    onCaptureScreenshot,
    onRecognizeScreenshot,
    screenshotMode,
    setDraftTextValue,
  ]);
  return { captureFeedback, handleCaptureScreenshot };
};
