// PendingQuestionTranscriptOverlay renders the STT transcript actions.

import type { SttAction } from './usePendingQuestionDraft';
import { STT_ACTIONS } from './usePendingQuestionDraft';

export interface PendingQuestionTranscriptText {
  heading: string;
  shortcutHint: string;
  status: {
    capturing: string;
    idle: string;
    error: string;
  };
  actions: Record<SttAction, string>;
}

export interface PendingQuestionTranscriptOverlayProps {
  text: PendingQuestionTranscriptText;
  statusLabel: string;
  liveTranscript: string;
  activeSttAction: SttAction;
  sttActionRef: React.RefObject<HTMLButtonElement | null>;
  onKeyDown: React.KeyboardEventHandler<HTMLFieldSetElement>;
  onApplyAction: (action: SttAction) => void;
  onSelectAction: (action: SttAction) => void;
}

export const PendingQuestionTranscriptOverlay = ({
  text,
  statusLabel,
  liveTranscript,
  activeSttAction,
  sttActionRef,
  onKeyDown,
  onApplyAction,
  onSelectAction,
}: PendingQuestionTranscriptOverlayProps) => {
  return (
    <fieldset
      className={[
        'absolute bottom-full left-0 right-0 z-10 mb-2 rounded-xl',
        'border border-border/60 bg-card/70 p-3 shadow-sm backdrop-blur',
        'ring-1 ring-foreground/20',
        'stt-overlay-enter',
      ].join(' ')}
      data-testid="pending-stt-panel"
      aria-label={text.heading}
      onKeyDown={onKeyDown}
    >
      <legend className="sr-only">{text.heading}</legend>
      <div className="flex items-center justify-between gap-4">
        <p
          className={[
            'text-[length:var(--ui-font-size-11px)] uppercase tracking-wide text-muted-foreground',
          ].join(' ')}
        >
          {text.heading}
        </p>
        <span className="text-[length:var(--ui-font-size-10px)] text-muted-foreground/70">
          {text.shortcutHint}
        </span>
      </div>
      <div
        className={[
          'mt-1 flex items-center gap-2 text-xs text-muted-foreground',
        ].join(' ')}
      >
        <span className="select-text">{statusLabel}</span>
      </div>
      <p
        className={[
          'mt-2 select-text whitespace-pre-wrap text-sm text-foreground',
        ].join(' ')}
      >
        {liveTranscript}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {STT_ACTIONS.map((action, index) => {
          const isActive = activeSttAction === action;
          return (
            <button
              key={action}
              ref={index === 0 ? sttActionRef : null}
              type="button"
              onClick={() => {
                onSelectAction(action);
                onApplyAction(action);
              }}
              aria-pressed={isActive}
              className={[
                'rounded-md border px-3 py-1 text-xs font-medium',
                isActive
                  ? 'border-foreground/60 bg-foreground/15 text-foreground'
                  : 'border-border/60 bg-muted/30 text-foreground',
                'transition hover:border-foreground/50 hover:bg-muted/50',
              ].join(' ')}
            >
              {text.actions[action]}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
};
