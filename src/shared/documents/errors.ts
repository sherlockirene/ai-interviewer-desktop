// 中文：文档解析的有限错误码，可跨 Worker 边界序列化。
import type { AppErrorCode } from 'shared/appError';

/** 中文：解析失败的可翻译原因，不包含底层库的敏感错误文本。 */
export type DocumentErrorReason =
  | 'document_format_unsupported'
  | 'document_format_mismatch'
  | 'document_file_too_large'
  | 'document_page_limit_exceeded'
  | 'document_encoding_required'
  | 'document_corrupted'
  | 'document_encrypted'
  | 'document_cancelled'
  | 'document_timeout';

/** 中文：保留 Error 行为，同时符合现有 AppError 映射所需字段。 */
export class DocumentParseError extends Error {
  /** 中文：供已有通知契约使用的应用错误类别。 */
  readonly code: AppErrorCode;
  /** 中文：稳定的文档错误原因。 */
  readonly reason: DocumentErrorReason;

  /** 中文：根据有限原因创建错误，避免暴露文件正文或解码器内部信息。 */
  constructor(reason: DocumentErrorReason) {
    super(reason);
    this.name = 'DocumentParseError';
    this.reason = reason;
    this.code = reason === 'document_timeout' ? 'timeout' : 'fatal';
  }
}

/** 中文：在异步边界前后检查取消，禁止迟到结果继续提交。 */
export const throwIfDocumentCancelled = (signal?: AbortSignal): void => {
  if (signal?.aborted) throw new DocumentParseError('document_cancelled');
};
