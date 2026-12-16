// 中文：Application 与 Renderer 共享的文档导入安全视图契约。

/** 中文：文件导入卡片可展示的单页摘要，不承载识别文本或图像。 */
export interface DocumentImportPageSummary {
  /** 中文：从 1 开始的文档页号。 */
  pageNumber: number;
  /** 中文：解析器发现的页面类型。 */
  kind: 'text' | 'scan' | 'mixed' | 'blank';
  /** 中文：页面当前的处理状态。 */
  status: 'complete' | 'pending' | 'failed' | 'skipped';
}

/** 中文：Application 投影给 UI 的安全任务状态，不包含文档正文。 */
export interface DocumentImportViewState {
  /** 中文：当前文件任务阶段。 */
  phase:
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
  /** 中文：当前文件名。 */
  fileName?: string;
  /** 中文：当前文档内容摘要，用于区分多个本机导入预览。 */
  documentId?: string;
  /** 中文：已处理页数，未上报时不显示进度。 */
  completedPages?: number;
  /** 中文：实际总页数，未获知时不显示百分比。 */
  totalPages?: number;
  /** 中文：不含正文的逐页类型和状态。 */
  pages?: DocumentImportPageSummary[];
  /** 中文：仍需用户处理的失败页号。 */
  failedPages?: number[];
  /** 中文：图文混合后需人工核对顺序的页号，不包含正文。 */
  layoutWarningPages?: number[];
  /** 中文：本轮 OCR 的目标页号，用于准确计算本轮进度。 */
  ocrTargetPages?: number[];
  /** 中文：Application 映射后的有限原因码。 */
  errorReason?: string;
  /** 中文：当前预览仍保有原始 PDF 输入时可显式按页重识别。 */
  canReRecognizePages?: boolean;
  /** 中文：用户明确选择的文本编码。 */
  encoding?: 'utf-8' | 'gb18030';
  /** 中文：OCR 启动前冻结的服务来源。 */
  ocrSource?: 'local' | 'byok' | 'server';
  /** 中文：冻结 OCR 路由的公开服务商名，不包含凭据。 */
  ocrProviderName?: string;
  /** 中文：冻结 OCR 路由的公开模型名，不包含凭据。 */
  ocrModelName?: string;
  /** 中文：暂停的任务阶段，用于决定恢复行为。 */
  pausedStage?: 'parsing' | 'ocr';
  /** 中文：OCR 当前页完成后是否正在等待暂停。 */
  pauseRequested?: boolean;
  /** 中文：当前文件累计解析耗时，单位为毫秒。 */
  parseDurationMs?: number;
  /** 中文：当前文件累计 OCR 耗时，单位为毫秒。 */
  ocrDurationMs?: number;
}
