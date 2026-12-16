import { describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
  handle: vi.fn(),
  list: vi.fn(async () => [{ cardId: 'a' }]),
}));
vi.mock('electron', () => ({ ipcMain: { handle: mocks.handle } }));
vi.mock('../InterviewReplayStore', () => ({
  createInterviewReplayStore: () => ({ listContextCardsBefore: mocks.list }),
}));
import { registerInterviewReplayIpc } from '../registerInterviewReplayIpc';

describe('短期上下文 IPC', () => {
  it('按会话和目标卡片读取历史', async () => {
    registerInterviewReplayIpc({
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    });
    const handler = mocks.handle.mock.calls.find(
      ([name]) => name === 'interview-replay:list-context-cards-before'
    )?.[1];
    expect(handler).toBeTypeOf('function');
    await expect(handler({}, 'session', 'card', 3)).resolves.toEqual([
      { cardId: 'a' },
    ]);
    expect(mocks.list).toHaveBeenCalledWith('session', 'card', 3);
  });
});
