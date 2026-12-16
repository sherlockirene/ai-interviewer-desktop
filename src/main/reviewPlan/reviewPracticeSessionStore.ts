// 专注复习会话的 SQLite 持久化与稳定推进约束。
import type Database from 'better-sqlite3';
import type {
  ReviewPracticeQueueItem,
  ReviewPracticeSession,
} from 'shared/review-plan/types';

const parseQueueItems = (
  /** ReviewPracticeSessions 表的一行。 */ row: Record<string, unknown>
): ReviewPracticeQueueItem[] => {
  if (typeof row.queueItems === 'string') {
    return JSON.parse(row.queueItems) as ReviewPracticeQueueItem[];
  }
  const practiceMode =
    row.practiceMode as ReviewPracticeSession['practiceMode'];
  const cardIds = JSON.parse(String(row.orderedCardIds)) as string[];
  return cardIds.map(cardId => ({
    id: `${practiceMode}:${cardId}`,
    cardId,
    practiceMode,
  }));
};

/** 将数据库行恢复成共享的专注复习会话契约。 */
const mapPracticeSession = (
  /** ReviewPracticeSessions 表的一行。 */ row: Record<string, unknown>
): ReviewPracticeSession => ({
  sessionId: String(row.sessionId),
  planId: String(row.planId),
  planVersionId: String(row.planVersionId),
  practiceMode: row.practiceMode as ReviewPracticeSession['practiceMode'],
  queueItems: parseQueueItems(row),
  currentIndex: Number(row.currentIndex),
  currentAttemptId:
    typeof row.currentAttemptId === 'string' ? row.currentAttemptId : undefined,
  status: row.status as ReviewPracticeSession['status'],
  startedAt: Number(row.startedAt),
  updatedAt: Number(row.updatedAt),
  completedAt:
    typeof row.completedAt === 'number' ? row.completedAt : undefined,
});

/** 校验单次会话快照自身满足可恢复约束。 */
const validateSessionSnapshot = (
  /** 待保存的专注复习会话。 */ session: ReviewPracticeSession
): void => {
  if (
    session.queueItems.length === 0 ||
    new Set(session.queueItems.map(item => item.id)).size !==
      session.queueItems.length
  ) {
    throw new Error('review_practice_session_queue_invalid');
  }
  const reinforcementItemsByCardId = new Map<
    string,
    ReviewPracticeQueueItem[]
  >();
  for (const item of session.queueItems) {
    if (item.practiceMode !== 'reinforcement') continue;
    const items = reinforcementItemsByCardId.get(item.cardId) ?? [];
    items.push(item);
    reinforcementItemsByCardId.set(item.cardId, items);
  }
  const hasInvalidReinforcementDuplicate = [
    ...reinforcementItemsByCardId.values(),
  ].some(items => {
    if (items.length === 1) return false;
    return (
      items.length !== 2 ||
      Boolean(items[0]?.sourceAttemptId) ||
      !items[1]?.sourceAttemptId
    );
  });
  const scheduledCardIds = session.queueItems
    .filter(item => item.practiceMode === 'scheduled')
    .map(item => item.cardId);
  if (
    hasInvalidReinforcementDuplicate ||
    new Set(scheduledCardIds).size !== scheduledCardIds.length ||
    session.queueItems.some(item => !item.id || !item.cardId)
  ) {
    throw new Error('review_practice_session_queue_invalid');
  }
  const completedIndex = session.queueItems.length;
  if (
    session.currentIndex < 0 ||
    session.currentIndex > completedIndex ||
    (session.status === 'active' && session.currentIndex === completedIndex)
  ) {
    throw new Error('review_practice_session_index_invalid');
  }
  if (
    session.status === 'completed' &&
    (session.currentIndex !== completedIndex || !session.completedAt)
  ) {
    throw new Error('review_practice_session_completion_invalid');
  }
};

const sameQueueItem = (
  left: ReviewPracticeQueueItem | undefined,
  right: ReviewPracticeQueueItem | undefined
): boolean =>
  Boolean(
    left &&
      right &&
      left.id === right.id &&
      left.cardId === right.cardId &&
      left.practiceMode === right.practiceMode &&
      left.sourceAttemptId === right.sourceAttemptId &&
      left.recommendation?.kind === right.recommendation?.kind &&
      left.recommendation?.dayIndex === right.recommendation?.dayIndex
  );

