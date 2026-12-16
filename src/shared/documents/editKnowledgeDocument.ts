import type { DocumentExtraction } from './types';
/** 中文：保留原文件摘要，按页生成可重新分块的人工编辑版本。 */
export const editKnowledgeDocumentPage = async (
  /** 中文：当前完整文档及来源信息。 */ document: DocumentExtraction,
  /** 中文：用户正在编辑的原始页号。 */ pageNumber: number,
  /** 中文：该页编辑后的正文。 */ text: string,
  /** 中文：编辑器输出格式；省略时沿用该页或源文件格式。 */ format?: 'markdown' | 'plain'
): Promise<DocumentExtraction> => {
  const target = document.pages.find(page => page.pageNumber === pageNumber);
  if (!target) throw new Error('knowledge_page_not_found');
  const originalFormat = target.contentFormat ?? (document.source.format === 'md' ? 'markdown' : 'plain');
  const nextFormat = format ?? originalFormat;
  if (target.text === text && originalFormat === nextFormat) return document;
  const pages = document.pages.map(page => page.pageNumber !== pageNumber ? page : {
    ...page,
    text,
    contentFormat: nextFormat,
    status: text.trim() ? 'text' as const : 'blank' as const,
    blocks: text.trim() ? [{ id: `${document.id}:page:${pageNumber}:manual`, pageNumber, text, method: 'manual' as const }] : [],
  });
  const payload = JSON.stringify(['knowledge-edit-v1', document.id, pages.map(page => [page.pageNumber, page.text, page.contentFormat ?? null])]);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload));
  const revision = Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('');
  return { ...document, pages, text: pages.map(page => page.text).filter(Boolean).join('\n\n'), contentRevision: `edit-${revision}` };
};
