import type { AiTokenTelemetry, AiTokenTelemetrySnapshot, AiUsage } from 'lib/ai/types';
import type { UsageLedger } from './UsageLedger';
import type { FinalUsageSource } from './UsageLedger';

type ResolveAndFreezeContext = {
  requestKey: string;
  groupId?: string;
};

/**
 * Converts a telemetry snapshot to AiUsage.
 * Priority: actual tokens → estimated tokens → 0.
 */
export function aiUsageFromTelemetrySnapshot(
  snapshot: AiTokenTelemetry
): AiUsage {
  const usage: AiUsage = {
    unit: 'token',
    inputQuantity:
      (snapshot as { actualInputTokens?: number }).actualInputTokens ??
      snapshot.estimatedInputTokens ??
      0,
    outputQuantity:
      (snapshot as { actualOutputTokens?: number }).actualOutputTokens ??
      snapshot.estimatedOutputTokens ??
      0,
  };
  if (typeof snapshot.actualTextInputTokens === 'number') {
    usage.textInputTokens = snapshot.actualTextInputTokens;
  }
  if (typeof snapshot.actualImageInputTokens === 'number') {
    usage.imageInputTokens = snapshot.actualImageInputTokens;
  }
  if (typeof snapshot.actualAudioInputTokens === 'number') {
    usage.audioInputTokens = snapshot.actualAudioInputTokens;
  }
  if (typeof snapshot.actualVideoInputTokens === 'number') {
    usage.videoInputTokens = snapshot.actualVideoInputTokens;
  }
  if (typeof snapshot.actualCachedInputTokens === 'number') {
    usage.cachedInputTokens = snapshot.actualCachedInputTokens;
  }
  if (snapshot.rawUsagePayload !== undefined) {
    usage.rawUsagePayload = snapshot.rawUsagePayload;
  }
  return usage;
}

export function resolveAndFreeze(
  ledger: UsageLedger,
  providerUsage: AiUsage | undefined,
  telemetrySnapshot: AiTokenTelemetrySnapshot | null,
  context: ResolveAndFreezeContext
): void {
  // 1. Calculate final usage by priority
  let finalUsage: AiUsage;
  let source: FinalUsageSource;

  if (providerUsage) {
    finalUsage = providerUsage;
    source = 'provider';
  } else if (telemetrySnapshot) {
    finalUsage = aiUsageFromTelemetrySnapshot(telemetrySnapshot);
    source = 'telemetry_fallback';
  } else {
    finalUsage = { unit: 'token', inputQuantity: 0, outputQuantity: 0 };
    source = 'zero';
  }

  // 2. Freeze to Ledger
  ledger.freeze(finalUsage, source);
}
