// 新建模拟会话必须在首次写入时保存来源，避免重启后被归入实时面试。
import { expect, it, vi } from 'vitest';
import { createReplayStateStore } from '../../../core/read/interviewReplayState';
import { createSession } from '../replayCrud.write';
import type { InterviewReplayFacade } from 'renderer/facade/domain/InterviewReplayFacade';
import type { Logger } from 'lib/logger/Logger';

it('创建会话时持久化模拟面试来源', async () => {
  const upsertSession = vi.fn(async value => value);
  const facade = { upsertSession, listSessions: vi.fn().mockResolvedValue([]), countSessions: vi.fn().mockResolvedValue(0), getSession: vi.fn().mockResolvedValue(null), listCardsLite: vi.fn().mockResolvedValue([]), countCards: vi.fn().mockResolvedValue(0) } as unknown as InterviewReplayFacade;
  await createSession({ facade, state: createReplayStateStore(), logger: {warn:vi.fn(),info:vi.fn(),debug:vi.fn(),error:vi.fn()} as Logger, draft: { metadata: { kind: 'mock' } } });
  expect(upsertSession).toHaveBeenCalledWith(expect.objectContaining({ metadata: { kind: 'mock' } }));
});
