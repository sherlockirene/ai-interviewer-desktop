import { describe, it, expect } from 'vitest';
import { resolveAndFreeze, aiUsageFromTelemetrySnapshot } from '../ledgerFreeze';
import { UsageLedger } from '../UsageLedger';

describe('resolveAndFreeze', () => {
  it('freezes provider usage when available', () => {
    const ledger = new UsageLedger('req-1');
    resolveAndFreeze(
      ledger,
      { unit: 'token', inputQuantity: 100, outputQuantity: 50 },
      null,
      { requestKey: 'req-1' }
    );
    expect(ledger.isFrozen()).toBe(true);
    expect(ledger.toJSON().finalUsageSource).toBe('provider');
    expect(ledger.toJSON().finalUsage).toEqual({ unit: 'token', inputQuantity: 100, outputQuantity: 50 });
  });

  it('freezes telemetry fallback when no provider usage', () => {
    const ledger = new UsageLedger('req-1');
    resolveAndFreeze(
      ledger,
      undefined,
      { actualInputTokens: 80, actualOutputTokens: 40, estimatedInputTokens: 100, estimatedOutputTokens: 50, source: 'estimated' },
      { requestKey: 'req-1' }
    );
    expect(ledger.isFrozen()).toBe(true);
    expect(ledger.toJSON().finalUsageSource).toBe('telemetry_fallback');
    expect(ledger.toJSON().finalUsage).toEqual({ unit: 'token', inputQuantity: 80, outputQuantity: 40 });
  });

  it('falls back to estimated when no actual tokens', () => {
    const ledger = new UsageLedger('req-1');
    resolveAndFreeze(
      ledger,
      undefined,
      { estimatedInputTokens: 100, estimatedOutputTokens: 50, source: 'estimated' },
      { requestKey: 'req-1' }
    );
    expect(ledger.toJSON().finalUsage).toEqual({ unit: 'token', inputQuantity: 100, outputQuantity: 50 });
  });

  it('freezes zero when both are absent', () => {
    const ledger = new UsageLedger('req-1');
    resolveAndFreeze(ledger, undefined, null, { requestKey: 'req-1' });
    expect(ledger.isFrozen()).toBe(true);
    expect(ledger.toJSON().finalUsageSource).toBe('zero');
    expect(ledger.toJSON().finalUsage).toEqual({ unit: 'token', inputQuantity: 0, outputQuantity: 0 });
  });

  it('is idempotent — second freeze is a no-op', () => {
    const ledger = new UsageLedger('req-1');
    resolveAndFreeze(ledger, { unit: 'token', inputQuantity: 100, outputQuantity: 50 }, null, { requestKey: 'req-1' });
    resolveAndFreeze(ledger, { unit: 'token', inputQuantity: 1, outputQuantity: 1 }, null, { requestKey: 'req-1' });
    expect(ledger.toJSON().finalUsage).toEqual({ unit: 'token', inputQuantity: 100, outputQuantity: 50 });
  });
});

describe('aiUsageFromTelemetrySnapshot', () => {
  it('prefers actual over estimated tokens', () => {
    const result = aiUsageFromTelemetrySnapshot({
      actualInputTokens: 80,
      actualOutputTokens: 40,
      estimatedInputTokens: 100,
      estimatedOutputTokens: 50,
      source: 'estimated',
    });
    expect(result).toEqual({ unit: 'token', inputQuantity: 80, outputQuantity: 40 });
  });

  it('falls back to estimated when actual is missing', () => {
    const result = aiUsageFromTelemetrySnapshot({
      estimatedInputTokens: 100,
      estimatedOutputTokens: 50,
      source: 'estimated',
    });
    expect(result).toEqual({ unit: 'token', inputQuantity: 100, outputQuantity: 50 });
  });

  it('returns zero when nothing is available', () => {
    const result = aiUsageFromTelemetrySnapshot({
      estimatedInputTokens: 0,
      estimatedOutputTokens: 0,
      source: 'estimated',
    });
    expect(result).toEqual({ unit: 'token', inputQuantity: 0, outputQuantity: 0 });
  });
});
