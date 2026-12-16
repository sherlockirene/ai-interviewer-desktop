import { describe, expect, it, vi } from 'vitest';
import { deleteLegacyKnowledgeVectors } from '../deleteLegacyKnowledgeVectors';

describe('删除旧知识资料剩余向量', () => {
  it('只操作应用集合并排除已拆分的文件版本', async () => {
    const request = vi.fn(async (_url: string, options?: RequestInit) => options
      ? { ok: true, json: async () => ({}) }
      : { ok: true, json: async () => ({ result: { collections: [{ name: 'ai-interviewer-memory-ollama-model' }, { name: 'unrelated' }] } }) });
    await deleteLegacyKnowledgeVectors({ knowledgeBaseId: 'old', excludedDocumentVersions: ['v1'] }, { url: 'http://localhost:6333', request: request as never });
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1]?.[0]).toContain('ai-interviewer-memory-ollama-model/points/delete?wait=true');
    expect(JSON.parse(request.mock.calls[1]?.[1]?.body as string)).toEqual({ filter: {
      must: [{ key: 'metadata.knowledgeBaseId', match: { value: 'old' } }],
      must_not: [{ key: 'metadata.documentVersion', match: { any: ['v1'] } }],
    } });
  });
});
