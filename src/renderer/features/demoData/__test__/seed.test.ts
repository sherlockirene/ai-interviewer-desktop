import { beforeEach, describe, expect, it, vi } from 'vitest';

const facadeMocks = vi.hoisted(() => {
  const storedSessionIds: string[] = [];
  return {
    replayApiAvailable: true,
    storedSessionIds,
    upsertSession: vi.fn(async (input: unknown) => {
      const sessionId = (input as { id: string }).id;
      if (!storedSessionIds.includes(sessionId)) storedSessionIds.push(sessionId);
      return input;
    }),
    upsertCard: vi.fn(async (input: unknown) => input),
    listSessions: vi.fn(
      async (query?: { limit?: number; offset?: number }) => {
        const offset = query?.offset ?? 0;
        const limit = query?.limit ?? storedSessionIds.length;
        return storedSessionIds
          .slice(offset, offset + limit)
          .map(id => ({ id }));
      }
    ),
    deleteSession: vi.fn(async (sessionId: string) => {
      const index = storedSessionIds.indexOf(sessionId);
      if (index >= 0) storedSessionIds.splice(index, 1);
      return true;
    }),
    listFullCardsForExport: vi.fn(
      async (_sessionId: string) => [] as Array<{ cardId: string }>
    ),
    deleteCard: vi.fn(async (_sessionId: string, _cardId: string) => true),
  };
});

vi.mock('renderer/facade/preload/PreloadInterviewReplayFacade', () => ({
  createPreloadInterviewReplayFacade: () => facadeMocks,
  isPreloadInterviewReplayAvailable: () => facadeMocks.replayApiAvailable,
}));

import {
  DEMO_DATA_SEEDED_KEY,
  DEMO_DATA_SEED_SKIP_KEY,
} from '../constants';
import { DEMO_SESSIONS } from '../sessions';
import { seedDemoData } from '../seed';

