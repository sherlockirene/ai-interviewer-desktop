import type { AiTokenTelemetrySnapshot } from 'lib/ai/types';
import type React from 'react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import type { AiTaskPresentationScope } from 'renderer/application/flows/ai/aiTaskPresentationStore';
import { useAiRenderLifecycleDiagnostics } from 'renderer/dev/diagnostics/useAiRenderLifecycleDiagnostics';
import type { AiPerformanceMetrics } from 'renderer/domain/ai/contracts';
import type { ExtractionStatus } from 'renderer/features/interview/hooks/interviewContextSessionState';
import { useAiTaskPresentationState } from 'renderer/shared/ai/useAiTaskPresentationState';
import { useAiTaskTelemetryState } from 'renderer/shared/ai/useAiTaskTelemetryState';
import { TokenUsageDisplay } from 'renderer/shared/ui/StatusBar/tokenUsageDisplay';
import type { JobDescriptionInfo } from 'shared/interview-context/types';
import { INTERVIEW_CONTEXT_TEXT } from '../../text/interviewText';
import { jobDisplayConfig } from '../structuredDisplay/config/jobDisplayConfig';
import {
  type ContextExtractionIndicatorState,
  ContextExtractionStateView,
  ContextExtractionStatusIcon,
  ContextQualityBadge,
} from './ContextExtractionStateView';
import { JobDescriptionInput } from './JobDescriptionInput';
import { JobInfoCard } from './JobInfoCard';
import {
  ActionIconButton,
  StreamTextViewer,
} from './SharedExtractionComponents';
import { StructuredEditForm } from './StructuredEditForm';
import {
  type DocumentImportControl,
  isDocumentImportBlockingExtraction,
} from './contextDocumentImportTypes';
import {
  hasVisibleContextResult,
  shouldRenderContextResultCard,
} from './contextResultVisibility';
import { getProviderFromTelemetry, toDisplayUsage } from './tokenUsageUtils';
import { useStructuredEditState } from './useStructuredEditState';

export type JobContextCardProps = {
  /** 中文：文件选择与拖入统一分发给 Application。 */
  onFilesSelected?: (files: File[]) => void;
  /** 中文：文件导入的独立展示状态与用户动作。 */
  documentImport?: DocumentImportControl;
  job?: JobDescriptionInfo | null;
  draftText?: string;
  isRawEditing?: boolean;
  isStructuredEditing?: boolean;
  isLoading?: boolean;
  showStructuredDetails?: boolean;
  onToggleStructuredDetails?: () => void;
  tokenTelemetry?: AiTokenTelemetrySnapshot;
  performance?: AiPerformanceMetrics | null;
  /** Model name used for the extraction */
  model?: string;
  /** 中文：当前岗位请求的精确页面快照作用域。 */
  presentationScope?: AiTaskPresentationScope | null;
  /** 中文：当前或最近一次岗位请求的 Token 观测分组。 */
  telemetryGroupId?: string | null;
  status?: ExtractionStatus;
  onDraftTextChange?: (text: string) => void;
  onFileExtract?: (job: JobDescriptionInfo) => void;
  onStartRawEdit?: () => void;
  onStartStructuredEdit?: () => void;
  onCancelRawEdit?: () => void;
  onCancelStructuredEdit?: () => void;
  onSubmitExtract?: () => void;
  onStopExtract?: () => void;
  onSaveStructuredEdit?: (
    extractedInfo: Record<string, unknown>
  ) => Promise<void>;
};

