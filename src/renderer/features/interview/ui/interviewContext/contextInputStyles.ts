/** Shared theme-aware surfaces for the two interview-context input flows. */
export const CONTEXT_INPUT_CARD_CLASS =
  'min-w-0 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-card)] p-4';

export const CONTEXT_EXTRACT_BUTTON_CLASS = [
  'ui-context-extract-action inline-flex min-h-10 items-center justify-center rounded-lg px-3 py-2',
  'text-sm font-medium transition-colors',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ui-action)]',
  'disabled:cursor-not-allowed disabled:bg-[var(--ui-surface-raised)]',
  'disabled:text-[var(--ui-text-subtle)]',
].join(' ');
