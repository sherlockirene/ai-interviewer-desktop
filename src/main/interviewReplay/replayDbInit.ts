// Database initialization helpers for interview replay storage.

import type Database from 'better-sqlite3';

import type { Logger } from 'lib/logger/Logger';

/** 卡片长期复习需要的完整表结构；会话只作为可选来源。 */
const createReviewableCardsTableSql = (/** 目标表名。 */ tableName: string) => `
  CREATE TABLE ${tableName} (
    cardId TEXT PRIMARY KEY,
    interviewId TEXT,
    questionText TEXT NOT NULL,
    answerText TEXT,
    summary TEXT,
    createdAt INTEGER NOT NULL,
    tags TEXT,
    metadata TEXT,
    inputImages TEXT,
    finalTokenUsage TEXT,
    provider TEXT,
    model TEXT,
    performance TEXT,
    contentVersion INTEGER NOT NULL DEFAULT 1,
    archivedAt INTEGER,
    deletedAt INTEGER,
    FOREIGN KEY (interviewId) REFERENCES InterviewSessions(id)
      ON DELETE SET NULL
  )
`;

/** 判断旧 Cards 是否仍把卡片强绑定到来源会话。 */
const needsCardOwnershipMigration = (
  /** 待检查的回放数据库。 */ db: Database.Database
): boolean => {
  const columns = db.prepare('PRAGMA table_info(Cards)').all() as Array<{
    name: string;
    notnull: number;
  }>;
  const interviewId = columns.find(column => column.name === 'interviewId');
  const foreignKeys = db
    .prepare('PRAGMA foreign_key_list(Cards)')
    .all() as Array<{ from: string; on_delete: string }>;
  const sourceForeignKey = foreignKeys.find(key => key.from === 'interviewId');
  return (
    interviewId?.notnull === 1 || sourceForeignKey?.on_delete !== 'SET NULL'
  );
};

/** 重建 Cards 约束，同时逐列复制全部既有业务证据。 */
const migrateCardOwnership = (
  /** 待迁移的回放数据库。 */ db: Database.Database,
  /** 记录低频迁移结果的应用日志。 */ logger: Logger
): void => {
  if (!needsCardOwnershipMigration(db)) return;
  const legacyTable = 'Cards_before_review_plan';
  const existingColumns = new Set(
    (
      db.prepare('PRAGMA table_info(Cards)').all() as Array<{ name: string }>
    ).map(column => column.name)
  );
  const selectColumn = (
    /** 目标 Cards 字段名。 */ name: string,
    /** 历史结构没有该字段时写入的 SQL 默认表达式。 */ fallback: string
  ) => (existingColumns.has(name) ? name : fallback);
  const copiedValues = [
    selectColumn('cardId', "''"),
    selectColumn('interviewId', 'NULL'),
    selectColumn('questionText', "''"),
    selectColumn('answerText', 'NULL'),
    selectColumn('summary', 'NULL'),
    selectColumn('createdAt', '0'),
    selectColumn('tags', 'NULL'),
    selectColumn('metadata', 'NULL'),
    selectColumn('inputImages', 'NULL'),
    selectColumn('finalTokenUsage', 'NULL'),
    selectColumn('provider', 'NULL'),
    selectColumn('model', 'NULL'),
    selectColumn('performance', 'NULL'),
    selectColumn('contentVersion', '1'),
    selectColumn('archivedAt', 'NULL'),
    selectColumn('deletedAt', 'NULL'),
  ].join(', ');
  db.pragma('foreign_keys = OFF');
  try {
    db.transaction(() => {
      db.exec(`ALTER TABLE Cards RENAME TO ${legacyTable}`);
      db.exec(createReviewableCardsTableSql('Cards'));
      db.exec(`
        INSERT INTO Cards (
          cardId, interviewId, questionText, answerText, summary, createdAt,
          tags, metadata, inputImages, finalTokenUsage, provider, model, performance,
          contentVersion, archivedAt, deletedAt
        )
        SELECT ${copiedValues}
        FROM ${legacyTable}
      `);
      db.exec(`DROP TABLE ${legacyTable}`);
    })();
    logger.info('replay.db.migration.card_optional_session_source');
  } finally {
    db.pragma('foreign_keys = ON');
  }
};

const migrateFinalTokenUsageWithoutTotal = (
  db: Database.Database,
  logger: Logger
): void => {
  const rows = db
    .prepare(
      'SELECT cardId, finalTokenUsage FROM Cards WHERE finalTokenUsage IS NOT NULL'
    )
    .all() as Array<{ cardId: string; finalTokenUsage: string }>;
  if (rows.length === 0) {
    return;
  }
  const updateStmt = db.prepare(
    'UPDATE Cards SET finalTokenUsage = ? WHERE cardId = ?'
  );
  let migrated = 0;
  for (const row of rows) {
    try {
      const parsed = JSON.parse(row.finalTokenUsage) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object') {
        continue;
      }
      const { total: _total, ...rest } = parsed;
      const next = {
        ...rest,
        input:
          typeof parsed.input === 'number' && Number.isFinite(parsed.input)
            ? parsed.input
            : 0,
        output:
          typeof parsed.output === 'number' && Number.isFinite(parsed.output)
            ? parsed.output
            : 0,
      };
      updateStmt.run(JSON.stringify(next), row.cardId);
      migrated += 1;
    } catch {
      // skip failed rows
    }
  }
  if (migrated > 0) {
    logger.info('replay.db.migration.strip_finalTokenUsage_total', {
      migrated,
    });
  }
};

