import { describe, expect, it } from 'vitest';
import { knowledgeDocumentFixture } from 'shared/documents/__test__/knowledgeImportFixtures';
import { buildKnowledgeDocumentPreview } from '../knowledgeDocumentPreview';

describe('知识文档正文预览', () => {
  it('保留每页内容及格式，供逐页编辑而不丢失来源边界', () => {
    const document = knowledgeDocumentFixture();
    document.pages[1].contentFormat = 'markdown';
    expect(buildKnowledgeDocumentPreview('资料', document).pages).toEqual(
      document.pages.map(page => ({ pageNumber: page.pageNumber, text: page.text, contentFormat: page.contentFormat ?? 'plain' }))
    );
  });
});
