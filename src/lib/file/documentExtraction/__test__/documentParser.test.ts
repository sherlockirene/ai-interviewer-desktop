// 中文：使用真实二进制文档验证共用解析边界，不能以格式分发替身代替解析结果。
import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import * as extraction from 'lib/file/documentExtraction';

interface TestDocument {
  id: string;
  text: string;
  completeness: string;
  pages: { pageNumber: number; text: string; status: string; blocks: { text: string; boundingBox?: { x: number; y: number; width: number; height: number } }[] }[];
}

const parse = async (
  name: string,
  bytes: Uint8Array,
  options: Record<string, unknown> = {},
  mimeType = ''
): Promise<TestDocument> => {
  const implementation = (extraction as unknown as {
    extractDocument?: (
      input: { name: string; bytes: Uint8Array; mimeType: string },
      options: Record<string, unknown>
    ) => Promise<TestDocument>;
  }).extractDocument;
  expect(implementation, '共用入口必须接入真实格式解析器').toBeTypeOf('function');
  return implementation!({ name, bytes, mimeType }, options);
};

const fixture = async (name: string) =>
  new Uint8Array(await readFile(new URL(`../__fixtures__/${name}`, import.meta.url)));

describe('真实文件解析', () => {
  it('解码 UTF-8/BOM 并以内容摘要标识同一份文档', async () => {
    const bytes = new TextEncoder().encode('\uFEFF中文简历\n项目经验');
    const first = await parse('resume.txt', bytes);
    const second = await parse('renamed.md', bytes);
    expect(first.text).toBe('中文简历\n项目经验');
    expect(first.id).toMatch(/^[a-f0-9]{64}$/);
    expect(second.id).toBe(first.id);
  });

  it('真实 DOCX 得到正文和表格单元文本，而不是 ZIP 二进制', async () => {
    const result = await parse('resume.docx', await fixture('resume-zh.docx'));
    expect(result.completeness).toBe('complete');
    expect(result.text).toContain('中文简历');
    expect(result.text).toContain('类型安全与模块设计');
    expect(result.text).not.toContain('PK\u0003\u0004');
  });

  it('真实 PDF 按页提取中文及多栏文本，保留顺序', async () => {
    const result = await parse('resume.pdf', await fixture('text-two-page.pdf'));
    expect(result.pages).toHaveLength(2);
    expect(result.pages.map(page => page.pageNumber)).toEqual([1, 2]);
    expect(result.text).toContain('中文简历');
    expect(result.text).toContain('项目经验');
    expect(result.pages.every(page => page.status === 'text')).toBe(true);
    expect(result.text).not.toContain('%PDF-');
    const markers = [...result.text.matchAll(/(?:LEFT|RIGHT)_COLUMN_[123]/g)].map(match => match[0]);
    expect(markers).toEqual(['LEFT_COLUMN_1', 'LEFT_COLUMN_2', 'LEFT_COLUMN_3', 'RIGHT_COLUMN_1', 'RIGHT_COLUMN_2', 'RIGHT_COLUMN_3']);
  });

  it('混合 PDF 区分文本、需要 OCR 的页面和空白页', async () => {
    const result = await parse('mixed.pdf', await fixture('mixed-three-page.pdf'));
    expect(result.pages.map(page => page.status)).toEqual(['text', 'needs_ocr', 'blank']);
    expect(result.completeness).toBe('needs_ocr');
  });

  it('同页包含文字层和图片时保留文字并要求进一步识别', async () => {
    const result = await parse('mixed.pdf', await fixture('text-image-same-page.pdf'));
    expect(result.pages[0].text).toContain('TEXT_LAYER_ORIGINAL');
    expect(result.pages[0].status).toBe('needs_ocr');
    expect(result.pages[0].blocks.find(block => block.text === 'TEXT_LAYER_ORIGINAL')?.boundingBox).toEqual(expect.objectContaining({ x: expect.any(Number), y: expect.any(Number), width: expect.any(Number), height: expect.any(Number) }));
    expect(result.completeness).toBe('needs_ocr');
  });

  it('PNG/JPEG 作为文档页面交给 OCR，不按文本解码', async () => {
    for (const name of ['scan.png', 'scan.jpg', 'scan-exif-6.jpg']) {
      const result = await parse(name, await fixture(name));
      expect(result.completeness).toBe('needs_ocr');
      expect(result.pages.map(page => page.status)).toEqual(['needs_ocr']);
    }
  });

  it('声明 MIME 和真实格式冲突时明确拒绝', async () => {
    await expect(parse('resume.pdf', await fixture('text-two-page.pdf'), {}, 'image/png'))
      .rejects.toMatchObject({ reason: 'document_format_mismatch' });
  });

  it('旧 DOC 即使 MIME 声称文本也要求转换', async () => {
    await expect(parse('old.doc', new TextEncoder().encode('abc'), {}, 'text/plain'))
      .rejects.toMatchObject({ reason: 'document_format_unsupported' });
  });

  it('PDF 伪装为 TXT 时拒绝格式冲突', async () => {
    await expect(parse('wrong.txt', await fixture('text-two-page.pdf')))
      .rejects.toMatchObject({ reason: 'document_format_mismatch' });
  });

  it('文件大小超限先拒绝，不进入解析', async () => {
    await expect(parse('huge.txt', new Uint8Array(25 * 1024 * 1024 + 1)))
      .rejects.toMatchObject({ reason: 'document_file_too_large' });
  });

  it('页数超限不静默返回第一页', async () => {
    await expect(parse('resume.pdf', await fixture('text-two-page.pdf'), { maxPages: 1 }))
      .rejects.toMatchObject({ reason: 'document_page_limit_exceeded' });
  });

  it('GB18030 文件在明确选择编码后恢复中文', async () => {
    const bytes = await fixture('gb18030.txt');
    await expect(parse('resume.txt', bytes)).rejects.toMatchObject({ reason: 'document_encoding_required' });
    expect((await parse('resume.txt', bytes, { encoding: 'gb18030' })).text).toContain('中文简历');
  });

  it('取消信号阻止解析结果提交', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(parse('resume.txt', new TextEncoder().encode('text'), { signal: controller.signal }))
      .rejects.toMatchObject({ reason: 'document_cancelled' });
  });

  it('加密 PDF 明确要求先解锁', async () => {
    await expect(parse('locked.pdf', await fixture('encrypted.pdf')))
      .rejects.toMatchObject({ reason: 'document_encrypted' });
  });

  it('损坏 PDF 不能被误解码成成功文本', async () => {
    await expect(parse('broken.pdf', new TextEncoder().encode('%PDF-1.7\ncorrupt')))
      .rejects.toMatchObject({ reason: 'document_corrupted' });
  });
});
