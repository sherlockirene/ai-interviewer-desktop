// Preload adapter for persisted AI egress report outbox IPC.
import { ipcRenderer } from 'electron';
import {
  AI_EGRESS_REPORT_OUTBOX_IPC_CHANNELS,
  type PersistedAiEgressReportOutboxItem,
} from 'shared/ai/egressReportOutbox';

export type AiEgressReportStore = {
  get: () => Promise<PersistedAiEgressReportOutboxItem[]>;
  set: (items: PersistedAiEgressReportOutboxItem[]) => Promise<void>;
  clear: () => Promise<void>;
};

export const createAiEgressReportStore = (): AiEgressReportStore => ({
  get: () => ipcRenderer.invoke(AI_EGRESS_REPORT_OUTBOX_IPC_CHANNELS.get),
  set: (items: PersistedAiEgressReportOutboxItem[]) =>
    ipcRenderer.invoke(AI_EGRESS_REPORT_OUTBOX_IPC_CHANNELS.set, items),
  clear: () => ipcRenderer.invoke(AI_EGRESS_REPORT_OUTBOX_IPC_CHANNELS.clear),
});
