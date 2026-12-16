import { describe, expect, it } from 'vitest';
import {
  createMemoryReplayStore,
  createReplayBridge,
} from '../acceptanceReplayBridge';

describe('验收环境短期上下文', () => {
  it('长期记忆降级场景不伪造已有回答状态', async () => {
    const store = await createMemoryReplayStore('memory-search-degraded');
    const bridge = createReplayBridge(store, 'memory-search-degraded');
    const sessions = await bridge.listSessions();
    const targetSession = sessions.find(session =>
      session.title.includes('某B - 后端工程师')
    );
    expect(targetSession).toBeDefined();
    const cards = await bridge.listCards(targetSession!.id);

    expect(
      cards.every(card => !card.metadata?.memorySearchStatus)
    ).toBe(true);
  });

  it('按同会话当前卡片读取此前历史', async () => {
    const bridge = createReplayBridge(
      await createMemoryReplayStore('replay-empty'),
      'replay-empty'
    );
    await bridge.upsertSession({ id: 's', title: '示例', startedAt: 1 });
    await bridge.upsertCard({
      interviewId: 's',
      cardId: 'a',
      questionText: 'Q1',
      summary: 'A1',
      createdAt: 1,
    });
    await bridge.upsertCard({
      interviewId: 's',
      cardId: 'b',
      questionText: 'Q2',
      createdAt: 2,
    });
    expect(await bridge.listContextCardsBefore('s', 'b', 1)).toMatchObject([
      { cardId: 'a', summary: 'A1' },
    ]);
  });
});
