// Unit tests for settings snapshot memory config guards.
import { beforeEach, describe, expect, it } from 'vitest';

import {
  getAiMaxConcurrentRequestsSnapshot,
  getMemoryConfigSnapshot,
} from '../snapshots/settingsSnapshot';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import type { KnowledgeBaseConfig } from 'lib/memory/knowledgeBase';

const createBase = (
  overrides: Partial<KnowledgeBaseConfig>
): KnowledgeBaseConfig => ({
  id: 'kb-base',
  name: 'Base',
  description: 'Base',
  source: 'file',
  fileSource: true,
  searchEnabled: false,
  createdAt: 1,
  updatedAt: 1,
  ...overrides,
});

describe('getMemoryConfigSnapshot', () => {
  beforeEach(() => {
    useSettingsStore.setState({
      shortTermMemoryEnabled: false,
      longTermMemoryEnabled: true,
      shortTermMemoryCount: 3,
      longTermMemoryTopK: 3,
      aiMaxConcurrentRequests: 3,
      knowledgeBases: [
        createBase({ id: 'kb-1', searchEnabled: false }),
        createBase({ id: 'kb-2', searchEnabled: false }),
      ],
    });
  });

  it('disables long-term memory when no knowledge bases are enabled', () => {
    const snapshot = getMemoryConfigSnapshot();

    expect(snapshot.longTermEnabled).toBe(false);
    expect(snapshot.knowledgeBaseIds).toEqual([]);
  });

  it('includes only enabled knowledge bases', () => {
    useSettingsStore.setState({
      knowledgeBases: [
        createBase({ id: 'kb-1', searchEnabled: true }),
        createBase({ id: 'kb-2', searchEnabled: false }),
      ],
    });

    const snapshot = getMemoryConfigSnapshot();

    expect(snapshot.longTermEnabled).toBe(true);
    expect(snapshot.knowledgeBaseIds).toEqual(['kb-1']);
  });

  it('excludes unfinished new imports while preserving legacy knowledge bases', () => {
    useSettingsStore.setState({
      knowledgeBases: [
        createBase({ id: 'legacy', fileSource: false, searchScope: { knowledgeBaseId: 'legacy', excludedDocumentVersions: [] }, searchEnabled: true }),
        createBase({ id: 'ready', searchEnabled: true, indexingStatus: 'ready' }),
        ...(['awaiting_confirmation', 'indexing', 'failed', 'cancelled', 'interrupted'] as const)
          .map(indexingStatus => createBase({ id: indexingStatus, searchEnabled: true, indexingStatus })),
      ],
    });

    expect(getMemoryConfigSnapshot().knowledgeBaseIds).toEqual(['legacy-scope:["legacy",[]]', 'ready']);
  });

  it('does not let server client-config concurrency gate local request submission', () => {
    useSettingsStore.setState({ aiMaxConcurrentRequests: 2 });

    expect(getAiMaxConcurrentRequestsSnapshot()).toBe(2);
  });

  it('falls back to settings concurrency when server value is missing', () => {
    useSettingsStore.setState({ aiMaxConcurrentRequests: 6 });

    expect(getAiMaxConcurrentRequestsSnapshot()).toBe(6);
  });

  it('falls back to default when server and settings values are invalid', () => {
    useSettingsStore.setState({ aiMaxConcurrentRequests: 0 });

    expect(getAiMaxConcurrentRequestsSnapshot()).toBe(4);
  });
});
