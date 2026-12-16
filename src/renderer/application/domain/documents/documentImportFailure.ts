// 中文：将解析器错误收敛为安全原因码，并统一发送现有通知。
import type { DocumentImportState } from './documentImportTypes';

/** 中文：只保留已知错误对象中的有限原因，不向 UI 暴露原始错误。 */
export const getDocumentImportFailureReason = (
  /** 中文：解析线程、OCR 或本机读取返回的错误。 */ error: unknown
): string =>
  error && typeof error === 'object' && 'reason' in error
    ? String(error.reason)
    : 'document_corrupted';

/** 中文：更新失败阶段并将原因交给唯一通知中心。 */
export const reportDocumentImportFailure = (
  /** 中文：映射后的有限失败原因。 */ reason: string,
  /** 中文：共享任务的状态投影函数。 */ update: (
    patch: Partial<DocumentImportState>
  ) => void,
  /** 中文：通知中心适配函数。 */ notify: (reason: string) => void
): void => {
  update({ phase: 'failed', errorReason: reason });
  notify(reason);
};
