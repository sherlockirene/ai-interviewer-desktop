import { describe, expect, it } from 'vitest';
import { getReadyKnowledgeImportRoutes } from '../knowledgeImportRoutes';
import { knowledgePrepareFixture } from 'shared/documents/__test__/knowledgeImportFixtures';

describe('待入库文件的冻结模型汇总', () => {
  it('相同服务和模型聚合，模型或来源不同则独立展示，并排除未就绪文件', () => {
    const job = { ...knowledgePrepareFixture(), status: 'awaiting_confirmation' };
    const item = (id: string, providerId: string, model: string, source: string) => ({
      id, fileName: `${id}.md`, knowledgeBaseId: id, knowledgeBaseName: id,
      fileImport: { phase: 'preview' }, preview: { name: id, text: '正文', characters: 2, source, model },
      job: { ...job, id, embedding: { ...job.embedding, route: { ...job.embedding.route, providerId, model, source } } },
    });
    const inputs = [item('a', 'aliyun', 'model-a', 'byok'), item('b', 'aliyun', 'model-a', 'byok'), item('c', 'aliyun', 'model-a', 'server'), item('d', 'ollama', 'model-b', 'byok'), { ...item('e', 'aliyun', 'model-a', 'byok'), preparingPreview: true }];
    expect(getReadyKnowledgeImportRoutes(inputs as never)).toEqual([
      { providerId: 'aliyun', model: 'model-a', source: 'byok', itemIds: ['a', 'b'] },
      { providerId: 'aliyun', model: 'model-a', source: 'server', itemIds: ['c'] },
      { providerId: 'ollama', model: 'model-b', source: 'byok', itemIds: ['d'] },
    ]);
  });
});
