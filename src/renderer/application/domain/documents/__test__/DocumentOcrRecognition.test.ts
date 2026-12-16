// 中文：验证混合页 OCR 保留文字层、避免重复并保留不确定性提示。
import { describe, expect, it, vi } from 'vitest';
import { createDocumentPage } from 'lib/file/documentExtraction/pages';
import type { DocumentExtraction } from 'shared/documents/types';
import { recognizeDocumentPages } from '../DocumentOcrRecognition';
import { mergeDocumentOcrPage } from '../mergeDocumentOcrPage';

const run = async (text: string, original = '文字层原文', failure = false, now?: () => number) => {
  const page = createDocumentPage('doc', 1, original, 'pdf', 'needs_ocr');
  const document: DocumentExtraction = {
    id: 'doc', text: original, pages: [page], warnings: [], completeness: 'needs_ocr',
    source: { name: 'mixed.pdf', format: 'pdf', byteLength: 1, mimeType: 'application/pdf' },
  };
  const result = await recognizeDocumentPages({
    document,
    parser: { renderPage: vi.fn().mockResolvedValue({ image: new Uint8Array(), width: 10, height: 10, format: 'image/png', source: 'document' }) } as never,
    route: { domain: 'ocr', providerId: 'local-ppocr', source: 'local', model: 'small', selectionKey: 'local', fallbackReason: null },
    generation: 1, signal: new AbortController().signal,
    isCurrent: () => true, shouldPause: () => false,
    now,
    recognize: failure ? vi.fn().mockRejectedValue(new Error('ocr_failed')) : vi.fn().mockResolvedValue({ text, blocks: [], createdAt: 1, source: 'document' }),
    onProgress: vi.fn(),
  });
  return result;
};

describe('文档混合页 OCR', () => {
  it('可靠坐标重叠的文字去重，并按位置把图片文字插入原文', () => {
    const page = createDocumentPage('doc', 1, '标题\n结尾', 'pdf', 'needs_ocr');
    const positioned = { ...page, blocks: [
      { ...page.blocks[0], boundingBox: { x: 0.1, y: 0.1, width: 0.4, height: 0.05 } },
      { ...page.blocks[1], boundingBox: { x: 0.1, y: 0.7, width: 0.4, height: 0.05 } },
    ] };
    const merged = mergeDocumentOcrPage('doc', positioned, '标题\n图片文字', {
      width: 1000, height: 1000,
      blocks: [
        { text: '标题', boundingBox: { x: 100, y: 100, width: 400, height: 50 } },
        { text: '图片文字', boundingBox: { x: 100, y: 400, width: 400, height: 50 } },
      ],
    });
    expect(merged.page.text).toBe('标题\n图片文字\n结尾');
  });

  it('坐标不同的相同文字不能当作重复内容删除', () => {
    const page = createDocumentPage('doc', 1, '标题', 'pdf', 'needs_ocr');
    const positioned = { ...page, blocks: [{ ...page.blocks[0], boundingBox: { x: 0.1, y: 0.1, width: 0.4, height: 0.05 } }] };
    const merged = mergeDocumentOcrPage('doc', positioned, '标题', {
      width: 1000, height: 1000,
      blocks: [{ text: '标题', boundingBox: { x: 100, y: 400, width: 400, height: 50 } }],
    });
    expect(merged.page.text).toBe('标题\n标题');
  });

  it('重新识别保留文字层但更新此前的 OCR 结果', () => {
    const page = createDocumentPage('doc', 1, '原文字层', 'pdf', 'needs_ocr');
    const first = mergeDocumentOcrPage('doc', page, '旧识别');
    const second = mergeDocumentOcrPage('doc', { ...first.page, status: 'needs_ocr' }, '新识别');
    expect(second.page.text).toBe('原文字层\n新识别');
    expect(second.page.text).not.toContain('旧识别');
  });

  it('多栏原文顺序无法用纵坐标安全排序时保留原有顺序', () => {
    const page = createDocumentPage('doc', 1, '左上\n左下\n右上', 'pdf', 'needs_ocr');
    const positioned = { ...page, blocks: page.blocks.map((block, index) => ({
      ...block, boundingBox: { x: index === 2 ? 0.6 : 0.1, y: index === 1 ? 0.7 : 0.1, width: 0.2, height: 0.05 },
    })) };
    const merged = mergeDocumentOcrPage('doc', positioned, '图片文字', {
      width: 1000, height: 1000, blocks: [{ text: '图片文字', boundingBox: { x: 100, y: 400, width: 200, height: 50 } }],
    });
    expect(merged.page.text).toBe('左上\n左下\n右上\n图片文字');
    expect(merged.approximate).toBe(true);
  });
  it('缺少可靠坐标时保守保留识别文字，并提示人工核对', async () => {
    const result = await run('文字层原文\n图片中的文字');
    expect(result.document.text).toBe('文字层原文\n文字层原文\n图片中的文字');
    expect(result.document.pages[0].blocks.map(block => block.method)).toEqual(['pdf', 'ocr', 'ocr']);
    expect(result.document.warnings).toContainEqual({ reason: 'document_layout_approximate', pageNumber: 1 });
  });

  it('返回可持久化的真实 OCR 阶段耗时', async () => {
    let current = 100;
    const result = await run('识别文字', '文字层原文', false, () => {
      const value = current;
      current += 17;
      return value;
    });

    expect(result.durationMs).toBe(17);
  });

  it('装饰图片识别为空时保留原文并完成，不误报扫描失败', async () => {
    const result = await run('');
    expect(result.status).toBe('complete');
    expect(result.document.completeness).toBe('complete');
    expect(result.document.text).toBe('文字层原文');
    expect(result.document.warnings).toContainEqual({ reason: 'document_layout_approximate', pageNumber: 1 });
  });

  it('纯扫描页识别为空时仍须报告失败', async () => {
    const result = await run('', '');
    expect(result.status).toBe('complete');
    if (result.status === 'complete') expect(result.failedPages).toEqual([1]);
    expect(result.document.completeness).toBe('partial');
  });

  it('混合页识别失败时保留文字层并标明失败页', async () => {
    const result = await run('', '文字层原文', true);
    expect(result.document.text).toBe('文字层原文');
    expect(result.document.completeness).toBe('partial');
    expect(result.document.warnings).toContainEqual({ reason: 'document_layout_approximate', pageNumber: 1 });
    if (result.status === 'complete') expect(result.failedPages).toEqual([1]);
  });
});
