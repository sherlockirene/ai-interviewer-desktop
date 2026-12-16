// Session-aware controller for interview context extraction and persistence.

import type { AiTokenTelemetrySnapshot } from 'lib/ai/types';
import { useCallback, useMemo, useRef } from 'react';
import type { AiPerformanceMetrics } from 'renderer/domain/ai/contracts';

import {
  reportInterviewContextExtractionFailure,
  startInterviewContextJobExtractionStream,
  startInterviewContextResumeExtractionStream,
  stopInterviewContextExtractionStream,
} from 'renderer/application/domain/interview/InterviewContextExtractionApplicationService';
import { emitInterviewContextPersistenceNotification } from 'renderer/application/domain/interview/InterviewContextNotificationBridge';
import { getNotificationRuntime } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import type { AiTaskCommitContext } from 'shared/ai/aiTaskCommit';
import type {
  InterviewContext,
  JobDescriptionInfo,
  ResumeInfo,
} from 'shared/interview-context/types';
import type {
  InterviewSession,
  InterviewSessionUpdate,
} from 'shared/interview-replay/types';

import type { DocumentImportControl } from '../ui/interviewContext/contextDocumentImportTypes';
import { startInterviewContextSideExtraction } from './interviewContextExtractionSideStream';
import { readInterviewContextFromMetadata } from './interviewContextSessionHelpers';
import {
  type ExtractionStatus,
  createSessionProjection,
  createSessionUiState,
  normalizeJobDescriptionInfo,
  normalizeResumeInfo,
} from './interviewContextSessionState';
import { useInterviewContextDocumentImportBinding } from './useInterviewContextDocumentImportBinding';
import { useInterviewContextSessionRegistry } from './useInterviewContextSessionRegistry';

type UseInterviewContextSessionControllerInput = {
  session: InterviewSession | null;
  onUpdateSession: (
    patch: InterviewSessionUpdate,
    commitContext?: AiTaskCommitContext
  ) => void | Promise<void>;
  onUpdateSessionById?: (
    sessionId: string,
    patch: InterviewSessionUpdate,
    commitContext?: AiTaskCommitContext
  ) => void | Promise<void>;
};

type UseInterviewContextSessionControllerResult = {
  /** 中文：简历文件选择与拖入的正式应用入口。 */
  onResumeFilesSelected: (files: File[]) => void;
  /** 中文：岗位文件选择与拖入的正式应用入口。 */
  onJobFilesSelected: (files: File[]) => void;
  /** 中文：简历文件导入的独立展示状态与动作。 */
  resumeDocumentImport: DocumentImportControl;
  /** 中文：岗位文件导入的独立展示状态与动作。 */
  jobDocumentImport: DocumentImportControl;
  /** 中文：当前控制器绑定的会话；页面快照必须使用同一会话作用域。 */
  sessionId: string | null;
  resume: ResumeInfo | null;
  jobDescription: JobDescriptionInfo | null;
  compactSummary: string;
  /** Independent editing states */
  isResumeRawEditing: boolean;
  isJobRawEditing: boolean;
  isResumeStructuredEditing: boolean;
  isJobStructuredEditing: boolean;
  /** 中文：当前简历提取请求编号；供上下文叶子精确订阅。 */
  activeResumeRequestId: number | null;
  /** 中文：当前岗位提取请求编号；供上下文叶子精确订阅。 */
  activeJobRequestId: number | null;
  /** 中文：最近一次简历请求编号；终态页面仍订阅其公共快照。 */
  lastResumeRequestId: number | null;
  /** 中文：最近一次岗位请求编号；终态页面仍订阅其公共快照。 */
  lastJobRequestId: number | null;
  /** 中文：当前或最近一次简历请求的 Token 分组。 */
  resumeExtractionTelemetryGroupId: string | null;
  /** 中文：当前或最近一次岗位请求的 Token 分组。 */
  jobExtractionTelemetryGroupId: string | null;
  draftResumeText: string;
  draftJobText: string;
  resumeStatus: ExtractionStatus;
  jobStatus: ExtractionStatus;
  resumeExtractionTokenTelemetry: AiTokenTelemetrySnapshot;
  jobExtractionTokenTelemetry: AiTokenTelemetrySnapshot;
  resumeExtractionPerformance: AiPerformanceMetrics | null;
  jobExtractionPerformance: AiPerformanceMetrics | null;
  resumeExtractionModel: string | null;
  jobExtractionModel: string | null;
  onDraftResumeTextChange: (text: string) => void;
  onDraftJobTextChange: (text: string) => void;
  onResumeChange: (resume: ResumeInfo | null) => void;
  onJobChange: (jobDescription: JobDescriptionInfo | null) => void;
  onStartResumeRawEdit: () => void;
  onStartJobRawEdit: () => void;
  onCancelResumeRawEdit: () => void;
  onCancelJobRawEdit: () => void;
  onSubmitResumeExtract: () => Promise<void>;
  onSubmitJobExtract: () => Promise<void>;
  onStopResumeExtract: () => void;
  onStopJobExtract: () => void;
  onStartResumeStructuredEdit: () => void;
  onStartJobStructuredEdit: () => void;
  onCancelResumeStructuredEdit: () => void;
  onCancelJobStructuredEdit: () => void;
  onSaveResumeStructuredEdit: (
    extractedInfo: Record<string, unknown>
  ) => Promise<void>;
  onSaveJobStructuredEdit: (
    extractedInfo: Record<string, unknown>
  ) => Promise<void>;
};

