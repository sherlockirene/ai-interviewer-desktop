import type Database from 'better-sqlite3';
import type {
  CardMemoryState,
  CardReviewLog,
  DailyQueueSnapshot,
  PracticeAttempt,
  ReviewPlanExamResult,
  ReviewPracticeCard,
} from 'shared/review-plan/types';
import {
  mapPracticeAttempt,
  mapReviewPlanExamResult,
  mapReviewPracticeCard,
} from './reviewPlanStoreMappers';

type ParseJson = <T>(value: unknown) => T;

/** 创建练习、FSRS 与考试结果的只读目录操作。 */
export const createReviewPlanStorePracticeReads = (
  /** 已完成计划表初始化的数据库连接。 */ db: Database.Database,
  /** 目录统一使用的 JSON 解析边界。 */ parseJson: ParseJson
) => {
  const listExamResults = async (
    /** 所属长期计划。 */ planId: string
  ): Promise<ReviewPlanExamResult[]> =>
    (
      db
        .prepare(
          `SELECT * FROM ReviewPlanExamResults
           WHERE planId = ? ORDER BY completedAt ASC, id ASC`
        )
        .all(planId) as Record<string, unknown>[]
    ).map(mapReviewPlanExamResult);

  const getPracticeCard = async (
    /** 全局原子卡片标识。 */ cardId: string
  ): Promise<ReviewPracticeCard | null> => {
    const row = db
      .prepare('SELECT * FROM Cards WHERE cardId = ? AND archivedAt IS NULL')
      .get(cardId) as Record<string, unknown> | undefined;
    return row ? mapReviewPracticeCard(row) : null;
  };

  const listPracticeAttempts = async (
    /** 要读取历次回答的卡片标识。 */ cardId: string
  ): Promise<PracticeAttempt[]> =>
    (
      db
        .prepare(
          'SELECT * FROM PracticeAttempts WHERE cardId = ? ORDER BY startedAt DESC, id ASC'
        )
        .all(cardId) as Record<string, unknown>[]
    ).map(mapPracticeAttempt);

  const listCardMemoryStates = async (
    /** 要批量读取的卡片标识。 */ cardIds: string[]
  ): Promise<CardMemoryState[]> => {
    const uniqueIds = [...new Set(cardIds)].filter(Boolean);
    if (uniqueIds.length === 0) return [];
    const placeholders = uniqueIds.map(() => '?').join(',');
    return (
      db
        .prepare(
          `SELECT stateJson FROM CardMemoryStates WHERE cardId IN (${placeholders})`
        )
        .all(...uniqueIds) as Array<{ stateJson: string }>
    ).map(row => parseJson<CardMemoryState>(row.stateJson));
  };

  const listCardReviewLogs = async (
    /** 要批量读取状态迁移历史的卡片标识。 */ cardIds: string[]
  ): Promise<CardReviewLog[]> => {
    const uniqueIds = [...new Set(cardIds)].filter(Boolean);
    if (uniqueIds.length === 0) return [];
    const placeholders = uniqueIds.map(() => '?').join(',');
    return (
      db
        .prepare(
          `SELECT logJson FROM CardReviewLogs
           WHERE cardId IN (${placeholders})
           ORDER BY reviewedAt DESC, id ASC`
        )
        .all(...uniqueIds) as Array<{ logJson: string }>
    ).map(row => parseJson<CardReviewLog>(row.logJson));
  };

  const getDailyQueueSnapshot = async (
    /** 本地队列日期，格式为 YYYY-MM-DD。 */ queueDate: string
  ): Promise<DailyQueueSnapshot | null> => {
    const row = db
      .prepare(
        'SELECT snapshotJson FROM DailyQueueSnapshots WHERE queueDate = ?'
      )
      .get(queueDate) as { snapshotJson: string } | undefined;
    return row ? parseJson<DailyQueueSnapshot>(row.snapshotJson) : null;
  };

  return {
    listExamResults,
    getPracticeCard,
    listPracticeAttempts,
    listCardMemoryStates,
    listCardReviewLogs,
    getDailyQueueSnapshot,
  };
};
