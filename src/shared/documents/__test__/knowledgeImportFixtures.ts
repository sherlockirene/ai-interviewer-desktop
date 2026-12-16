// 中文：知识导入各层测试共用的确定性文档和路由夹具。
import type { DocumentExtraction } from '../types';
import type { PrepareKnowledgeImportInput } from '../knowledgeImportTypes';

/** 中文：两段带独立页号的规范化正文，供持久化和重试断言使用。 */
export const knowledgeDocumentFixture = (): DocumentExtraction => ({
  id: 'document-content-digest', text: '第一段知识\n\n第二段知识',
  source: { name: 'notes.pdf', mimeType: 'application/pdf', format: 'pdf', byteLength: 200 },
  warnings: [], completeness: 'complete',
  pages: [1, 2].map(pageNumber => ({
    pageNumber, text: pageNumber === 1 ? '第一段知识' : '第二段知识',
    status: 'text', method: 'pdf',
    blocks: [{ id: `block-${pageNumber}`, pageNumber,
      text: pageNumber === 1 ? '第一段知识' : '第二段知识', method: 'pdf' }],
  })),
});

/** 中文：调用方确认过的 BYOK 路由；测试不得连接实际服务器。 */
export const knowledgePrepareFixture = (): PrepareKnowledgeImportInput => ({
  id: 'import-job-1', knowledgeBaseId: 'kb-file-1', targetRevision: 1,
  document: knowledgeDocumentFixture(),
  embedding: {
    collectionName: 'frozen-model-collection', maxChunkCharacters: 100,
    route: { domain: 'embedding', providerId: 'ollama', source: 'byok',
      model: 'frozen-model', baseUrl: 'http://localhost:11434',
      secretsProfileId: 'profile-1', credentialId: 'credential-1',
      selectionKey: 'embedding:ollama:byok:frozen-model', fallbackReason: null },
  },
});
