// Derived view-model helpers for StatusBar status indicators.
import type { AIState, MemoryState, MicState, STTState } from './StatusBar';
import { STATUS_BAR_TEXT, longTermMemoryLabelMap } from './statusBarMessages';

const ACCENT_TONE = 'bg-[var(--ui-status-success)]';
const ACCENT_TONE_SOFT = 'bg-[var(--ui-status-success)]';
const MUTED_TONE = 'bg-muted-foreground/50';

type StatusTooltipInput = {
  micState: MicState;
  sttState: STTState;
  aiState: AIState;
  micErrorMessage?: string;
  sttErrorMessage?: string;
  aiErrorMessage?: string;
  longTermMemoryState: MemoryState;
  longTermMemoryDetail?: string;
};

type StatusToneInput = {
  micState: MicState;
  sttState: STTState;
  aiState: AIState;
  shortTermMemoryEnabled: boolean;
  longTermMemoryState: MemoryState;
  longTermMemoryDetail?: string;
};

export type StatusToneViewModel = {
  micTone: string;
  sttTone: string;
  aiTone: string;
  shortMemoryTone: string;
  longMemoryTone: string;
  shortMemoryLabel: string;
  longMemoryLabel: string;
  hasError: boolean;
};

const buildErrorDetail = (label: string, detail?: string): string =>
  detail ? `${label}: ${detail}` : `${label}: ${STATUS_BAR_TEXT.tooltip.error}`;

export const getStatusTooltip = ({
  micState,
  sttState,
  aiState,
  micErrorMessage,
  sttErrorMessage,
  aiErrorMessage,
  longTermMemoryState,
  longTermMemoryDetail,
}: StatusTooltipInput): string => {
  if (
    micState !== 'error' &&
    sttState !== 'error' &&
    aiState !== 'error' &&
    longTermMemoryState !== 'error'
  ) {
    return STATUS_BAR_TEXT.tooltip.ok;
  }
  const details: string[] = [];
  if (micState === 'error') {
    details.push(
      buildErrorDetail(
        STATUS_BAR_TEXT.tooltip.micPrefix,
        micErrorMessage ?? STATUS_BAR_TEXT.tooltip.micDefault
      )
    );
  }
  if (sttState === 'error') {
    details.push(
      buildErrorDetail(STATUS_BAR_TEXT.tooltip.sttPrefix, sttErrorMessage)
    );
  }
  if (aiState === 'error') {
    details.push(
      buildErrorDetail(STATUS_BAR_TEXT.tooltip.aiPrefix, aiErrorMessage)
    );
  }
  if (longTermMemoryState === 'error') {
    details.push(
      buildErrorDetail(
        STATUS_BAR_TEXT.tooltip.memoryPrefix,
        longTermMemoryDetail ?? STATUS_BAR_TEXT.memory.longTerm.errorDetail
      )
    );
  }
  return details.join(' | ') || STATUS_BAR_TEXT.tooltip.error;
};

export const getStatusToneViewModel = ({
  micState,
  sttState,
  aiState,
  shortTermMemoryEnabled,
  longTermMemoryState,
  longTermMemoryDetail,
}: StatusToneInput): StatusToneViewModel => {
  const micTone =
    micState === 'error'
      ? 'bg-destructive'
      : micState === 'capturing'
        ? ACCENT_TONE
        : MUTED_TONE;
  const sttTone =
    sttState === 'error'
      ? 'bg-destructive'
      : sttState === 'capturing'
        ? ACCENT_TONE
        : MUTED_TONE;
  const aiTone =
    aiState === 'error'
      ? 'bg-destructive'
      : aiState === 'awaiting'
        ? ACCENT_TONE
        : aiState === 'generated'
          ? ACCENT_TONE_SOFT
          : MUTED_TONE;
  const shortMemoryTone = shortTermMemoryEnabled
    ? ACCENT_TONE_SOFT
    : MUTED_TONE;
  const longMemoryTone =
    longTermMemoryState === 'error'
      ? 'bg-[var(--ui-status-warning)]'
      : longTermMemoryState === 'on'
        ? ACCENT_TONE
        : longTermMemoryState === 'checking'
          ? 'bg-muted-foreground/60'
          : MUTED_TONE;
  const shortMemoryLabel = shortTermMemoryEnabled
    ? STATUS_BAR_TEXT.memory.shortTerm.on
    : STATUS_BAR_TEXT.memory.shortTerm.off;
  const longMemoryLabel = longTermMemoryLabelMap[longTermMemoryState];

  return {
    micTone,
    sttTone,
    aiTone,
    shortMemoryTone,
    longMemoryTone,
    shortMemoryLabel,
    longMemoryLabel,
    hasError:
      sttState === 'error' ||
      aiState === 'error' ||
      longTermMemoryState === 'error',
  };
};
