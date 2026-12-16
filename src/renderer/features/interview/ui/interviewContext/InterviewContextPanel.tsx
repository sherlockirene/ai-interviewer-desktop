import type { AiTokenTelemetrySnapshot } from 'lib/ai/types';
import * as React from 'react';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AiTaskPresentationScope } from 'renderer/application/flows/ai/aiTaskPresentationStore';
import { useAiRenderLifecycleDiagnostics } from 'renderer/dev/diagnostics/useAiRenderLifecycleDiagnostics';
import type { AiPerformanceMetrics } from 'renderer/domain/ai/contracts';
import type { ExtractionStatus } from 'renderer/features/interview/hooks/interviewContextSessionState';
import type {
  JobDescriptionInfo,
  ResumeInfo,
} from 'shared/interview-context/types';
import { MAIN_CONTENT_CARD_RAIL_CLASS } from '../layout/mainContentRail';
import { ContextUploadSide } from './ContextUploadSide';
import type { InterviewContextPanelText } from './InterviewContextPanel.text';
import { getDefaultInterviewContextPanelText } from './InterviewContextPanel.text';
import { InterviewContextPanelCollapsed } from './InterviewContextPanelCollapsed';
import { InterviewContextPanelDisabled } from './InterviewContextPanelDisabled';
import { InterviewContextPanelHeader } from './InterviewContextPanelHeader';
import { InterviewContextPanelInputs } from './InterviewContextPanelInputs';
import { JobContextCard } from './JobContextCard';
import { ResumeContextCard } from './ResumeContextCard';
import type { DocumentImportControl } from './contextDocumentImportTypes';
import {
  hasRecoverableContextState,
  hasVisibleContextResult,
  shouldRenderContextResultCard,
} from './contextResultVisibility';

