// 中文：将规范化正文转换为可追溯的有序页面和文本块。
import type {
  DocumentExtractionMethod,
  DocumentPage,
} from 'shared/documents/types';

/**
 * 中文：组装逻辑页；每个非空段落拥有稳定的页内块身份。
 * @param documentId 原始内容摘要。
 * @param pageNumber 从 1 开始的来源页号。
 * @param text 规范化页正文。
 * @param method 页内容的取得方式。
 * @param status 显式页面状态；缺省根据正文是否为空判断。
 */
export const createDocumentPage = (
  documentId: string,
  pageNumber: number,
  text: string,
  method: DocumentExtractionMethod,
  status: DocumentPage['status'] = text ? 'text' : 'blank'
): DocumentPage => ({
  pageNumber,
  text,
  method,
  status,
  blocks: text
    .split(/\n+/)
    .filter(Boolean)
    .map((paragraph, index) => ({
      id: `${documentId}:${pageNumber}:${index + 1}`,
      pageNumber,
      text: paragraph,
      method,
    })),
});
