// 中文：验证按文档语义分块及不确定结构下的保守回退。
import { describe, expect, it } from 'vitest';
import { createKnowledgeImportChunks } from '../knowledgeImportChunks';
import type { DocumentExtraction, DocumentFormat } from '../types';

/** 中文：以单页真实文档契约测试格式差异，避免测试专用解析器。 */
const documentFixture = (
  /** 中文：用于分块的原始页正文。 */ text: string,
  /** 中文：决定能否使用明确 Markdown 语法的文件格式。 */ format: DocumentFormat = 'md'
): DocumentExtraction => ({
  id: `digest-${format}`,
  text,
  pages: [
    {
      pageNumber: 1,
      text,
      status: 'text',
      method: 'text',
      blocks: [
        { id: `block-${format}`, pageNumber: 1, text, method: 'text' },
      ],
    },
  ],
  source: {
    name: `knowledge.${format}`,
    mimeType: format === 'md' ? 'text/markdown' : 'text/plain',
    format,
    byteLength: Buffer.byteLength(text),
  },
  warnings: [],
  completeness: 'complete',
});

describe('createKnowledgeImportChunks', () => {
  it('不为独立链接和来源提示创建知识分块，保留前后正文', () => {
    const text = [
      '# 检索知识',
      '',
      '## 相关原文',
      '',
      '相关原文：',
      '',
      '[阅读文档](https://example.com/docs)',
      '',
      '[参考章节](../guide/chapter.md)',
      '',
      'https://example.com/other',
      '',
      '## 检索原理',
      '',
      '向量检索按语义相似性查找候选内容。',
    ].join('\n');
    const chunks = createKnowledgeImportChunks({
      knowledgeBaseId: 'kb-refs',
      document: documentFixture(text),
      maxChunkCharacters: 128,
    });
    expect(chunks).toHaveLength(1);
    expect(chunks[0]?.text).toContain('向量检索按语义相似性');
    expect(chunks[0]?.text).not.toContain('example.com');
    expect(chunks[0]?.text).not.toContain('chapter.md');
    expect(chunks[0]?.text).not.toContain('相关原文');
  });

  it('保留带链接的实际解释、极短答案以及代码', () => {
    const text = [
      '## 是否支持？',
      '',
      '是。',
      '',
      '详见 [指南](https://example.com)；缓存过期后需要重新加载。',
      '',
      '```text',
      'https://example.com',
      '```',
    ].join('\n');
    const chunks = createKnowledgeImportChunks({
      knowledgeBaseId: 'kb-content',
      document: documentFixture(text),
      maxChunkCharacters: 256,
    });
    expect(chunks.some(chunk => chunk.text.includes('是。'))).toBe(true);
    expect(chunks.some(chunk => chunk.text.includes('缓存过期后需要重新加载'))).toBe(true);
    expect(chunks.some(chunk => chunk.contentKind === 'code' && chunk.text.includes('https://example.com'))).toBe(true);
  });

  it('纯文本中的独立网址不单独入库，但保留普通短句', () => {
    const chunks = createKnowledgeImportChunks({
      knowledgeBaseId: 'kb-plain',
      document: documentFixture('https://example.com\n\n是。', 'txt'),
      maxChunkCharacters: 100,
    });
    expect(chunks).toHaveLength(1);
    expect(chunks[0]?.text).toContain('是。');
    expect(chunks[0]?.text).not.toContain('example.com');
  });
  it('把 Markdown 问题与答案合并并保留所属章节', () => {
    const text = [
      '# C++ 面试',
      '',
      '## 对象生命周期',
      '',
      '### 面试问答',
      '',
      '#### 资源离开作用域后由谁释放？',
      '',
      '拥有资源的对象在生命周期结束时由析构函数负责释放。',
    ].join('\n');

    const chunks = createKnowledgeImportChunks({
      knowledgeBaseId: 'kb-1',
      document: documentFixture(text),
      maxChunkCharacters: 160,
    });
    const qa = chunks.find(chunk => chunk.contentKind === 'question_answer');

    expect(qa?.text).toContain('资源离开作用域后由谁释放？');
    expect(qa?.text).toContain('析构函数负责释放');
    expect(qa?.sectionPath).toEqual([
      'C++ 面试',
      '对象生命周期',
      '面试问答',
    ]);
    expect(qa?.sourceStart).toBe(text.indexOf('#### 资源'));
    expect(qa?.sourceEnd).toBe(text.length);
  });

  it('长代码按行拆分且每块保留完整代码围栏', () => {
    const code = [
      'int add(int left, int right) {',
      '  return left + right;',
      '}',
      'int square(int value) {',
      '  return value * value;',
      '}',
    ].join('\n');
    const text = `# C++\n\n## 代码示例\n\n~~~cpp\n${code}\n~~~`;
    const chunks = createKnowledgeImportChunks({
      knowledgeBaseId: 'kb-code',
      document: documentFixture(text),
      maxChunkCharacters: 72,
    });
    const codeChunks = chunks.filter(chunk => chunk.contentKind === 'code');

    expect(codeChunks.length).toBeGreaterThan(1);
    expect(codeChunks.every(chunk =>
      chunk.text.includes('~~~cpp\n') && chunk.text.endsWith('\n~~~')
    )).toBe(true);
    expect(codeChunks.every(chunk => [...chunk.text].length <= 72)).toBe(true);
    expect(codeChunks.map(chunk =>
      text.slice(chunk.sourceStart ?? 0, chunk.sourceEnd ?? 0)
    ).join('')).toBe(code);
  });

  it('拆分较长 Markdown 表格时为每个结果保留表头', () => {
    const text = [
      '# 系统设计',
      '',
      '## 消息语义',
      '',
      '| 字段 | 含义 |',
      '| --- | --- |',
      '| offset | 已确认的位置 |',
      '| retry | 重试次数 |',
      '| status | 消费状态 |',
    ].join('\n');
    const chunks = createKnowledgeImportChunks({
      knowledgeBaseId: 'kb-table',
      document: documentFixture(text),
      maxChunkCharacters: 64,
    });
    const tableChunks = chunks.filter(chunk => chunk.contentKind === 'table');

    expect(tableChunks.length).toBeGreaterThan(1);
    expect(tableChunks.every(chunk => chunk.text.includes('| 字段 | 含义 |'))).toBe(
      true
    );
    expect(tableChunks.every(chunk =>
      chunk.text.includes('章节：系统设计 / 消息语义')
    )).toBe(true);
    expect(tableChunks.every(chunk => [...chunk.text].length <= 64)).toBe(true);
    for (const row of [
      '| offset | 已确认的位置 |',
      '| retry | 重试次数 |',
      '| status | 消费状态 |',
    ]) {
      expect(tableChunks.some(chunk => chunk.text.includes(row))).toBe(true);
    }
  });

  it('字符上限小于代码围栏时仍保持每块有界', () => {
    const text = '~~~cpp\nint value = 1;\n~~~';
    const chunks = createKnowledgeImportChunks({
      knowledgeBaseId: 'kb-small-limit',
      document: documentFixture(text),
      maxChunkCharacters: 8,
    });

    expect(chunks.every(chunk => [...chunk.text].length <= 8)).toBe(true);
    expect(chunks.every(chunk => chunk.contentKind === 'code')).toBe(true);
    expect(chunks.every(chunk => chunk.codeLanguage === 'cpp')).toBe(true);
  });

  it('问题本身超过上限时也不会生成超长块', () => {
    const longQuestion = `#### ${'问题'.repeat(20)}？`;
    const text = `${longQuestion}\n\n简短回答。`;
    const chunks = createKnowledgeImportChunks({
      knowledgeBaseId: 'kb-long-question',
      document: documentFixture(text),
      maxChunkCharacters: 24,
    });

    expect(chunks.every(chunk => [...chunk.text].length <= 24)).toBe(true);
    expect(chunks.every(chunk => chunk.sourceStart !== undefined)).toBe(true);
  });

  it('长答案按界限拆分、重复问题并保持来源范围连续', () => {
    const question = '#### 资源释放顺序是什么？';
    const answer = '构造成功的子对象按逆序析构。异常展开只销毁完整构造的对象。';
    const text = `${question}\n\n${answer.repeat(8)}`;
    const chunks = createKnowledgeImportChunks({
      knowledgeBaseId: 'kb-long-answer',
      document: documentFixture(text),
      maxChunkCharacters: 64,
    });

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every(chunk => chunk.contentKind === 'question_answer')).toBe(
      true
    );
    expect(chunks.every(chunk => chunk.text.includes(question))).toBe(true);
    expect(
      chunks
        .map(chunk => text.slice(chunk.sourceStart ?? 0, chunk.sourceEnd ?? 0))
        .join('')
    ).toBe(text);
    expect(chunks.every(chunk => [...chunk.text].length <= 64)).toBe(true);
  });

  it('长章节路径占满预算时仍不生成超长正文块', () => {
    const text = `# ${'章节'.repeat(20)}\n\n一段需要拆分的正文。`;
    const chunks = createKnowledgeImportChunks({
      knowledgeBaseId: 'kb-long-heading',
      document: documentFixture(text),
      maxChunkCharacters: 12,
    });

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every(chunk => [...chunk.text].length <= 12)).toBe(true);
  });

  it('无明确 Markdown 结构时保守分块并保留原文定位', () => {
    const text =
      '服务重启后消费者会从已提交位置继续。\n\n重试需要保证操作可以安全重复。';

    const chunks = createKnowledgeImportChunks({
      knowledgeBaseId: 'kb-1',
      document: documentFixture(text, 'txt'),
      maxChunkCharacters: 16,
    });

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every(chunk => chunk.contentKind === 'prose')).toBe(true);
    expect(chunks.every(chunk => chunk.sectionPath?.length === 0)).toBe(true);
    expect(chunks.every(chunk =>
      text.slice(chunk.sourceStart ?? 0, chunk.sourceEnd ?? 0).length > 0
    )).toBe(true);
  });

  it('纯文本中的单字符段落也必须保留', () => {
    const text = 'A';
    const chunks = createKnowledgeImportChunks({
      knowledgeBaseId: 'kb-single-character',
      document: documentFixture(text, 'txt'),
      maxChunkCharacters: 16,
    });

    expect(chunks).toHaveLength(1);
    expect(chunks[0]?.text).toBe(text);
    expect(chunks[0]?.sourceStart).toBe(0);
    expect(chunks[0]?.sourceEnd).toBe(text.length);
  });

  it('非 Markdown 格式保守回退，不猜测标题或问答关系', () => {
    const text = '## Why does this look like a heading?\n\nThe parser did not confirm Markdown structure.';
    const chunks = createKnowledgeImportChunks({
      knowledgeBaseId: 'kb-pdf-fallback',
      document: documentFixture(text, 'pdf'),
      maxChunkCharacters: 160,
    });

    expect(chunks.every(chunk => chunk.contentKind === 'prose')).toBe(true);
    expect(chunks.every(chunk => chunk.sectionPath?.length === 0)).toBe(true);
    expect(chunks.some(chunk => chunk.contentKind === 'question_answer')).toBe(false);
  });

  it('每页单独保留来源页号和页内偏移', () => {
    const document = documentFixture('第一页内容', 'pdf');
    document.text = '第一页内容\n\n第二页内容';
    document.pages.push({
      pageNumber: 2,
      text: '第二页内容',
      status: 'text',
      method: 'pdf',
      blocks: [
        { id: 'block-second', pageNumber: 2, text: '第二页内容', method: 'pdf' },
      ],
    });
    const firstBlock = document.pages[0]?.blocks[0];
    if (!firstBlock) throw new Error('test_fixture_invalid');
    firstBlock.id = 'block-first';

    const chunks = createKnowledgeImportChunks({
      knowledgeBaseId: 'kb-multipage',
      document,
      maxChunkCharacters: 160,
    });

    expect(chunks.map(chunk => chunk.pageNumber)).toEqual([1, 2]);
    expect(chunks.map(chunk => chunk.sourceBlockId)).toEqual([
      'block-first',
      'block-second',
    ]);
    expect(chunks.map(chunk => [chunk.sourceStart, chunk.sourceEnd])).toEqual([
      [0, '第一页内容'.length],
      [0, '第二页内容'.length],
    ]);
  });

  it('同一页的混合解析块保留各自的提取方法', () => {
    const text = '可复制文字。\n\n截图识别文字。';
    const document = documentFixture(text, 'pdf');
    const page = document.pages[0];
    if (!page) throw new Error('test_fixture_invalid');
    page.blocks = [
      {
        id: 'block-text', pageNumber: 1, text: '可复制文字。', method: 'pdf',
      },
      {
        id: 'block-ocr', pageNumber: 1, text: '截图识别文字。', method: 'ocr',
      },
    ];

    const chunks = createKnowledgeImportChunks({
      knowledgeBaseId: 'kb-hybrid-page',
      document,
      maxChunkCharacters: 160,
    });

    expect(chunks.map(chunk => chunk.sourceBlockId)).toEqual([
      'block-text',
      'block-ocr',
    ]);
    expect(chunks.map(chunk => chunk.method)).toEqual(['pdf', 'ocr']);
  });

  it('重复准备时分块身份稳定且隔离不同知识库', () => {
    const document = documentFixture('# 并发控制\n\n事务需要保证原子性。');
    const input = {
      knowledgeBaseId: 'kb-stable',
      document,
      maxChunkCharacters: 80,
    };
    const first = createKnowledgeImportChunks(input);
    const second = createKnowledgeImportChunks(input);
    const otherKnowledgeBase = createKnowledgeImportChunks({
      ...input,
      knowledgeBaseId: 'kb-other',
    });

    expect(second.map(chunk => chunk.id)).toEqual(first.map(chunk => chunk.id));
    expect(otherKnowledgeBase.map(chunk => chunk.id)).not.toEqual(
      first.map(chunk => chunk.id)
    );
  });

  it('按 Unicode 码点拆分并使用 UTF-16 来源偏移', () => {
    const text = '😀😅';
    const chunks = createKnowledgeImportChunks({
      knowledgeBaseId: 'kb-unicode',
      document: documentFixture(text, 'txt'),
      maxChunkCharacters: 1,
    });

    expect(chunks.map(chunk => chunk.text)).toEqual(['😀', '😅']);
    expect(chunks.map(chunk => [chunk.sourceStart, chunk.sourceEnd])).toEqual([
      [0, 2],
      [2, 4],
    ]);
  });
});
