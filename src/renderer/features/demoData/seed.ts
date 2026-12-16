import type { InterviewReplayFacade } from 'renderer/facade/domain/InterviewReplayFacade';
import {
  createPreloadInterviewReplayFacade,
  isPreloadInterviewReplayAvailable,
} from 'renderer/facade/preload/PreloadInterviewReplayFacade';
import {
  DEMO_DATA_SEEDED_KEY,
  DEMO_DATA_SEED_SKIP_KEY,
  DEMO_DATA_VERSION,
} from './constants';
import { buildDemoSessions } from './sessions';

const PAGE_SIZE = 100;

/** 中文：读取 SQLite 中全部会话身份，校验示例种子标记是否仍对应真实数据。 */
const listAllSessionIds = async (
  /** 中文：负责持久化会话读写的面试回放门面。 */
  facade: InterviewReplayFacade
): Promise<string[]> => {
  const sessionIds: string[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const page = await facade.listSessions({
      limit: PAGE_SIZE,
      offset,
      order: 'desc',
    });
    sessionIds.push(...page.map(session => session.id));
    if (page.length < PAGE_SIZE) break;
  }
  return sessionIds;
};

/**
 * Seed demo interview data into the SQLite database.
 * Called once on app startup from MainScreen.container.tsx.
 *
 * 中文：版本标记与 SQLite 示例会话同时存在时跳过；数据库缺少示例时自动修复。
 * 中文：版本更新时重新写入示例内容，不删除用户自己的面试记录。
 */
export async function seedDemoData(): Promise<boolean> {
  if (
    sessionStorage.getItem(DEMO_DATA_SEED_SKIP_KEY) === 'storybook-acceptance'
  ) {
    return false;
  }
  const seeded = localStorage.getItem(DEMO_DATA_SEEDED_KEY);
  const facade = createPreloadInterviewReplayFacade();
  if (!isPreloadInterviewReplayAvailable()) return false;

  const demoSessions = await buildDemoSessions(Date.now());
  const activeDemoSessionIds = new Set(
    demoSessions.map(demo => demo.session.id)
  );
  const existingSessionIds = await listAllSessionIds(facade);
  const existingSessionIdSet = new Set(existingSessionIds);
  if (
    seeded === String(DEMO_DATA_VERSION) &&
    [...activeDemoSessionIds].every(sessionId =>
      existingSessionIdSet.has(sessionId)
    )
  ) {
    return false;
  }

  for (const sessionId of existingSessionIds) {
    if (sessionId.startsWith('demo-') && !activeDemoSessionIds.has(sessionId)) {
      await facade.deleteSession(sessionId);
    }
  }
  for (const demo of demoSessions) {
    const activeCardIds = new Set(demo.cards.map(card => card.cardId));
    const existingCardIds: string[] = [];
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const page = await facade.listFullCardsForExport(demo.session.id, {
        limit: PAGE_SIZE,
        offset,
      });
      existingCardIds.push(...page.map(card => card.cardId));
      if (page.length < PAGE_SIZE) break;
    }
    for (const cardId of existingCardIds) {
      if (!activeCardIds.has(cardId)) {
        await facade.deleteCard(demo.session.id, cardId);
      }
    }
    await facade.upsertSession(demo.session);
    for (const card of demo.cards) {
      await facade.upsertCard({
        ...card,
        interviewId: demo.session.id,
        createdAt: demo.session.startedAt + card.createdAtOffsetMs,
      });
    }
  }

  const persistedSessionIds = new Set(await listAllSessionIds(facade));
  if (
    ![...activeDemoSessionIds].every(sessionId =>
      persistedSessionIds.has(sessionId)
    )
  ) {
    return false;
  }

  localStorage.setItem(DEMO_DATA_SEEDED_KEY, String(DEMO_DATA_VERSION));
  return true;
}

/**
 * Delete all demo sessions (ID prefix 'demo-') and clear the seed marker.
 * Used by "Reset demo data" in settings.
 */
export async function clearDemoData(): Promise<void> {
  const facade = createPreloadInterviewReplayFacade();
  const sessions = await facade.listSessions({ limit: 100, order: 'desc' });
  for (const session of sessions) {
    if (session.id.startsWith('demo-')) {
      await facade.deleteSession(session.id);
    }
  }
  localStorage.removeItem(DEMO_DATA_SEEDED_KEY);
}

/**
 * Reset demo data: delete existing demo sessions, clear marker, re-seed.
 * User's real sessions are not affected.
 */
export async function resetDemoData(): Promise<boolean> {
  await clearDemoData();
  return seedDemoData();
}
