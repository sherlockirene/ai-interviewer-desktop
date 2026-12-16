// Tests for replay database migration with AI result metadata columns.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Database from 'better-sqlite3';
import { initializeReplayDatabase } from '../replayDbInit';
import type { Logger } from 'lib/logger/Logger';

describe('replayDbInit AI result metadata migration', () => {
  let db: Database.Database;
  const mockLogger: Logger = {
    debug: () => {},
    info: () => {},
    warn: () => {},
    error: () => {},
  };

  beforeEach(() => {
    // Create in-memory database for testing
    db = new Database(':memory:');
  });

  afterEach(() => {
    db.close();
  });

  it('should add performance column when initializing new database', () => {
    initializeReplayDatabase(db, mockLogger);

    // 【红测】验证 performance 列存在
    const tableInfo = db.prepare("PRAGMA table_info(Cards)").all() as Array<{ name: string }>;
    const columnNames = tableInfo.map(col => col.name);

    expect(columnNames).toContain('performance');
    expect(columnNames).toContain('model');
  });

  it('should add performance column to existing database via migration', () => {
    // Simulate existing database without performance column
    db.exec(`
      CREATE TABLE Cards (
        cardId TEXT PRIMARY KEY,
        interviewId TEXT NOT NULL,
        questionText TEXT NOT NULL,
        createdAt INTEGER NOT NULL,
        finalTokenUsage TEXT,
        provider TEXT
      );
    `);

    // Run migration
    initializeReplayDatabase(db, mockLogger);

    // 【验证】验证 performance 列已添加
    const tableInfo = db.prepare("PRAGMA table_info(Cards)").all() as Array<{ name: string }>;
    const columnNames = tableInfo.map(col => col.name);

    expect(columnNames).toContain('performance');
    expect(columnNames).toContain('model');
  });

  it('should be able to insert and retrieve performance data', () => {
    initializeReplayDatabase(db, mockLogger);

    // Insert parent session first (for foreign key)
    db.prepare(`
      INSERT INTO InterviewSessions (id, title, startedAt)
      VALUES (?, ?, ?)
    `).run('session-1', 'Test Session', Date.now());

    // Insert test data with performance
    const performance = {
      totalDurationMs: 1200,
      firstTokenLatencyMs: 250,
      streamDeltaCount: 15,
      streamFallbackOccurred: false,
    };

    db.prepare(`
      INSERT INTO Cards (cardId, interviewId, questionText, createdAt, performance)
      VALUES (?, ?, ?, ?, ?)
    `).run('card-1', 'session-1', 'Test question', Date.now(), JSON.stringify(performance));

    // Retrieve and verify
    const row = db.prepare('SELECT performance FROM Cards WHERE cardId = ?').get('card-1') as { performance: string };

    expect(row).toBeDefined();
    expect(JSON.parse(row.performance)).toEqual(performance);
  });

  it('should strip total from historical finalTokenUsage', () => {
    // Create tables manually to simulate old schema
    db.exec(`
      CREATE TABLE InterviewSessions (
        id TEXT PRIMARY KEY, title TEXT NOT NULL, startedAt INTEGER NOT NULL
      );
      CREATE TABLE Cards (
        cardId TEXT PRIMARY KEY, interviewId TEXT NOT NULL,
        questionText TEXT NOT NULL, createdAt INTEGER NOT NULL,
        finalTokenUsage TEXT
      );
    `);
    db.prepare("INSERT INTO InterviewSessions (id, title, startedAt) VALUES (?, ?, ?)").run('s1', 'Test', Date.now());

    // Insert row with old-style finalTokenUsage (has total)
    db.prepare(`INSERT INTO Cards (cardId, interviewId, questionText, createdAt, finalTokenUsage)
      VALUES (?, ?, ?, ?, ?)`).run(
      'card-1', 's1', 'Q?', Date.now(),
      JSON.stringify({ input: 100, output: 50, total: 150 })
    );

    // Insert row with only total
    db.prepare(`INSERT INTO Cards (cardId, interviewId, questionText, createdAt, finalTokenUsage)
      VALUES (?, ?, ?, ?, ?)`).run(
      'card-2', 's1', 'Q?', Date.now(),
      JSON.stringify({ total: 200 })
    );

    // Insert row with modern multimodal fields
    db.prepare(`INSERT INTO Cards (cardId, interviewId, questionText, createdAt, finalTokenUsage)
      VALUES (?, ?, ?, ?, ?)`).run(
      'card-4', 's1', 'Q?', Date.now(),
      JSON.stringify({
        input: 229,
        output: 134,
        total: 363,
        textInputTokens: 182,
        imageInputTokens: 47,
        rawUsagePayload: {
          input_tokens: 229,
          output_tokens: 134,
          total_tokens: 363,
          image_tokens: 47,
        },
      })
    );

    // Insert row with malformed JSON
    db.prepare(`INSERT INTO Cards (cardId, interviewId, questionText, createdAt, finalTokenUsage)
      VALUES (?, ?, ?, ?, ?)`).run(
      'card-3', 's1', 'Q?', Date.now(),
      'not-json'
    );

    // Run migration
    initializeReplayDatabase(db, mockLogger);

    // Verify: card-1 should have {input: 100, output: 50}
    const row1 = db.prepare('SELECT finalTokenUsage FROM Cards WHERE cardId = ?').get('card-1') as { finalTokenUsage: string };
    expect(JSON.parse(row1.finalTokenUsage)).toEqual({ input: 100, output: 50 });

    // Verify: card-2 should have {input: 0, output: 0} (no input/output in old data)
    const row2 = db.prepare('SELECT finalTokenUsage FROM Cards WHERE cardId = ?').get('card-2') as { finalTokenUsage: string };
    expect(JSON.parse(row2.finalTokenUsage)).toEqual({ input: 0, output: 0 });

    // Verify: card-3 should be unchanged (malformed, migration skips it)
    const row3 = db.prepare('SELECT finalTokenUsage FROM Cards WHERE cardId = ?').get('card-3') as { finalTokenUsage: string };
    expect(row3.finalTokenUsage).toBe('not-json');

    const row4 = db.prepare('SELECT finalTokenUsage FROM Cards WHERE cardId = ?').get('card-4') as { finalTokenUsage: string };
    expect(JSON.parse(row4.finalTokenUsage)).toEqual({
      input: 229,
      output: 134,
      textInputTokens: 182,
      imageInputTokens: 47,
      rawUsagePayload: {
        input_tokens: 229,
        output_tokens: 134,
        total_tokens: 363,
        image_tokens: 47,
      },
    });
  });

  it('把旧卡片迁移为可选会话来源并在删除来源时保留全部复盘证据', () => {
    db.exec(`
      CREATE TABLE InterviewSessions (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        interviewer TEXT NOT NULL DEFAULT '',
        startedAt INTEGER NOT NULL,
        endedAt INTEGER,
        tags TEXT NOT NULL DEFAULT '[]',
        metadata TEXT NOT NULL DEFAULT '{}'
      );
      CREATE TABLE Cards (
        cardId TEXT PRIMARY KEY,
        interviewId TEXT NOT NULL,
        questionText TEXT NOT NULL,
        answerText TEXT,
        summary TEXT,
        createdAt INTEGER NOT NULL,
        tags TEXT,
        metadata TEXT,
        inputImages TEXT,
        finalTokenUsage TEXT,
        provider TEXT,
        performance TEXT,
        FOREIGN KEY (interviewId) REFERENCES InterviewSessions(id)
          ON DELETE CASCADE
      );
    `);
    const metadata = {
      candidateAnswerText: '真实回答',
      review: { status: 'ready', intent: '验证迁移' },
      audioBindings: [{ segmentId: 'audio-1', storageRef: 'app://audio/1' }],
    };
    db.prepare(
      'INSERT INTO InterviewSessions (id, title, startedAt) VALUES (?, ?, ?)'
    ).run('session-legacy', '历史会话', 100);
    db.prepare(
      `INSERT INTO Cards (
        cardId, interviewId, questionText, answerText, summary,
        createdAt, tags, metadata, inputImages, finalTokenUsage,
        provider, performance
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'card-legacy',
      'session-legacy',
      '历史问题',
      '参考答案',
      '历史摘要',
      101,
      JSON.stringify(['后端']),
      JSON.stringify(metadata),
      JSON.stringify(['app://image/1']),
      JSON.stringify({ input: 10, output: 5 }),
      'openai',
      JSON.stringify({ totalDurationMs: 100 })
    );

    initializeReplayDatabase(db, mockLogger);
    db.prepare('DELETE FROM InterviewSessions WHERE id = ?').run(
      'session-legacy'
    );

    const card = db
      .prepare('SELECT * FROM Cards WHERE cardId = ?')
      .get('card-legacy') as Record<string, unknown> | undefined;
    const columns = db.prepare('PRAGMA table_info(Cards)').all() as Array<{
      name: string;
      notnull: number;
    }>;
    const interviewIdColumn = columns.find(
      column => column.name === 'interviewId'
    );
    const foreignKeys = db.prepare('PRAGMA foreign_key_list(Cards)').all() as
      Array<{ from: string; on_delete: string }>;

    expect(card).toMatchObject({
      interviewId: null,
      questionText: '历史问题',
      answerText: '参考答案',
      summary: '历史摘要',
      contentVersion: 1,
    });
    expect(JSON.parse(String(card?.metadata))).toEqual(metadata);
    expect(JSON.parse(String(card?.inputImages))).toEqual(['app://image/1']);
    expect(interviewIdColumn?.notnull).toBe(0);
    expect(
      foreignKeys.find(key => key.from === 'interviewId')?.on_delete
    ).toBe('SET NULL');
  });
});
