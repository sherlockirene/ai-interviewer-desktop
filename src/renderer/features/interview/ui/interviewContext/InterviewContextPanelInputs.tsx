// Input columns for resume and job context editing.

import type { AiTokenTelemetrySnapshot } from 'lib/ai/types';
import type React from 'react';
import type { AiPerformanceMetrics } from 'renderer/domain/ai/contracts';
import type { ExtractionStatus } from 'renderer/features/interview/hooks/interviewContextSessionState';
import type {
  JobDescriptionInfo,
  ResumeInfo,
} from 'shared/interview-context/types';

import { useTranslation } from 'react-i18next';
import { TokenUsageDisplay } from 'renderer/shared/ui/StatusBar/tokenUsageDisplay';
import { JobDescriptionInput } from './JobDescriptionInput';
import { ResumeUploader } from './ResumeUploader';
import {
  type DocumentImportControl,
  isDocumentImportBlockingExtraction,
} from './contextDocumentImportTypes';
import {
  CONTEXT_EXTRACT_BUTTON_CLASS,
  CONTEXT_INPUT_CARD_CLASS,
} from './contextInputStyles';
import { getProviderFromTelemetry, toDisplayUsage } from './tokenUsageUtils';

// Icon button for cancel action - Resume
const ResumeCancelIconButton = ({
  onClick,
}: {
  onClick?: () => void;
}) => {
  const { t } = useTranslation('common');
  return (
    <button
      type="button"
      data-cancel-icon-button
      data-cancel-resume-raw-edit
      onClick={onClick}
      className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--ui-text-subtle)] transition-colors hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)]"
      aria-label={t('cancel')}
    >
      <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none">
        <path
          d="M6 6l8 8M14 6l-8 8"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
};

// Icon button for cancel action - Job
const JobCancelIconButton = ({
  onClick,
}: {
  onClick?: () => void;
}) => {
  const { t } = useTranslation('common');
  return (
    <button
      type="button"
      data-cancel-icon-button
      data-cancel-job-raw-edit
      onClick={onClick}
      className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--ui-text-subtle)] transition-colors hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)]"
      aria-label={t('cancel')}
    >
      <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none">
        <path
          d="M6 6l8 8M14 6l-8 8"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
};

export interface InterviewContextPanelInputsProps {
  /** 中文：简历文件选择与拖入交给 Application 统一处理。 */
  onResumeFilesSelected?: (files: File[]) => void;
  /** 中文：岗位文件选择与拖入交给 Application 统一处理。 */
  onJobFilesSelected?: (files: File[]) => void;
  /** 中文：简历文件导入快照与动作。 */
  resumeDocumentImport?: DocumentImportControl;
  /** 中文：岗位文件导入快照与动作。 */
  jobDocumentImport?: DocumentImportControl;
  resume: ResumeInfo | null;
  job: JobDescriptionInfo | null;
  draftResumeText: string;
  draftJobText: string;
  disabled: boolean;
  isEditing: boolean;
  isResumeLoading: boolean;
  isJobLoading: boolean;
  isResumeRawEditing?: boolean;
  isJobRawEditing?: boolean;
  resumeStatus?: ExtractionStatus;
  jobStatus?: ExtractionStatus;
  resumeTokenTelemetry?: AiTokenTelemetrySnapshot | null;
  jobTokenTelemetry?: AiTokenTelemetrySnapshot | null;
  resumePerformance?: AiPerformanceMetrics | null;
  jobPerformance?: AiPerformanceMetrics | null;
  resumeModel?: string;
  jobModel?: string;
  hasResumeContent: boolean;
  hasJobContent: boolean;
  onResumeTextChange: (text: string) => void;
  onJobTextChange: (text: string) => void;
  onResumeFileExtract: (resume: ResumeInfo) => void;
  onJobFileExtract: (job: JobDescriptionInfo) => void;
  onSubmitResumeExtract?: () => void;
  onSubmitJobExtract?: () => void;
  onStopResumeExtract?: () => void;
  onStopJobExtract?: () => void;
  /** Callback to start resume raw edit */
  onStartResumeRawEdit?: () => void;
  /** Callback to start job raw edit */
  onStartJobRawEdit?: () => void;
  /** Callback to cancel resume raw edit */
  onCancelResumeRawEdit?: () => void;
  /** Callback to cancel job raw edit */
  onCancelJobRawEdit?: () => void;
}

