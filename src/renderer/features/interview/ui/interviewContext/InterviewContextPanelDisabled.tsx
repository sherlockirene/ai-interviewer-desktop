// Disabled view for the interview context panel.

import type React from 'react';
import { INTERVIEW_CONTEXT_TEXT } from '../../text/interviewText';

export interface InterviewContextPanelDisabledProps {
  disabled: boolean;
}

export const InterviewContextPanelDisabled: React.FC<
  InterviewContextPanelDisabledProps
> = ({ disabled }) => {
  if (!disabled) {
    return null;
  }

  return (
    <div
      data-interview-context-panel
      className="rounded-xl p-6 bg-[var(--ui-surface-card)] ring-1 ring-[var(--ui-border)]"
    >
      <div className="text-center py-8">
        <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-[var(--ui-surface-raised)] flex items-center justify-center">
          <svg
            className="w-6 h-6 text-[var(--ui-text-subtle)]"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636"
            />
          </svg>
        </div>
        <h3 className="text-[var(--ui-text-primary)] font-medium mb-2">
          {INTERVIEW_CONTEXT_TEXT.disabled.title}
        </h3>
        <p className="text-[var(--ui-text-subtle)] text-sm">
          {INTERVIEW_CONTEXT_TEXT.disabled.description}
        </p>
      </div>
    </div>
  );
};