export type InterviewContextPanelProps = {
  /** 中文：简历文件选择与拖入交给 Application 统一处理。 */
  onResumeFilesSelected?: (files: File[]) => void;
  /** 中文：岗位文件选择与拖入交给 Application 统一处理。 */
  onJobFilesSelected?: (files: File[]) => void;
  /** 中文：简历文件导入快照与动作，独立于 AI 提取。 */
  resumeDocumentImport?: DocumentImportControl;
  /** 中文：岗位文件导入快照与动作，独立于 AI 提取。 */
  jobDocumentImport?: DocumentImportControl;
  /** Resume information (optional) */
  resume?: ResumeInfo | null;
  /** Job description information (optional) */
  job?: JobDescriptionInfo | null;
  /** Independent raw editing states - both can be true simultaneously */
  isResumeRawEditing?: boolean;
  isJobRawEditing?: boolean;
  /** Independent structured editing states */
  isResumeStructuredEditing?: boolean;
  isJobStructuredEditing?: boolean;
  /** Draft resume text (overrides store for testing) */
  draftResumeText?: string;
  /** Draft job text (overrides store for testing) */
  draftJobText?: string;
  /** Whether the feature is disabled */
  disabled?: boolean;
  /** Loading state for resume extraction */
  isResumeLoading?: boolean;
  /** Loading state for job extraction */
  isJobLoading?: boolean;
  /** Resume extraction status */
  resumeStatus?: ExtractionStatus;
  /** Job extraction status */
  jobStatus?: ExtractionStatus;
  /** Token telemetry for the active resume extraction request */
  resumeExtractionTokenTelemetry?: AiTokenTelemetrySnapshot;
  /** Token telemetry for the active job extraction request */
  jobExtractionTokenTelemetry?: AiTokenTelemetrySnapshot;
  /** 中文：简历卡片精确订阅的 AI 请求页面快照作用域。 */
  resumePresentationScope?: AiTaskPresentationScope | null;
  /** 中文：岗位卡片精确订阅的 AI 请求页面快照作用域。 */
  jobPresentationScope?: AiTaskPresentationScope | null;
  /** 中文：简历卡片订阅的 Token 观测分组。 */
  resumeExtractionTelemetryGroupId?: string | null;
  /** 中文：岗位卡片订阅的 Token 观测分组。 */
  jobExtractionTelemetryGroupId?: string | null;
  resumeExtractionPerformance?: AiPerformanceMetrics | null;
  jobExtractionPerformance?: AiPerformanceMetrics | null;
  /** Model name used for the last resume extraction */
  resumeExtractionModel?: string | null;
  /** Model name used for the last job extraction */
  jobExtractionModel?: string | null;
  /** Callback when resume draft text changes */
  onDraftResumeTextChange?: (text: string) => void;
  /** Callback when job draft text changes */
  onDraftJobTextChange?: (text: string) => void;
  /** Callback when resume raw text is provided */
  onResumeChange?: (resume: ResumeInfo | null) => void;
  /** Callback when job description raw text is provided */
  onJobChange?: (job: JobDescriptionInfo | null) => void;
  /** Callback to start resume raw edit */
  onStartResumeRawEdit?: () => void;
  /** Callback to start job raw edit */
  onStartJobRawEdit?: () => void;
  /** Callback to cancel resume raw edit */
  onCancelResumeRawEdit?: () => void;
  /** Callback to cancel job raw edit */
  onCancelJobRawEdit?: () => void;
  /** Callback to submit resume extraction */
  onSubmitResumeExtract?: () => void;
  /** Callback to submit job extraction */
  onSubmitJobExtract?: () => void;
  /** Callback to stop resume extraction */
  onStopResumeExtract?: () => void;
  /** Callback to stop job extraction */
  onStopJobExtract?: () => void;
  /** Callback to start resume structured edit */
  onStartResumeStructuredEdit?: () => void;
  /** Callback to start job structured edit */
  onStartJobStructuredEdit?: () => void;
  /** Callback to cancel resume structured edit */
  onCancelResumeStructuredEdit?: () => void;
  /** Callback to cancel job structured edit */
  onCancelJobStructuredEdit?: () => void;
  /** Callback to save resume structured edit */
  onSaveResumeStructuredEdit?: (
    extractedInfo: Record<string, unknown>
  ) => Promise<void>;
  /** Callback to save job structured edit */
  onSaveJobStructuredEdit?: (
    extractedInfo: Record<string, unknown>
  ) => Promise<void>;
  /** Callback when panel is collapsed/expanded */
  onToggleCollapse?: (collapsed: boolean) => void;
  /** Initial collapsed state */
  initialCollapsed?: boolean;
  /** Controlled collapsed state used by shell-level layout modes. */
  collapsed?: boolean;
  /**
   * Controlled expand state for structured details ("展开更多" section).
   * When provided, overrides internal toggle state (used by scripted demos).
   */
  structuredDetailsExpanded?: boolean;
  /** Session title for editing */
  sessionTitle?: string;
  /** Callback when session title changes */
  onSessionTitleChange?: (title: string) => void;
  /** Callback to export session */
  onExportSession?: () => void;
  /** Callback to end interview */
  onEndInterview?: () => void;
  /** Text configuration for i18n */
  text?: InterviewContextPanelText;
};

/**
 * InterviewContextPanel component - main panel for interview context management
 * Features:
 * - Collapsible panel
 * - Two-column layout for resume and job input
 * - Independent card-level extraction buttons
 * - Compact summary view after extraction
 * - Re-edit capability
 * - Simplified flow: text changes immediately notify parent
 */
