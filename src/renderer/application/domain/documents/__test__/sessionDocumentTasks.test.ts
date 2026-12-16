// 中文：删除会话必须立即使活动导入失效，失败删除不能误取消。
import { describe, expect, it, vi } from 'vitest';
import { registerSessionDocumentTask } from '../sessionDocumentTasks';
import { deleteSessions } from 'renderer/application/domain/replay/crud/write/replayCrud.write';
import { createReplayStateStore } from 'renderer/application/domain/replay/core/read/interviewReplayState';

describe('会话删除与文档任务', () => {
  it('删除成功立即取消同会话任务，其他会话任务保留', async () => {
    const cancel = vi.fn(); const other = vi.fn();
    const off = registerSessionDocumentTask('document-delete-one', cancel);
    const offOther = registerSessionDocumentTask('document-delete-two', other);
    try {
      await deleteSessions({ facade: { deleteSession: vi.fn().mockResolvedValue(true) } as never, logger: { warn: vi.fn() } as never, state: createReplayStateStore(), sessionIds: ['document-delete-one'] });
      expect(cancel).toHaveBeenCalledOnce();
      expect(other).not.toHaveBeenCalled();
    } finally { off(); offOther(); }
  });
  it('删除失败不取消任务，卸载后也不会被后续删除回调命中', async () => {
    const cancel = vi.fn();
    const off = registerSessionDocumentTask('document-delete-failed', cancel);
    try {
      await deleteSessions({ facade: { deleteSession: vi.fn().mockResolvedValue(false) } as never, logger: { warn: vi.fn() } as never, state: createReplayStateStore(), sessionIds: ['document-delete-failed'] });
      expect(cancel).not.toHaveBeenCalled();
      off();
      await deleteSessions({ facade: { deleteSession: vi.fn().mockResolvedValue(true) } as never, logger: { warn: vi.fn() } as never, state: createReplayStateStore(), sessionIds: ['document-delete-failed'] });
      expect(cancel).not.toHaveBeenCalled();
    } finally { off(); }
  });
});
