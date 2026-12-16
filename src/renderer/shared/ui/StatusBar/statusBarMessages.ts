// Message catalog and label maps for StatusBar rendering.
import type { MemoryState, MicState, STTState, AIState } from './StatusBar';
import { createI18nTextProxy } from 'i18n/proxyText';

const STATUS_BAR_TEXT_FALLBACK = {
  micLabel: {
    idle: 'Mic idle',
    capturing: 'Mic capturing',
    error: 'Mic error',
  },
  sttLabel: {
    idle: 'STT idle',
    capturing: 'STT capturing',
    error: 'STT error',
  },
  aiLabel: {
    idle: 'AI Ready',
    awaiting: 'AI Generating',
    generated: 'AI Complete',
    error: 'AI Error',
  },
  hint: {
    label: 'Hint: ← / → Switch Cards',
  },
  token: {
    estimatedInput: 'Est. In',
    estimatedOutput: 'Est. Out',
    actualInput: 'In',
    actualOutput: 'Out',
  },
  tooltip: {
    ok: 'All systems normal.',
    error: 'One or more systems report an error.',
    micPrefix: 'Mic',
    sttPrefix: 'STT',
    aiPrefix: 'AI',
    micDefault: 'Microphone unavailable.',
    memoryPrefix: 'Memory',
    reviewPlans: '进入复习计划',
  },
  memory: {
    shortTerm: {
      on: 'Short-term memory on',
      off: 'Short-term memory off',
    },
    longTerm: {
      on: 'Long-term memory available',
      off: 'Long-term memory off',
      checking: 'Long-term memory status unconfirmed',
      error: 'Long-term memory unavailable',
      errorDetail: 'Storage or vector retrieval is unavailable.',
      storageUnavailable: 'Qdrant storage is unavailable.',
      serviceUnavailable:
        'Could not verify Ollama. Check the connection and credentials.',
      modelMissing: 'The selected embedding model was not found in Ollama.',
      retrievalFailed: 'The most recent long-term memory retrieval failed.',
      notConfigured: 'An embedding model has not been configured.',
    },
  },
} as const;

export const STATUS_BAR_TEXT = createI18nTextProxy(
  'interview',
  'statusBar',
  STATUS_BAR_TEXT_FALLBACK
);

export const sttLabelMap: Record<STTState, string> = STATUS_BAR_TEXT.sttLabel;
export const aiLabelMap: Record<AIState, string> = STATUS_BAR_TEXT.aiLabel;
export const micLabelMap: Record<MicState, string> = STATUS_BAR_TEXT.micLabel;
export const longTermMemoryLabelMap: Record<MemoryState, string> =
  STATUS_BAR_TEXT.memory.longTerm;