const InterviewContextPanelComponent: React.FC<InterviewContextPanelProps> = ({
  onResumeFilesSelected,
  onJobFilesSelected,
  resumeDocumentImport,
  jobDocumentImport,
  resume = null,
  job = null,
  isResumeRawEditing = false,
  isJobRawEditing = false,
  isResumeStructuredEditing = false,
  isJobStructuredEditing = false,
  draftResumeText: draftResumeTextProp,
  draftJobText: draftJobTextProp,
  disabled = false,
  isResumeLoading = false,
  isJobLoading = false,
  resumeStatus: resumeStatusProp,
  jobStatus: jobStatusProp,
  resumeExtractionTokenTelemetry = null,
  jobExtractionTokenTelemetry = null,
  resumePresentationScope = null,
  jobPresentationScope = null,
  resumeExtractionTelemetryGroupId = null,
  jobExtractionTelemetryGroupId = null,
  resumeExtractionPerformance = null,
  jobExtractionPerformance = null,
  resumeExtractionModel = null,
  jobExtractionModel = null,
  onDraftResumeTextChange,
  onDraftJobTextChange,
  onResumeChange,
  onJobChange,
  onStartResumeRawEdit,
  onStartJobRawEdit,
  onCancelResumeRawEdit,
  onCancelJobRawEdit,
  onSubmitResumeExtract,
  onSubmitJobExtract,
  onStopResumeExtract,
  onStopJobExtract,
  onStartResumeStructuredEdit,
  onStartJobStructuredEdit,
  onCancelResumeStructuredEdit,
  onCancelJobStructuredEdit,
  onSaveResumeStructuredEdit,
  onSaveJobStructuredEdit,
  onToggleCollapse,
  initialCollapsed = false,
  collapsed: controlledCollapsed,
  structuredDetailsExpanded: controlledStructuredDetailsExpanded,
  sessionTitle,
  onSessionTitleChange,
  onExportSession,
  onEndInterview,
  text: textOverride,
}) => {
  useAiRenderLifecycleDiagnostics('interview-context-panel');
  const { t } = useTranslation('interview');
  const text = textOverride ?? getDefaultInterviewContextPanelText();
  const [internalDraftResumeText, setInternalDraftResumeText] = useState(
    draftResumeTextProp ?? resume?.rawText ?? ''
  );
  const [internalDraftJobText, setInternalDraftJobText] = useState(
    draftJobTextProp ?? job?.rawText ?? ''
  );
  const isResumeDraftControlled = draftResumeTextProp !== undefined;
  const isJobDraftControlled = draftJobTextProp !== undefined;
  const resumeStatus = resumeStatusProp ?? 'idle';
  const jobStatus = jobStatusProp ?? 'idle';
  const draftResumeText = isResumeDraftControlled
    ? draftResumeTextProp
    : internalDraftResumeText;
  const draftJobText = isJobDraftControlled
    ? draftJobTextProp
    : internalDraftJobText;

  const [internalCollapsed, setInternalCollapsed] = useState(initialCollapsed);
  const isCollapsed = controlledCollapsed ?? internalCollapsed;
  const [internalShowStructuredDetails, setInternalShowStructuredDetails] =
    useState(false);
  const showStructuredDetails =
    controlledStructuredDetailsExpanded ?? internalShowStructuredDetails;

  // Check if both have raw text content
  const hasResumeContent = !!draftResumeText.trim();
  const hasJobContent = !!draftJobText.trim();
  const hasResumeRawSource = hasResumeContent || !!resume?.rawText?.trim();
  const hasJobRawSource = hasJobContent || !!job?.rawText?.trim();
  const hasResumeResult = hasVisibleContextResult(resume);
  const hasJobResult = hasVisibleContextResult(job);
  const hasExtractedData = hasResumeResult || hasJobResult;
  const isAnyRawEditing = isResumeRawEditing || isJobRawEditing;
  const isBothRawEditing = isResumeRawEditing && isJobRawEditing;

  // Determine current view mode:
  // - Show Input View when both sides are in raw edit mode (full re-upload flow)
  // - Show Summary View when only one side is in raw edit mode (independent editing)
  //   or when there's extracted data and no raw editing
  // - Show the recoverable result view for a terminal extraction error/partial result
  // - Show Input View when there's no result or recoverable extraction state at all
  // - During extraction (loading), always show Summary View to display streaming content
  const isAnyLoading = isResumeLoading || isJobLoading;
  const hasResumeRecoverableState = hasRecoverableContextState({
    status: resumeStatus,
    hasRawSource: hasResumeRawSource,
    hasVisibleResult: hasResumeResult,
  });
  const hasJobRecoverableState = hasRecoverableContextState({
    status: jobStatus,
    hasRawSource: hasJobRawSource,
    hasVisibleResult: hasJobResult,
  });
  const hasAnyRecoverableContextState =
    hasResumeRecoverableState || hasJobRecoverableState;
  const showSummary =
    isAnyLoading ||
    ((hasExtractedData || hasAnyRecoverableContextState) && !isBothRawEditing);
  const shouldRenderResumeCard = shouldRenderContextResultCard({
    status: resumeStatus,
    hasRawSource: hasResumeRawSource,
    hasVisibleResult: hasResumeResult,
    hasStreamContent: false,
    isLoading: isResumeLoading,
    isRawEditing: isResumeRawEditing,
    isStructuredEditing: isResumeStructuredEditing,
  });
  const shouldRenderJobCard = shouldRenderContextResultCard({
    status: jobStatus,
    hasRawSource: hasJobRawSource,
    hasVisibleResult: hasJobResult,
    hasStreamContent: false,
    isLoading: isJobLoading,
    isRawEditing: isJobRawEditing,
    isStructuredEditing: isJobStructuredEditing,
  });
  const isResumeMissingSource =
    !hasResumeRawSource && !hasResumeResult && !isResumeLoading;
  const isJobMissingSource = !hasJobRawSource && !hasJobResult && !isJobLoading;
  const hasExpandableDetails = useMemo(() => {
    const hasResumeDetails =
      !!resume?.extractedInfo && Object.keys(resume.extractedInfo).length > 0;
    const hasJobDetails =
      !!job?.extractedInfo && Object.keys(job.extractedInfo).length > 0;
    return hasResumeDetails || hasJobDetails;
  }, [resume?.extractedInfo, job?.extractedInfo]);
  const canToggleStructuredDetails =
    hasExpandableDetails && controlledStructuredDetailsExpanded === undefined;
  const handleToggleStructuredDetails = useCallback(() => {
    if (controlledStructuredDetailsExpanded === undefined) {
      setInternalShowStructuredDetails(current => !current);
    }
  }, [controlledStructuredDetailsExpanded]);

  const handleResumeTextChange = useCallback(
    (text: string) => {
      if (!isResumeDraftControlled) {
        setInternalDraftResumeText(text);
      }
      onDraftResumeTextChange?.(text);
    },
    [isResumeDraftControlled, onDraftResumeTextChange]
  );

  const handleJobTextChange = useCallback(
    (text: string) => {
      if (!isJobDraftControlled) {
        setInternalDraftJobText(text);
      }
      onDraftJobTextChange?.(text);
    },
    [isJobDraftControlled, onDraftJobTextChange]
  );

  const handleResumeFileExtract = useCallback(
    (data: ResumeInfo) => {
      if (!isResumeDraftControlled) {
        setInternalDraftResumeText(data.rawText);
      }
      onDraftResumeTextChange?.(data.rawText);
      onResumeChange?.(data);
    },
    [isResumeDraftControlled, onDraftResumeTextChange, onResumeChange]
  );

  const handleJobFileExtract = useCallback(
    (data: JobDescriptionInfo) => {
      if (!isJobDraftControlled) {
        setInternalDraftJobText(data.rawText);
      }
      onDraftJobTextChange?.(data.rawText);
      onJobChange?.(data);
    },
    [isJobDraftControlled, onDraftJobTextChange, onJobChange]
  );

  const handleToggleCollapse = useCallback(() => {
    const nextCollapsed = !isCollapsed;
    if (controlledCollapsed === undefined) {
      setInternalCollapsed(nextCollapsed);
    }
    onToggleCollapse?.(nextCollapsed);
  }, [controlledCollapsed, isCollapsed, onToggleCollapse]);

  const formatContextState = (entity: 'resume' | 'job', state: string) =>
    t('contextPanel.status.entityState', {
      entity: t(`contextPanel.status.${entity}`),
      state: t(`contextPanel.status.${state}`),
    });
  const resumeStateLabel = isResumeMissingSource
    ? formatContextState('resume', 'notUploaded')
    : resumeStatus === 'error'
      ? formatContextState('resume', 'extractFailed')
      : resumeStatus === 'persistence_failed'
        ? formatContextState('resume', 'notSaved')
        : hasResumeResult
          ? formatContextState('resume', 'extracted')
          : formatContextState('resume', 'notExtracted');
  const resumeStateTone = isResumeMissingSource
    ? 'neutral'
    : resumeStatus === 'error'
      ? 'error'
      : resumeStatus === 'persistence_failed'
        ? 'warning'
        : hasResumeResult
          ? 'success'
          : 'neutral';
  const jobStateLabel = isJobMissingSource
    ? formatContextState('job', 'notUploaded')
    : jobStatus === 'error'
      ? formatContextState('job', 'extractFailed')
      : jobStatus === 'persistence_failed'
        ? formatContextState('job', 'notSaved')
        : hasJobResult
          ? formatContextState('job', 'extracted')
          : formatContextState('job', 'notExtracted');
  const jobStateTone = isJobMissingSource
    ? 'neutral'
    : jobStatus === 'error'
      ? 'error'
      : jobStatus === 'persistence_failed'
        ? 'warning'
        : hasJobResult
          ? 'success'
          : 'neutral';

  if (isCollapsed) {
    return (
      <InterviewContextPanelCollapsed
        sessionTitle={sessionTitle ?? ''}
        resumeStatus={resumeStatus}
        jobStatus={jobStatus}
        hasResumeExtractedInfo={hasResumeResult}
        hasJobExtractedInfo={hasJobResult}
        hasResumeContent={hasResumeContent}
        hasJobContent={hasJobContent}
        onToggleCollapse={handleToggleCollapse}
      />
    );
  }

  if (disabled) {
    return <InterviewContextPanelDisabled disabled={disabled} />;
  }

  return (
    <div
      data-testid="interview-context-panel"
      data-interview-context-panel
      data-expanded
      className="relative rounded-none border border-transparent bg-transparent p-0"
    >
      <span
        aria-hidden="true"
        data-context-camera-region="resume"
        className="pointer-events-none absolute inset-y-0 left-0 w-1/2"
      />
      <span
        aria-hidden="true"
        data-context-camera-region="job"
        className="pointer-events-none absolute inset-y-0 right-0 w-1/2"
      />
      <div
        data-context-sticky-header
        className="sticky top-0 z-20 bg-[var(--ui-surface-base)] pt-1 pb-3"
      >
        <InterviewContextPanelHeader
          resumeStateLabel={resumeStateLabel}
          resumeStateTone={resumeStateTone}
          jobStateLabel={jobStateLabel}
          jobStateTone={jobStateTone}
          onToggleCollapse={handleToggleCollapse}
          title={sessionTitle}
          onTitleChange={onSessionTitleChange}
          showActions={true}
          text={text}
        />
      </div>

      {/* Summary View (after extraction) */}
      {showSummary ? (
        <div data-compact-summary className="space-y-0">
          <div
            data-context-cards-grid
            className={`grid grid-cols-1 gap-4 lg:grid-cols-2 ${MAIN_CONTENT_CARD_RAIL_CLASS}`}
          >
            {shouldRenderResumeCard ? (
              <ResumeContextCard
                resume={resume}
                draftText={draftResumeText}
                isRawEditing={isResumeRawEditing}
                isStructuredEditing={isResumeStructuredEditing}
                showStructuredDetails={showStructuredDetails}
                onToggleStructuredDetails={
                  canToggleStructuredDetails
                    ? handleToggleStructuredDetails
                    : undefined
                }
                isLoading={isResumeLoading}
                status={resumeStatus}
                tokenTelemetry={resumeExtractionTokenTelemetry}
                presentationScope={resumePresentationScope}
                telemetryGroupId={resumeExtractionTelemetryGroupId}
                performance={resumeExtractionPerformance}
                model={resumeExtractionModel ?? undefined}
                onDraftTextChange={handleResumeTextChange}
                onFileExtract={handleResumeFileExtract}
                onFilesSelected={onResumeFilesSelected}
                documentImport={resumeDocumentImport}
                onStartRawEdit={onStartResumeRawEdit}
                onStartStructuredEdit={onStartResumeStructuredEdit}
                onCancelRawEdit={onCancelResumeRawEdit}
                onCancelStructuredEdit={onCancelResumeStructuredEdit}
                onSubmitExtract={onSubmitResumeExtract}
                onStopExtract={onStopResumeExtract}
                onSaveStructuredEdit={onSaveResumeStructuredEdit}
              />
            ) : (
              <ContextUploadSide
                entity="resume"
                draftText={draftResumeText}
                disabled={disabled}
                isLoading={isResumeLoading}
                hasContent={hasResumeContent}
                onTextChange={handleResumeTextChange}
                onFileExtract={handleResumeFileExtract}
                onFilesSelected={onResumeFilesSelected}
                documentImport={resumeDocumentImport}
                onSubmitExtract={onSubmitResumeExtract}
                onStopExtract={onStopResumeExtract}
              />
            )}
            {shouldRenderJobCard ? (
              <JobContextCard
                job={job}
                draftText={draftJobText}
                isRawEditing={isJobRawEditing}
                isStructuredEditing={isJobStructuredEditing}
                showStructuredDetails={showStructuredDetails}
                onToggleStructuredDetails={
                  canToggleStructuredDetails
                    ? handleToggleStructuredDetails
                    : undefined
                }
                isLoading={isJobLoading}
                status={jobStatus}
                tokenTelemetry={jobExtractionTokenTelemetry}
                presentationScope={jobPresentationScope}
                telemetryGroupId={jobExtractionTelemetryGroupId}
                performance={jobExtractionPerformance}
                model={jobExtractionModel ?? undefined}
                onDraftTextChange={handleJobTextChange}
                onFileExtract={handleJobFileExtract}
                onFilesSelected={onJobFilesSelected}
                documentImport={jobDocumentImport}
                onStartRawEdit={onStartJobRawEdit}
                onStartStructuredEdit={onStartJobStructuredEdit}
                onCancelRawEdit={onCancelJobRawEdit}
                onCancelStructuredEdit={onCancelJobStructuredEdit}
                onSubmitExtract={onSubmitJobExtract}
                onStopExtract={onStopJobExtract}
                onSaveStructuredEdit={onSaveJobStructuredEdit}
              />
            ) : (
              <ContextUploadSide
                entity="job"
                draftText={draftJobText}
                disabled={disabled}
                isLoading={isJobLoading}
                hasContent={hasJobContent}
                onTextChange={handleJobTextChange}
                onFileExtract={handleJobFileExtract}
                onFilesSelected={onJobFilesSelected}
                documentImport={jobDocumentImport}
                onSubmitExtract={onSubmitJobExtract}
                onStopExtract={onStopJobExtract}
              />
            )}
          </div>
        </div>
      ) : (
        /* Input View */
        <div
          data-testid="interview-context-input-rail"
          className={MAIN_CONTENT_CARD_RAIL_CLASS}
        >
          <InterviewContextPanelInputs
            resume={resume}
            job={job}
            draftResumeText={draftResumeText}
            draftJobText={draftJobText}
            disabled={disabled}
            isEditing={true}
            isResumeLoading={isResumeLoading}
            isJobLoading={isJobLoading}
            isResumeRawEditing={isResumeRawEditing}
            isJobRawEditing={isJobRawEditing}
            resumeStatus={resumeStatus}
            jobStatus={jobStatus}
            resumeTokenTelemetry={resumeExtractionTokenTelemetry}
            jobTokenTelemetry={jobExtractionTokenTelemetry}
            resumePerformance={resumeExtractionPerformance}
            jobPerformance={jobExtractionPerformance}
            resumeModel={resumeExtractionModel ?? undefined}
            jobModel={jobExtractionModel ?? undefined}
            hasResumeContent={hasResumeContent}
            hasJobContent={hasJobContent}
            onResumeTextChange={handleResumeTextChange}
            onJobTextChange={handleJobTextChange}
            onResumeFileExtract={handleResumeFileExtract}
            onResumeFilesSelected={onResumeFilesSelected}
            resumeDocumentImport={resumeDocumentImport}
            onJobFileExtract={handleJobFileExtract}
            onJobFilesSelected={onJobFilesSelected}
            jobDocumentImport={jobDocumentImport}
            onSubmitResumeExtract={onSubmitResumeExtract}
            onSubmitJobExtract={onSubmitJobExtract}
            onStopResumeExtract={onStopResumeExtract}
            onStopJobExtract={onStopJobExtract}
            onStartResumeRawEdit={onStartResumeRawEdit}
            onStartJobRawEdit={onStartJobRawEdit}
            onCancelResumeRawEdit={onCancelResumeRawEdit}
            onCancelJobRawEdit={onCancelJobRawEdit}
          />
        </div>
      )}
    </div>
  );
};

export const InterviewContextPanel = React.memo(InterviewContextPanelComponent);

InterviewContextPanel.displayName = 'InterviewContextPanel';

export default InterviewContextPanel;
