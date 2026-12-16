// 复习计划业务真相源的 SQLite 表结构初始化。
import type Database from 'better-sqlite3';
import type { Logger } from 'lib/logger/Logger';

/** 初始化复习计划、练习、排期和 Graph 游标表。 */
export const initializeReviewPlanDatabase = (
  /** 与回放卡片共享同一文件的 SQLite 连接。 */ db: Database.Database,
  /** 记录低频初始化失败的主进程日志。 */ logger: Logger
): void => {
  try {
    db.pragma('foreign_keys = ON');
    db.exec(`
      CREATE TABLE IF NOT EXISTS StudyDirectionProposals (
        id TEXT PRIMARY KEY,
        sourceKind TEXT NOT NULL,
        sourceJson TEXT NOT NULL,
        suggestionJson TEXT NOT NULL,
        relatedCardIds TEXT NOT NULL,
        inputFingerprint TEXT NOT NULL,
        status TEXT NOT NULL,
        createdAt INTEGER NOT NULL,
        selectedAt INTEGER
      );

      CREATE TABLE IF NOT EXISTS ReviewPlans (
        id TEXT PRIMARY KEY,
        status TEXT NOT NULL,
        archivedFromStatus TEXT,
        currentVersionId TEXT,
        graphSchemaVersion INTEGER NOT NULL,
        createdAt INTEGER NOT NULL,
        updatedAt INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ReviewPlanVersions (
        id TEXT PRIMARY KEY,
        planId TEXT NOT NULL,
        versionNumber INTEGER NOT NULL,
        baseVersionId TEXT,
        directionProposalId TEXT,
        proposalArtifactId TEXT,
        title TEXT NOT NULL,
        goal TEXT NOT NULL,
        rationale TEXT NOT NULL,
        durationDays INTEGER NOT NULL,
        dailyMinutes INTEGER NOT NULL,
        intensity TEXT NOT NULL,
        successCriteria TEXT NOT NULL,
        createdBy TEXT NOT NULL,
        createdAt INTEGER NOT NULL,
        UNIQUE(planId, versionNumber),
        FOREIGN KEY (planId) REFERENCES ReviewPlans(id) ON DELETE RESTRICT,
        FOREIGN KEY (baseVersionId) REFERENCES ReviewPlanVersions(id)
          ON DELETE RESTRICT,
        FOREIGN KEY (directionProposalId) REFERENCES StudyDirectionProposals(id)
          ON DELETE SET NULL
      );

      CREATE TABLE IF NOT EXISTS ReviewPlanStages (
        id TEXT PRIMARY KEY,
        planVersionId TEXT NOT NULL,
        stageOrder INTEGER NOT NULL,
        title TEXT NOT NULL,
        objective TEXT NOT NULL,
        focusAreas TEXT NOT NULL,
        successCriteria TEXT NOT NULL,
        kind TEXT NOT NULL,
        returnToStageId TEXT,
        maximumDurationDays INTEGER,
        policyJson TEXT,
        UNIQUE(planVersionId, stageOrder),
        FOREIGN KEY (planVersionId) REFERENCES ReviewPlanVersions(id)
          ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS ReviewPlanCards (
        planVersionId TEXT NOT NULL,
        stageId TEXT NOT NULL,
        cardId TEXT NOT NULL,
        priority TEXT NOT NULL,
        reason TEXT NOT NULL,
        source TEXT NOT NULL,
        baselineScore REAL,
        PRIMARY KEY (planVersionId, cardId),
        FOREIGN KEY (planVersionId) REFERENCES ReviewPlanVersions(id)
          ON DELETE CASCADE,
        FOREIGN KEY (stageId) REFERENCES ReviewPlanStages(id)
          ON DELETE CASCADE,
        FOREIGN KEY (cardId) REFERENCES Cards(cardId) ON DELETE RESTRICT
      );

      CREATE TABLE IF NOT EXISTS NewCardIntents (
        id TEXT PRIMARY KEY,
        planVersionId TEXT NOT NULL,
        stageId TEXT NOT NULL,
        proposalJson TEXT NOT NULL,
        status TEXT NOT NULL,
        generatedCardId TEXT,
        createdAt INTEGER NOT NULL,
        errorCode TEXT,
        FOREIGN KEY (planVersionId) REFERENCES ReviewPlanVersions(id)
          ON DELETE CASCADE,
        FOREIGN KEY (stageId) REFERENCES ReviewPlanStages(id)
          ON DELETE CASCADE,
        FOREIGN KEY (generatedCardId) REFERENCES Cards(cardId)
          ON DELETE SET NULL
      );

      CREATE TABLE IF NOT EXISTS PracticeAttempts (
        id TEXT PRIMARY KEY,
        cardId TEXT NOT NULL,
        planId TEXT,
        planVersionId TEXT,
        practiceMode TEXT,
        answerText TEXT,
        audioBindings TEXT NOT NULL,
        selfRating TEXT,
        aiReviewArtifactId TEXT,
        cardSnapshot TEXT NOT NULL,
        status TEXT NOT NULL,
        startedAt INTEGER NOT NULL,
        completedAt INTEGER,
        FOREIGN KEY (cardId) REFERENCES Cards(cardId) ON DELETE RESTRICT,
        FOREIGN KEY (planId) REFERENCES ReviewPlans(id) ON DELETE SET NULL,
        FOREIGN KEY (planVersionId) REFERENCES ReviewPlanVersions(id)
          ON DELETE SET NULL
      );

      CREATE TABLE IF NOT EXISTS ReviewPracticeSessions (
        sessionId TEXT PRIMARY KEY,
        planId TEXT NOT NULL,
        planVersionId TEXT NOT NULL,
        practiceMode TEXT NOT NULL,
        orderedCardIds TEXT NOT NULL,
        queueItems TEXT,
        currentIndex INTEGER NOT NULL,
        currentAttemptId TEXT,
        status TEXT NOT NULL,
        startedAt INTEGER NOT NULL,
        updatedAt INTEGER NOT NULL,
        completedAt INTEGER
      );

      CREATE TABLE IF NOT EXISTS CardMemoryStates (
        cardId TEXT PRIMARY KEY,
        stateJson TEXT NOT NULL,
        version INTEGER NOT NULL,
        FOREIGN KEY (cardId) REFERENCES Cards(cardId) ON DELETE RESTRICT
      );

      CREATE TABLE IF NOT EXISTS CardReviewLogs (
        id TEXT PRIMARY KEY,
        cardId TEXT NOT NULL,
        attemptId TEXT NOT NULL UNIQUE,
        logJson TEXT NOT NULL,
        reviewedAt INTEGER NOT NULL,
        FOREIGN KEY (cardId) REFERENCES Cards(cardId) ON DELETE RESTRICT,
        FOREIGN KEY (attemptId) REFERENCES PracticeAttempts(id)
          ON DELETE RESTRICT
      );

      CREATE TABLE IF NOT EXISTS DailyQueueSnapshots (
        id TEXT PRIMARY KEY,
        queueDate TEXT NOT NULL UNIQUE,
        snapshotJson TEXT NOT NULL,
        generatedAt INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ReviewPlanExamResults (
        id TEXT PRIMARY KEY,
        planId TEXT NOT NULL,
        planVersionId TEXT NOT NULL,
        resultJson TEXT NOT NULL,
        completedAt INTEGER NOT NULL,
        FOREIGN KEY (planId) REFERENCES ReviewPlans(id) ON DELETE CASCADE,
        FOREIGN KEY (planVersionId) REFERENCES ReviewPlanVersions(id)
          ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS ReviewPlanArtifacts (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        payloadJson TEXT NOT NULL,
        inputFingerprint TEXT NOT NULL,
        createdAt INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ReviewPlanGraphCheckpoints (
        threadId TEXT PRIMARY KEY,
        graphSchemaVersion INTEGER NOT NULL,
        stateJson TEXT NOT NULL,
        updatedAt INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ReviewPlanGenerationJobs (
        id TEXT PRIMARY KEY,
        jobJson TEXT NOT NULL,
        updatedAt INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_review_plan_generation_jobs_updated
        ON ReviewPlanGenerationJobs(updatedAt DESC);

      CREATE TABLE IF NOT EXISTS ReviewPlanEvaluations (
        id TEXT PRIMARY KEY,
        planId TEXT NOT NULL,
        planVersionId TEXT NOT NULL,
        evaluationJson TEXT NOT NULL,
        inputFingerprint TEXT NOT NULL,
        createdAt INTEGER NOT NULL,
        FOREIGN KEY (planId) REFERENCES ReviewPlans(id) ON DELETE RESTRICT,
        FOREIGN KEY (planVersionId) REFERENCES ReviewPlanVersions(id)
          ON DELETE RESTRICT
      );

      CREATE TABLE IF NOT EXISTS PendingReviewPlanPatches (
        id TEXT PRIMARY KEY,
        planId TEXT NOT NULL,
        baseVersionId TEXT NOT NULL,
        patchJson TEXT NOT NULL,
        status TEXT NOT NULL,
        createdAt INTEGER NOT NULL,
        resolvedAt INTEGER,
        FOREIGN KEY (planId) REFERENCES ReviewPlans(id) ON DELETE RESTRICT,
        FOREIGN KEY (baseVersionId) REFERENCES ReviewPlanVersions(id)
          ON DELETE RESTRICT
      );

      CREATE UNIQUE INDEX IF NOT EXISTS idx_review_plan_evaluation_input
        ON ReviewPlanEvaluations(planId, inputFingerprint);

      CREATE INDEX IF NOT EXISTS idx_review_plan_versions_plan
        ON ReviewPlanVersions(planId, versionNumber);
      CREATE INDEX IF NOT EXISTS idx_review_plan_cards_card
        ON ReviewPlanCards(cardId);
      CREATE INDEX IF NOT EXISTS idx_practice_attempts_card
        ON PracticeAttempts(cardId, startedAt);
      CREATE INDEX IF NOT EXISTS idx_practice_attempts_plan
        ON PracticeAttempts(planId, startedAt);
      CREATE INDEX IF NOT EXISTS idx_practice_sessions_plan
        ON ReviewPracticeSessions(planId, status, updatedAt DESC);
      CREATE INDEX IF NOT EXISTS idx_review_plan_exam_results_plan
        ON ReviewPlanExamResults(planId, completedAt, id);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_practice_sessions_active_plan
        ON ReviewPracticeSessions(planId) WHERE status = 'active';
      CREATE INDEX IF NOT EXISTS idx_direction_source
        ON StudyDirectionProposals(sourceKind, createdAt);
    `);
    const versionColumns = db
      .prepare('PRAGMA table_info(ReviewPlanVersions)')
      .all() as Array<{ name: string }>;
    if (!versionColumns.some(column => column.name === 'proposalArtifactId')) {
      // 已有开发数据库采用增量列迁移，避免重建表破坏不可变版本历史。
      db.exec(
        'ALTER TABLE ReviewPlanVersions ADD COLUMN proposalArtifactId TEXT'
      );
    }
    const planColumns = db
      .prepare('PRAGMA table_info(ReviewPlans)')
      .all() as Array<{ name: string }>;
    if (!planColumns.some(column => column.name === 'archivedFromStatus')) {
      // 旧计划没有归档来源状态；恢复时统一按 paused 安全兼容。
      db.exec('ALTER TABLE ReviewPlans ADD COLUMN archivedFromStatus TEXT');
    }
    const planCardColumns = db
      .prepare('PRAGMA table_info(ReviewPlanCards)')
      .all() as Array<{ name: string }>;
    if (!planCardColumns.some(column => column.name === 'baselineScore')) {
      // 已有计划关系不具备可信历史评分，迁移只增加空列，禁止推测回填。
      db.exec('ALTER TABLE ReviewPlanCards ADD COLUMN baselineScore REAL');
    }
    const stageColumns = db
      .prepare('PRAGMA table_info(ReviewPlanStages)')
      .all() as Array<{ name: string }>;
    if (!stageColumns.some(column => column.name === 'policyJson')) {
      // 旧阶段没有程序策略；空列保留旧计划的 legacy 计算口径。
      db.exec('ALTER TABLE ReviewPlanStages ADD COLUMN policyJson TEXT');
    }
    const practiceAttemptColumns = db
      .prepare('PRAGMA table_info(PracticeAttempts)')
      .all() as Array<{ name: string }>;
    if (
      !practiceAttemptColumns.some(column => column.name === 'practiceMode')
    ) {
      // 旧练习记录没有模式字段，读取时统一按正式排期练习兼容。
      db.exec('ALTER TABLE PracticeAttempts ADD COLUMN practiceMode TEXT');
    }
    const practiceSessionColumns = db
      .prepare('PRAGMA table_info(ReviewPracticeSessions)')
      .all() as Array<{ name: string }>;
    if (!practiceSessionColumns.some(column => column.name === 'queueItems')) {
      // 旧会话继续由 orderedCardIds 恢复，新写入以带类型队列项为真相源。
      db.exec('ALTER TABLE ReviewPracticeSessions ADD COLUMN queueItems TEXT');
    }
  } catch (error) {
    logger.error('review_plan.db.init.failed', {
      module: 'review_plan',
      operation: 'init',
    });
    throw error;
  }
};
