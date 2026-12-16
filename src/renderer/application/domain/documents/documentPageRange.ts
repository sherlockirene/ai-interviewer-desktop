// 中文：指定页 OCR 的页范围校验与纯页面变换，不访问 IO 或 Provider。
import { DOCUMENT_IMPORT_POLICY } from 'shared/documents/policy';
import type { DocumentExtraction, DocumentInput } from 'shared/documents/types';

/** 中文：已验证的按页 OCR 请求；原始字节用于重新创建 PDF 页面线程。 */
export interface DocumentPageOcrRequest {
  /** 中文：原始文件输入，需与解析底稿来自同一任务。 */
  input: DocumentInput;
  /** 中文：只标记指定页待识别的底稿。 */
  pageOcr: { pageNumbers: number[]; baseline: DocumentExtraction };
}

/** 中文：把用户输入的页范围解析为有序、去重的页号；无效范围返回 null。 */
export const parseDocumentPageRange = (
  /** 中文：原始页范围字符串由 Application 解析，UI 不拆分页码。 */
  pageRange: string,
  /** 中文：当前可用文档的页数上限。 */
  totalPages: number
): number[] | null => {
  if (
    !Number.isSafeInteger(totalPages) ||
    totalPages < 1 ||
    totalPages > DOCUMENT_IMPORT_POLICY.maxPages ||
    !pageRange.trim()
  ) {
    return null;
  }

  const pages = new Set<number>();
  for (const rawPart of pageRange.trim().split(',')) {
    const part = rawPart.trim();
    const rangeMatch = /^([0-9]+)\s*-\s*([0-9]+)$/.exec(part);
    if (rangeMatch) {
      const start = Number(rangeMatch[1]);
      const end = Number(rangeMatch[2]);
      if (
        !Number.isSafeInteger(start) ||
        !Number.isSafeInteger(end) ||
        start < 1 ||
        end < start ||
        end > totalPages
      ) {
        return null;
      }
      for (let page = start; page <= end; page += 1) pages.add(page);
      continue;
    }

    if (!/^[0-9]+$/.test(part)) return null;
    const page = Number(part);
    if (!Number.isSafeInteger(page) || page < 1 || page > totalPages) {
      return null;
    }
    pages.add(page);
  }

  return pages.size ? [...pages].sort((left, right) => left - right) : null;
};

/** 中文：验证按页 OCR 目标与范围，避免任务协调器重复持有校验细节。 */
export const resolveDocumentPageOcrRequest = (options: {
  /** 中文：底稿 PDF 解析结果。 */
  baseline?: DocumentExtraction;
  /** 中文：仍持有的原始 PDF 字节。 */
  input?: DocumentInput;
  /** 中文：当前 Application 任务阶段。 */
  phase: string;
  /** 中文：是否仍可重建原始 PDF 页面。 */
  canReRecognizePages?: boolean;
  /** 中文：用户输入的原始页范围。 */
  pageRange: string;
  /** 中文：从原始解析获得的总页数。 */
  totalPages: number;
}): DocumentPageOcrRequest | null => {
  const { baseline, input } = options;
  const pageNumbers = parseDocumentPageRange(
    options.pageRange,
    options.totalPages
  );
  if (
    !baseline ||
    !input ||
    options.phase !== 'preview' ||
    !options.canReRecognizePages ||
    baseline.source.format !== 'pdf' ||
    !pageNumbers ||
    pageNumbers.some(
      pageNumber =>
        !baseline.pages.some(
          page => page.pageNumber === pageNumber && page.status === 'text'
        )
    )
  ) {
    return null;
  }
  return { input, pageOcr: { pageNumbers, baseline } };
};

/** 中文：只把用户指定页标成待识别，保留其它页已确认的正文和状态。 */
export const markDocumentPagesForOcr = (
  /** 中文：已确认并作为本次重识别底稿的文档。 */ baseline: DocumentExtraction,
  /** 中文：Application 已解析、校验并排序的页号。 */ pageNumbers: readonly number[]
): DocumentExtraction => {
  const selectedPages = new Set(pageNumbers);
  return {
    ...baseline,
    pages: baseline.pages.map(page =>
      selectedPages.has(page.pageNumber)
        ? { ...page, status: 'needs_ocr' as const }
        : page
    ),
    completeness: 'needs_ocr',
  };
};

/** 中文：仅持有原始输入且完成解析的 PDF 文本页可再次识别。 */
export const canReRecognizePdfPages = (
  /** 中文：已解析并作为重识别底稿的文档。 */ document: DocumentExtraction,
  /** 中文：原始文件字节仍可用于重建 Worker。 */ hasOriginalInput: boolean
): boolean =>
  hasOriginalInput &&
  document.source.format === 'pdf' &&
  document.completeness === 'complete' &&
  document.pages.some(
    page => page.status === 'text' && page.text.trim().length > 0
  );
