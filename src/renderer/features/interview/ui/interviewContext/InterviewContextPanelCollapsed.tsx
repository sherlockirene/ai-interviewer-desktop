// Collapsed view for the interview context panel - Horizontal toolbar layout.

import { ChevronDown } from 'lucide-react';
import type React from 'react';
import type { ExtractionStatus } from 'renderer/features/interview/hooks/interviewContextSessionState';
import { INTERVIEW_CONTEXT_TEXT } from '../../text/interviewText';
import { ContextStatusChip, type ContextStatusTone } from './ContextStatusChip';

export interface InterviewContextPanelCollapsedProps {
  sessionTitle?: string;
  resumeStatus: ExtractionStatus;
  jobStatus: ExtractionStatus;
  hasResumeExtractedInfo: boolean;
  hasJobExtractedInfo: boolean;
  hasResumeContent: boolean;
  hasJobContent: boolean;
  onToggleCollapse: () => void;
}

export const InterviewContextPanelCollapsed: React.FC<
  InterviewContextPanelCollapsedProps
> = ({
  sessionTitle = '',
  resumeStatus,
  jobStatus,
  hasResumeExtractedInfo,
  hasJobExtractedInfo,
  hasResumeContent,
  hasJobContent,
  onToggleCollapse,
}) => {
  const resolveTone = (input: {
    status: ExtractionStatus;
    hasExtractedInfo: boolean;
  }): ContextStatusTone => {
    if (input.status === 'error') return 'error';
    if (input.status === 'partial' || input.status === 'persistence_failed') {
      return 'warning';
    }
    if (input.status === 'success' || input.hasExtractedInfo) return 'success';
    return 'neutral';
  };

  const resolveLabel = (input: {
    entity: 'resume' | 'job';
    status: ExtractionStatus;
    hasExtractedInfo: boolean;
    hasContent: boolean;
  }): string => {
    const entityText = INTERVIEW_CONTEXT_TEXT.collapsed[input.entity];
    if (input.status === 'loading') {
      return entityText.extracting;
    }
    if (input.status === 'error') {
      return entityText.failed;
    }
    if (input.status === 'partial') {
      return entityText.partial;
    }
    if (input.status === 'persistence_failed') {
      return entityText.notSaved;
    }
    if (input.status === 'success' || input.hasExtractedInfo) {
      return entityText.extracted;
    }
    return input.hasContent ? entityText.pending : entityText.notExtracted;
  };

  const resumeTone = resolveTone({
    status: resumeStatus,
    hasExtractedInfo: hasResumeExtractedInfo,
  });
  const jobTone = resolveTone({
    status: jobStatus,
    hasExtractedInfo: hasJobExtractedInfo,
  });
  const resumeLabel = resolveLabel({
    entity: 'resume',
    status: resumeStatus,
    hasExtractedInfo: hasResumeExtractedInfo,
    hasContent: hasResumeContent,
  });
  const jobLabel = resolveLabel({
    entity: 'job',
    status: jobStatus,
    hasExtractedInfo: hasJobExtractedInfo,
    hasContent: hasJobContent,
  });

  return (
    <button
      type="button"
      data-testid="interview-context-panel"
      data-interview-context-panel
      data-collapsed="true"
      onClick={onToggleCollapse}
      className={[
        'relative z-10 w-full shrink-0 rounded-lg px-2 py-2 text-left',
        'cursor-pointer',
        'transition-colors hover:bg-[var(--ui-neutral-hover)]',
      ].join(' ')}
    >
      <div className="flex items-center gap-3">
        <span
          data-testid="context-prefix-indicator"
          className="inline-flex h-7 items-center gap-1.5 text-[var(--ui-text-secondary)]"
        >
          <span
            className="h-4 w-1 rounded-full bg-[var(--ui-status-success)]"
            aria-hidden="true"
          />
          <ChevronDown className="ml-1 h-3 w-3" />
        </span>

        <span
          data-testid="collapsed-title"
          className="min-w-0 max-w-[420px] truncate text-sm font-medium text-[var(--ui-text-primary)]"
        >
          {sessionTitle || INTERVIEW_CONTEXT_TEXT.unnamedInterview}
        </span>

        <ContextStatusChip
          testId="context-status-chip-resume"
          label={resumeLabel}
          tone={resumeTone}
        />
        <ContextStatusChip
          testId="context-status-chip-job"
          label={jobLabel}
          tone={jobTone}
        />

        {/* Spacer */}
        <div className="min-w-2 flex-1" />
      </div>
    </button>
  );
};

export default InterviewContextPanelCollapsed;
