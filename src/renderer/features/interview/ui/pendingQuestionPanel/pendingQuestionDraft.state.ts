// State helpers for pending question draft hook.
import type { SttAction } from './usePendingQuestionDraft';

export const MIN_TEXTAREA_HEIGHT = 32;
export const MAX_TEXTAREA_HEIGHT = 200;

export const deriveTextareaMetrics = (textarea: HTMLTextAreaElement) => {
  textarea.style.height = 'auto';
  const measured = Math.min(
    Math.max(textarea.scrollHeight, MIN_TEXTAREA_HEIGHT),
    MAX_TEXTAREA_HEIGHT
  );
  return {
    measured,
    isScrollable: textarea.scrollHeight > MAX_TEXTAREA_HEIGHT,
  };
};

export const deriveTranscriptState = (input: {
  nextPartial: string;
  nextFinal: string;
  lastPartial: string;
  lastFinal: string;
}):
  | {
      kind: 'reset';
      liveTranscript: string;
      activeSttAction?: SttAction;
      lastPartial: string;
      lastFinal: string;
    }
  | {
      kind: 'final';
      liveTranscript: string;
      activeSttAction: SttAction;
      lastPartial: string;
      lastFinal: string;
    }
  | {
      kind: 'partial';
      liveTranscript: string;
      activeSttAction: SttAction;
      lastPartial: string;
      lastFinal: string;
    }
  | { kind: 'noop'; lastPartial: string; lastFinal: string } => {
  const hasPartial = input.nextPartial.trim().length > 0;
  const hasFinal = input.nextFinal.trim().length > 0;

  if (!hasPartial && !hasFinal) {
    return {
      kind: 'reset',
      liveTranscript: '',
      lastPartial: '',
      lastFinal: '',
    };
  }

  if (hasFinal && input.nextFinal !== input.lastFinal) {
    return {
      kind: 'final',
      liveTranscript: input.nextFinal,
      activeSttAction: 'overwrite',
      lastPartial: '',
      lastFinal: input.nextFinal,
    };
  }

  if (hasPartial && input.nextPartial !== input.lastPartial) {
    return {
      kind: 'partial',
      liveTranscript: input.nextPartial,
      activeSttAction: 'overwrite',
      lastPartial: input.nextPartial,
      lastFinal: input.lastFinal,
    };
  }

  return {
    kind: 'noop',
    lastPartial: input.lastPartial,
    lastFinal: input.lastFinal,
  };
};
