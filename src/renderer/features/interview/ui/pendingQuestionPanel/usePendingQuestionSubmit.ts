import type { AiQuestionInput } from 'lib/ai/types';
import * as React from 'react';
import type { PendingScreenshotMode } from './usePendingScreenshotManager';

const DEBOUNCE_MS = 500;

type CapturedScreenshot = {
  id: string;
  previewUrl: string;
  savedUrl?: string;
  payload: { image: Uint8Array; format: string };
};

type UsePendingQuestionSubmitInput = {
  screenshotMode: PendingScreenshotMode;
  capturedScreenshots: CapturedScreenshot[];
  /** 中文：false 表示发送未受理并需恢复草稿；其他结果保留既有 dispatch 兼容。 */
  onGetAnswer?: (
    question: string,
    aiInput?: AiQuestionInput,
    recoveryId?: string,
    sttSessionIdentity?: string | null
  ) => unknown;
  onResetTranscript?: () => void;
  pausePreviewPlayback: () => void;
  reasoning?: AiQuestionInput['reasoning'];
};

export const usePendingQuestionSubmit = (
  input: UsePendingQuestionSubmitInput
) => {
  const {
    screenshotMode,
    capturedScreenshots,
    onGetAnswer,
    onResetTranscript,
    pausePreviewPlayback,
    reasoning,
  } = input;
  // Keep a ref so resolveDirectModeAiInput always reads latest screenshots
  // (avoids stale closure issues when persistScreenshots updates state)
  const screenshotsRef = React.useRef(capturedScreenshots);
  screenshotsRef.current = capturedScreenshots;

  const [lastSubmitAt, setLastSubmitAt] = React.useState<number>(0);

  const resolveDirectModeAiInput = React.useCallback(
    (
      question: string,
      savedUrlMap?: Map<string, string>
    ): AiQuestionInput | undefined => {
      const trimmed = question.trim();
      if (
        screenshotMode !== 'multimodal_direct' ||
        screenshotsRef.current.length === 0
      ) {
        return undefined;
      }
      const fallbackPrompt = '请基于截图回答问题。';
      const userPrompt = trimmed.length > 0 ? trimmed : fallbackPrompt;

      // Use savedUrl (app://) for persistence. Fall back to previewUrl (data:)
      // only when no saved URL is available — this ensures the AI request
      // still works with base64 data while the card stores durable app:// URLs.
      const inputEvidence = screenshotsRef.current
        .filter(item => {
          const imageRef =
            item.savedUrl || savedUrlMap?.get(item.id) || item.previewUrl;
          return typeof imageRef === 'string' && imageRef.length > 0;
        })
        .map(item => ({
          kind: 'image' as const,
          mime: item.payload.format,
          source: 'screenshot' as const,
          imageRef: (item.savedUrl ||
            savedUrlMap?.get(item.id) ||
            item.previewUrl) as string,
        }));
      if (inputEvidence.length === 0) {
        return undefined;
      }
      return {
        question: userPrompt,
        inputEvidence,
      };
    },
    [screenshotMode]
  );

  const triggerAiRequest = React.useCallback(
    (
      trimmedDraft: string,
      aiInput?: AiQuestionInput,
      recoveryId?: string,
      sttSessionIdentity?: string | null
    ) => {
      // Allow empty draft when triggered via explicit user action (send button click).
      // This supports the "Commit and send" flow where only STT buffered audio exists
      // (no typed text) — handlePendingGetAnswer has its own trim guard.
      const now = Date.now();
      if (now - lastSubmitAt < DEBOUNCE_MS) return;
      setLastSubmitAt(now);

      if (aiInput) {
        return onGetAnswer?.(
          trimmedDraft,
          aiInput,
          recoveryId,
          sttSessionIdentity
        );
      }
      return onGetAnswer?.(
        trimmedDraft,
        undefined,
        recoveryId,
        sttSessionIdentity
      );
    },
    [onGetAnswer, lastSubmitAt]
  );

  const createSendHandler = React.useCallback(
    (
      trimmedDraft: string,
      savedUrlMap?: Map<string, string>,
      recoveryId?: string,
      sttSessionIdentity?: string | null
    ) => {
      return () => {
        pausePreviewPlayback();
        const directModeInput = resolveDirectModeAiInput(
          trimmedDraft,
          savedUrlMap
        );
        const aiInput =
          reasoning !== undefined
            ? {
                ...(directModeInput ?? { question: trimmedDraft }),
                reasoning,
              }
            : directModeInput;
        return triggerAiRequest(
          trimmedDraft,
          aiInput,
          recoveryId,
          sttSessionIdentity
        );
      };
    },
    [
      pausePreviewPlayback,
      triggerAiRequest,
      resolveDirectModeAiInput,
      reasoning,
    ]
  );

  return { triggerAiRequest, resolveDirectModeAiInput, createSendHandler };
};
