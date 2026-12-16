import type { DocumentParserSession } from 'renderer/infrastructure/documents/documentParserClient';
// 中文：三业务入口共用的文档任务状态及 IO 依赖。
import type { DocumentExtraction, DocumentInput } from 'shared/documents/types';
import type { OcrCapabilityRoute } from 'shared/ocr/capabilityRoute';
import type { OcrRecognitionRequest, OcrResult } from 'shared/ocr/types';
/** 中文：导入阶段；OCR 配置/收费确认期间不会发起识别。 */
export type DocumentImportPhase =
  | 'idle'
  | 'validating'
  | 'parsing'
  | 'waiting_ocr'
  | 'ocr'
  | 'preview'
  | 'partial'
  | 'failed'
  | 'cancelled'
  | 'paused';
/** 中文：可供 UI 投影的共享任务快照，全文只从 document 消费。 */
export interface DocumentImportState {
  /** 中文：当前阶段。 */ phase: DocumentImportPhase;
  /** 中文：当前文件名。 */ fileName?: string;
  /** 中文：规范化文档，失败时保留已成功的页面。 */ document?: DocumentExtraction;
  /** 中文：已处理页面数。 */ completedPages?: number;
  /** 中文：文档总页数。 */ totalPages?: number;
  /** 中文：明确失败的页号，不包含文本页和空白页。 */ failedPages?: number[];
  /** 中文：本轮 OCR 的目标页号；暂停恢复保持不变，失败页重试重新确定。 */
  ocrTargetPages?: number[];
  /** 中文：有限错误原因，展示由现有通知中心负责。 */ errorReason?: string;
  /** 中文：用户明确选择的文本编码。 */ encoding?: 'utf-8' | 'gb18030';
  /** 中文：开始 OCR 前展示的来源，不替代冻结执行路由。 */ ocrSource?: OcrCapabilityRoute['source'];
  /** 中文：当前 OCR Provider 标识。 */ ocrProviderName?: string;
  /** 中文：当前 OCR 模型公开标识。 */ ocrModelName?: string;
  /** 中文：当前仍持有 PDF 原始字节且可重建解析器时允许按页重识别。 */
  canReRecognizePages?: boolean;
  /** 中文：暂停时记录安全恢复阶段；解析恢复会从缓存原始字节重跑。 */
  pausedStage?: 'parsing' | 'ocr';
  /** 中文：OCR 当前页结束后是否应在页边界暂停。 */
  pauseRequested?: boolean;
  /** 中文：当前文件累计解析耗时，单位为毫秒。 */
  parseDurationMs?: number;
  /** 中文：当前文件累计 OCR 耗时，单位为毫秒。 */
  ocrDurationMs?: number;
}
/** 中文：任务只依赖共享解析和现有 OCR 的 IO 能力。 */
export interface DocumentImportDependencies {
  /** 中文：每次解析创建独立线程会话。 */ createParser: () => DocumentParserSession;
  /** 中文：只在 OCR 阶段边界读取唯一设置源。 */ getOcrRoute: () => OcrCapabilityRoute | null;
  /** 中文：原 OCR 执行入口；取消信号必须传到底层。 */ recognize: (
    request: OcrRecognitionRequest,
    signal: AbortSignal
  ) => Promise<OcrResult>;
  /** 中文：文档确认后由业务消费，异步持久化应继续检查 canCommit。 */ onReady: (
    document: DocumentExtraction,
    canCommit: () => boolean
  ) => void | Promise<void>;
  /** 中文：有限原因映射到已有通知中心，不在解析器拼 UI 文案。 */ notify: (
    reason: string
  ) => void;
  /** 中文：可替换的单调时钟，仅用于阶段耗时。 */
  now?: () => number;
}
/** 中文：Application 持有的导入任务，不暴露 Provider 细节。 */
export interface DocumentImportTask {
  /** 中文：开始新文件并取代旧任务。 */ start(
    input: DocumentInput
  ): Promise<void>;
  /** 中文：用户确认来源或完成设置后继续 OCR。 */ continueOcr(): Promise<void>;
  /** 中文：只重试失败页；解码失败可显式指定编码重解析。 */ retry(
    encoding?: 'utf-8' | 'gb18030'
  ): Promise<void>;
  /** 中文：用户显式选择页范围后重新解析并标记指定页待 OCR。 */
  requestOcrPages(pageRange: string): Promise<void>;
  /** 中文：显式接受不完整结果。 */ acceptPartial(): Promise<void>;
  /** 中文：停止底层工作，保留重试所需输入。 */ cancel(): void;
  /** 中文：请求在当前解析线程或 OCR 页边界暂停任务。 */ pause(): void;
  /** 中文：恢复暂停任务；解析从头重跑，OCR 只执行未确认页。 */ resume(): Promise<void>;
  /** 中文：清理当前文件任务状态，不回滚已提交的业务正文。 */ remove(): void;
  /** 中文：目标编辑、会话切换或删除后阻止迟到提交。 */ invalidate(): void;
  /** 中文：返回稳定快照。 */ getState(): DocumentImportState;
  /** 中文：监听快照更新，返回取消订阅函数。 */ subscribe(
    listener: () => void
  ): () => void;
}

/** 中文：浏览器文件的最小读取契约，不将 DOM 文件对象传给 Worker。 */
export interface DocumentImportFileLike {
  /** 中文：文件名。 */ name: string;
  /** 中文：声明格式。 */ type: string;
  /** 中文：读取前可检查的文件长度。 */ size: number;
  /** 中文：读取 IO，生产由文件 Facade 调用。 */ arrayBuffer(): Promise<ArrayBuffer>;
}
/** 中文：包含文件读取身份门禁的应用任务，供多个业务入口复用。 */
export type DocumentImportFileTask = Omit<DocumentImportTask, 'start'> & {
  /** 中文：用户选择单个文件后开始读取，替换/取消阻止迟到读取。 */ startFile(
    file: DocumentImportFileLike
  ): Promise<void>;
};

/** 中文：文件读取与解析的组合依赖，Facade 只提供原始字节。 */
export interface DocumentImportFileDependencies
  extends DocumentImportDependencies {
  /** 中文：读取文件 IO；任务身份和限制仍由 Application 管理。 */ readFile: (
    file: DocumentImportFileLike
  ) => Promise<DocumentInput>;
}
