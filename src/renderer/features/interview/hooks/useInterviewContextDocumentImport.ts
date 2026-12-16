// 中文：将 Application 文档任务适配为会话简历与岗位的展示状态及业务回调。
import { useCallback, useEffect, useRef, useState } from 'react';
import type { DocumentImportFileTask } from 'renderer/application/domain/documents/documentImportTypes';
import { projectDocumentImportViewState } from 'renderer/application/domain/documents/projectDocumentImportViewState';
import { registerSessionDocumentTask } from 'renderer/application/domain/documents/sessionDocumentTasks';
import type { DocumentExtraction } from 'shared/documents/types';
import type {
  ContextDocumentImportState,
  DocumentImportControl,
} from '../ui/interviewContext/contextDocumentImportTypes';

/** 中文：资料槽位的稳定身份，任务之间不能共享写回目标。 */
export type InterviewContextDocumentSlot = 'resume' | 'job';

/** 中文：Application 运行时创建一个会话资料槽位所需的参数。 */
export interface InterviewContextDocumentTaskOptions {
  /** 中文：当前会话的稳定身份。 */
  sessionId: string;
  /** 中文：简历或岗位的独立目标槽位。 */
  slot: InterviewContextDocumentSlot;
  /** 中文：规范化结果提交时必须继续校验的业务交付回调。 */
  onReady: (
    document: DocumentExtraction,
    canCommit: () => boolean
  ) => void | Promise<void>;
}

/** 中文：hook 只依赖任务工厂和安全错误反馈，不读取文件或调用 Provider。 */
export interface InterviewContextDocumentImportDependencies {
  /** 中文：创建绑定目标的 Application 文件任务，真实 IO 由运行时注入。 */
  createTask: (
    options: InterviewContextDocumentTaskOptions
  ) => DocumentImportFileTask;
  /** 中文：把有限文件选择原因交给已有通知中心。 */
  notify: (reason: string) => void;
}

/** 中文：会话资料导入适配器的输入，草稿写回继续使用现有持久化边界。 */
export interface UseInterviewContextDocumentImportInput {
  /** 中文：当前选中的会话；没有会话时不创建文件任务。 */
  sessionId: string | null;
  /** 中文：写入简历原稿，异步提交前仍须检查门禁。 */
  onImportResume: (text: string, canCommit: () => boolean) => Promise<void>;
  /** 中文：写入岗位原稿，异步提交前仍须检查门禁。 */
  onImportJob: (text: string, canCommit: () => boolean) => Promise<void>;
  /** 中文：可替换的 Application 运行时能力，便于确定性测试。 */
  deps: InterviewContextDocumentImportDependencies;
}

/** 中文：页面可消费的独立导入快照和用户动作，不暴露底层解析任务。 */
export interface UseInterviewContextDocumentImportResult {
  /** 中文：简历文件的独立状态条和恢复动作。 */
  resumeDocumentImport: DocumentImportControl;
  /** 中文：岗位文件的独立状态条和恢复动作。 */
  jobDocumentImport: DocumentImportControl;
  /** 中文：简历选择或拖入的完整文件列表。 */
  onResumeFilesSelected: (files: File[]) => void;
  /** 中文：岗位选择或拖入的完整文件列表。 */
  onJobFilesSelected: (files: File[]) => void;
  /** 中文：手工修改简历后使旧导入失效。 */
  invalidateResumeImport: () => void;
  /** 中文：手工修改岗位后使旧导入失效。 */
  invalidateJobImport: () => void;
}

/** 中文：当前已挂载的 Application 实例，不能被其他会话的旧事件访问。 */
interface AttachedDocumentTasks {
  /** 中文：两个资料任务共同所属的会话。 */
  sessionId: string;
  /** 中文：每个资料槽位独立拥有的 Application 任务。 */
  tasks: Record<InterviewContextDocumentSlot, DocumentImportFileTask>;
}

/** 中文：hook 只订阅安全的显示投影，不将规范化正文加入 UI 状态。 */
interface DocumentTaskSnapshots {
  /** 中文：当前显示快照所属的会话。 */
  sessionId: string | null;
  /** 中文：简历导入的安全展示投影。 */
  resume: ContextDocumentImportState;
  /** 中文：岗位导入的安全展示投影。 */
  job: ContextDocumentImportState;
}

const IDLE_IMPORT: ContextDocumentImportState = { phase: 'idle' };

/** 中文：去掉正文结果，只向页面传递文件短状态和页数。 */
const projectDocumentTask = (
  /** 中文：Application 持有的真实文件任务。 */
  task: DocumentImportFileTask
): ContextDocumentImportState => {
  return projectDocumentImportViewState(task.getState());
};

