import { describe, it, expect, beforeEach } from 'vitest';
import { UsageLedgerStore } from '../UsageLedgerStore';

describe('UsageLedgerStore', () => {
  let store: UsageLedgerStore;

  beforeEach(() => {
    store = new UsageLedgerStore();
  });

  it('creates and retrieves by requestKey', () => {
    const ledger = store.create('req-1');
    expect(store.get('req-1')).toBe(ledger);
    expect(store.get('nonexistent')).toBeUndefined();
  });

  it('creates with usageIntentId and retrieves by both keys', () => {
    const ledger = store.create('req-1', 'intent-1');
    expect(store.get('req-1')).toBe(ledger);
    expect(store.getByUsageIntentId('intent-1')).toBe(ledger);
    expect(store.getByUsageIntentId('nonexistent')).toBeUndefined();
  });

  it('isolates different requestKeys', () => {
    const ledger1 = store.create('req-1');
    const ledger2 = store.create('req-2');
    expect(store.get('req-1')).not.toBe(store.get('req-2'));
  });

  it('getAll returns all ledgers', () => {
    store.create('req-1');
    store.create('req-2');
    expect(store.getAll().size).toBe(2);
  });
});
