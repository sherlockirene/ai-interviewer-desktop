// Preload adapter for persisted AI usage cancel outbox IPC.
import { ipcRenderer } from 'electron';
import {
  AI_CANCEL_OUTBOX_IPC_CHANNELS,
  type PersistedAiCancelOutboxItem,
} from 'shared/ai/cancelOutbox';

export type AiUsageCancelStore = {
  get: () => Promise<PersistedAiCancelOutboxItem[]>;
  set: (items: PersistedAiCancelOutboxItem[]) => Promise<void>;
  clear: () => Promise<void>;
};

export const createAiUsageCancelStore = (): AiUsageCancelStore => ({
  get: () => ipcRenderer.invoke(AI_CANCEL_OUTBOX_IPC_CHANNELS.get),
  set: (items: PersistedAiCancelOutboxItem[]) =>
    ipcRenderer.invoke(AI_CANCEL_OUTBOX_IPC_CHANNELS.set, items),
  clear: () => ipcRenderer.invoke(AI_CANCEL_OUTBOX_IPC_CHANNELS.clear),
});

export const createNoopAiUsageCancelStore = (): AiUsageCancelStore => ({
  get: async () => [],
  set: async () => undefined,
  clear: async () => undefined,
});
