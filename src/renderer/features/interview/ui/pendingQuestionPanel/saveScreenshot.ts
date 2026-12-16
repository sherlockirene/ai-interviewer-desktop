// Pure function: persist screenshot into a concrete replay session.
// Requires a stable replay session id.

import type { OcrImageInput } from 'shared/ocr/types';
import type { Logger } from 'lib/logger/Logger';

const getWindowLogger = (): Logger | undefined => {
  if (typeof window === 'undefined') {
    return undefined;
  }
  return window.App?.logger;
};

/**
 * Saves a screenshot to disk and returns the app:// URL.
 *
 * When sessionId is provided: saves under that session's screenshots folder.
 * When sessionId is null: skips save and returns undefined to enforce
 * "create session first" behavior.
 */
export const saveScreenshot = async (
  sessionId: string | null,
  payload: OcrImageInput
): Promise<{ savedUrl?: string }> => {
  if (!sessionId) {
    getWindowLogger()?.warn('pending.screenshot.save.skipped', {
      reason: 'missing_session_id',
    });
    return { savedUrl: undefined };
  }

  try {
    const { filename } = await window.App.screenshot.save(
      sessionId,
      payload.image,
      payload.format
    );
    return { savedUrl: `app://screenshots/${sessionId}/${filename}` };
  } catch (error) {
    getWindowLogger()?.error('pending.screenshot.save.failed', {
      error,
    });
    return { savedUrl: undefined };
  }
};
