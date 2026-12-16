import { describe, expect, it } from 'vitest';
import { knowledgeDocumentFixture } from './knowledgeImportFixtures';
import { editKnowledgeDocumentPage } from '../editKnowledgeDocument';
import { createKnowledgeImportChunks } from '../knowledgeImportChunks';

describe('编辑知识文档正文', () => {
  it('编辑 PDF 页使用 Markdown 结构后，重新识别标题和代码块', async () => {
    const original = knowledgeDocumentFixture();
    const edited = await editKnowledgeDocumentPage(original, 2, '# 并发\n\n```cpp\nstd::mutex m;\n```', 'markdown');
    const chunks = createKnowledgeImportChunks({ knowledgeBaseId: 'kb', document: edited, maxChunkCharacters: 500 });
    expect(chunks.some(chunk => chunk.contentKind === 'code' && chunk.codeLanguage === 'cpp' && chunk.text.includes('std::mutex'))).toBe(true);
  });
  it('只替换指定页、保留其他页来源，人工编辑不携带原始坐标并生成独立版本', async () => {
    const original = knowledgeDocumentFixture();
    const edited = await editKnowledgeDocumentPage(original, 2, '人工修改的答案');
    expect(edited.id).toBe(original.id);
    expect(edited.contentRevision).toBeTruthy();
    expect(edited.pages[0]).toEqual(original.pages[0]);
    expect(edited.pages[1].blocks[0]).toMatchObject({ text: '人工修改的答案', method: 'manual' });
    expect(edited.pages[1].blocks[0].boundingBox).toBeUndefined();
    expect(edited.text).toContain('人工修改的答案');
    const chunks = createKnowledgeImportChunks({ knowledgeBaseId: 'kb', document: edited, maxChunkCharacters: 500 });
    expect(chunks.some(chunk => chunk.text.includes('人工修改的答案') && chunk.method === 'manual')).toBe(true);
  });
  it('未修改正文不创建新版本，未知页拒绝编辑', async () => {
    const original = knowledgeDocumentFixture();
    expect(await editKnowledgeDocumentPage(original, 1, original.pages[0].text)).toEqual(original);
    await expect(editKnowledgeDocumentPage(original, 99, '内容')).rejects.toThrow('knowledge_page_not_found');
  });
});
