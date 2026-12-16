// replayStoreListQueries centralizes list SQL execution for replay store.
import type Database from 'better-sqlite3';
import type {
  InterviewCardQuery,
  InterviewListQuery,
} from 'shared/interview-replay/types';

import { MAX_SHORT_TERM_MEMORY_TURNS } from 'lib/memory/memorySettingLimits';
import { normalizeCardQuery, normalizeListQuery } from './replayNormalize';

/** 中文：以当前卡片为边界读取同一会话中此前的题目和答案摘要。 */
export const selectContextCardsBefore = (
  /** 中文：当前会话存储连接。 */
  db: Database.Database,
  /** 中文：要读取的会话身份。 */
  interviewId: string,
  /** 中文：当前请求卡片身份，不包含在历史中。 */
  cardId: string,
  /** 中文：最多读取的历史轮数。 */
  limit: number
): Record<string, unknown>[] => {
  const safeLimit = Number.isFinite(limit)
    ? Math.min(MAX_SHORT_TERM_MEMORY_TURNS, Math.max(0, Math.floor(limit)))
    : 0;
  if (!safeLimit) return [];
  const target = db
    .prepare(
      'SELECT 1 FROM Cards WHERE interviewId = ? AND cardId = ? AND archivedAt IS NULL'
    )
    .get(interviewId, cardId);
  if (!target) throw new Error('context_target_unavailable');
  const rows = db
    .prepare(`
    WITH target AS (
      SELECT rowid AS seq, createdAt FROM Cards
      WHERE interviewId = ? AND cardId = ? AND archivedAt IS NULL
    )
    SELECT c.cardId, c.interviewId, c.questionText,
      CASE WHEN json_valid(c.metadata) AND json_extract(c.metadata, '$.answerStatus') = 'partial'
        THEN NULL ELSE c.summary END AS summary,
      c.createdAt
    FROM Cards c JOIN target t
    WHERE c.interviewId = ? AND c.archivedAt IS NULL
      AND (c.createdAt < t.createdAt OR (c.createdAt = t.createdAt AND c.rowid < t.seq))
    ORDER BY c.createdAt DESC, c.rowid DESC LIMIT ?
  `)
    .all(interviewId, cardId, interviewId, safeLimit) as Record<
    string,
    unknown
  >[];
  return rows.reverse();
};

export const selectSessionRows = (
  db: Database.Database,
  query: InterviewListQuery = {}
): Record<string, unknown>[] => {
  const normalized = normalizeListQuery(query);
  const filters: string[] = [];
  const params: Array<string | number> = [];

  if (normalized.query) {
    filters.push('(title LIKE ? OR description LIKE ? OR interviewer LIKE ?)');
    const pattern = `%${normalized.query}%`;
    params.push(pattern, pattern, pattern);
  }

  if (normalized.tags.length > 0) {
    for (const tag of normalized.tags) {
      filters.push('EXISTS (SELECT 1 FROM json_each(tags) WHERE value = ?)');
      params.push(tag);
    }
  }

  const whereClause =
    filters.length > 0 ? `WHERE ${filters.join(' AND ')}` : '';
  const orderClause =
    normalized.order === 'asc'
      ? 'ORDER BY startedAt ASC'
      : 'ORDER BY startedAt DESC';

  const listSql = [
    'SELECT * FROM InterviewSessions',
    whereClause,
    orderClause,
    'LIMIT ? OFFSET ?',
  ]
    .filter(Boolean)
    .join(' ');

  const stmt = db.prepare(listSql);
  return stmt.all(...params, normalized.limit, normalized.offset) as Record<
    string,
    unknown
  >[];
};

