// 中文：使用真实 IPC 转发、Preload Facade 和 SQLite 的知识存档贯通测试。
import Database from 'better-sqlite3';
import { describe, expect, it, vi } from 'vitest';
import { createKnowledgeImportAPI } from 'preload/documents/knowledgeImportAPI';
import { knowledgePrepareFixture } from 'shared/documents/__test__/knowledgeImportFixtures';
import { KnowledgeDocumentImportService } from 'renderer/application/domain/documents/KnowledgeDocumentImportService';
import { createKnowledgeImportStore } from '../KnowledgeImportStore';
import { registerKnowledgeImportIpc } from '../registerKnowledgeImportIpc';

const { handlers } = vi.hoisted(() => ({ handlers: new Map<string, (...args: unknown[]) => unknown>() }));
vi.mock('electron', () => ({
  app: { getPath: () => '/mock/userData' },
  ipcMain: { handle: (channel: string, handler: (...args: unknown[]) => unknown) => handlers.set(channel, handler) },
  ipcRenderer: { invoke: async (channel: string, ...args: unknown[]) => {
    const handler = handlers.get(channel);
    if (!handler) throw new Error(`missing-channel:${channel}`);
    return handler({}, ...args);
  } },
}));

describe('knowledge import IPC persistence', () => {
  it('persists the actual prepared document through the preload facade', async () => {
    const db = new Database(':memory:');
    try {
      registerKnowledgeImportIpc(createKnowledgeImportStore({ db }));
      const facade = createKnowledgeImportAPI();
      const writerFactory = vi.fn(() => ({ writeChunks: async () => undefined }));
      const service = new KnowledgeDocumentImportService({ storage: facade, writerFactory });
      const prepared = await service.prepare(knowledgePrepareFixture());
      expect((await facade.get(prepared.id))?.document).toEqual(prepared.document);
      expect(await facade.list()).toHaveLength(1);
      const saved = await facade.save({ ...prepared, status: 'cancelled' }, prepared.revision);
      expect(saved.status).toBe('cancelled');
      await facade.remove(prepared.id);
      expect(await facade.get(prepared.id)).toBeNull();
      expect(writerFactory).not.toHaveBeenCalled();
    } finally {
      db.close();
    }
  });
});
