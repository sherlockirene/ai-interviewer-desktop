import { describe, expect, it, vi } from 'vitest';
import { createInterviewKnowledgeBase } from 'lib/memory/knowledgeBase';
import { migrateStoredKnowledgeSources } from '../knowledgeSourceMigrationRuntime';

describe('启动时迁移知识资料', () => {
  it('先读取任务存档，再保存旧库的安全检索范围', async () => {
    const base = { ...createInterviewKnowledgeBase(), id: 'old', source: 'file' as const };
    const setBases = vi.fn();
    await migrateStoredKnowledgeSources({ list: async () => [], getBases: () => [base], setBases });
    expect(setBases).toHaveBeenCalledWith([expect.objectContaining({ searchScope: { knowledgeBaseId: 'old', excludedDocumentVersions: [] } })]);
  });
});
