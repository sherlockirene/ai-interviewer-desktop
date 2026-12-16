import { describe, expect, it } from 'vitest';
import { mapKnowledgeBaseListItems } from '../useSettingScreenState.helpers';

describe('mapKnowledgeBaseListItems', () => {
  it('无法归属到文件的历史剩余范围明确标记为历史资料', () => {
    const [item] = mapKnowledgeBaseListItems([{ id: 'old', name: '旧资料', source: 'file', searchEnabled: true, searchScope: { knowledgeBaseId: 'old', excludedDocumentVersions: ['v1'] } }]);
    expect(item.sourceLabel).toMatch(/历史|Historical/i);
  });
  it('迁移范围尚未确定的历史文件暂不展示，避免误删整组旧资料', () => {
    const items = mapKnowledgeBaseListItems([{ id: 'old', name: '旧资料', source: 'file', searchEnabled: true }]);
    expect(items).toEqual([]);
  });
  it('保留迁移文件的来源范围，供列表定位对应的文件统计', () => {
    const searchScope = { knowledgeBaseId: 'old', documentVersion: 'v1' };
    const items = mapKnowledgeBaseListItems([{ id: 'source', name: '文件', source: 'file', searchEnabled: true, searchScope }]);
    expect(items[0]).toMatchObject({ searchScope });
  });
  it('不展示已删除但仍用于维护历史文件关联的容器', () => {
    const items = mapKnowledgeBaseListItems([{ id: 'legacy', name: '旧容器', source: 'file', searchEnabled: false, hidden: true }]);
    expect(items).toEqual([]);
  });
  it('does not expose an incomplete imported knowledge base as available', () => {
    const knowledgeBases = [
      {
        id: 'kb-pending',
        name: 'Pending base',
        source: 'file' as const,
        searchEnabled: true,
        indexingStatus: 'awaiting_confirmation' as const,
      },
      {
        id: 'kb-failed',
        name: 'Failed base',
        source: 'file' as const,
        searchEnabled: true,
        indexingStatus: 'failed' as const,
      },
      {
        id: 'kb-ready',
        name: 'Ready base',
        source: 'file' as const,
        searchEnabled: true,
        indexingStatus: 'ready' as const,
        fileSource: true,
      },
      {
        id: 'kb-legacy',
        name: 'Legacy base',
        source: 'interview' as const,
        searchEnabled: true,
      },
    ];

    const result = mapKnowledgeBaseListItems(knowledgeBases);

    expect(result.map(item => item.id)).toEqual(['kb-ready', 'kb-legacy']);
    expect(result[0]).toMatchObject({ id: 'kb-ready', indexingStatus: 'ready' });
  });

  it('only marks a ready knowledge base appendable when its frozen embedding route matches', () => {
    const result = mapKnowledgeBaseListItems(
      [
        {
          id: 'kb-compatible',
          name: 'Compatible',
          source: 'file',
          searchEnabled: true,
          indexingStatus: 'ready',
          fileSource: true,
          embeddingProviderId: 'ollama',
          embeddingModel: 'embeddinggemma:latest',
        },
        {
          id: 'kb-other-model',
          name: 'Other model',
          source: 'file',
          searchEnabled: true,
          indexingStatus: 'ready',
          fileSource: true,
          embeddingProviderId: 'ollama',
          embeddingModel: 'nomic-embed-text',
        },
        {
          id: 'kb-legacy',
          name: 'Legacy',
          source: 'interview',
          searchEnabled: true,
        },
      ],
      'ollama',
      'embeddinggemma:latest'
    );

    expect(result.map(item => [item.id, item.canAppend])).toEqual([
      ['kb-compatible', true],
      ['kb-other-model', false],
      ['kb-legacy', false],
    ]);
    expect(result.map(item => [item.id, item.isCurrentEmbedding])).toEqual([
      ['kb-compatible', true],
      ['kb-other-model', false],
      ['kb-legacy', false],
    ]);
  });
});
