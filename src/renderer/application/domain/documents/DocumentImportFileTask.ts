// 中文：文件读取和解析共用身份门禁，读取 IO 本身不拥有业务目标。
import { DOCUMENT_IMPORT_POLICY } from 'shared/documents/policy';
import { createDocumentImportTask } from './DocumentImportTask';
import type {
  DocumentImportFileDependencies,
  DocumentImportFileLike,
  DocumentImportFileTask,
  DocumentImportState,
} from './documentImportTypes';

/** 中文：把浏览器 File 读取接到共享任务；旧文件的迟到读取不能重启解析。 */
export const createDocumentImportFileTask = (
  /** 中文：共享解析/OCR/提交能力；不向 UI 暴露 Provider。 */ dependencies: DocumentImportFileDependencies
): DocumentImportFileTask => {
  const task = createDocumentImportTask(dependencies);
  let sequence = 0;
  let file: DocumentImportFileLike | undefined;
  let readingState: DocumentImportState | undefined;
  const listeners = new Set<() => void>();
  const emit = () => {
    for (const listener of listeners) listener();
  };
  task.subscribe(emit);
  const stop = () => {
    sequence += 1;
    readingState = undefined;
    task.invalidate();
  };
  const startFile = async (value: DocumentImportFileLike) => {
    stop();
    const id = sequence;
    file = value;
    readingState = { phase: 'validating', fileName: value.name };
    emit();
    const fail = (reason: string) => {
      readingState = {
        phase: 'failed',
        fileName: value.name,
        errorReason: reason,
      };
      dependencies.notify(reason);
      emit();
    };
    if (value.size > DOCUMENT_IMPORT_POLICY.maxFileBytes) {
      fail('document_file_too_large');
      return;
    }
    try {
      const input = await dependencies.readFile(value);
      if (id !== sequence) return;
      readingState = undefined;
      await task.start(input);
    } catch {
      if (id === sequence) fail('document_read_failed');
    }
  };
  return {
    ...task,
    startFile,
    getState: () => readingState ?? task.getState(),
    subscribe: listener => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    cancel: stop,
    invalidate: stop,
    remove: () => {
      sequence += 1;
      file = undefined;
      readingState = undefined;
      task.remove();
      emit();
    },
    retry: async encoding => {
      if (readingState?.phase === 'failed' && file) await startFile(file);
      else await task.retry(encoding);
    },
  };
};
