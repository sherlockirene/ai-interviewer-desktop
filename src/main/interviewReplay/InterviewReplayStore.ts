// SQLite-backed store for interview replay sessions and cards.

import { unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { app } from 'electron';

import type { Logger } from 'lib/logger/Logger';
import type { AiTaskCommitContext } from 'shared/ai/aiTaskCommit';
import type {
  InterviewCard,
  InterviewCardCreateInput,
  InterviewCardQuery,
  InterviewCardUpdate,
  InterviewListQuery,
  InterviewSession,
  InterviewSessionCreateInput,
  InterviewSessionUpdate,
  ReplayCardDetail,
  ReplayCardListItem,
} from 'shared/interview-replay/types';

import { screenshotStorage } from '../screenshot';
import { createReplayAudioFileDeleter } from './replayAudioFileDeletion';
import { deleteReplayCardPermanently } from './replayCardDeletion';
import { initializeReplayDatabase } from './replayDbInit';
import {
  rowToCard,
  rowToCardDetail,
  rowToCardListItem,
  rowToSession,
} from './replayMappers';
import { mergeCardMetadata } from './replayMetadata';
import { normalizeCard, normalizeSession } from './replayNormalize';
import { buildCardUpdate, buildSessionUpdate } from './replayQueries';
import {
  countCardRows,
  countSessionRows,
  selectCardDetailRow,
  selectCardLiteRows,
  selectCardRows,
  selectContextCardsBefore,
  selectSessionRows,
} from './replayStoreListQueries';

type InterviewReplayStoreDeps = {
  /** 测试或组合层提供的 SQLite 连接。 */
  db?: Database.Database;
  /** 生产数据库路径解析器。 */
  resolveDbPath?: () => string;
  /** 删除经过边界校验的卡片音频文件。 */
  deleteAudioFile?: (path: string) => Promise<void>;
  /** 提供可测试的当前时间。 */
  now?: () => number;
};

export type InterviewReplayStore = {
  listSessions: (query?: InterviewListQuery) => Promise<InterviewSession[]>;
  countSessions: (query?: InterviewListQuery) => Promise<number>;
  getSession: (id: string) => Promise<InterviewSession | null>;
  upsertSession: (
    input: InterviewSessionCreateInput
  ) => Promise<InterviewSession>;
  updateSession: (
    id: string,
    patch: InterviewSessionUpdate,
    commitContext?: AiTaskCommitContext
  ) => Promise<InterviewSession | null>;
  deleteSession: (id: string) => Promise<boolean>;
  countCards: (interviewId: string) => Promise<number>;
  listCards: (
    interviewId: string,
    query?: InterviewCardQuery
  ) => Promise<InterviewCard[]>;
  /** 中文：按同会话当前卡片读取此前的短期记忆卡片。 */
  listContextCardsBefore: (
    /** 中文：要读取的面试会话。 */
    interviewId: string,
    /** 中文：当前问题卡片的身份。 */
    cardId: string,
    /** 中文：最多读取的历史轮数。 */
    limit: number
  ) => Promise<InterviewCard[]>;
  listCardsLite: (
    interviewId: string,
    query?: InterviewCardQuery
  ) => Promise<ReplayCardListItem[]>;
  getCardDetail: (
    interviewId: string,
    cardId: string,
    requestId?: string
  ) => Promise<ReplayCardDetail | null>;
  cancelCardDetail: (requestId: string) => Promise<void>;
  /** 中文：创建或更新卡片；AI 提交可携带版本身份防止迟到结果覆盖。 */
  upsertCard: (
    input: InterviewCardCreateInput,
    commitContext?: AiTaskCommitContext
  ) => Promise<InterviewCard>;
  updateCard: (
    interviewId: string,
    cardId: string,
    patch: InterviewCardUpdate,
    commitContext?: AiTaskCommitContext
  ) => Promise<InterviewCard | null>;
  deleteCard: (interviewId: string, cardId: string) => Promise<boolean>;
};

const DEFAULT_DB_NAME = 'interview-replay.sqlite';

type AiTaskCommitResourceType = 'session' | 'card';

type AiTaskCommitVersionRow = {
  requestVersion: number;
};

/** 为 AI 持久化执行资源级版本校验和目标更新；普通 CRUD 不经过此入口。 */
const runVersionedAiTaskUpdate = (input: {
  /** 当前 AI 结果的提交身份。 */
  commitContext: AiTaskCommitContext;
  /** 被更新资源的类型。 */
  resourceType: AiTaskCommitResourceType;
  /** 被更新资源的稳定 ID。 */
  resourceId: string;
  /** 已准备好的目标表更新语句。 */
  update: () => { changes: number };
  /** 当前数据库连接。 */
  db: Database.Database;
}): boolean => {
  const { commitContext, db } = input;
  if (
    !commitContext.scopeKey.trim() ||
    !Number.isSafeInteger(commitContext.requestVersion) ||
    commitContext.requestVersion < 0
  ) {
    return false;
  }

  return db.transaction(() => {
    const current = db
      .prepare(
        `SELECT requestVersion
         FROM AiTaskCommitVersions
         WHERE resourceType = ? AND resourceId = ? AND scopeKey = ?`
      )
      .get(input.resourceType, input.resourceId, commitContext.scopeKey) as
      | AiTaskCommitVersionRow
      | undefined;
    if (current && current.requestVersion >= commitContext.requestVersion) {
      return false;
    }

    const result = input.update();
    if (result.changes === 0) {
      return false;
    }

    db.prepare(
      `INSERT INTO AiTaskCommitVersions (
        resourceType, resourceId, scopeKey, requestVersion
      ) VALUES (?, ?, ?, ?)
      ON CONFLICT(resourceType, resourceId, scopeKey)
      DO UPDATE SET requestVersion = excluded.requestVersion`
    ).run(
      input.resourceType,
      input.resourceId,
      commitContext.scopeKey,
      commitContext.requestVersion
    );
    return true;
  })();
};

/**
 * Creates a SQLite-backed interview replay store.
 */
export const createInterviewReplayStore = (config: {
  logger: Logger;
  deps?: InterviewReplayStoreDeps;
}): InterviewReplayStore => {
  const logger = config.logger ?? createFallbackLogger();
  const deps = config.deps ?? {};
  const db = deps.db ?? new Database(resolveDbPath(deps));

  initializeReplayDatabase(db, logger);
  const deleteAudioFile =
    deps.deleteAudioFile ??
    createReplayAudioFileDeleter({
      recordingsDirectory: join(app.getPath('userData'), 'recordings'),
      temporaryDirectory: tmpdir(),
      unlinkFile: unlink,
    });
  const cancelledDetailRequestIds = new Set<string>();

  const listSessions = async (
    query: InterviewListQuery = {}
  ): Promise<InterviewSession[]> => {
    const rows = selectSessionRows(db, query);
    return rows.map(rowToSession);
  };

  const countSessions = async (
    query: InterviewListQuery = {}
  ): Promise<number> => {
    return countSessionRows(db, query);
  };

  const getSession = async (id: string): Promise<InterviewSession | null> => {
    const stmt = db.prepare('SELECT * FROM InterviewSessions WHERE id = ?');
    const row = stmt.get(id) as Record<string, unknown> | undefined;
    return row ? rowToSession(row) : null;
  };

  const upsertSession = async (
    input: InterviewSessionCreateInput
  ): Promise<InterviewSession> => {
    const normalized = normalizeSession(input);
    const stmt = db.prepare(
      `INSERT INTO InterviewSessions (
        id,
        title,
        description,
        interviewer,
        startedAt,
        endedAt,
        tags,
        metadata
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title,
        description = excluded.description,
        interviewer = excluded.interviewer,
        startedAt = excluded.startedAt,
        endedAt = excluded.endedAt,
        tags = excluded.tags,
        metadata = excluded.metadata`
    );

    stmt.run(
      normalized.id,
      normalized.title,
      normalized.description,
      normalized.interviewer,
      normalized.startedAt,
      normalized.endedAt,
      JSON.stringify(normalized.tags),
      JSON.stringify(normalized.metadata)
    );

    return normalized;
  };

  const updateSession = async (
    id: string,
    patch: InterviewSessionUpdate,
    commitContext?: AiTaskCommitContext
  ): Promise<InterviewSession | null> => {
    const update = buildSessionUpdate(patch);
    if (!update) {
      return getSession(id);
    }

    const stmt = db.prepare(
      `UPDATE InterviewSessions SET ${update.sets.join(', ')} WHERE id = ?`
    );
    if (commitContext) {
      const committed = runVersionedAiTaskUpdate({
        commitContext,
        resourceType: 'session',
        resourceId: id,
        update: () => stmt.run(...update.values, id),
        db,
      });
      if (!committed) {
        return null;
      }
    } else {
      stmt.run(...update.values, id);
    }
    return getSession(id);
  };

  const deleteSession = async (id: string): Promise<boolean> => {
    // First, delete all screenshots for this session
    await screenshotStorage.deleteSessionScreenshots(id);

    // 卡片是长期原子真相源；删除来源会话只会清空其 interviewId。
    const stmt = db.prepare('DELETE FROM InterviewSessions WHERE id = ?');
    const result = stmt.run(id);
    return result.changes > 0;
  };

  const listCards = async (
    interviewId: string,
    query: InterviewCardQuery = {}
  ): Promise<InterviewCard[]> => {
    // The composite index (interviewId, createdAt) eliminates filesort,
    // and WAL mode + larger cache dramatically improve query performance.
    // Full SELECT * is used to ensure all card fields are available.
    const rows = selectCardRows(db, interviewId, query);
    return rows.map(rowToCard);
  };

  const listCardsLite = async (
    interviewId: string,
    query: InterviewCardQuery = {}
  ): Promise<ReplayCardListItem[]> => {
    const rows = selectCardLiteRows(db, interviewId, query);
    return rows.map(rowToCardListItem);
  };

  const listContextCardsBefore = async (
    /** 中文：需要隔离的面试会话。 */ interviewId: string,
    /** 中文：当前请求的卡片边界。 */ cardId: string,
    /** 中文：历史轮数上限。 */ limit: number
  ): Promise<InterviewCard[]> =>
    selectContextCardsBefore(db, interviewId, cardId, limit).map(rowToCard);

  const countCards = async (interviewId: string): Promise<number> => {
    return countCardRows(db, interviewId);
  };

  const getCardDetail = async (
    interviewId: string,
    cardId: string,
    requestId?: string
  ): Promise<ReplayCardDetail | null> => {
    if (requestId && cancelledDetailRequestIds.has(requestId)) {
      cancelledDetailRequestIds.delete(requestId);
      return null;
    }
    const row = selectCardDetailRow(db, interviewId, cardId);
    if (!row) {
      if (requestId) {
        cancelledDetailRequestIds.delete(requestId);
      }
      return null;
    }
    if (requestId && cancelledDetailRequestIds.has(requestId)) {
      cancelledDetailRequestIds.delete(requestId);
      return null;
    }
    const detail = rowToCardDetail(row);
    if (requestId) {
      cancelledDetailRequestIds.delete(requestId);
    }
    return detail;
  };

  const cancelCardDetail = async (requestId: string): Promise<void> => {
    cancelledDetailRequestIds.add(requestId);
  };

  const upsertCard = async (
    /** 中文：要创建或更新的卡片完整数据。 */
    input: InterviewCardCreateInput,
    /** 中文：AI 结果的作用域和版本；普通 CRUD 不传入。 */
    commitContext?: AiTaskCommitContext
  ): Promise<InterviewCard> => {
    const normalized = normalizeCard(input);
    const existing = getCard(normalized.interviewId, normalized.cardId);
    const existingSourceDraftId = existing?.metadata?.sourceDraftId;
    const incomingSourceDraftId = normalized.metadata?.sourceDraftId;
    // 同一来源草稿的确认重试只返回既有卡片，避免覆盖用户后续编辑。
    if (
      typeof existingSourceDraftId === 'string' &&
      existingSourceDraftId &&
      existingSourceDraftId === incomingSourceDraftId
    ) {
      return existing;
    }
    const existingMetadata = existing?.metadata;
    const metadata = mergeCardMetadata(
      existingMetadata,
      normalized.metadata,
      normalized.keyPoints,
      normalized.explanation,
      normalized.reasoning
    );
    const stmt = db.prepare(
      `INSERT INTO Cards (
        cardId,
        interviewId,
        questionText,
        answerText,
        summary,
        createdAt,
        tags,
        metadata,
        inputImages,
        finalTokenUsage,
        provider,
        model,
        performance
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(cardId) DO UPDATE SET
        interviewId = excluded.interviewId,
        questionText = excluded.questionText,
        answerText = excluded.answerText,
        summary = excluded.summary,
        createdAt = excluded.createdAt,
        tags = excluded.tags,
        metadata = excluded.metadata,
        inputImages = excluded.inputImages,
        finalTokenUsage = excluded.finalTokenUsage,
        provider = excluded.provider,
        model = excluded.model,
        performance = excluded.performance`
    );

    const values = [
      normalized.cardId,
      normalized.interviewId,
      normalized.questionText,
      normalized.answerText ?? null,
      normalized.summary ?? null,
      normalized.createdAt,
      JSON.stringify(normalized.tags ?? []),
      metadata ? JSON.stringify(metadata) : null,
      normalized.inputImages ? JSON.stringify(normalized.inputImages) : null,
      normalized.finalTokenUsage
        ? JSON.stringify(normalized.finalTokenUsage)
        : null,
      normalized.provider ? JSON.stringify(normalized.provider) : null,
      normalized.model ?? null,
      normalized.performance ? JSON.stringify(normalized.performance) : null,
    ];
    if (commitContext) {
      const committed = runVersionedAiTaskUpdate({
        commitContext,
        resourceType: 'card',
        resourceId: JSON.stringify([normalized.interviewId, normalized.cardId]),
        update: () => stmt.run(...values),
        db,
      });
      if (!committed) {
        throw new Error('interview_ai_result_superseded');
      }
    } else {
      stmt.run(...values);
    }

    return {
      ...normalized,
      ...(metadata ? { metadata } : {}),
    };
  };

  const updateCard = async (
    interviewId: string,
    cardId: string,
    patch: InterviewCardUpdate,
    commitContext?: AiTaskCommitContext
  ): Promise<InterviewCard | null> => {
    const existing = getCard(interviewId, cardId);
    if (!existing) {
      return null;
    }
    const update = buildCardUpdate(patch, existing.metadata);
    if (!update) {
      return existing;
    }

    const stmt = db.prepare(
      `UPDATE Cards SET ${update.sets.join(
        ', '
      )} WHERE interviewId = ? AND cardId = ?`
    );
    if (commitContext) {
      const committed = runVersionedAiTaskUpdate({
        commitContext,
        resourceType: 'card',
        resourceId: JSON.stringify([interviewId, cardId]),
        update: () => stmt.run(...update.values, interviewId, cardId),
        db,
      });
      if (!committed) {
        return null;
      }
    } else {
      stmt.run(...update.values, interviewId, cardId);
    }
    return getCard(interviewId, cardId);
  };

  const deleteCard = async (
    interviewId: string,
    cardId: string
  ): Promise<boolean> => {
    return deleteReplayCardPermanently(
      {
        db,
        deleteAudioFile,
        now: deps.now ?? Date.now,
        logger,
      },
      interviewId,
      cardId
    );
  };

  const getCard = (
    interviewId: string,
    cardId: string
  ): InterviewCard | null => {
    const stmt = db.prepare(
      `SELECT * FROM Cards
       WHERE interviewId = ? AND cardId = ? AND archivedAt IS NULL`
    );
    const row = stmt.get(interviewId, cardId) as
      | Record<string, unknown>
      | undefined;
    return row ? rowToCard(row) : null;
  };

  return {
    listSessions,
    countSessions,
    getSession,
    upsertSession,
    updateSession,
    deleteSession,
    countCards,
    listCards,
    listCardsLite,
    listContextCardsBefore,
    getCardDetail,
    cancelCardDetail,
    upsertCard,
    updateCard,
    deleteCard,
  };
};

const resolveDbPath = (deps: InterviewReplayStoreDeps): string => {
  if (deps.resolveDbPath) {
    return deps.resolveDbPath();
  }
  return join(app.getPath('userData'), DEFAULT_DB_NAME);
};

const createFallbackLogger = (): Logger => ({
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
});