export const countSessionRows = (
  db: Database.Database,
  query: InterviewListQuery = {}
): number => {
  const normalized = normalizeListQuery(query);
  const filters: string[] = [];
  const params: Array<string | number> = [];

  if (normalized.query) {
    filters.push('(title LIKE ? OR description LIKE ? OR interviewer LIKE ?)');
    const pattern = `%${normalized.query}%`;
    params.push(pattern, pattern, pattern);
  }

  if (normalized.tags.length > 0) {
    for (const tag of normalized.tags) {
      filters.push('EXISTS (SELECT 1 FROM json_each(tags) WHERE value = ?)');
      params.push(tag);
    }
  }

  const whereClause =
    filters.length > 0 ? `WHERE ${filters.join(' AND ')}` : '';
  const countSql = `SELECT COUNT(*) as total FROM InterviewSessions ${whereClause}`;
  const stmt = db.prepare(countSql);
  const row = stmt.get(...params) as { total: number } | undefined;
  return row?.total ?? 0;
};

export const selectCardRows = (
  db: Database.Database,
  interviewId: string,
  query: InterviewCardQuery = {}
): Record<string, unknown>[] => {
  const normalized = normalizeCardQuery(query);
  const filters: string[] = ['interviewId = ?', 'archivedAt IS NULL'];
  const params: Array<string | number> = [interviewId];

  if (normalized.query) {
    filters.push(
      '(questionText LIKE ? OR answerText LIKE ? OR summary LIKE ?)'
    );
    const pattern = `%${normalized.query}%`;
    params.push(pattern, pattern, pattern);
  }

  if (normalized.tags.length > 0) {
    for (const tag of normalized.tags) {
      filters.push('EXISTS (SELECT 1 FROM json_each(tags) WHERE value = ?)');
      params.push(tag);
    }
  }

  const stmt = db.prepare(
    `SELECT * FROM Cards WHERE ${filters.join(
      ' AND '
    )} ORDER BY createdAt DESC LIMIT ? OFFSET ?`
  );

  return stmt.all(...params, normalized.limit, normalized.offset) as Record<
    string,
    unknown
  >[];
};

export const selectCardLiteRows = (
  db: Database.Database,
  interviewId: string,
  query: InterviewCardQuery = {}
): Record<string, unknown>[] => {
  const normalized = normalizeCardQuery(query);
  const filters: string[] = ['interviewId = ?', 'archivedAt IS NULL'];
  const params: Array<string | number> = [interviewId];

  if (normalized.query) {
    filters.push('(questionText LIKE ?)');
    const pattern = `%${normalized.query}%`;
    params.push(pattern);
  }

  if (normalized.tags.length > 0) {
    for (const tag of normalized.tags) {
      filters.push('EXISTS (SELECT 1 FROM json_each(tags) WHERE value = ?)');
      params.push(tag);
    }
  }

  const stmt = db.prepare(
    `SELECT
      cardId,
      interviewId,
      questionText,
      createdAt,
      metadata,
      inputImages,
      CASE
        WHEN json_extract(metadata, '$.answerStatus') = 'partial' THEN 'partial'
        WHEN json_extract(metadata, '$.answerStatus') = 'done' THEN 'done'
        WHEN summary IS NOT NULL AND trim(summary) <> '' THEN 'done'
        WHEN answerText IS NOT NULL AND trim(answerText) <> '' THEN 'done'
        ELSE NULL
      END AS answerStatus
     FROM Cards
     WHERE ${filters.join(' AND ')}
     ORDER BY createdAt DESC
     LIMIT ? OFFSET ?`
  );

  return stmt.all(...params, normalized.limit, normalized.offset) as Record<
    string,
    unknown
  >[];
};

export const selectCardDetailRow = (
  db: Database.Database,
  interviewId: string,
  cardId: string
): Record<string, unknown> | undefined => {
  const stmt = db.prepare(
    `SELECT
      cardId,
      interviewId,
      summary,
      metadata,
      inputImages,
      finalTokenUsage,
      provider,
      model,
      performance
    FROM Cards
    WHERE interviewId = ? AND cardId = ? AND archivedAt IS NULL`
  );
  return stmt.get(interviewId, cardId) as Record<string, unknown> | undefined;
};

export const countCardRows = (
  db: Database.Database,
  interviewId: string
): number => {
  const stmt = db.prepare(
    `SELECT COUNT(*) as total FROM Cards
     WHERE interviewId = ? AND archivedAt IS NULL`
  );
  const row = stmt.get(interviewId) as { total: number } | undefined;
  return row?.total ?? 0;
};
