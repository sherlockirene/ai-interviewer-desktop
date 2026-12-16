// 中文：将任务快照投影为不含文档正文的安全界面状态。
import type { DocumentImportViewState } from 'shared/documents/documentImportViewTypes';
import type { DocumentImportState } from './documentImportTypes';

/** 中文：只投影逐页类型和状态，面试 UI 不接触规范化正文。 */
export const projectDocumentImportViewState = (
  /** 中文：Application 持有的真实任务快照。 */
  state: DocumentImportState
): DocumentImportViewState => {
  const { document, ...viewState } = state;
  const failedPages = new Set(state.failedPages ?? []);

  return {
    ...viewState,
    documentId: document?.id,
    layoutWarningPages: document?.warnings.flatMap(warning =>
      warning.reason === 'document_layout_approximate' &&
      warning.pageNumber !== undefined
        ? [warning.pageNumber]
        : []
    ),
    pages: document?.pages.map(page => {
      if (page.status === 'blank') {
        return {
          pageNumber: page.pageNumber,
          kind: 'blank',
          status: 'skipped',
        };
      }

      if (page.status === 'needs_ocr') {
        return {
          pageNumber: page.pageNumber,
          kind: page.text.trim() ? 'mixed' : 'scan',
          status: failedPages.has(page.pageNumber) ? 'failed' : 'pending',
        };
      }

      return {
        pageNumber: page.pageNumber,
        kind:
          page.method === 'ocr'
            ? 'scan'
            : page.blocks.some(block => block.method === 'ocr')
              ? 'mixed'
              : 'text',
        status: 'complete',
      };
    }),
  };
};
