// 中文：解析 Worker 只处理文件 IO；请求串行执行，不保存业务导入状态。
import { extractDocument } from 'lib/file/documentExtraction';
import {
  type DocumentErrorReason,
  DocumentParseError,
} from 'shared/documents/errors';
import type {
  DocumentExtraction,
  DocumentInput,
  DocumentParseOptions,
} from 'shared/documents/types';
import type { OcrImageInput } from 'shared/ocr/types';
import {
  type DocumentPageRenderer,
  createDocumentPageRenderer,
} from './documentPageRenderer';

/** 中文：主线程发送的可序列化请求，不跨线程发送 AbortSignal。 */
export type DocumentWorkerRequest =
  | {
      /** 中文：客户端分配的请求序号，用于匹配响应。 */
      id: number;
      /** 中文：解析原始文件的操作类型。 */
      kind: 'parse';
      /** 中文：文件名、MIME 声明与原始字节。 */
      input: DocumentInput;
      /** 中文：可序列化解析参数，由基础设施注入本地资源基址。 */
      options?: DocumentParseOptions;
    }
  | {
      /** 中文：客户端分配的请求序号，用于匹配响应。 */
      id: number;
      /** 中文：为当前文件生成单页 OCR 位图的操作类型。 */
      kind: 'render';
      /** 中文：从 1 开始的目标页号。 */
      pageNumber: number;
    };

/** 中文：线程响应只包含当前请求结果或有限错误，不透传内部消息。 */
interface WorkerResponse {
  /** 中文：与客户端请求一致的序号。 */
  id: number;
  /** 中文：解析结果或当前页的有界 OCR 位图。 */
  value?: DocumentExtraction | OcrImageInput;
  /** 中文：供已有错误映射使用的有限字段。 */
  error?: {
    /** 中文：文档错误原因，不包含正文或底层库消息。 */
    reason: DocumentErrorReason;
    /** 中文：应用错误类别。 */
    code: string;
  };
}

/** 中文：请求处理所需的三类 IO，不持有业务目标或提交状态。 */
interface WorkerHandlerDependencies {
  /** 中文：业务中立的真实文件解析入口。 */
  parse: typeof extractDocument;
  /** 中文：当前文件的延迟页面渲染与资源释放能力。 */
  renderer: DocumentPageRenderer;
  /** 中文：将安全响应交回创建该线程的客户端。 */
  postMessage(response: WorkerResponse): void;
}

const ERROR_REASONS = new Set<DocumentErrorReason>([
  'document_format_unsupported',
  'document_format_mismatch',
  'document_file_too_large',
  'document_page_limit_exceeded',
  'document_encoding_required',
  'document_corrupted',
  'document_encrypted',
  'document_cancelled',
  'document_timeout',
]);

/** 中文：仅保留白名单原因码，未知库错误统一映射为文档损坏。 */
const publicError = (error: unknown): DocumentParseError => {
  const reason =
    typeof error === 'object' && error !== null && 'reason' in error
      ? error.reason
      : undefined;
  return new DocumentParseError(
    typeof reason === 'string' &&
      ERROR_REASONS.has(reason as DocumentErrorReason)
      ? (reason as DocumentErrorReason)
      : 'document_corrupted'
  );
};

/**
 * 中文：创建请求处理器；依赖仅代表解析、页面渲染和线程回复 IO。
 * @param dependencies 真实生产 IO 或测试注入的等价 IO。
 */
export const createDocumentWorkerHandler = (
  dependencies: WorkerHandlerDependencies
) => {
  let queue = Promise.resolve();
  /**
   * 中文：将单个可序列化请求加入串行队列，避免文件切换和渲染交错。
   * @param request 带客户端序号的解析或单页渲染请求。
   */
  const handle = (request: DocumentWorkerRequest): Promise<void> => {
    const execution = queue.then(async () => {
      try {
        if (request.kind === 'parse') {
          const value = await dependencies.parse(
            request.input,
            request.options
          );
          await dependencies.renderer.setInput(request.input, request.options);
          dependencies.postMessage({ id: request.id, value });
        } else {
          const value = await dependencies.renderer.renderPage(
            request.pageNumber
          );
          dependencies.postMessage({ id: request.id, value });
        }
      } catch (error) {
        const normalized = publicError(error);
        dependencies.postMessage({
          id: request.id,
          error: { reason: normalized.reason, code: normalized.code },
        });
      }
    });
    queue = execution.catch(() => undefined);
    return execution;
  };
  return { handle, dispose: () => dependencies.renderer.dispose() };
};

// 中文：Node 单测只调用工厂；真正的浏览器 Worker 在自身作用域绑定消息。
if (typeof document === 'undefined' && typeof self !== 'undefined') {
  const scope = self as unknown as {
    /** 中文：向主线程发送当前请求的响应。 */
    postMessage(response: WorkerResponse): void;
    /** 中文：接收客户端请求；事件 data 是唯一跨线程输入。 */
    onmessage: ((event: { data: DocumentWorkerRequest }) => void) | null;
  };
  const handler = createDocumentWorkerHandler({
    parse: extractDocument,
    renderer: createDocumentPageRenderer(),
    postMessage: response => scope.postMessage(response),
  });
  scope.onmessage = event => {
    void handler.handle(event.data).catch(error => {
      const normalized = publicError(error);
      scope.postMessage({
        id: event.data.id,
        error: { reason: normalized.reason, code: normalized.code },
      });
    });
  };
}
