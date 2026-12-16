import { DOCUMENT_IMPORT_POLICY } from 'shared/documents/policy';
// 中文：解析 Worker 传输适配，仅管理 IO 和线程生命周期，不持有导入业务状态。
import type {
  DocumentExtraction,
  DocumentInput,
  DocumentParseOptions,
} from 'shared/documents/types';
import type { OcrImageInput } from 'shared/ocr/types';

/** 中文：跨线程返回的成功值或有限错误。 */
interface WorkerReply {
  /** 中文：请求序号，过滤已完成或已取消的迟到响应。 */ id: number;
  /** 中文：格式解析或页面位图。 */ value?: DocumentExtraction | OcrImageInput;
  /** 中文：不包含文档正文的标准错误。 */ error?: {
    code: string;
    reason: string;
  };
}
/** 中文：解析线程使用的最小传输能力，生产由浏览器 Worker 实现。 */
export interface DocumentWorkerPort {
  /** 中文：接收解析响应。 */ onmessage:
    | ((event: { data: WorkerReply }) => void)
    | null;
  /** 中文：接收线程崩溃。 */ onerror: ((event: unknown) => void) | null;
  /** 中文：发送序列化请求。 */ postMessage(message: unknown): void;
  /** 中文：立即终止解析线程，释放文档与位图。 */ terminate(): void;
}
/** 中文：安全的解析诊断只记录阶段、操作和有限原因，不包含文档内容或路径。 */
export interface DocumentParserDiagnostic {
  /** 中文：错误发生的解析生命周期阶段。 */
  stage:
    | 'worker_runtime_error'
    | 'worker_response_error'
    | 'request_timeout'
    | 'request_dispatch_error';
  /** 中文：失败时正在执行的解析或页面渲染操作。 */
  operation: 'parse' | 'render';
  /** 中文：当前解析会话分配的请求序号。 */
  requestId: number;
  /** 中文：白名单错误类别，不保存底层异常文本。 */
  reason: string;
}
/** 中文：一个文件的隔离解析会话，调用方须在预览提交或取消时销毁。 */
export interface DocumentParserSession {
  /** 中文：解析文件；选项中的信号真实终止线程。 */
  parse(
    input: DocumentInput,
    options?: DocumentParseOptions
  ): Promise<DocumentExtraction>;
  /** 中文：按需逐页生成有界 OCR 位图，避免同时保留全部页。 */
  renderPage(
    pageNumber: number,
    options?: { signal?: AbortSignal }
  ): Promise<OcrImageInput>;
  /** 中文：终止线程和所有未完成操作；可重复调用。 */ dispose(): void;
}
/** 中文：隔离会话的 IO 配置。 */
export interface DocumentParserClientOptions {
  /** 中文：线程构造器，测试替换传输而不替换格式解析。 */ createWorker: () => DocumentWorkerPort;
  /** 中文：单次 IO 超时预算，默认完整文档十分钟。 */ timeoutMs?: number;
  /** 中文：可选诊断出口；调用方不得将文件名、路径或正文写入日志。 */
  onDiagnostic?: (event: DocumentParserDiagnostic) => void;
}
/** 中文：创建一个可取消、可超时销毁的解析线程会话。 */
export const createDocumentParserSession = (
  /** 中文：生产或测试注入的线程能力。 */ options: DocumentParserClientOptions
): DocumentParserSession => {
  const worker = options.createWorker();
  const reportDiagnostic = (event: DocumentParserDiagnostic) => {
    try {
      options.onDiagnostic?.(event);
    } catch {
      // 中文：诊断日志失败不能中断用户的文档解析。
    }
  };
  let sequence = 0;
  let closed = false;
  const pending = new Map<
    number,
    {
      resolve: (value: unknown) => void;
      reject: (error: unknown) => void;
      cleanup: () => void;
      operation: 'parse' | 'render';
    }
  >();
  const error = (reason: string) =>
    Object.assign(new Error(reason), {
      code: reason === 'document_timeout' ? 'timeout' : 'fatal',
      reason,
    });
  const close = (reason: string) => {
    if (closed) return;
    closed = true;
    worker.terminate();
    for (const item of pending.values()) {
      item.cleanup();
      item.reject(error(reason));
    }
    pending.clear();
  };
  worker.onmessage = ({ data }) => {
    const item = pending.get(data.id);
    if (!item) return;
    pending.delete(data.id);
    item.cleanup();
    if (data.error) {
      reportDiagnostic({
        stage: 'worker_response_error',
        operation: item.operation,
        requestId: data.id,
        reason: /^[a-z0-9_]{1,64}$/i.test(data.error.reason)
          ? data.error.reason
          : 'unknown_worker_reason',
      });
      item.reject(Object.assign(new Error(data.error.reason), data.error));
    } else item.resolve(data.value);
  };
  worker.onerror = () => {
    for (const [requestId, item] of pending) {
      reportDiagnostic({
        stage: 'worker_runtime_error',
        operation: item.operation,
        requestId,
        reason: 'worker_error',
      });
    }
    close('document_corrupted');
  };
  const send = <T>(
    message: Record<string, unknown>,
    signal?: AbortSignal
  ): Promise<T> => {
    if (closed || signal?.aborted) {
      if (signal?.aborted) close('document_cancelled');
      return Promise.reject(error('document_cancelled'));
    }
    const operation: 'parse' | 'render' =
      message.kind === 'render' ? 'render' : 'parse';
    return new Promise<T>((resolve, reject) => {
      const id = ++sequence;
      const abort = () => close('document_cancelled');
      const timer = setTimeout(() => {
        reportDiagnostic({
          stage: 'request_timeout',
          operation,
          requestId: id,
          reason: 'document_timeout',
        });
        close('document_timeout');
      }, options.timeoutMs ?? DOCUMENT_IMPORT_POLICY.taskTimeoutMs);
      signal?.addEventListener('abort', abort, { once: true });
      pending.set(id, {
        resolve: value => resolve(value as T),
        reject,
        operation,
        cleanup: () => {
          clearTimeout(timer);
          signal?.removeEventListener('abort', abort);
        },
      });
      try {
        worker.postMessage({ id, ...message });
      } catch {
        reportDiagnostic({
          stage: 'request_dispatch_error',
          operation,
          requestId: id,
          reason: 'post_message_failed',
        });
        close('document_corrupted');
      }
    });
  };
  return {
    parse: (input, parseOptions = {}) => {
      const { signal, ...serializable } = parseOptions;
      return send({ kind: 'parse', input, options: serializable }, signal);
    },
    renderPage: (pageNumber, renderOptions = {}) =>
      send({ kind: 'render', pageNumber }, renderOptions.signal),
    dispose: () => close('document_cancelled'),
  };
};

export { normalizeDocumentImage } from './documentRaster';
