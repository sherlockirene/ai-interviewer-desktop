import { describe, expect, it } from 'vitest';
import { knowledgePrepareFixture } from 'shared/documents/__test__/knowledgeImportFixtures';
import { createKnowledgeSourceJobsResolver } from '../knowledgeSourceJobs';

describe('资料行关联的真实文件任务', () => {
  it('历史文件按原库和版本匹配；未完成任务与旧资料残余不误当成文件', () => {
    const fixture = knowledgePrepareFixture();
    const job = (id: string, version: string, status: string) => ({ ...fixture, id, documentVersion: version, knowledgeBaseId: 'old', status });
    const jobs = [job('a', 'v1', 'ready'), job('b', 'v2', 'ready'), job('c', 'v1', 'failed')];
    const base = { id: 'source-a', name: '文件', sourceLabel: '文件', searchEnabled: true, isDefault: false, searchScope: { knowledgeBaseId: 'old', documentVersion: 'v1' } };
    const resolve = createKnowledgeSourceJobsResolver(jobs as never);
    expect(resolve(base).map(item => item.id)).toEqual(['a']);
    expect(resolve({ ...base, searchScope: { knowledgeBaseId: 'old', excludedDocumentVersions: ['v1', 'v2'] } })).toEqual([]);
  });
  it('新资料按独立身份关联，不包含待入库任务', () => {
    const fixture = knowledgePrepareFixture();
    const base = { id: 'file', name: '文件', sourceLabel: '文件', searchEnabled: true, isDefault: false };
    const jobs = [{ ...fixture, id: 'done', knowledgeBaseId: 'file', status: 'ready' }, { ...fixture, id: 'pending', knowledgeBaseId: 'file', status: 'indexing' }];
    expect(createKnowledgeSourceJobsResolver(jobs as never)(base).map(item => item.id)).toEqual(['done']);
  });
});
