import { describe, expect, it } from 'vitest';
import { createInterviewKnowledgeBase, selectSearchableKnowledgeBaseIds } from '../knowledgeBase';
import type { KnowledgeBaseConfig } from '../knowledgeBase';

describe('KnowledgeBaseConfig', () => {
  it('历史文件库迁移完成前不得以无文件过滤的方式进入检索', () => {
    const base = { ...createInterviewKnowledgeBase(), id: 'old', source: 'file' as const };
    expect(selectSearchableKnowledgeBaseIds([base])).toEqual([]);
  });
  it('历史库中的文件资料只传递对应的原库与文档版本', () => {
    const base = { ...createInterviewKnowledgeBase(), id: 'visible-source', source: 'file' as const, searchScope: { knowledgeBaseId: 'old-base', documentVersion: 'v1' } };
    expect(selectSearchableKnowledgeBaseIds([base])).toEqual(['file-scope:["old-base","v1"]']);
  });
  it('supports embeddingProviderId and embeddingModel fields', () => {
    const kb: KnowledgeBaseConfig = {
      ...createInterviewKnowledgeBase(),
      embeddingProviderId: 'openai',
      embeddingModel: 'text-embedding-3-small',
    };
    expect(kb.embeddingProviderId).toBe('openai');
    expect(kb.embeddingModel).toBe('text-embedding-3-small');
  });

  it('createInterviewKnowledgeBase has undefined embedding fields by default', () => {
    const kb = createInterviewKnowledgeBase();
    expect(kb.embeddingProviderId).toBeUndefined();
    expect(kb.embeddingModel).toBeUndefined();
  });

  it('selects only ready or legacy KBs compatible with the current embedding', () => {
    const base = { ...createInterviewKnowledgeBase(), source: 'file' as const };
    const bases: KnowledgeBaseConfig[] = [
      { ...base, id: 'legacy', searchScope: { knowledgeBaseId: 'legacy', excludedDocumentVersions: [] } },
      { ...base, id: 'ready', fileSource: true, indexingStatus: 'ready', embeddingProviderId: 'ollama', embeddingModel: 'model' },
      { ...base, id: 'pending', indexingStatus: 'indexing' },
      { ...base, id: 'failed', indexingStatus: 'failed' },
      { ...base, id: 'wrong-model', embeddingProviderId: 'ollama', embeddingModel: 'other' },
      { ...base, id: 'disabled', searchEnabled: false },
    ];
    expect(selectSearchableKnowledgeBaseIds(bases, { providerId: 'ollama', model: 'model' }))
      .toEqual(['legacy-scope:["legacy",[]]', 'ready']);
  });
});