export const useInterviewContextSessionController = ({
  session,
  onUpdateSession,
  onUpdateSessionById,
}: UseInterviewContextSessionControllerInput): UseInterviewContextSessionControllerResult => {
  /** 已主动停止的请求身份，防止迟到结果修改新请求。 */
  const stoppedRequests = useRef(new Set<number>());
  const {
    sessionUiStateMap,
    contextOverrideMap,
    updateSessionUiState,
    applyContextOverride,
    persistContext,
    isCurrentRequest,
    nextRequestId,
    getSessionSnapshot,
  } = useInterviewContextSessionRegistry({
    session,
    onUpdateSession,
    onUpdateSessionById,
  });

  const currentContext = useMemo(() => {
    if (!session?.id) {
      return {} as InterviewContext;
    }
    return (
      contextOverrideMap[session.id] ??
      readInterviewContextFromMetadata(session.metadata)
    );
  }, [contextOverrideMap, session?.id, session?.metadata]);

  const currentUiState = session?.id
    ? (sessionUiStateMap[session.id] ?? createSessionUiState())
    : createSessionUiState();
  const resumeExtractionTokenTelemetry =
    currentContext.resume?.extractionTokenTelemetry ?? null;
  const jobExtractionTokenTelemetry =
    currentContext.jobDescription?.extractionTokenTelemetry ?? null;

  const projection = useMemo(
    () =>
      session?.id
        ? createSessionProjection({
            sessionId: session.id,
            context: currentContext,
            uiState: currentUiState,
          })
        : createSessionProjection({
            sessionId: '',
            context: {},
            uiState: createSessionUiState(),
          }),
    [currentContext, currentUiState, session?.id]
  );

  const {
    resume,
    jobDescription,
    compactSummary,
    draftResumeText,
    draftJobText,
    resumeStatus,
    jobStatus,
  } = projection;
  const isResumeRawEditing = currentUiState.isResumeRawEditing;
  const isJobRawEditing = currentUiState.isJobRawEditing;
  const isResumeStructuredEditing = currentUiState.isResumeStructuredEditing;
  const isJobStructuredEditing = currentUiState.isJobStructuredEditing;
  const resumeExtractionPerformance =
    currentUiState.resumePerformance ??
    currentContext.resume?.extractionPerformance ??
    null;
  const jobExtractionPerformance =
    currentUiState.jobPerformance ??
    currentContext.jobDescription?.extractionPerformance ??
    null;
  const resumeExtractionModel =
    currentUiState.resumeExtractionModel ??
    currentContext.resume?.extractionModel ??
    null;
  const jobExtractionModel =
    currentUiState.jobExtractionModel ??
    currentContext.jobDescription?.extractionModel ??
    null;

  const {
    onResumeFilesSelected,
    onJobFilesSelected,
    resumeDocumentImport,
    jobDocumentImport,
    onDraftResumeTextChange,
    onDraftJobTextChange,
    onResumeChange,
    onJobChange,
    onStartResumeRawEdit,
    onStartJobRawEdit,
    onCancelResumeRawEdit,
    onCancelJobRawEdit,
    onStartResumeStructuredEdit,
    onStartJobStructuredEdit,
    onCancelResumeStructuredEdit,
    onCancelJobStructuredEdit,
    onSaveResumeStructuredEdit,
    onSaveJobStructuredEdit,
  } = useInterviewContextDocumentImportBinding({
    sessionId: session?.id ?? null,
    currentContext,
    updateSessionUiState,
    applyContextOverride,
    persistContext,
  });

  const onSubmitResumeExtract = useCallback(async () => {
    if (!session?.id) {
      return;
    }
    await startInterviewContextSideExtraction({
      target: 'resume',
      sessionId: session.id,
      currentContext,
      currentTargetRequestId: currentUiState.activeResumeRequestId,
      draftText: draftResumeText,
      nextRequestId,
      isCurrentRequest,
      isStopped: requestId => stoppedRequests.current.has(requestId),
      updateSessionUiState,
      applyContextOverride,
      persistContext,
      notifyPersistenceError: () =>
        emitInterviewContextPersistenceNotification(
          getNotificationRuntime().center
        ),
      getSessionSnapshot,
      startResumeStream: startInterviewContextResumeExtractionStream,
      startJobStream: startInterviewContextJobExtractionStream,
      reportFailure: reportInterviewContextExtractionFailure,
      normalizeResumeInfo,
      normalizeJobDescriptionInfo,
    });
  }, [
    applyContextOverride,
    currentContext,
    currentUiState.activeResumeRequestId,
    draftResumeText,
    getSessionSnapshot,
    isCurrentRequest,
    nextRequestId,
    persistContext,
    session?.id,
    updateSessionUiState,
  ]);

  const onSubmitJobExtract = useCallback(async () => {
    if (!session?.id) {
      return;
    }
    await startInterviewContextSideExtraction({
      target: 'job',
      sessionId: session.id,
      currentContext,
      currentTargetRequestId: currentUiState.activeJobRequestId,
      draftText: draftJobText,
      nextRequestId,
      isCurrentRequest,
      isStopped: requestId => stoppedRequests.current.has(requestId),
      updateSessionUiState,
      applyContextOverride,
      persistContext,
      notifyPersistenceError: () =>
        emitInterviewContextPersistenceNotification(
          getNotificationRuntime().center
        ),
      getSessionSnapshot,
      startResumeStream: startInterviewContextResumeExtractionStream,
      startJobStream: startInterviewContextJobExtractionStream,
      reportFailure: reportInterviewContextExtractionFailure,
      normalizeResumeInfo,
      normalizeJobDescriptionInfo,
    });
  }, [
    applyContextOverride,
    currentContext,
    currentUiState.activeJobRequestId,
    draftJobText,
    getSessionSnapshot,
    isCurrentRequest,
    nextRequestId,
    persistContext,
    session?.id,
    updateSessionUiState,
  ]);

  const onStopResumeExtract = useCallback(() => {
    if (!session?.id) {
      return;
    }
    if (currentUiState.activeResumeRequestId !== null)
      stoppedRequests.current.add(currentUiState.activeResumeRequestId);
    stopInterviewContextExtractionStream(
      `interview-context-resume:${session.id}`
    );
    updateSessionUiState(session.id, current => ({
      ...current,
      resumeStatus: 'idle',
      activeResumeRequestId: null,
      activeResumeTelemetryGroupId: null,
      isResumeRawEditing: true,
    }));
  }, [session?.id, updateSessionUiState, currentUiState.activeResumeRequestId]);

  const onStopJobExtract = useCallback(() => {
    if (!session?.id) {
      return;
    }
    if (currentUiState.activeJobRequestId !== null)
      stoppedRequests.current.add(currentUiState.activeJobRequestId);
    stopInterviewContextExtractionStream(`interview-context-job:${session.id}`);
    updateSessionUiState(session.id, current => ({
      ...current,
      jobStatus: 'idle',
      activeJobRequestId: null,
      activeJobTelemetryGroupId: null,
      isJobRawEditing: true,
    }));
  }, [session?.id, updateSessionUiState, currentUiState.activeJobRequestId]);

  return {
    onResumeFilesSelected,
    onJobFilesSelected,
    resumeDocumentImport,
    jobDocumentImport,
    sessionId: session?.id ?? null,
    resume,
    jobDescription,
    compactSummary,
    isResumeRawEditing,
    isJobRawEditing,
    isResumeStructuredEditing,
    isJobStructuredEditing,
    activeResumeRequestId: currentUiState.activeResumeRequestId,
    activeJobRequestId: currentUiState.activeJobRequestId,
    lastResumeRequestId: currentUiState.lastResumeRequestId,
    lastJobRequestId: currentUiState.lastJobRequestId,
    resumeExtractionTelemetryGroupId:
      currentUiState.activeResumeTelemetryGroupId ??
      currentUiState.lastResumeTelemetryGroupId,
    jobExtractionTelemetryGroupId:
      currentUiState.activeJobTelemetryGroupId ??
      currentUiState.lastJobTelemetryGroupId,
    draftResumeText,
    draftJobText,
    resumeStatus,
    jobStatus,
    resumeExtractionTokenTelemetry,
    jobExtractionTokenTelemetry,
    resumeExtractionPerformance,
    jobExtractionPerformance,
    resumeExtractionModel,
    jobExtractionModel,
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
  };
};
