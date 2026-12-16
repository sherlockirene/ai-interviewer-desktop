// Header section for the interview context panel.

import { ChevronDown } from 'lucide-react';
import type React from 'react';
import { ContextStatusChip } from './ContextStatusChip';
import type { InterviewContextPanelText } from './InterviewContextPanel.text';
import { getDefaultInterviewContextPanelText } from './InterviewContextPanel.text';

export interface InterviewContextPanelHeaderProps {
  resumeStateLabel: string;
  resumeStateTone: 'neutral' | 'success' | 'error' | 'warning';
  jobStateLabel: string;
  jobStateTone: 'neutral' | 'success' | 'error' | 'warning';
  onToggleCollapse: () => void;
  // Title editing props
  title?: string;
  onTitleChange?: (title: string) => void;
  showActions?: boolean;
  /** Text configuration for i18n */
  text?: InterviewContextPanelText;
}

export const InterviewContextPanelHeader: React.FC<
  InterviewContextPanelHeaderProps
> = ({
  resumeStateLabel,
  resumeStateTone,
  jobStateLabel,
  jobStateTone,
  onToggleCollapse,
  title,
  onTitleChange,
  showActions = false,
  text: textOverride,
}) => {
  const text = textOverride ?? getDefaultInterviewContextPanelText();
  return (
    <button
      type="button"
      data-testid="context-header-toggle"
      data-collapse-toggle
      onClick={onToggleCollapse}
      onKeyDown={event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onToggleCollapse();
        }
      }}
      className={[
        'relative z-10 w-full shrink-0 rounded-lg px-2 py-2 text-left',
        'cursor-pointer',
        'transition-colors hover:bg-[var(--ui-neutral-hover)]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ui-action)]',
      ].join(' ')}
    >
      <div className="flex items-center gap-3">
        <span
          data-testid="context-prefix-indicator"
          className="inline-flex h-7 shrink-0 items-center gap-1.5 text-[var(--ui-text-secondary)]"
        >
          <span
            className="h-4 w-1 rounded-full bg-[var(--ui-status-success)] collapse-hint-glow"
            aria-hidden="true"
          />
          <ChevronDown className="ml-1 h-3 w-3 collapse-hint-flip" />
        </span>

        {showActions ? (
          <>
            <label className="sr-only" htmlFor="interview-title">
              {text.titleLabel}
            </label>
            <input
              id="interview-title"
              type="text"
              value={title ?? ''}
              onChange={e => onTitleChange?.(e.target.value)}
              onBlur={e => {
                const trimmed = e.target.value.trim();
                if (trimmed && trimmed !== title) {
                  onTitleChange?.(trimmed);
                }
              }}
              onClick={event => event.stopPropagation()}
              onKeyDown={event => event.stopPropagation()}
              placeholder={text.titlePlaceholder}
              className={[
                'ui-field-bare min-w-0 max-w-[36ch] flex-1 bg-transparent px-1 py-0.5',
                'transition-colors',
                'text-sm font-medium text-[var(--ui-text-primary)]',
                'focus:outline-none placeholder:text-[var(--ui-text-subtle)]',
              ].join(' ')}
            />
          </>
        ) : (
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--ui-text-primary)]">
            {title || text.unnamedInterview}
          </span>
        )}

        <span className="shrink-0">
          <ContextStatusChip
            testId="context-status-chip-resume"
            label={resumeStateLabel}
            tone={resumeStateTone}
          />
        </span>
        <span className="shrink-0">
          <ContextStatusChip
            testId="context-status-chip-job"
            label={jobStateLabel}
            tone={jobStateTone}
          />
        </span>
      </div>
    </button>
  );
};
