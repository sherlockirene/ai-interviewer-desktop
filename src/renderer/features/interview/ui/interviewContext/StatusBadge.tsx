import { Briefcase, Check, FileText, Loader2, X } from 'lucide-react';
import type React from 'react';
import { INTERVIEW_CONTEXT_TEXT } from '../../text/interviewText';
import type { ExtractionState } from './interviewContextState';

export interface StatusBadgeProps {
  type: 'resume' | 'job';
  state: ExtractionState;
  compact?: boolean;
  /** Optional explicit loading status, overrides state's loading inference */
  isLoading?: boolean;
}

const typeConfig = {
  resume: {
    icon: FileText,
    getLabel: () => INTERVIEW_CONTEXT_TEXT.status.resume,
    testId: 'resume-badge',
  },
  job: {
    icon: Briefcase,
    getLabel: () => INTERVIEW_CONTEXT_TEXT.status.job,
    testId: 'job-badge',
  },
};

const getStateLabel = (label: string) => {
  const stateLabelMap: Record<string, () => string> = {
    extracted: () => INTERVIEW_CONTEXT_TEXT.status.extracted,
    pending: () => INTERVIEW_CONTEXT_TEXT.status.pending,
    notUploaded: () => INTERVIEW_CONTEXT_TEXT.status.notUploaded,
    error: () => INTERVIEW_CONTEXT_TEXT.status.extractFailed,
  };
  return stateLabelMap[label]?.() ?? label;
};

const toneClasses = {
  success:
    'bg-[var(--ui-status-success-surface)] text-[var(--ui-status-success)]',
  error: 'bg-[var(--ui-status-error-surface)] text-[var(--ui-status-error)]',
  neutral: 'bg-[var(--ui-status-info-surface)] text-[var(--ui-status-info)]',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  type,
  state,
  compact = true,
  isLoading,
}) => {
  const config = typeConfig[type];
  const Icon = config.icon;
  const toneClass = toneClasses[state.tone];
  const typeLabel = config.getLabel();
  const stateLabel = getStateLabel(state.label);

  const renderStatusIcon = () => {
    if (isLoading) {
      return (
        <Loader2 data-testid="loader-icon" className="w-3 h-3 animate-spin" />
      );
    }
    if (state.label === 'extracted') {
      return <Check data-testid="check-icon" className="w-3 h-3" />;
    }
    if (state.label === 'error') {
      return <X data-testid="x-icon" className="w-3 h-3" />;
    }
    return null;
  };

  if (compact) {
    return (
      <span
        data-testid={config.testId}
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[length:var(--ui-font-size-11px)] ${toneClass}`}
        title={`${typeLabel}: ${stateLabel}`}
      >
        <Icon
          data-testid={`${type === 'resume' ? 'file-text' : 'briefcase'}-icon`}
          className="w-3 h-3"
        />
        {renderStatusIcon()}
      </span>
    );
  }

  return (
    <span
      data-testid={config.testId}
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[length:var(--ui-font-size-11px)] ${toneClass}`}
    >
      <Icon className="w-3 h-3" />
      <span>
        {typeLabel}
        {stateLabel}
      </span>
      {isLoading && <Loader2 className="w-3 h-3 animate-spin" />}
    </span>
  );
};

export default StatusBadge;
