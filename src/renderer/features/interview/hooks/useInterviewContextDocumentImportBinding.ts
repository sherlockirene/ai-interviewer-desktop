// 中文：将中立文件导入接入已有会话草稿、编辑动作与持久化，控制器只保留组合接线。
import { useCallback, useRef } from 'react';
import { emitInterviewContextPersistenceNotification } from 'renderer/application/domain/interview/InterviewContextNotificationBridge';
import {
  createDocumentImportRuntime,
  notifyDocumentImport,
} from 'renderer/application/runtime/bootstrap/documentImportRuntime';
import { getNotificationRuntime } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import type { InterviewContext } from 'shared/interview-context/types';
import { useInterviewContextDocumentImport } from './useInterviewContextDocumentImport';
import type {
  InterviewContextDocumentImportDependencies,
  InterviewContextDocumentSlot,
} from './useInterviewContextDocumentImport';
import { useInterviewContextSessionEditActions } from './useInterviewContextSessionEditActions';

const DOCUMENT_IMPORT_DEPENDENCIES: InterviewContextDocumentImportDependencies =
  {
    createTask: ({ onReady }) => createDocumentImportRuntime({ onReady }),
    notify: notifyDocumentImport,
  };

/** 中文：沿用原有编辑动作输入，只增加持久化提交前后的可撤销门禁。 */
export type InterviewContextDocumentImportBindingInput = Omit<
  Parameters<typeof useInterviewContextSessionEditActions>[0],
  'persistContext'
> & {
  /** 中文：用户编辑后，尚未派发的保存和 await 后投影都必须被拒绝。 */
  persistContext: (
    sessionId: string,
    context: InterviewContext,
    nextTitle?: string | null,
    canCommit?: () => boolean
  ) => Promise<boolean>;
};

/** 中文：复用原编辑动作并使被编辑槽位的旧文件任务失效。 */
export const useInterviewContextDocumentImportBinding = (
  /** 中文：当前会话上下文、既有编辑状态和持久化回调。 */
  input: InterviewContextDocumentImportBindingInput
) => {
  const {
    sessionId,
    currentContext,
    persistContext,
    applyContextOverride,
    updateSessionUiState,
  } = input;
  const latestContext = useRef({ sessionId, context: currentContext });
  if (latestContext.current.sessionId !== sessionId) {
    latestContext.current = { sessionId, context: currentContext };
  } else {
    latestContext.current.context = currentContext;
  }
  /** 中文：会话各自排队，旧会话的保存不会阻塞当前会话。 */
  const sessionPersistenceQueues = useRef(new Map<string, Promise<void>>());
  const edits = useInterviewContextSessionEditActions(input);

  const consume = useCallback(
    (
      slot: InterviewContextDocumentSlot,
      text: string,
      canCommit: () => boolean
    ): Promise<void> => {
      if (!sessionId || !canCommit()) return Promise.resolve();
      const previous =
        sessionPersistenceQueues.current.get(sessionId) ?? Promise.resolve();
      const scheduled = previous.then(async () => {
        // 中文：等待排队期间可能已切换会话或使该导入失效。
        if (!canCommit()) return;
        const latest = latestContext.current;
        if (latest.sessionId !== sessionId) return;
        const context = latest.context;
        const key = slot === 'resume' ? 'resume' : 'jobDescription';
        const nextContext: InterviewContext = {
          ...context,
          [key]: { ...context[key], rawText: text },
        };
        const saved = await persistContext(
          sessionId,
          nextContext,
          undefined,
          canCommit
        );
        // 中文：await 后复查门禁；已派发的 IPC 写入无法撤回。
        if (!canCommit() || latestContext.current.sessionId !== sessionId) {
          return;
        }
        if (!saved) {
          emitInterviewContextPersistenceNotification(
            getNotificationRuntime().center
          );
          return;
        }
        latestContext.current.context = nextContext;
        applyContextOverride(sessionId, nextContext);
        updateSessionUiState(sessionId, current => ({
          ...current,
          ...(slot === 'resume'
            ? { draftResumeText: text, isResumeRawEditing: true }
            : { draftJobText: text, isJobRawEditing: true }),
        }));
      });
      // 中文：无论前次保存结果如何，都释放队列供下一份任务继续。
      const settled = scheduled.then(
        () => undefined,
        () => undefined
      );
      sessionPersistenceQueues.current.set(sessionId, settled);
      void settled.then(() => {
        if (sessionPersistenceQueues.current.get(sessionId) === settled) {
          sessionPersistenceQueues.current.delete(sessionId);
        }
      });
      return scheduled;
    },
    [sessionId, persistContext, applyContextOverride, updateSessionUiState]
  );
  const onImportResume = useCallback(
    (text: string, canCommit: () => boolean) =>
      consume('resume', text, canCommit),
    [consume]
  );
  const onImportJob = useCallback(
    (text: string, canCommit: () => boolean) => consume('job', text, canCommit),
    [consume]
  );
  const documentImport = useInterviewContextDocumentImport({
    sessionId,
    onImportResume,
    onImportJob,
    deps: DOCUMENT_IMPORT_DEPENDENCIES,
  });
  const { invalidateResumeImport, invalidateJobImport } = documentImport;
  const onDraftResumeTextChange = useCallback(
    (text: string) => {
      invalidateResumeImport();
      edits.onDraftResumeTextChange(text);
    },
    [invalidateResumeImport, edits.onDraftResumeTextChange]
  );
  const onDraftJobTextChange = useCallback(
    (text: string) => {
      invalidateJobImport();
      edits.onDraftJobTextChange(text);
    },
    [invalidateJobImport, edits.onDraftJobTextChange]
  );
  const onResumeChange = useCallback(
    (...args: Parameters<typeof edits.onResumeChange>) => {
      invalidateResumeImport();
      edits.onResumeChange(...args);
    },
    [invalidateResumeImport, edits.onResumeChange]
  );
  const onJobChange = useCallback(
    (...args: Parameters<typeof edits.onJobChange>) => {
      invalidateJobImport();
      edits.onJobChange(...args);
    },
    [invalidateJobImport, edits.onJobChange]
  );
  const onCancelResumeRawEdit = useCallback(() => {
    invalidateResumeImport();
    edits.onCancelResumeRawEdit();
  }, [invalidateResumeImport, edits.onCancelResumeRawEdit]);
  const onCancelJobRawEdit = useCallback(() => {
    invalidateJobImport();
    edits.onCancelJobRawEdit();
  }, [invalidateJobImport, edits.onCancelJobRawEdit]);
  const onSaveResumeStructuredEdit = useCallback(
    async (...args: Parameters<typeof edits.onSaveResumeStructuredEdit>) => {
      invalidateResumeImport();
      await edits.onSaveResumeStructuredEdit(...args);
    },
    [invalidateResumeImport, edits.onSaveResumeStructuredEdit]
  );
  const onSaveJobStructuredEdit = useCallback(
    async (...args: Parameters<typeof edits.onSaveJobStructuredEdit>) => {
      invalidateJobImport();
      await edits.onSaveJobStructuredEdit(...args);
    },
    [invalidateJobImport, edits.onSaveJobStructuredEdit]
  );

  return {
    ...edits,
    ...documentImport,
    onDraftResumeTextChange,
    onDraftJobTextChange,
    onResumeChange,
    onJobChange,
    onCancelResumeRawEdit,
    onCancelJobRawEdit,
    onSaveResumeStructuredEdit,
    onSaveJobStructuredEdit,
  };
};