const JobContextCardComponent: React.FC<JobContextCardProps> = ({
  job,
  draftText = '',
  isRawEditing = false,
  isStructuredEditing = false,
  isLoading = false,
  showStructuredDetails = false,
  onToggleStructuredDetails,
  tokenTelemetry,
  performance = null,
  model,
  presentationScope = null,
  telemetryGroupId = null,
  status = 'idle',
  onDraftTextChange,
  onFileExtract,
  onFilesSelected,
  documentImport,
  onStartRawEdit,
  onStartStructuredEdit,
  onCancelRawEdit,
  onCancelStructuredEdit,
  onSubmitExtract,
  onStopExtract,
  onSaveStructuredEdit,
}) => {
  useAiRenderLifecycleDiagnostics('job-context-card');
  const { t } = useTranslation('interview');
  const presentationSnapshot = useAiTaskPresentationState(presentationScope);
  const liveTokenTelemetry = useAiTaskTelemetryState(
    telemetryGroupId ? { groupId: telemetryGroupId } : null
  );
  const displayTokenTelemetry = liveTokenTelemetry ?? tokenTelemetry;
  const shouldDisplayStream = isLoading;
  const displayStreamText = shouldDisplayStream
    ? (presentationSnapshot?.rawText ?? '')
    : '';
  const displayStreamReasoning = shouldDisplayStream
    ? (presentationSnapshot?.reasoning ?? '')
    : '';
  const displayUsage = toDisplayUsage(displayTokenTelemetry);

  const {
    draftRows,
    setDraftRows,
    jsonFieldErrors,
    setJsonFieldErrors,
    handleSave,
  } = useStructuredEditState({
    entity: 'job',
    extractedInfo: job?.extractedInfo,
    isStructuredEditing,
    onSaveStructuredEdit,
  });

  const hasContent = !!(draftText.trim() || job?.rawText?.trim());
  const hasVisibleResult = hasVisibleContextResult(job);
  const hasStreamContent = Boolean(displayStreamText || displayStreamReasoning);
  const hasRenderableState = shouldRenderContextResultCard({
    status,
    hasRawSource: hasContent,
    hasVisibleResult,
    hasStreamContent,
    isLoading,
    isRawEditing,
    isStructuredEditing,
  });

  // 中文：结果卡只承载有效结果、进行中请求或保留原文的可恢复状态。
  // 中文：没有这些内容时由上层上传输入负责展示，禁止生成“暂无岗位信息”空卡。
  if (!hasRenderableState) {
    return null;
  }

  const statusIconState: ContextExtractionIndicatorState | null = isLoading
    ? 'loading'
    : status === 'error'
      ? 'error'
      : status === 'partial' || status === 'persistence_failed'
        ? 'partial'
        : hasVisibleResult
          ? 'complete'
          : null;
  const statusLabel = isLoading
    ? INTERVIEW_CONTEXT_TEXT.job.status.extracting
    : status === 'error'
      ? INTERVIEW_CONTEXT_TEXT.status.extractFailed
      : status === 'partial'
        ? INTERVIEW_CONTEXT_TEXT.job.status.partial
        : status === 'persistence_failed'
          ? INTERVIEW_CONTEXT_TEXT.job.status.notSaved
          : hasVisibleResult
            ? INTERVIEW_CONTEXT_TEXT.status.extracted
            : INTERVIEW_CONTEXT_TEXT.status.notExtracted;

  const renderHeader = () => (
    <header
      data-context-card-header
      className="flex min-h-[72px] items-center justify-between gap-4 border-b-0 px-4 pt-3 pb-2"
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2.5">
          {statusIconState ? (
            <ContextExtractionStatusIcon state={statusIconState} />
          ) : (
            <div className="h-7 w-1 rounded-full bg-[var(--ui-status-info)]" />
          )}
          <h3 className="text-sm font-medium text-[var(--ui-text-primary)]">
            {INTERVIEW_CONTEXT_TEXT.job.title}
          </h3>
          <span className="text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-subtle)]">
            {statusLabel}
          </span>
        </div>
        <p className="mt-1 pl-9 text-xs text-[var(--ui-text-subtle)]">
          {hasContent
            ? INTERVIEW_CONTEXT_TEXT.job.status.originalContentRetained
            : INTERVIEW_CONTEXT_TEXT.job.status.originalContentMissing}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {hasVisibleResult ? (
          <ContextQualityBadge quality={job?.extractionQuality} />
        ) : null}
        {isLoading && (
          <ActionIconButton
            ariaLabel={INTERVIEW_CONTEXT_TEXT.job.actions.stop}
            icon="stop"
            testId="stop-job-extract"
            dataAttr="stop-job-extract"
            onClick={onStopExtract}
          />
        )}
        {!isLoading && !isRawEditing && !isStructuredEditing && (
          <>
            <ActionIconButton
              ariaLabel={INTERVIEW_CONTEXT_TEXT.job.actions.reupload}
              icon="upload"
              testId="reupload-job-raw"
              dataAttr="reupload-job-raw"
              onClick={onStartRawEdit}
            />
            <ActionIconButton
              ariaLabel={INTERVIEW_CONTEXT_TEXT.job.actions.edit}
              icon="edit"
              testId="edit-job-structured"
              dataAttr="edit-job-structured"
              onClick={onStartStructuredEdit}
            />
          </>
        )}
        {!isLoading && isStructuredEditing && (
          <>
            <ActionIconButton
              ariaLabel={INTERVIEW_CONTEXT_TEXT.job.actions.save}
              icon="done"
              testId="done-job-structured"
              dataAttr="done-job-structured"
              onClick={() => void handleSave()}
            />
            <ActionIconButton
              ariaLabel={INTERVIEW_CONTEXT_TEXT.job.actions.cancelEdit}
              icon="cancel"
              testId="cancel-job-structured"
              dataAttr="cancel-job-structured"
              onClick={onCancelStructuredEdit}
            />
          </>
        )}
      </div>
    </header>
  );

  const renderRawEdit = () => (
    <>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-medium text-[var(--ui-text-primary)]">
          {INTERVIEW_CONTEXT_TEXT.job.uploadLabel}
        </h3>
        <ActionIconButton
          ariaLabel={INTERVIEW_CONTEXT_TEXT.job.actions.cancel}
          icon="cancel"
          testId="cancel-job-raw-edit"
          dataAttr="cancel-job-raw-edit"
          onClick={onCancelRawEdit}
        />
      </div>
      <JobDescriptionInput
        label={t('contextPanel.job.uploaderLabel')}
        onExtract={value =>
          onFileExtract?.(value as unknown as JobDescriptionInfo)
        }
        onChange={value => onDraftTextChange?.(value)}
        value={draftText}
        onFilesSelected={onFilesSelected}
        documentImport={documentImport}
        disabled={false}
        isLoading={isLoading}
        hasContent={false}
        onClear={onCancelRawEdit}
      />
      <button
        type="button"
        data-submit-job-extract={isLoading ? undefined : 'true'}
        data-stop-job-extract={isLoading ? 'true' : undefined}
        onClick={isLoading ? onStopExtract : onSubmitExtract}
        disabled={
          !hasContent || isDocumentImportBlockingExtraction(documentImport)
        }
        className="mt-3 w-full rounded-lg bg-[var(--ui-surface-raised)] px-3 py-2 text-sm text-[var(--ui-text-primary)] disabled:text-[var(--ui-text-subtle)]"
      >
        {isLoading
          ? INTERVIEW_CONTEXT_TEXT.job.actions.stop
          : INTERVIEW_CONTEXT_TEXT.job.actions.extract}
      </button>
      {isLoading && displayStreamReasoning && !displayStreamText ? (
        <div className="mt-2">
          <StreamTextViewer
            streamText={displayStreamReasoning}
            isLoading={isLoading}
            tokenTelemetry={displayTokenTelemetry}
            performance={performance}
            label={INTERVIEW_CONTEXT_TEXT.job.status.extracting}
            dataAttrPrefix="job-reasoning"
          />
        </div>
      ) : displayStreamText ? (
        <div className="mt-2">
          <StreamTextViewer
            streamText={displayStreamText}
            structured
            isLoading={isLoading}
            tokenTelemetry={displayTokenTelemetry}
            performance={performance}
            label={INTERVIEW_CONTEXT_TEXT.job.status.extracting}
            dataAttrPrefix="job"
          />
        </div>
      ) : null}
      {!isLoading && status === 'error' && displayUsage && (
        <div className="mt-3 pt-3 border-t border-[var(--ui-border)]">
          <TokenUsageDisplay
            usage={displayUsage}
            provider={getProviderFromTelemetry(displayTokenTelemetry)}
            model={model}
            performance={performance ?? undefined}
          />
        </div>
      )}
    </>
  );

  const renderView = () => {
    const extractedInfo = job?.extractedInfo;
    const hasExtractedData =
      !!extractedInfo && Object.keys(extractedInfo).length > 0;

    if (isLoading) {
      return (
        <ContextExtractionStateView
          entity="job"
          phase="loading"
          structuredInfo={extractedInfo}
          summary={job?.compactSummary}
          quality={job?.extractionQuality}
          tokenTelemetry={displayTokenTelemetry}
          performance={performance}
          model={model}
          streamText={displayStreamText}
          streamReasoning={displayStreamReasoning}
        />
      );
    }

    if (status === 'error' && !hasVisibleResult && !hasStreamContent) {
      return (
        <ContextExtractionStateView
          entity="job"
          phase="error"
          onRetry={onSubmitExtract}
          onReturnToUpload={onStartRawEdit}
        />
      );
    }

    if (
      hasVisibleResult ||
      status === 'partial' ||
      status === 'persistence_failed' ||
      hasStreamContent
    ) {
      return (
        <div data-structured-job-view className="space-y-3">
          <ContextExtractionStateView
            entity="job"
            phase={status === 'error' ? 'error' : 'result'}
            onRetry={onSubmitExtract}
            onReturnToUpload={onStartRawEdit}
            outcome={
              status === 'partial'
                ? 'partial'
                : status === 'persistence_failed'
                  ? 'persistence_failed'
                  : 'complete'
            }
            structuredInfo={extractedInfo}
            summary={job?.compactSummary}
            quality={job?.extractionQuality}
            tokenTelemetry={displayTokenTelemetry}
            performance={performance}
            model={model}
            structuredDetailsExpanded={showStructuredDetails}
            onToggleStructuredDetails={onToggleStructuredDetails}
            streamText={displayStreamText}
            streamReasoning={displayStreamReasoning}
            details={
              hasExtractedData ? (
                <div data-entries-container>
                  {showStructuredDetails ? (
                    <JobInfoCard data={extractedInfo} />
                  ) : null}
                </div>
              ) : undefined
            }
          />
        </div>
      );
    }

    return null;
  };

  return (
    <section
      data-context-card="job"
      className="overflow-hidden rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-card)] shadow-none"
    >
      {(!isRawEditing || isLoading) && renderHeader()}
      {isLoading ? (
        renderView()
      ) : isRawEditing ? (
        <div className="p-4">{renderRawEdit()}</div>
      ) : isStructuredEditing ? (
        <div className="p-4">{renderStructuredEdit()}</div>
      ) : (
        renderView()
      )}
    </section>
  );

  function renderStructuredEdit() {
    return (
      <StructuredEditForm
        draftRows={draftRows}
        setDraftRows={setDraftRows}
        jsonFieldErrors={jsonFieldErrors}
        setJsonFieldErrors={setJsonFieldErrors}
        displayConfig={jobDisplayConfig}
        entity="job"
        accentColorClass="bg-[var(--ui-status-info)]"
        emptyMessage={INTERVIEW_CONTEXT_TEXT.job.emptyStructured}
      />
    );
  }
};

export const JobContextCard = memo(JobContextCardComponent);

export default JobContextCard;
