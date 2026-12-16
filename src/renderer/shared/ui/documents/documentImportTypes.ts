// 中文：业务中立的文档导入展示契约，不持有解析器或业务任务。
import type { DocumentImportViewState } from 'shared/documents/documentImportViewTypes';

export type {
  DocumentImportPageSummary,
  DocumentImportViewState,
} from 'shared/documents/documentImportViewTypes';

/** 中文：纯展示控件需要的状态与业务回调；所有任务动作由 Application 执行。 */
export interface DocumentImportControl {
  /** 中文：当前资料槽位的导入快照。 */
  state: DocumentImportViewState;
  /** 中文：用户请求取消底层任务。 */
  onCancelImport?: () => void;
  /** 中文：用户请求在解析线程或 OCR 页边界暂停。 */
  onPauseImport?: () => void;
  /** 中文：继续暂停的解析或 OCR 任务。 */
  onResumeImport?: () => void;
  /** 中文：清理当前文件任务展示，不删除业务资料或知识库。 */
  onRemoveImport?: () => void;
  /** 中文：用户显式重试失败任务或失败页。 */
  onRetryImport?: () => void;
  /** 中文：用户明确接受有失败页的部分结果。 */
  onAcceptPartial?: () => void;
  /** 中文：用户选择编码后通知 Application 重试，不在 UI 解码。 */
  onEncodingChange?: (encoding: 'utf-8' | 'gb18030') => void;
  /** 中文：用户确认服务来源后继续 OCR，或配置完成后恢复任务。 */
  onContinueOcr?: () => void;
  /** 中文：把用户原始页范围交给 Application 解析，UI 不拆分页码。 */
  onRequestOcrPages?: (pageRange: string) => void;
}

/** 中文：未完成导入或未经接受的部分结果不能直接进入 AI 提取。 */
export const isDocumentImportBlockingExtraction = (
  /** 中文：当前资料槽位可选的导入展示控制。 */
  control?: DocumentImportControl
): boolean =>
  Boolean(
    control &&
      [
        'validating',
        'parsing',
        'waiting_ocr',
        'ocr',
        'partial',
        'paused',
      ].includes(control.state.phase)
  );
