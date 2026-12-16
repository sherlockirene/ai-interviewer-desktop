// Header row for STT tuning stage title, status and reset action.
type SttStageHeaderProps = {
  title: string;
  stageTestId: 'capture' | 'windowing' | 'refine' | 'commit';
  enabled: boolean;
  enabledText: string;
  disabledText: string;
  resetLabel: string;
  onReset: () => void;
  resetDisabled?: boolean;
};

export const SttStageHeader = ({
  title,
  stageTestId,
  enabled,
  enabledText,
  disabledText,
  resetLabel,
  onReset,
  resetDisabled = false,
}: SttStageHeaderProps) => {
  return (
    <div className="flex items-center justify-between gap-2">
      <h4 className="select-text text-[length:var(--ui-font-size-11px)] font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </h4>
      <div className="flex items-center gap-2">
        <span
          className={[
            'select-text rounded-md border px-2 py-0.5 text-[length:var(--ui-font-size-10px)]',
            enabled
              ? 'border-[var(--ui-status-success-border)] text-[color:var(--ui-status-success)]'
              : 'border-[var(--ui-border)] text-muted-foreground',
          ].join(' ')}
          data-testid={`stt-stage-status-${stageTestId}`}
        >
          {enabled ? enabledText : disabledText}
        </span>
        <button
          className="rounded-md border border-[var(--ui-border)] px-2 py-1 text-[length:var(--ui-font-size-10px)] text-foreground transition hover:bg-[var(--ui-neutral-hover)]"
          type="button"
          disabled={resetDisabled}
          onClick={onReset}
        >
          {resetLabel}
        </button>
      </div>
    </div>
  );
};
