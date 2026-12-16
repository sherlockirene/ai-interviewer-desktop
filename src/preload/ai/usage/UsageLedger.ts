import type { AiUsage, AiUsageSource } from 'lib/ai/types';
import { preloadLogger } from '../../logger';

/** 统一执行账本最终封存的用量来源。 */
export type FinalUsageSource = AiUsageSource;
export type SettleStatus =
  | 'pending'
  | 'settle_requested'
  | 'settle_ok'
  | 'settle_failed'
  | 'cancel_ok';

export interface UsageLedgerEntry {
  requestKey: string;
  usageIntentId?: string;
  estimatedUsage?: AiUsage;
  finalUsage?: AiUsage;
  finalUsageSource?: FinalUsageSource;
  settleStatus: SettleStatus;
  settlePayload?: Record<string, unknown>;
  frozenAt?: number;
}

export class UsageLedger {
  private entry: UsageLedgerEntry;

  constructor(requestKey: string, usageIntentId?: string) {
    this.entry = {
      requestKey,
      usageIntentId,
      settleStatus: 'pending',
    };
  }

  freeze(usage: AiUsage, source: FinalUsageSource): void {
    if (this.entry.frozenAt !== undefined) {
      preloadLogger.warn('[ai] ledger.freeze called again, ignoring', {
        requestKey: this.entry.requestKey,
        existingSource: this.entry.finalUsageSource,
        attemptedSource: source,
      });
      return;
    }
    this.entry.finalUsage = { ...usage };
    this.entry.finalUsageSource = source;
    this.entry.frozenAt = Date.now();
    this.entry.settlePayload = {
      input: usage.inputQuantity,
      output: usage.outputQuantity,
      ...(usage.textInputTokens ? { textInputTokens: usage.textInputTokens } : {}),
      ...(usage.imageInputTokens ? { imageInputTokens: usage.imageInputTokens } : {}),
      ...(usage.audioInputTokens ? { audioInputTokens: usage.audioInputTokens } : {}),
      ...(usage.videoInputTokens ? { videoInputTokens: usage.videoInputTokens } : {}),
      ...(usage.cachedInputTokens ? { cachedInputTokens: usage.cachedInputTokens } : {}),
    };
  }

  /** Returns true if the ledger has been frozen (idempotent). */
  isFrozen(): boolean {
    return this.entry.frozenAt !== undefined;
  }

  setUsageIntentId(usageIntentId: string): void {
    this.entry.usageIntentId = usageIntentId;
  }

  getSettlePayload(): AiUsage {
    if (this.entry.frozenAt === undefined) {
      throw new Error('Ledger not frozen');
    }
    if (this.entry.finalUsage === undefined) {
      throw new Error('Ledger frozen but finalUsage is missing');
    }
    return { ...this.entry.finalUsage };
  }

  getFinalUsageSource(): FinalUsageSource | undefined {
    return this.entry.finalUsageSource;
  }

  markSettled(status: SettleStatus): void {
    this.entry.settleStatus = status;
  }

  markEstimated(usage: AiUsage): void {
    this.entry.estimatedUsage = { ...usage };
  }

  toJSON(): UsageLedgerEntry {
    return { ...this.entry };
  }
}
