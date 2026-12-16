// 复习练习事实、FSRS 状态、队列快照与生成游标的 SQLite 写入。
import type Database from 'better-sqlite3';
import type {
  CardMemoryState,
  CommitPracticeReviewInput,
  DailyQueueSnapshot,
  PracticeAttempt,
  ReviewPlanGenerationJob,
  ReviewPlanGraphCheckpoint,
} from 'shared/review-plan/types';
import { mapPracticeAttempt } from './reviewPlanStoreMappers';

/** 创建练习与调度写操作；所有方法共享同一个 SQLite 连接。 */
export const createReviewPlanStorePracticeWrites = (
  /** 已完成计划表初始化的数据库连接。 */ db: Database.Database
) => {
  const persistPracticeAttempt = (
    /** 要保存或幂等重试的练习记录。 */ attempt: PracticeAttempt
  ): PracticeAttempt => {
    const existing = db
      .prepare('SELECT * FROM PracticeAttempts WHERE id = ?')
      .get(attempt.id) as Record<string, unknown> | undefined;
    if (existing && existing.status !== 'draft') {
      return mapPracticeAttempt(existing);
    }
    db.prepare(
      `INSERT INTO PracticeAttempts (
        id, cardId, planId, planVersionId, practiceMode, answerText, audioBindings,
        selfRating, aiReviewArtifactId, cardSnapshot, status,
        startedAt, completedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        practiceMode = excluded.practiceMode,
        answerText = excluded.answerText,
        audioBindings = excluded.audioBindings,
        selfRating = excluded.selfRating,
        aiReviewArtifactId = excluded.aiReviewArtifactId,
        cardSnapshot = excluded.cardSnapshot,
        status = excluded.status,
        completedAt = excluded.completedAt`
    ).run(
      attempt.id,
      attempt.cardId,
      attempt.planId ?? null,
      attempt.planVersionId ?? null,
      attempt.practiceMode ?? 'scheduled',
      attempt.answerText ?? null,
      JSON.stringify(attempt.audioBindings),
      attempt.selfRating ?? null,
      attempt.aiReviewArtifactId ?? null,
      JSON.stringify(attempt.cardSnapshot),
      attempt.status,
      attempt.startedAt,
      attempt.completedAt ?? null
    );
    const saved = db
      .prepare('SELECT * FROM PracticeAttempts WHERE id = ?')
      .get(attempt.id) as Record<string, unknown>;
    return mapPracticeAttempt(saved);
  };

  const savePracticeAttempt = async (
    /** 要保存或幂等重试的练习记录。 */ attempt: PracticeAttempt
  ): Promise<PracticeAttempt> => persistPracticeAttempt(attempt);

  const persistCardMemoryState = (
    /** 新的全局卡片记忆状态。 */ state: CardMemoryState,
    /** 写入方读取到的旧状态版本；首次写入为 0。 */ expectedVersion = 0
  ): CardMemoryState => {
    const current = db
      .prepare('SELECT version FROM CardMemoryStates WHERE cardId = ?')
      .get(state.cardId) as { version: number } | undefined;
    if ((current?.version ?? 0) !== expectedVersion) {
      throw new Error('card_memory_version_conflict');
    }
    db.prepare(
      `INSERT INTO CardMemoryStates (cardId, stateJson, version)
       VALUES (?, ?, ?)
       ON CONFLICT(cardId) DO UPDATE SET
         stateJson = excluded.stateJson,
         version = excluded.version`
    ).run(state.cardId, JSON.stringify(state), state.version);
    return state;
  };

  const saveCardMemoryState = async (
    /** 新的全局卡片记忆状态。 */ state: CardMemoryState,
    /** 写入方读取到的旧状态版本；首次写入为 0。 */ expectedVersion = 0
  ): Promise<CardMemoryState> => persistCardMemoryState(state, expectedVersion);

  const commitPracticeReview = async (
    /** 一次完成练习产生的全部持久化事实。 */ input: CommitPracticeReviewInput
  ): Promise<PracticeAttempt> =>
    db.transaction(() => {
      if (
        input.attempt.status !== 'completed' ||
        input.reviewLog.attemptId !== input.attempt.id ||
        input.reviewLog.cardId !== input.attempt.cardId ||
        input.memoryState.cardId !== input.attempt.cardId
      ) {
        throw new Error('practice_review_commit_input_mismatch');
      }
      const existingLog = db
        .prepare('SELECT attemptId FROM CardReviewLogs WHERE attemptId = ?')
        .get(input.attempt.id) as { attemptId: string } | undefined;
      if (existingLog) {
        const existingAttempt = db
          .prepare('SELECT * FROM PracticeAttempts WHERE id = ?')
          .get(input.attempt.id) as Record<string, unknown> | undefined;
        if (!existingAttempt)
          throw new Error('practice_review_attempt_missing');
        return mapPracticeAttempt(existingAttempt);
      }
      const savedAttempt = persistPracticeAttempt(input.attempt);
      persistCardMemoryState(input.memoryState, input.expectedMemoryVersion);
      db.prepare(
        `INSERT INTO CardReviewLogs (
          id, cardId, attemptId, logJson, reviewedAt
        ) VALUES (?, ?, ?, ?, ?)`
      ).run(
        input.reviewLog.id,
        input.reviewLog.cardId,
        input.reviewLog.attemptId,
        JSON.stringify(input.reviewLog),
        input.reviewLog.reviewedAt
      );
      return savedAttempt;
    })();

  const saveDailyQueueSnapshot = async (
    /** 某日确定性队列快照。 */ snapshot: DailyQueueSnapshot
  ): Promise<DailyQueueSnapshot> => {
    db.prepare(
      `INSERT INTO DailyQueueSnapshots (
        id, queueDate, snapshotJson, generatedAt
      ) VALUES (?, ?, ?, ?)
      ON CONFLICT(queueDate) DO UPDATE SET
        id = excluded.id,
        snapshotJson = excluded.snapshotJson,
        generatedAt = excluded.generatedAt`
    ).run(
      snapshot.id,
      snapshot.queueDate,
      JSON.stringify(snapshot),
      snapshot.generatedAt
    );
    return snapshot;
  };

  const saveGraphCheckpoint = async (
    /** 待保存的轻量 Graph 游标。 */ checkpoint: ReviewPlanGraphCheckpoint
  ): Promise<ReviewPlanGraphCheckpoint> => {
    db.prepare(
      `INSERT INTO ReviewPlanGraphCheckpoints (
        threadId, graphSchemaVersion, stateJson, updatedAt
      ) VALUES (?, ?, ?, ?)
      ON CONFLICT(threadId) DO UPDATE SET
        graphSchemaVersion = excluded.graphSchemaVersion,
        stateJson = excluded.stateJson,
        updatedAt = excluded.updatedAt`
    ).run(
      checkpoint.threadId,
      checkpoint.graphSchemaVersion,
      JSON.stringify(checkpoint.state),
      checkpoint.updatedAt
    );
    return checkpoint;
  };

  const saveGenerationJob = async (
    /** 待创建或推进状态的生成任务。 */ job: ReviewPlanGenerationJob
  ): Promise<ReviewPlanGenerationJob> => {
    db.prepare(
      `INSERT INTO ReviewPlanGenerationJobs (id, jobJson, updatedAt)
       VALUES (?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         jobJson = excluded.jobJson,
         updatedAt = excluded.updatedAt`
    ).run(job.id, JSON.stringify(job), job.updatedAt);
    return job;
  };

  return {
    savePracticeAttempt,
    saveCardMemoryState,
    commitPracticeReview,
    saveDailyQueueSnapshot,
    saveGraphCheckpoint,
    saveGenerationJob,
  };
};
