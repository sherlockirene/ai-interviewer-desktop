// 中文：集中执行文档 OCR 页循环，并在确认过的页边界提供暂停点。
import type { DocumentParserSession } from 'renderer/infrastructure/documents/documentParserClient';
import { DOCUMENT_IMPORT_POLICY } from 'shared/documents/policy';
import type { DocumentExtraction, DocumentPage } from 'shared/documents/types';
import type { OcrCapabilityRoute } from 'shared/ocr/capabilityRoute';
import type { OcrRecognitionRequest } from 'shared/ocr/types';
import type { DocumentImportDependencies } from './documentImportTypes';
import { mergeDocumentOcrPage } from './mergeDocumentOcrPage';

/** 中文：每个文件 OCR 阶段的安全返回状态。 */
export type DocumentOcrRecognitionResult =
  | {
      /** 中文：剩余页已处理，调用方可以完成或提示部分失败。 */
      status: 'complete';
      /** 中文：本轮 OCR 阶段实际耗时，单位为毫秒。 */
      durationMs: number;
      /** 中文：包含本轮新增识别文字的文档。 */
      document: DocumentExtraction;
      /** 中文：本轮未能确认的扫描页号。 */
      failedPages: number[];
    }
  | {
      /** 中文：当前页确认后暂停，保留已确认文字以便继续。 */
      status: 'paused';
      /** 中文：暂停前本轮 OCR 阶段实际耗时，单位为毫秒。 */
      durationMs: number;
      /** 中文：当前页确认后的最新文档。 */
      document: DocumentExtraction;
    }
  | {
      /** 中文：任务身份失效或取消，不提交迟到结果。 */
      status: 'cancelled';
      /** 中文：取消前本轮 OCR 阶段实际耗时，单位为毫秒。 */
      durationMs: number;
      /** 中文：取消瞬间的最后文档快照。 */
      document: DocumentExtraction;
    };

/** 中文：单个文档 OCR 循环的冻结路由、取消门禁与展示更新依赖。 */
export interface DocumentOcrRecognitionOptions {
  /** 中文：本轮扫描页的原始正文与页状态。 */
  document: DocumentExtraction;
  /** 中文：用于按页生成 OCR 输入的隔离解析线程。 */
  parser: DocumentParserSession;
  /** 中文：确认后冻结的 OCR 路由，本循环不重新读取设置。 */
  route: OcrCapabilityRoute;
  /** 中文：本轮执行身份，隔离迟到 Provider 响应。 */
  generation: number;
  /** 中文：中止信号贯穿页面渲染与实际 OCR 请求。 */
  signal: AbortSignal;
  /** 中文：检查任务目标是否仍然有效。 */
  isCurrent: () => boolean;
  /** 中文：当前扫描页完成后是否请求暂停。 */
  shouldPause: () => boolean;
  /** 中文：现有统一 OCR 执行入口。 */
  recognize: DocumentImportDependencies['recognize'];
  /** 中文：向任务状态发布每页已确认后的真实文档快照。 */
  onProgress: (document: DocumentExtraction) => void;
  /** 中文：可替换的单调时钟，仅用于阶段耗时，不参与业务时间戳。 */
  now?: () => number;
}

/** 中文：顺序识别待处理扫描页，确保暂停后已确认页不会重复请求。 */
export const recognizeDocumentPages = async (
  /** 中文：不可变本轮输入和任务控制。 */ options: DocumentOcrRecognitionOptions
): Promise<DocumentOcrRecognitionResult> => {
  const now = options.now ?? (() => performance.now());
  const startedAt = now();
  const durationMs = () => Math.max(0, now() - startedAt);
  const pages: DocumentPage[] = [...options.document.pages];
  const warnings = [...options.document.warnings];
  const failedPages: number[] = [];
  /** 中文：保留混合页核对提示，供部分结果存档后恢复。 */
  const recordLayoutWarning = (pageNumber: number): void => {
    if (
      !warnings.some(
        warning =>
          warning.reason === 'document_layout_approximate' &&
          warning.pageNumber === pageNumber
      )
    ) {
      warnings.push({ reason: 'document_layout_approximate', pageNumber });
    }
  };
  const snapshot = (): DocumentExtraction => ({
    ...options.document,
    pages: [...pages],
    warnings: [...warnings],
    text: pages
      .map(page => page.text)
      .filter(Boolean)
      .join('\n\n'),
    completeness: 'partial' as const,
  });

  for (const page of options.document.pages) {
    if (!options.isCurrent()) {
      return {
        status: 'cancelled',
        durationMs: durationMs(),
        document: snapshot(),
      };
    }
    if (page.status !== 'needs_ocr') continue;

    try {
      const image = await options.parser.renderPage(page.pageNumber, {
        signal: options.signal,
      });
      if (!options.isCurrent()) {
        return {
          status: 'cancelled',
          durationMs: durationMs(),
          document: snapshot(),
        };
      }
      const result = await options.recognize(
        {
          route: options.route,
          input: image,
          requestKey: `document:${options.document.id}:${options.generation}:${page.pageNumber}`,
          scopeKey: `document:${options.generation}`,
          timeoutMs: DOCUMENT_IMPORT_POLICY.ocrPageTimeoutMs,
        } satisfies OcrRecognitionRequest,
        options.signal
      );
      if (!options.isCurrent()) {
        return {
          status: 'cancelled',
          durationMs: durationMs(),
          document: snapshot(),
        };
      }
      const merged = mergeDocumentOcrPage(
        options.document.id,
        page,
        result.text,
        {
          width: image.width,
          height: image.height,
          blocks: result.blocks ?? [],
        }
      );
      pages[page.pageNumber - 1] = merged.page;
      if (merged.approximate) recordLayoutWarning(page.pageNumber);
    } catch {
      if (!options.isCurrent()) {
        return {
          status: 'cancelled',
          durationMs: durationMs(),
          document: snapshot(),
        };
      }
      failedPages.push(page.pageNumber);
      if (page.text.trim()) recordLayoutWarning(page.pageNumber);
    }

    const progress = snapshot();
    options.onProgress(progress);
    if (
      options.shouldPause() &&
      pages.some(item => item.status === 'needs_ocr')
    ) {
      return { status: 'paused', durationMs: durationMs(), document: progress };
    }
  }

  const document = snapshot();
  document.completeness = failedPages.length ? 'partial' : 'complete';
  return {
    status: 'complete',
    durationMs: durationMs(),
    document,
    failedPages,
  };
};
