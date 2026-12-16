import { describe, expect, it } from 'vitest';
import { createInterviewKnowledgeBase } from '../knowledgeBase';
import { migrateKnowledgeSources } from '../knowledgeSourceMigration';
import { knowledgePrepareFixture } from 'shared/documents/__test__/knowledgeImportFixtures';
import type { KnowledgeImportJob } from 'shared/documents/knowledgeImportTypes';

describe('旧知识库迁移为文件资料', () => {
  it('重启恢复时将删除未完成的资料排除检索，保留重试删除入口', () => {
    const base = { ...createInterviewKnowledgeBase(), id: 'new', source: 'file' as const, fileSource: true };
    const job = { ...knowledgePrepareFixture(), id: 'job', knowledgeBaseId: 'new', documentVersion: 'v1', status: 'ready', deletionPending: true } as never;
    const [restored] = migrateKnowledgeSources([base], [job]);
    expect(restored).toMatchObject({ id: 'new', deletionPending: true, searchEnabled: false });
  });
  it('历史文件删除未完成时保留文件记录，但不得加入检索', () => {
    const old = { ...createInterviewKnowledgeBase(), id: 'old', source: 'file' as const };
    const file = { ...old, id: 'source-job', fileSource: true, searchScope: { knowledgeBaseId: 'old', documentVersion: 'v1' } };
    const job = { ...knowledgePrepareFixture(), id: 'job', knowledgeBaseId: 'old', documentVersion: 'v1', status: 'ready', deletionPending: true } as never;
    const restored = migrateKnowledgeSources([old, file], [job]);
    expect(restored.find(item => item.id === 'source-job')).toMatchObject({ deletionPending: true, searchEnabled: false });
  });
  it('已删除版本不会被迟到的历史存档重新创建，也不会落入旧资料范围', () => {
    const base = { ...createInterviewKnowledgeBase(), id: 'old', source: 'file' as const, removedDocumentVersions: ['v1'] };
    const fixture = knowledgePrepareFixture();
    const job = { ...fixture, id: 'late', knowledgeBaseId: 'old', documentVersion: 'v1', status: 'ready' } as never;
    const result = migrateKnowledgeSources([base], [job]);
    expect(result).toHaveLength(1);
    expect(result[0].searchScope).toEqual({ knowledgeBaseId: 'old', excludedDocumentVersions: ['v1'] });
  });
  it('为完成文件创建独立范围，旧内容保留且排除完成和未完成版本', () => {
    const base = { ...createInterviewKnowledgeBase(), id: 'old', name: '旧库', source: 'file' as const };
    const fixture = knowledgePrepareFixture();
    const ready = { ...fixture, id: 'job-a', knowledgeBaseId: 'old', documentVersion: 'v1', status: 'ready', document: { ...fixture.document, source: { ...fixture.document.source, name: '设计模式.md' } } } as never;
    const pending = { ...fixture, id: 'job-b', knowledgeBaseId: 'old', documentVersion: 'v2', status: 'indexing' } as never;
    const result = migrateKnowledgeSources([base], [ready, pending]);
    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({ id: 'old', searchScope: { knowledgeBaseId: 'old', excludedDocumentVersions: ['v1', 'v2'] }, searchEnabled: true });
    expect(result[1]).toMatchObject({ name: '设计模式', searchScope: { knowledgeBaseId: 'old', documentVersion: 'v1' }, searchEnabled: true });
  });
  it('重复迁移保留用户修改的名称和选择，新完成文件单独加入', () => {
    const base = { ...createInterviewKnowledgeBase(), id: 'old', name: '旧库', source: 'file' as const };
    const fixture = knowledgePrepareFixture();
    const first = { ...fixture, id: 'job-a', knowledgeBaseId: 'old', documentVersion: 'v1', status: 'ready' } as never;
    const second = { ...fixture, id: 'job-b', knowledgeBaseId: 'old', documentVersion: 'v2', status: 'indexing' } as KnowledgeImportJob;
    const migrated = migrateKnowledgeSources([base], [first, second]);
    migrated[1] = { ...migrated[1], name: '自定义名称', searchEnabled: false };
    const again = migrateKnowledgeSources(migrated, [first, { ...second, status: 'ready' }]);
    expect(again).toHaveLength(3);
    expect(again[1]).toMatchObject({ name: '自定义名称', searchEnabled: false });
    expect(again[2]).toMatchObject({ searchScope: { knowledgeBaseId: 'old', documentVersion: 'v2' } });
  });
});
