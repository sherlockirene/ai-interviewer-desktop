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
import type { ResumeInfo } from 'shared/interview-context/types';
import { INTERVIEW_CONTEXT_TEXT } from '../../text/interviewText';
import { resumeDisplayConfig } from '../structuredDisplay/config/resumeDisplayConfig';
import {
  type ContextExtractionIndicatorState,
  ContextExtractionStateView,
  ContextExtractionStatusIcon,
  ContextQualityBadge,
} from './ContextExtractionStateView';
import { ResumeInfoCard } from './ResumeInfoCard';
import { ResumeUploader } from './ResumeUploader';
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

export type ResumeContextCardProps = {
  /** 中文：文件选择与拖入统一分发给 Application。 */
  onFilesSelected?: (files: File[]) => void;
  /** 中文：文件导入的独立展示状态与用户动作。 */
  documentImport?: DocumentImportControl;
  resume?: ResumeInfo | null;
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
  /** 中文：当前简历请求的精确页面快照作用域。 */
  presentationScope?: AiTaskPresentationScope | null;
  /** 中文：当前或最近一次简历请求的 Token 观测分组。 */
  telemetryGroupId?: string | null;
  status?: ExtractionStatus;
  onDraftTextChange?: (text: string) => void;
  onFileExtract?: (resume: ResumeInfo) => void;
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

const ResumeContextCardComponent: React.FC<ResumeContextCardProps> = ({
  resume,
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
  useAiRenderLifecycleDiagnostics('resume-context-card');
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
    entity: 'resume',
    extractedInfo: resume?.extractedInfo,
    isStructuredEditing,
    onSaveStructuredEdit,
  });

  const hasContent = !!(draftText.trim() || resume?.rawText?.trim());
  const hasVisibleResult = hasVisibleContextResult(resume);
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
  // 中文：没有这些内容时由上层上传输入负责展示，禁止生成“暂无简历信息”空卡。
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
    ? INTERVIEW_CONTEXT_TEXT.resume.status.extracting
    : status === 'error'
      ? INTERVIEW_CONTEXT_TEXT.status.extractFailed
      : status === 'partial'
        ? INTERVIEW_CONTEXT_TEXT.resume.status.partial
        : status === 'persistence_failed'
          ? INTERVIEW_CONTEXT_TEXT.resume.status.notSaved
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
            <div className="h-7 w-1 rounded-full bg-[var(--ui-status-success)]" />
          )}
          <h3 className="text-sm font-medium text-[var(--ui-text-primary)]">
            {INTERVIEW_CONTEXT_TEXT.resume.title}
          </h3>
          <span className="text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-subtle)]">
            {statusLabel}
          </span>
        </div>
        <p className="mt-1 pl-9 text-xs text-[var(--ui-text-subtle)]">
          {hasContent
            ? INTERVIEW_CONTEXT_TEXT.resume.status.originalContentRetained
            : INTERVIEW_CONTEXT_TEXT.resume.status.originalContentMissing}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {hasVisibleResult ? (
          <ContextQualityBadge quality={resume?.extractionQuality} />
        ) : null}
        {isLoading && (
          <ActionIconButton
            ariaLabel={INTERVIEW_CONTEXT_TEXT.resume.actions.stop}
            icon="stop"
            testId="stop-resume-extract"
            dataAttr="stop-resume-extract"
            onClick={onStopExtract}
          />
        )}
        {!isLoading && !isRawEditing && !isStructuredEditing && (
          <>
            <ActionIconButton
              ariaLabel={INTERVIEW_CONTEXT_TEXT.resume.actions.reupload}
              icon="upload"
              testId="reupload-resume-raw"
              dataAttr="reupload-resume-raw"
              onClick={onStartRawEdit}
            />
            <ActionIconButton
              ariaLabel={INTERVIEW_CONTEXT_TEXT.resume.actions.edit}
              icon="edit"
              testId="edit-resume-structured"
              dataAttr="edit-resume-structured"
              onClick={onStartStructuredEdit}
            />
          </>
        )}
        {!isLoading && isStructuredEditing && (
          <>
            <ActionIconButton
              ariaLabel={INTERVIEW_CONTEXT_TEXT.resume.actions.save}
              icon="done"
              testId="done-resume-structured"
              dataAttr="done-resume-structured"
              onClick={() => void handleSave()}
            />
            <ActionIconButton
              ariaLabel={INTERVIEW_CONTEXT_TEXT.resume.actions.cancelEdit}
              icon="cancel"
              testId="cancel-resume-structured"
              dataAttr="cancel-resume-structured"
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
          {INTERVIEW_CONTEXT_TEXT.resume.uploadLabel}
        </h3>
        <ActionIconButton
          ariaLabel={INTERVIEW_CONTEXT_TEXT.resume.actions.cancel}
          icon="cancel"
          testId="cancel-resume-raw-edit"
          dataAttr="cancel-resume-raw-edit"
          onClick={onCancelRawEdit}
        />
      </div>
      <ResumeUploader
        label={t('contextPanel.resume.uploaderLabel')}
        onExtract={value => onFileExtract?.(value as unknown as ResumeInfo)}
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
        data-submit-resume-extract={isLoading ? undefined : 'true'}
        data-stop-resume-extract={isLoading ? 'true' : undefined}
        onClick={isLoading ? onStopExtract : onSubmitExtract}
        disabled={
          !hasContent || isDocumentImportBlockingExtraction(documentImport)
        }
        className="mt-3 w-full rounded-lg bg-[var(--ui-surface-raised)] px-3 py-2 text-sm text-[var(--ui-text-primary)] disabled:text-[var(--ui-text-subtle)]"
      >
        {isLoading
          ? INTERVIEW_CONTEXT_TEXT.resume.actions.stop
          : INTERVIEW_CONTEXT_TEXT.resume.actions.extract}
      </button>
      {isLoading && displayStreamReasoning && !displayStreamText ? (
        <div className="mt-2">
          <StreamTextViewer
            streamText={displayStreamReasoning}
            isLoading={isLoading}
            tokenTelemetry={displayTokenTelemetry}
            performance={performance}
            label={INTERVIEW_CONTEXT_TEXT.resume.status.extracting}
            dataAttrPrefix="resume-reasoning"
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
            label={INTERVIEW_CONTEXT_TEXT.resume.status.extracting}
            dataAttrPrefix="resume"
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
    const extractedInfo = resume?.extractedInfo;
    const hasExtractedData =
      !!extractedInfo && Object.keys(extractedInfo).length > 0;

    if (isLoading) {
      return (
        <ContextExtractionStateView
          entity="resume"
          phase="loading"
          structuredInfo={extractedInfo}
          summary={resume?.compactSummary}
          quality={resume?.extractionQuality}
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
          entity="resume"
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
        <div data-structured-resume-view className="space-y-3">
          <ContextExtractionStateView
            entity="resume"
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
            summary={resume?.compactSummary}
            quality={resume?.extractionQuality}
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
                    <ResumeInfoCard data={extractedInfo} />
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
      data-context-card="resume"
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
        displayConfig={resumeDisplayConfig}
        entity="resume"
        accentColorClass="bg-[var(--ui-status-success)]"
        emptyMessage={INTERVIEW_CONTEXT_TEXT.resume.emptyStructured}
      />
    );
  }
};

export const ResumeContextCard = memo(ResumeContextCardComponent);

export default ResumeContextCard;