const StepBadge = (input: {
  active: boolean;
  accentClassName: string;
  textClassName: string;
  step: string;
}) => {
  const { active, accentClassName, textClassName, step } = input;

  return (
    <div
      className={`w-6 h-6 rounded-full flex items-center justify-center ${
        active ? accentClassName : 'bg-[var(--ui-surface-raised)]'
      }`}
    >
      {active ? (
        <svg
          className={`w-3.5 h-3.5 ${textClassName}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M5 13l4 4L19 7"
          />
        </svg>
      ) : (
        <span className="text-[var(--ui-text-subtle)] text-xs font-medium">
          {step}
        </span>
      )}
    </div>
  );
};

export const InterviewContextPanelInputs: React.FC<
  InterviewContextPanelInputsProps
> = ({
  resume,
  job,
  draftResumeText,
  draftJobText,
  disabled,
  isEditing,
  isResumeLoading,
  isJobLoading,
  isResumeRawEditing = false,
  isJobRawEditing = false,
  resumeStatus = 'idle',
  jobStatus = 'idle',
  resumeTokenTelemetry = null,
  jobTokenTelemetry = null,
  resumePerformance = null,
  jobPerformance = null,
  resumeModel,
  jobModel,
  hasResumeContent,
  hasJobContent,
  onResumeTextChange,
  onJobTextChange,
  onResumeFileExtract,
  onResumeFilesSelected,
  resumeDocumentImport,
  onJobFileExtract,
  onJobFilesSelected,
  jobDocumentImport,
  onSubmitResumeExtract,
  onSubmitJobExtract,
  onStopResumeExtract,
  onStopJobExtract,
  onStartResumeRawEdit,
  onStartJobRawEdit,
  onCancelResumeRawEdit,
  onCancelJobRawEdit,
}) => {
  const { t } = useTranslation('interview');
  const resumeDisplayUsage = toDisplayUsage(resumeTokenTelemetry ?? undefined);
  const jobDisplayUsage = toDisplayUsage(jobTokenTelemetry ?? undefined);

  return (
    <div data-two-column className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <section
        data-context-input-card="resume"
        className={`${CONTEXT_INPUT_CARD_CLASS} flex flex-col gap-4`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {StepBadge({
              active: hasResumeContent,
              accentClassName: 'bg-[var(--ui-status-success-surface)]',
              textClassName: 'text-[var(--ui-status-success)]',
              step: '1',
            })}
            <h3 className="text-sm font-semibold text-[var(--ui-text-primary)]">
              {t('contextPanel.resume.uploadLabel')}
            </h3>
          </div>
          {isResumeRawEditing && (
            <ResumeCancelIconButton onClick={onCancelResumeRawEdit} />
          )}
        </div>

        {(!resume?.extractedInfo || isEditing) && (
          <ResumeUploader
            label={t('contextPanel.resume.uploadLabel')}
            onExtract={value =>
              onResumeFileExtract(value as unknown as ResumeInfo)
            }
            onChange={onResumeTextChange}
            value={draftResumeText}
            onFilesSelected={onResumeFilesSelected}
            documentImport={resumeDocumentImport}
            disabled={disabled}
            isLoading={isResumeLoading}
            hasContent={!!resume?.extractedInfo && !isEditing}
            showHeader={false}
            onClear={onStartResumeRawEdit}
          />
        )}
        {!isResumeLoading && resumeStatus === 'error' && resumeDisplayUsage && (
          <div className="pt-1">
            <TokenUsageDisplay
              usage={resumeDisplayUsage}
              provider={getProviderFromTelemetry(
                resumeTokenTelemetry ?? undefined
              )}
              model={resumeModel}
              performance={resumePerformance ?? undefined}
            />
          </div>
        )}
        <button
          type="button"
          data-submit-resume-extract={isResumeLoading ? undefined : 'true'}
          data-stop-resume-extract={isResumeLoading ? 'true' : undefined}
          onClick={
            isResumeLoading ? onStopResumeExtract : onSubmitResumeExtract
          }
          disabled={
            !hasResumeContent ||
            (!isResumeLoading &&
              isDocumentImportBlockingExtraction(resumeDocumentImport))
          }
          className={`${CONTEXT_EXTRACT_BUTTON_CLASS} mt-auto self-end`}
        >
          {t(
            isResumeLoading
              ? 'contextPanel.resume.actions.stop'
              : 'contextPanel.resume.actions.extract'
          )}
        </button>
      </section>

      <section
        data-context-input-card="job"
        className={`${CONTEXT_INPUT_CARD_CLASS} flex flex-col gap-4`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {StepBadge({
              active: hasJobContent,
              accentClassName: 'bg-[var(--ui-status-info-surface)]',
              textClassName: 'text-[var(--ui-status-info)]',
              step: '2',
            })}
            <h3 className="text-sm font-semibold text-[var(--ui-text-primary)]">
              {t('contextPanel.job.uploadLabel')}
            </h3>
          </div>
          {isJobRawEditing && (
            <JobCancelIconButton onClick={onCancelJobRawEdit} />
          )}
        </div>

        {(!job?.extractedInfo || isEditing) && (
          <JobDescriptionInput
            label={t('contextPanel.job.uploadLabel')}
            onExtract={value =>
              onJobFileExtract(value as unknown as JobDescriptionInfo)
            }
            onChange={onJobTextChange}
            value={draftJobText}
            onFilesSelected={onJobFilesSelected}
            documentImport={jobDocumentImport}
            disabled={disabled}
            isLoading={isJobLoading}
            hasContent={!!job?.extractedInfo && !isEditing}
            showHeader={false}
            onClear={onStartJobRawEdit}
          />
        )}
        {!isJobLoading && jobStatus === 'error' && jobDisplayUsage && (
          <div className="pt-1">
            <TokenUsageDisplay
              usage={jobDisplayUsage}
              provider={getProviderFromTelemetry(
                jobTokenTelemetry ?? undefined
              )}
              model={jobModel}
              performance={jobPerformance ?? undefined}
            />
          </div>
        )}
        <button
          type="button"
          data-submit-job-extract={isJobLoading ? undefined : 'true'}
          data-stop-job-extract={isJobLoading ? 'true' : undefined}
          onClick={isJobLoading ? onStopJobExtract : onSubmitJobExtract}
          disabled={
            !hasJobContent ||
            (!isJobLoading &&
              isDocumentImportBlockingExtraction(jobDocumentImport))
          }
          className={`${CONTEXT_EXTRACT_BUTTON_CLASS} mt-auto self-end`}
        >
          {t(
            isJobLoading
              ? 'contextPanel.job.actions.stop'
              : 'contextPanel.job.actions.extract'
          )}
        </button>
      </section>
    </div>
  );
};
