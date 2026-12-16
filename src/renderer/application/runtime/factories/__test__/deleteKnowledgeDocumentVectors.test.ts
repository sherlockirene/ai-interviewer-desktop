import { describe, expect, it, vi } from 'vitest';
import { deleteKnowledgeDocumentVectors } from '../deleteKnowledgeDocumentVectors';
import { knowledgePrepareFixture } from 'shared/documents/__test__/knowledgeImportFixtures';

describe('删除知识资料向量', () => {
  it('集合确实不存在时允许清理失败任务，其他 404 保留任务', async () => {
    const job = { ...knowledgePrepareFixture(), chunks: [{ id: 'p', attempts: 1 }] } as never;
    const name = (job as unknown as { embedding: { collectionName: string } }).embedding.collectionName;
    const missing = vi.fn().mockResolvedValueOnce({ ok: false, status: 404 }).mockResolvedValueOnce({ ok: false, status: 404, json: async () => ({ status: { error: `Not found: Collection \`${name}\` doesn't exist!` } }) });
    await expect(deleteKnowledgeDocumentVectors(job, { request: missing as never })).resolves.toBeUndefined();
    const unknown = vi.fn().mockResolvedValueOnce({ ok: false, status: 404 }).mockResolvedValueOnce({ ok: true, status: 200 });
    await expect(deleteKnowledgeDocumentVectors(job, { request: unknown as never })).rejects.toThrow('knowledge_vector_delete_failed');
  });
  it('按冻结集合和分块身份删除，并等待 Qdrant 确认', async () => {
    const request = vi.fn(async () => ({ ok: true, status: 200 }));
    const source = knowledgePrepareFixture();
    await deleteKnowledgeDocumentVectors({ ...source, chunks: [{ id: 'point-1', attempts: 1 }, { id: 'point-2', attempts: 1 }] } as never, {
      url: 'http://127.0.0.1:6333', request: request as never,
    });
    expect(request).toHaveBeenCalledWith(
      expect.stringContaining('/points/delete?wait=true'),
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ points: ['point-1', 'point-2'] }) })
    );
  });
  it('存储不可用时报告失败，未曾写入的任务不请求 Qdrant', async () => {
    const request = vi.fn(async () => ({ ok: false, status: 503 }));
    const source = knowledgePrepareFixture();
    await expect(deleteKnowledgeDocumentVectors({ ...source, chunks: [{ id: 'p', attempts: 1 }] } as never, { request: request as never })).rejects.toThrow('knowledge_vector_delete_failed');
    request.mockClear();
    await deleteKnowledgeDocumentVectors({ ...source, chunks: [{ id: 'p', attempts: 0 }] } as never, { request: request as never });
    expect(request).not.toHaveBeenCalled();
  });
});
