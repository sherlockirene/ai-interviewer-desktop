import { describe, expect, it } from 'vitest';
import { createKnowledgeImportChunks } from '../knowledgeImportChunks';
import type { DocumentExtraction } from '../types';

/** 中文：构造真实解析契约，验证引用行不会进入向量分块。 */
const markdownDocument = (
  /** 中文：待导入的 Markdown 原文。 */
  text: string
): DocumentExtraction => ({
  id: 'file-reference-fixture',
  text,
  pages: [
    {
      pageNumber: 1,
      text,
      status: 'text',
      method: 'text',
      blocks: [
        {
          id: 'file-reference-block',
          pageNumber: 1,
          text,
          method: 'text',
        },
      ],
    },
  ],
  source: {
    name: 'cpp-notes.md',
    mimeType: 'text/markdown',
    format: 'md',
    byteLength: Buffer.byteLength(text),
  },
  warnings: [],
  completeness: 'complete',
});

describe('knowledge file reference chunking', () => {
  it('excludes a standalone source-file reference while keeping code searchable', () => {
    const text = [
      '# C++ 面试资料',
      '',
      '## 配套代码示例',
      '',
      '文件：cpp-memory-model.cpp',
      '',
      'File name: `examples/cpp-memory-model.cpp`',
      '',
      '```cpp',
      'int main() { return 0; }',
      '```',
    ].join('\n');

    const chunks = createKnowledgeImportChunks({
      knowledgeBaseId: 'kb-cpp',
      document: markdownDocument(text),
      maxChunkCharacters: 256,
    });

    expect(chunks.some(chunk => chunk.text.includes('cpp-memory-model.cpp'))).toBe(
      false
    );
    expect(
      chunks.some(
        chunk =>
          chunk.contentKind === 'code' &&
          chunk.text.includes('int main() { return 0; }')
      )
    ).toBe(true);
  });
});
