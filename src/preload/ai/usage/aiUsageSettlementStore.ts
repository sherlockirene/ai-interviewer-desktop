// Preload adapter for persisted AI settlement outbox IPC.
import { ipcRenderer } from 'electron';
import {
  AI_SETTLEMENT_OUTBOX_IPC_CHANNELS,
  type PersistedAiSettlementOutboxItem,
} from 'shared/ai/settlementOutbox';

export type AiUsageSettlementStore = {
  get: () => Promise<PersistedAiSettlementOutboxItem[]>;
  set: (items: PersistedAiSettlementOutboxItem[]) => Promise<void>;
  clear: () => Promise<void>;
};

export const createAiUsageSettlementStore = (): AiUsageSettlementStore => {
  return {
    get: () => ipcRenderer.invoke(AI_SETTLEMENT_OUTBOX_IPC_CHANNELS.get),
    set: (items: PersistedAiSettlementOutboxItem[]) =>
      ipcRenderer.invoke(AI_SETTLEMENT_OUTBOX_IPC_CHANNELS.set, items),
    clear: () => ipcRenderer.invoke(AI_SETTLEMENT_OUTBOX_IPC_CHANNELS.clear),
  };
};

export const createNoopAiUsageSettlementStore = (): AiUsageSettlementStore => {
  return {
    get: async () => [],
    set: async () => undefined,
    clear: async () => undefined,
  };
};
