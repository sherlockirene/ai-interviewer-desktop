import type { AiTokenTelemetrySnapshot } from 'lib/ai/types';
import type { DisplayUsage } from 'renderer/shared/ui/StatusBar/tokenUsageDisplay';

/**
 * Convert telemetry snapshot to DisplayUsage format for tokenUsageDisplay
 */
export const toDisplayUsage = (
  telemetry: AiTokenTelemetrySnapshot | undefined
): DisplayUsage | undefined => {
  if (!telemetry) return undefined;
  return {
    input: telemetry.actualInputTokens ?? telemetry.estimatedInputTokens ?? 0,
    output: telemetry.actualOutputTokens ?? telemetry.estimatedOutputTokens ?? 0,
    textInputTokens: telemetry.actualTextInputTokens,
    imageInputTokens: telemetry.actualImageInputTokens,
    audioInputTokens: telemetry.actualAudioInputTokens,
    videoInputTokens: telemetry.actualVideoInputTokens,
    cachedInputTokens: telemetry.actualCachedInputTokens,
  };
};

/**
 * Extract provider from telemetry snapshot
 */
export const getProviderFromTelemetry = (
  telemetry: AiTokenTelemetrySnapshot | undefined
): { id: string; displayName: string } | undefined => {
  return telemetry?.provider;
};
