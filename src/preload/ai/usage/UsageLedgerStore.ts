import { UsageLedger } from './UsageLedger';

export class UsageLedgerStore {
  private readonly byRequestKey = new Map<string, UsageLedger>();
  private readonly byUsageIntentId = new Map<string, string>();

  create(requestKey: string, usageIntentId?: string): UsageLedger {
    const ledger = new UsageLedger(requestKey, usageIntentId);
    this.byRequestKey.set(requestKey, ledger);
    if (usageIntentId) {
      this.byUsageIntentId.set(usageIntentId, requestKey);
    }
    return ledger;
  }

  get(requestKey: string): UsageLedger | undefined {
    return this.byRequestKey.get(requestKey);
  }

  getByUsageIntentId(usageIntentId: string): UsageLedger | undefined {
    const rk = this.byUsageIntentId.get(usageIntentId);
    return rk ? this.byRequestKey.get(rk) : undefined;
  }

  getAll(): ReadonlyMap<string, UsageLedger> {
    return this.byRequestKey;
  }

  updateUsageIntentId(requestKey: string, usageIntentId: string): void {
    const ledger = this.byRequestKey.get(requestKey);
    if (!ledger) return;
    ledger.setUsageIntentId(usageIntentId);
    this.byUsageIntentId.set(usageIntentId, requestKey);
  }
}

// Singleton instance for preload global context
let singletonInstance: UsageLedgerStore | null = null;

export const getUsageLedgerStore = (): UsageLedgerStore => {
  if (!singletonInstance) {
    singletonInstance = new UsageLedgerStore();
  }
  return singletonInstance;
};

export const resetUsageLedgerStore = (): void => {
  singletonInstance = null;
};
