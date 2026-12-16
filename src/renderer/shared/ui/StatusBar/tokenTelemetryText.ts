// Shared token telemetry formatter for compact renderer status surfaces.

import type { AiTokenTelemetrySnapshot } from 'lib/ai/types';
import { STATUS_BAR_TEXT } from './statusBarMessages';

/**
 * Formats token telemetry for compact renderer surfaces.
 */
export const formatTokenTelemetry = (
  tokenTelemetry: AiTokenTelemetrySnapshot
): string => {
  if (!tokenTelemetry) {
    return '';
  }
  const segments: string[] = [];
  if (typeof tokenTelemetry.actualInputTokens === 'number') {
    segments.push(
      `${STATUS_BAR_TEXT.token.actualInput} ${tokenTelemetry.actualInputTokens}`
    );
  } else {
    segments.push(
      `${STATUS_BAR_TEXT.token.estimatedInput} ${tokenTelemetry.estimatedInputTokens}`
    );
  }
  if (typeof tokenTelemetry.actualOutputTokens === 'number') {
    segments.push(
      `${STATUS_BAR_TEXT.token.actualOutput} ${tokenTelemetry.actualOutputTokens}`
    );
  } else {
    segments.push(
      `${STATUS_BAR_TEXT.token.estimatedOutput} ${tokenTelemetry.estimatedOutputTokens}`
    );
  }
  return segments.join(' · ');
};