/**
 * Initializes SQLite schema and indices for interview replay data.
 */
export const initializeReplayDatabase = (
  db: Database.Database,
  logger: Logger
): void => {
  try {
    db.pragma('foreign_keys = ON');
    // Performance pragmas: WAL allows concurrent reads, NORMAL reduces fsync overhead
    db.pragma('journal_mode = WAL');
    db.pragma('synchronous = NORMAL');
    db.pragma('cache_size = -64000'); // 64MB page cache
    db.pragma('temp_store = MEMORY');
    db.exec(`
      CREATE TABLE IF NOT EXISTS InterviewSessions (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        interviewer TEXT NOT NULL DEFAULT '',
        startedAt INTEGER NOT NULL,
        endedAt INTEGER,
        tags TEXT NOT NULL DEFAULT '[]',
        metadata TEXT NOT NULL DEFAULT '{}'
      );

      ${createReviewableCardsTableSql('Cards').replace('CREATE TABLE Cards', 'CREATE TABLE IF NOT EXISTS Cards')};

      CREATE INDEX IF NOT EXISTS idx_interview_startedAt
        ON InterviewSessions(startedAt);

      CREATE INDEX IF NOT EXISTS idx_cards_interviewId
        ON Cards(interviewId);

      CREATE INDEX IF NOT EXISTS idx_cards_createdAt
        ON Cards(createdAt);

      -- Composite index for listCards: covers WHERE interviewId + ORDER BY createdAt
      CREATE INDEX IF NOT EXISTS idx_cards_interview_created
        ON Cards(interviewId, createdAt);

      CREATE TABLE IF NOT EXISTS PendingAudioFileDeletions (
        path TEXT PRIMARY KEY,
        cardId TEXT NOT NULL,
        createdAt INTEGER NOT NULL,
        lastFailedAt INTEGER
      );

      -- AI 结果提交版本按资源和 scope 隔离，防止迟到结果覆盖新结果。
      CREATE TABLE IF NOT EXISTS AiTaskCommitVersions (
        resourceType TEXT NOT NULL,
        resourceId TEXT NOT NULL,
        scopeKey TEXT NOT NULL,
        requestVersion INTEGER NOT NULL,
        PRIMARY KEY (resourceType, resourceId, scopeKey)
      );
    `);

    // Migration: Add inputImages column if not exists
    try {
      db.prepare('SELECT inputImages FROM Cards LIMIT 1').run();
    } catch {
      db.exec('ALTER TABLE Cards ADD COLUMN inputImages TEXT');
      logger.info('replay.db.migration.added_inputImages');
    }

    // Migration: Add finalTokenUsage column if not exists
    try {
      db.prepare('SELECT finalTokenUsage FROM Cards LIMIT 1').run();
    } catch {
      db.exec('ALTER TABLE Cards ADD COLUMN finalTokenUsage TEXT');
      logger.info('replay.db.migration.added_finalTokenUsage');
    }
    migrateFinalTokenUsageWithoutTotal(db, logger);

    // Migration: Add provider column if not exists
    try {
      db.prepare('SELECT provider FROM Cards LIMIT 1').run();
    } catch {
      db.exec('ALTER TABLE Cards ADD COLUMN provider TEXT');
      logger.info('replay.db.migration.added_provider');
    }

    // Migration: Add model column if not exists
    try {
      db.prepare('SELECT model FROM Cards LIMIT 1').run();
    } catch {
      db.exec('ALTER TABLE Cards ADD COLUMN model TEXT');
      logger.info('replay.db.migration.added_model');
    }

    // Migration: Add performance column if not exists
    try {
      db.prepare('SELECT performance FROM Cards LIMIT 1').run();
    } catch {
      db.exec('ALTER TABLE Cards ADD COLUMN performance TEXT');
      logger.info('replay.db.migration.added_performance');
    }

    // Migration: 卡片内容版本用于让历次练习保留当时参考答案快照。
    try {
      db.prepare('SELECT contentVersion FROM Cards LIMIT 1').run();
    } catch {
      db.exec(
        'ALTER TABLE Cards ADD COLUMN contentVersion INTEGER NOT NULL DEFAULT 1'
      );
      logger.info('replay.db.migration.added_contentVersion');
    }

    // Migration: 长期卡片被计划或练习引用后只允许归档。
    try {
      db.prepare('SELECT archivedAt FROM Cards LIMIT 1').run();
    } catch {
      db.exec('ALTER TABLE Cards ADD COLUMN archivedAt INTEGER');
      logger.info('replay.db.migration.added_archivedAt');
    }

    // Migration: 永久删除只保留无内容墓碑，与可恢复归档明确区分。
    try {
      db.prepare('SELECT deletedAt FROM Cards LIMIT 1').run();
    } catch {
      db.exec('ALTER TABLE Cards ADD COLUMN deletedAt INTEGER');
      logger.info('replay.db.migration.addedDeletedAt');
    }

    migrateCardOwnership(db, logger);
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_cards_interviewId
        ON Cards(interviewId);
      CREATE INDEX IF NOT EXISTS idx_cards_createdAt
        ON Cards(createdAt);
      CREATE INDEX IF NOT EXISTS idx_cards_interview_created
        ON Cards(interviewId, createdAt);
    `);
  } catch (_error) {
    logger.error('replay.store.init.failed', {
      module: 'replay',
      operation: 'init',
    });
    throw _error;
  }
};
