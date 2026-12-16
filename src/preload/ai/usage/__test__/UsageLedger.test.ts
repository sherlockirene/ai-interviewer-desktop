import { describe, it, expect } from 'vitest';
import { UsageLedger } from '../UsageLedger';

describe('UsageLedger', () => {
  it('creates a ledger with requestKey and optional usageIntentId', () => {
    const ledger = new UsageLedger('req-1', 'intent-1');
    expect(ledger.toJSON().requestKey).toBe('req-1');
    expect(ledger.toJSON().usageIntentId).toBe('intent-1');
  });

  it('creates a ledger without usageIntentId (BYOK)', () => {
    const ledger = new UsageLedger('req-2');
    expect(ledger.toJSON().requestKey).toBe('req-2');
    expect(ledger.toJSON().usageIntentId).toBeUndefined();
  });

  it('freezes finalUsage and records source', () => {
    const ledger = new UsageLedger('req-1');
    ledger.freeze(
      { unit: 'token', inputQuantity: 100, outputQuantity: 50 },
      'provider'
    );
    const entry = ledger.toJSON();
    expect(entry.finalUsage).toEqual({ unit: 'token', inputQuantity: 100, outputQuantity: 50 });
    expect(entry.finalUsageSource).toBe('provider');
    expect(entry.frozenAt).toBeDefined();
    expect(typeof entry.frozenAt).toBe('number');
  });

  it('is idempotent: second freeze is silently ignored', () => {
    const ledger = new UsageLedger('req-1');
    ledger.freeze(
      { unit: 'token', inputQuantity: 100, outputQuantity: 50 },
      'provider'
    );
    ledger.freeze(
      { unit: 'token', inputQuantity: 999, outputQuantity: 999 },
      'telemetry_fallback'
    );
    const entry = ledger.toJSON();
    expect(entry.finalUsage).toEqual({ unit: 'token', inputQuantity: 100, outputQuantity: 50 });
    expect(entry.finalUsageSource).toBe('provider');
  });

  it('getSettlePayload returns frozen usage copy', () => {
    const ledger = new UsageLedger('req-1');
    ledger.freeze(
      { unit: 'token', inputQuantity: 100, outputQuantity: 50 },
      'provider'
    );
    const payload = ledger.getSettlePayload();
    expect(payload).toEqual({ unit: 'token', inputQuantity: 100, outputQuantity: 50 });
    payload.inputQuantity = 999;
    expect(ledger.getSettlePayload().inputQuantity).toBe(100);
  });

  it('getSettlePayload throws if not frozen', () => {
    const ledger = new UsageLedger('req-1');
    expect(() => ledger.getSettlePayload()).toThrow('Ledger not frozen');
  });

  it('markSettled updates settleStatus', () => {
    const ledger = new UsageLedger('req-1');
    ledger.freeze(
      { unit: 'token', inputQuantity: 0, outputQuantity: 0 },
      'zero'
    );
    ledger.markSettled('settle_ok');
    expect(ledger.toJSON().settleStatus).toBe('settle_ok');
  });

  it('markEstimated records estimatedUsage', () => {
    const ledger = new UsageLedger('req-1');
    ledger.markEstimated({ unit: 'token', inputQuantity: 500, outputQuantity: 100 });
    expect(ledger.toJSON().estimatedUsage).toEqual({ unit: 'token', inputQuantity: 500, outputQuantity: 100 });
  });

  it('settlePayload is precomputed on freeze', () => {
    const ledger = new UsageLedger('req-1');
    ledger.freeze(
      { unit: 'token', inputQuantity: 100, outputQuantity: 50, textInputTokens: 80, imageInputTokens: 20 },
      'provider'
    );
    const payload = ledger.toJSON().settlePayload as Record<string, unknown>;
    expect(payload).toEqual({
      input: 100,
      output: 50,
      textInputTokens: 80,
      imageInputTokens: 20,
    });
  });
});