/** 中文：生命周期在 effect 中创建，兼容 StrictMode 销毁后重新挂载。 */
export const useInterviewContextDocumentImport = (
  /** 中文：会话、草稿消费边界与运行时依赖。 */
  input: UseInterviewContextDocumentImportInput
): UseInterviewContextDocumentImportResult => {
  const { sessionId, deps } = input;
  const inputRef = useRef(input);
  inputRef.current = input;
  const attachedRef = useRef<AttachedDocumentTasks | null>(null);
  /** 中文：仅保存已交付文件的无正文展示快照，按会话和资料槽位隔离。 */
  const completedSnapshotsRef = useRef(
    new Map<
      string,
      Partial<Record<InterviewContextDocumentSlot, ContextDocumentImportState>>
    >()
  );
  const [snapshots, setSnapshots] = useState<DocumentTaskSnapshots>({
    sessionId: null,
    resume: IDLE_IMPORT,
    job: IDLE_IMPORT,
  });

  useEffect(() => {
    if (!sessionId) {
      setSnapshots({ sessionId: null, resume: IDLE_IMPORT, job: IDLE_IMPORT });
      return;
    }
    let active = true;
    const isAttached = () => active && inputRef.current.sessionId === sessionId;
    const createSlot = (slot: InterviewContextDocumentSlot) =>
      deps.createTask({
        sessionId,
        slot,
        onReady: async (document, canCommit) => {
          const canWrite = () => isAttached() && canCommit();
          if (!canWrite()) return;
          const consume =
            slot === 'resume'
              ? inputRef.current.onImportResume
              : inputRef.current.onImportJob;
          await consume(document.text, canWrite);
          if (!canWrite()) return;
          const snapshot = projectDocumentTask(attached.tasks[slot]);
          const previous = completedSnapshotsRef.current.get(sessionId) ?? {};
          completedSnapshotsRef.current.set(sessionId, {
            ...previous,
            [slot]: { ...snapshot, canReRecognizePages: false },
          });
        },
      });
    const attached: AttachedDocumentTasks = {
      sessionId,
      tasks: { resume: createSlot('resume'), job: createSlot('job') },
    };
    const unregisterTarget = registerSessionDocumentTask(sessionId, () => {
      attached.tasks.resume.invalidate();
      attached.tasks.job.invalidate();
    });
    attachedRef.current = attached;
    const update = (slot: InterviewContextDocumentSlot) => {
      if (!isAttached() || attachedRef.current !== attached) return;
      const next = projectDocumentTask(attached.tasks[slot]);
      setSnapshots(current => ({ ...current, sessionId, [slot]: next }));
    };
    const unsubscribeResume = attached.tasks.resume.subscribe(() =>
      update('resume')
    );
    const unsubscribeJob = attached.tasks.job.subscribe(() => update('job'));
    setSnapshots({
      sessionId,
      resume:
        completedSnapshotsRef.current.get(sessionId)?.resume ??
        projectDocumentTask(attached.tasks.resume),
      job:
        completedSnapshotsRef.current.get(sessionId)?.job ??
        projectDocumentTask(attached.tasks.job),
    });

    return () => {
      active = false;
      unregisterTarget();
      unsubscribeResume();
      unsubscribeJob();
      attached.tasks.resume.invalidate();
      attached.tasks.job.invalidate();
      if (attachedRef.current === attached) attachedRef.current = null;
    };
  }, [sessionId, deps.createTask]);

  const getTask = useCallback(
    (slot: InterviewContextDocumentSlot) => {
      const attached = attachedRef.current;
      return sessionId &&
        attached?.sessionId === sessionId &&
        inputRef.current.sessionId === sessionId
        ? attached.tasks[slot]
        : undefined;
    },
    [sessionId]
  );

  const selectFiles = useCallback(
    (slot: InterviewContextDocumentSlot, files: File[]) => {
      const task = getTask(slot);
      if (!task || !files.length) return;
      const previous = completedSnapshotsRef.current.get(sessionId!);
      if (previous)
        completedSnapshotsRef.current.set(sessionId!, {
          ...previous,
          [slot]: undefined,
        });
      if (files.length !== 1) {
        task.invalidate();
        inputRef.current.deps.notify('document_file_count_exceeded');
        return;
      }
      void task.startFile(files[0]);
    },
    [getTask, sessionId]
  );
  const onResumeFilesSelected = useCallback(
    (files: File[]) => selectFiles('resume', files),
    [selectFiles]
  );
  const onJobFilesSelected = useCallback(
    (files: File[]) => selectFiles('job', files),
    [selectFiles]
  );
  const clearSavedSnapshot = useCallback(
    (slot: InterviewContextDocumentSlot) => {
      if (!sessionId) return;
      const previous = completedSnapshotsRef.current.get(sessionId);
      if (previous)
        completedSnapshotsRef.current.set(sessionId, {
          ...previous,
          [slot]: undefined,
        });
    },
    [sessionId]
  );
  const invalidateResumeImport = useCallback(() => {
    clearSavedSnapshot('resume');
    getTask('resume')?.invalidate();
  }, [clearSavedSnapshot, getTask]);
  const invalidateJobImport = useCallback(() => {
    clearSavedSnapshot('job');
    getTask('job')?.invalidate();
  }, [clearSavedSnapshot, getTask]);

  const control = (
    slot: InterviewContextDocumentSlot
  ): DocumentImportControl => ({
    state: snapshots.sessionId === sessionId ? snapshots[slot] : IDLE_IMPORT,
    onCancelImport: () => getTask(slot)?.cancel(),
    onPauseImport: () => getTask(slot)?.pause(),
    onResumeImport: () => {
      void getTask(slot)?.resume();
    },
    onRemoveImport: () => {
      clearSavedSnapshot(slot);
      getTask(slot)?.remove();
      setSnapshots(current => ({ ...current, [slot]: IDLE_IMPORT }));
    },
    onRetryImport: () => {
      void getTask(slot)?.retry();
    },
    onAcceptPartial: () => {
      void getTask(slot)?.acceptPartial();
    },
    onEncodingChange: encoding => {
      void getTask(slot)?.retry(encoding);
    },
    onContinueOcr: () => {
      void getTask(slot)?.continueOcr();
    },
    onRequestOcrPages: pageRange => {
      void getTask(slot)?.requestOcrPages(pageRange);
    },
  });

  return {
    resumeDocumentImport: control('resume'),
    jobDocumentImport: control('job'),
    onResumeFilesSelected,
    onJobFilesSelected,
    invalidateResumeImport,
    invalidateJobImport,
  };
};
