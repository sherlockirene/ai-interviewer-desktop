import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Database from 'better-sqlite3';
import { selectCardLiteRows, countCardRows } from '../replayStoreListQueries';
import { initializeReplayDatabase } from '../replayDbInit';

describe('selectCardLiteRows', () => {
  let db: Database.Database;
  const interviewId = 'test-interview-1';

  beforeEach(() => {
    db = new Database(':memory:');
    initializeReplayDatabase(db, {
      debug: () => {},
      info: () => {},
      warn: () => {},
      error: () => {},
    } as any);
    // Insert parent session first to satisfy FK constraint
    db.prepare(
      `INSERT INTO InterviewSessions (id, title, startedAt) VALUES (?, ?, ?)`
    ).run(interviewId, 'Test Interview', 1000);
    const insert = db.prepare(
      `INSERT INTO Cards (cardId, interviewId, questionText, answerText, createdAt)
       VALUES (?, ?, ?, ?, ?)`
    );
    for (let i = 1; i <= 55; i++) {
      insert.run(`card-${i}`, interviewId, `Q${i}`, `A${i}`, i * 1000);
    }
  });

  afterEach(() => {
    db.close();
  });

  it('默认加载最新 50 张卡片（DESC 排序）', () => {
    const rows = selectCardLiteRows(db, interviewId);
    expect(rows).toHaveLength(50);
    // DESC order: newest first → card-55 is newest
    expect(rows[0].cardId).toBe('card-55');
    expect(rows[49].cardId).toBe('card-6');
  });

  it('offset=50 时加载第 51~55 张（更早的卡片）', () => {
    const rows = selectCardLiteRows(db, interviewId, { offset: 50, limit: 10 });
    expect(rows).toHaveLength(5);
    expect(rows[0].cardId).toBe('card-5');
    expect(rows[4].cardId).toBe('card-1');
  });

  it('少于 50 张时返回全部', () => {
    const smallId = 'small-interview';
    db.prepare(
      `INSERT INTO InterviewSessions (id, title, startedAt) VALUES (?, ?, ?)`
    ).run(smallId, 'Small Interview', 2000);
    const insert = db.prepare(
      `INSERT INTO Cards (cardId, interviewId, questionText, createdAt) VALUES (?, ?, ?, ?)`
    );
    for (let i = 1; i <= 3; i++) insert.run(`sc-${i}`, smallId, `Q${i}`, i * 1000);
    const rows = selectCardLiteRows(db, smallId);
    expect(rows).toHaveLength(3);
  });

  it('offset 超出范围时返回空数组', () => {
    const rows = selectCardLiteRows(db, interviewId, { offset: 100 });
    expect(rows).toHaveLength(0);
  });
});

describe('countCardRows', () => {
  let db: Database.Database;
  const interviewId = 'test-interview-1';

  beforeEach(() => {
    db = new Database(':memory:');
    initializeReplayDatabase(db, {
      debug: () => {},
      info: () => {},
      warn: () => {},
      error: () => {},
    } as any);
    db.prepare(
      `INSERT INTO InterviewSessions (id, title, startedAt) VALUES (?, ?, ?)`
    ).run(interviewId, 'Test Interview', 1000);
    const insert = db.prepare(
      `INSERT INTO Cards (cardId, interviewId, questionText, answerText, createdAt) VALUES (?, ?, ?, ?, ?)`
    );
    for (let i = 1; i <= 55; i++) {
      insert.run(`card-${i}`, interviewId, `Q${i}`, `A${i}`, i * 1000);
    }
  });

  afterEach(() => {
    db.close();
  });

  it('返回正确的卡片总数', () => {
    expect(countCardRows(db, interviewId)).toBe(55);
  });

  it('不存在的 interviewId 返回 0', () => {
    expect(countCardRows(db, 'nonexistent')).toBe(0);
  });
});