/** 校验已持久化会话只能单向推进，并允许一次带来源的重来补救插入。 */
export const validateReviewPracticeSessionTransition = (
  /** 已保存的会话快照。 */ current: ReviewPracticeSession,
  /** 新的会话快照。 */ next: ReviewPracticeSession
): void => {
  if (
    current.planId !== next.planId ||
    current.planVersionId !== next.planVersionId ||
    current.practiceMode !== next.practiceMode ||
    current.startedAt !== next.startedAt
  ) {
    throw new Error('review_practice_session_identity_changed');
  }
  if (next.currentIndex < current.currentIndex) {
    throw new Error('review_practice_session_index_regression');
  }
  if (next.queueItems.length === current.queueItems.length) {
    if (
      !current.queueItems.every((item, index) =>
        sameQueueItem(item, next.queueItems[index])
      )
    ) {
      throw new Error('review_practice_session_queue_reordered');
    }
    return;
  }
  if (next.queueItems.length !== current.queueItems.length + 1) {
    throw new Error('review_practice_session_queue_reordered');
  }
  const insertionIndex = next.queueItems.findIndex(
    (item, index) => !sameQueueItem(current.queueItems[index], item)
  );
  const insertedItem = next.queueItems[insertionIndex];
  const prefixStable = current.queueItems
    .slice(0, insertionIndex)
    .every((item, index) => sameQueueItem(item, next.queueItems[index]));
  const suffixStable = current.queueItems
    .slice(insertionIndex)
    .every((item, index) =>
      sameQueueItem(item, next.queueItems[insertionIndex + index + 1])
    );
  if (
    insertionIndex < 0 ||
    !insertedItem ||
    insertedItem.practiceMode !== 'reinforcement' ||
    !insertedItem.sourceAttemptId ||
    !prefixStable ||
    !suffixStable
  ) {
    throw new Error('review_practice_session_queue_reordered');
  }
};

/** 创建专注复习会话的 SQLite 操作集合。 */
export const createReviewPracticeSessionStore = (
  /** 已完成复习计划表初始化的数据库连接。 */ db: Database.Database
) => {
  const getPracticeSession = async (
    /** 专注复习会话标识。 */ sessionId: string
  ): Promise<ReviewPracticeSession | null> => {
    const row = db
      .prepare('SELECT * FROM ReviewPracticeSessions WHERE sessionId = ?')
      .get(sessionId) as Record<string, unknown> | undefined;
    return row ? mapPracticeSession(row) : null;
  };

  const savePracticeSession = async (
    /** 要创建或推进的完整专注复习会话快照。 */ session: ReviewPracticeSession
  ): Promise<ReviewPracticeSession> => {
    validateSessionSnapshot(session);
    const current = await getPracticeSession(session.sessionId);
    if (current?.status !== 'active') return current ?? persist(session);
    if (session.updatedAt < current.updatedAt) return current;
    validateReviewPracticeSessionTransition(current, session);
    return persist(session);
  };

  const persist = (
    /** 已通过快照和迁移校验的会话。 */ session: ReviewPracticeSession
  ): ReviewPracticeSession => {
    db.prepare(
      `INSERT INTO ReviewPracticeSessions (
        sessionId, planId, planVersionId, practiceMode, orderedCardIds,
        queueItems,
        currentIndex, currentAttemptId, status, startedAt, updatedAt,
        completedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(sessionId) DO UPDATE SET
        orderedCardIds = excluded.orderedCardIds,
        queueItems = excluded.queueItems,
        currentIndex = excluded.currentIndex,
        currentAttemptId = excluded.currentAttemptId,
        status = excluded.status,
        updatedAt = excluded.updatedAt,
        completedAt = excluded.completedAt`
    ).run(
      session.sessionId,
      session.planId,
      session.planVersionId,
      session.practiceMode,
      JSON.stringify(session.queueItems.map(item => item.cardId)),
      JSON.stringify(session.queueItems),
      session.currentIndex,
      session.currentAttemptId ?? null,
      session.status,
      session.startedAt,
      session.updatedAt,
      session.completedAt ?? null
    );
    return session;
  };

  const getActivePracticeSession = async (
    /** 要继续复习的长期计划标识。 */ planId: string
  ): Promise<ReviewPracticeSession | null> => {
    const row = db
      .prepare(
        `SELECT * FROM ReviewPracticeSessions
         WHERE planId = ? AND status = 'active'
         ORDER BY updatedAt DESC, sessionId ASC LIMIT 1`
      )
      .get(planId) as Record<string, unknown> | undefined;
    return row ? mapPracticeSession(row) : null;
  };

  return {
    savePracticeSession,
    getPracticeSession,
    getActivePracticeSession,
  };
};
