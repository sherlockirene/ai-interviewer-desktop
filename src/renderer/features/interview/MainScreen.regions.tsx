// MainScreen 的稳定渲染区域；每个区域只接收自身业务需要的状态。
import { memo, useMemo } from 'react';

import type { AiTaskPresentationScope } from 'renderer/application/flows/ai/aiTaskPresentationStore';
import { useAiRenderLifecycleDiagnostics } from 'renderer/dev/diagnostics/useAiRenderLifecycleDiagnostics';
import type { InterviewContextController } from './MainScreen.types';
import { MainScreenPanels } from './container';
import { InterviewReplayDetail } from './ui';
import type { InterviewReplayDetailProps } from './ui/InterviewReplayDetail';
import { InterviewContextPanel } from './ui/interviewContext/InterviewContextPanel';

/**
 * 主屏上下文区域的输入；上下文流式变化只应刷新本区域。
 */
type MainScreenContextRegionProps = InterviewContextController & {
  /** 当前是否存在可展示上下文的面试会话。 */
  hasSelectedSession: boolean;
  /** 主屏上下文卡片的折叠状态。 */
  collapsed: boolean;
  /** 切换主屏上下文卡片折叠状态。 */
  onToggleCollapse: (collapsed: boolean) => void;
};

/**
 * 主屏上下文区域；通过 memo 保证 QA/复盘高频状态不会让上下文区域重算。
 */
export const MainScreenContextRegion = memo(function MainScreenContextRegion({
  hasSelectedSession,
  collapsed,
  onToggleCollapse,
  ...context
}: MainScreenContextRegionProps) {
  useAiRenderLifecycleDiagnostics('main-context-region');
  const resumeRequestId =
    context.activeResumeRequestId ?? context.lastResumeRequestId;
  const jobRequestId = context.activeJobRequestId ?? context.lastJobRequestId;
  const resumePresentationScope = useMemo<AiTaskPresentationScope | null>(
    () =>
      hasSelectedSession &&
      context.interviewContextEnabled &&
      context.sessionId &&
      resumeRequestId !== null
        ? {
            sessionId: context.sessionId,
            taskType: 'interview-context-resume',
            target: 'resume',
            requestId: String(resumeRequestId),
          }
        : null,
    [
      context.interviewContextEnabled,
      resumeRequestId,
      context.sessionId,
      hasSelectedSession,
    ]
  );
  const jobPresentationScope = useMemo<AiTaskPresentationScope | null>(
    () =>
      hasSelectedSession &&
      context.interviewContextEnabled &&
      context.sessionId &&
      jobRequestId !== null
        ? {
            sessionId: context.sessionId,
            taskType: 'interview-context-job',
            target: 'job',
            requestId: String(jobRequestId),
          }
        : null,
    [
      context.interviewContextEnabled,
      jobRequestId,
      context.sessionId,
      hasSelectedSession,
    ]
  );

  if (!hasSelectedSession || !context.interviewContextEnabled) {
    return null;
  }

  return (
    <div className="shrink-0">
      <InterviewContextPanel
        onResumeFilesSelected={context.onResumeFilesSelected}
        onJobFilesSelected={context.onJobFilesSelected}
        resumeDocumentImport={context.resumeDocumentImport}
        jobDocumentImport={context.jobDocumentImport}
        resume={context.resume}
        job={context.jobDescription}
        resumeStatus={context.resumeStatus}
        jobStatus={context.jobStatus}
        sessionTitle={context.sessionTitle}
        onSessionTitleChange={context.onSessionTitleChange}
        isResumeRawEditing={context.isResumeRawEditing}
        isJobRawEditing={context.isJobRawEditing}
        isResumeStructuredEditing={context.isResumeStructuredEditing}
        isJobStructuredEditing={context.isJobStructuredEditing}
        draftResumeText={context.draftResumeText}
        draftJobText={context.draftJobText}
        onDraftResumeTextChange={context.onDraftResumeTextChange}
        onDraftJobTextChange={context.onDraftJobTextChange}
        onResumeChange={context.onResumeChange}
        onJobChange={context.onJobChange}
        onStartResumeRawEdit={context.onStartResumeRawEdit}
        onStartJobRawEdit={context.onStartJobRawEdit}
        onCancelResumeRawEdit={context.onCancelResumeRawEdit}
        onCancelJobRawEdit={context.onCancelJobRawEdit}
        onSubmitResumeExtract={context.onSubmitResumeExtract}
        onSubmitJobExtract={context.onSubmitJobExtract}
        onStopResumeExtract={context.onStopResumeExtract}
        onStopJobExtract={context.onStopJobExtract}
        onStartResumeStructuredEdit={context.onStartResumeStructuredEdit}
        onStartJobStructuredEdit={context.onStartJobStructuredEdit}
        onCancelResumeStructuredEdit={context.onCancelResumeStructuredEdit}
        onCancelJobStructuredEdit={context.onCancelJobStructuredEdit}
        onSaveResumeStructuredEdit={context.onSaveResumeStructuredEdit}
        onSaveJobStructuredEdit={context.onSaveJobStructuredEdit}
        collapsed={collapsed}
        onToggleCollapse={onToggleCollapse}
        isResumeLoading={context.resumeStatus === 'loading'}
        isJobLoading={context.jobStatus === 'loading'}
        resumeExtractionTokenTelemetry={context.resumeExtractionTokenTelemetry}
        jobExtractionTokenTelemetry={context.jobExtractionTokenTelemetry}
        resumePresentationScope={resumePresentationScope}
        jobPresentationScope={jobPresentationScope}
        resumeExtractionTelemetryGroupId={
          context.resumeExtractionTelemetryGroupId
        }
        jobExtractionTelemetryGroupId={context.jobExtractionTelemetryGroupId}
        resumeExtractionPerformance={context.resumeExtractionPerformance}
        jobExtractionPerformance={context.jobExtractionPerformance}
        resumeExtractionModel={context.resumeExtractionModel}
        jobExtractionModel={context.jobExtractionModel}
      />
    </div>
  );
});

MainScreenContextRegion.displayName = 'MainScreenContextRegion';

/**
 * 主屏复盘区域的输入；字段与 InterviewReplayDetailProps 对齐，避免传递整个主屏状态。
 */
type MainScreenReplayRegionProps = InterviewReplayDetailProps & {
  /** 是否显示复盘区域标题栏。 */
  shouldShowHeaderBar: boolean;
  /** 复盘区域标题。 */
  title: string;
  /** 复盘区域描述。 */
  description: string;
  /** 复盘区域附加样式。 */
  className?: string;
};

/**
 * 主屏复盘区域；QA 流式更新会刷新本区域，上下文流不会触发本区域重算。
 */
export const MainScreenReplayRegion = memo(function MainScreenReplayRegion({
  shouldShowHeaderBar,
  title,
  description,
  className,
  ...detailProps
}: MainScreenReplayRegionProps) {
  useAiRenderLifecycleDiagnostics('main-replay-region');
  return (
    <MainScreenPanels
      shouldShowHeaderBar={shouldShowHeaderBar}
      title={title}
      description={description}
      className={className}
      detailPanel={<InterviewReplayDetail {...detailProps} />}
    />
  );
});

MainScreenReplayRegion.displayName = 'MainScreenReplayRegion';