describe('示例数据启动注入', () => {
  beforeEach(() => {
    facadeMocks.replayApiAvailable = true;
    facadeMocks.storedSessionIds.splice(
      0,
      facadeMocks.storedSessionIds.length,
      'demo-tencent-senior-fe-001',
      'demo-alibaba-fullstack-001',
      'demo-meituan-backend-001',
      'demo-platform-b-backend-001',
      'user-session-001'
    );
    const values = new Map<string, string>();
    const sessionValues = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: vi.fn((key: string) => values.get(key) ?? null),
      setItem: vi.fn((key: string, value: string) => values.set(key, value)),
      removeItem: vi.fn((key: string) => values.delete(key)),
    });
    vi.stubGlobal('sessionStorage', {
      getItem: vi.fn((key: string) => sessionValues.get(key) ?? null),
      setItem: vi.fn((key: string, value: string) =>
        sessionValues.set(key, value)
      ),
      removeItem: vi.fn((key: string) => sessionValues.delete(key)),
    });
    facadeMocks.upsertSession.mockClear();
    facadeMocks.upsertCard.mockClear();
    facadeMocks.listSessions.mockReset();
    facadeMocks.listSessions.mockImplementation(async query => {
      const offset = query?.offset ?? 0;
      const limit = query?.limit ?? facadeMocks.storedSessionIds.length;
      return facadeMocks.storedSessionIds
        .slice(offset, offset + limit)
        .map(id => ({ id }));
    });
    facadeMocks.deleteSession.mockClear();
    facadeMocks.listFullCardsForExport.mockReset();
    facadeMocks.deleteCard.mockClear();
    facadeMocks.listFullCardsForExport.mockImplementation(async sessionId =>
      sessionId === 'demo-bytedance-fe-001'
        ? [
            { cardId: 'demo-bytedance-fe-001-card-1' },
            { cardId: 'demo-bytedance-fe-001-test-card' },
          ]
        : []
    );
  });

  it('Full Application 验收宿主持有示例数据时跳过正式种子修复', async () => {
    sessionStorage.setItem(DEMO_DATA_SEED_SKIP_KEY, 'storybook-acceptance');

    await expect(seedDemoData()).resolves.toBe(false);

    expect(facadeMocks.listSessions).not.toHaveBeenCalled();
    expect(facadeMocks.upsertSession).not.toHaveBeenCalled();
    expect(facadeMocks.upsertCard).not.toHaveBeenCalled();
    expect(localStorage.getItem(DEMO_DATA_SEEDED_KEY)).toBeNull();
  });

  it('旧版本标记会删除过期示例并只刷新三组深度示例', async () => {
    localStorage.setItem(DEMO_DATA_SEEDED_KEY, '7');

    await expect(seedDemoData()).resolves.toBe(true);

    expect(facadeMocks.deleteSession.mock.calls.map(call => call[0])).toEqual([
      'demo-tencent-senior-fe-001',
      'demo-alibaba-fullstack-001',
      'demo-meituan-backend-001',
    ]);
    expect(facadeMocks.deleteSession).not.toHaveBeenCalledWith(
      'user-session-001'
    );
    expect(facadeMocks.upsertSession).toHaveBeenCalledTimes(3);
    expect(facadeMocks.upsertCard).toHaveBeenCalledTimes(14);
    expect(facadeMocks.deleteCard).toHaveBeenCalledWith(
      'demo-bytedance-fe-001',
      'demo-bytedance-fe-001-test-card'
    );
    expect(facadeMocks.deleteCard).not.toHaveBeenCalledWith(
      'demo-bytedance-fe-001',
      'demo-bytedance-fe-001-card-1'
    );
    expect(localStorage.getItem(DEMO_DATA_SEEDED_KEY)).toBe('8');
    expect(facadeMocks.upsertSession).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'demo-platform-b-backend-001',
        metadata: expect.objectContaining({
          review: expect.objectContaining({ status: 'ready' }),
          interviewerReview: expect.objectContaining({ status: 'ready' }),
        }),
      })
    );
  });

  it('当前版本标记存在时保持幂等且不重复写库', async () => {
    localStorage.setItem(DEMO_DATA_SEEDED_KEY, '8');
    facadeMocks.storedSessionIds.splice(
      0,
      facadeMocks.storedSessionIds.length,
      ...DEMO_SESSIONS.map(demo => demo.session.id)
    );

    await expect(seedDemoData()).resolves.toBe(false);

    expect(facadeMocks.upsertSession).not.toHaveBeenCalled();
    expect(facadeMocks.upsertCard).not.toHaveBeenCalled();
    expect(facadeMocks.deleteSession).not.toHaveBeenCalled();
    expect(facadeMocks.deleteCard).not.toHaveBeenCalled();
  });

  it('当前版本标记存在但数据库没有示例会话时会补回示例数据', async () => {
    localStorage.setItem(DEMO_DATA_SEEDED_KEY, '8');
    facadeMocks.storedSessionIds.splice(0);

    await expect(seedDemoData()).resolves.toBe(true);

    expect(facadeMocks.upsertSession).toHaveBeenCalledTimes(3);
    expect(facadeMocks.upsertCard).toHaveBeenCalledTimes(14);
    expect(localStorage.getItem(DEMO_DATA_SEEDED_KEY)).toBe('8');
  });

  it('Preload 持久化桥不可用时不写示例也不标记已完成', async () => {
    facadeMocks.replayApiAvailable = false;

    await expect(seedDemoData()).resolves.toBe(false);

    expect(facadeMocks.listSessions).not.toHaveBeenCalled();
    expect(facadeMocks.upsertSession).not.toHaveBeenCalled();
    expect(facadeMocks.upsertCard).not.toHaveBeenCalled();
    expect(localStorage.getItem(DEMO_DATA_SEEDED_KEY)).toBeNull();
  });
});
