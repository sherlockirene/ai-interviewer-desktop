// 真实 SQLite 覆盖卡片语音持久、幂等替换及卡片墓碑清理。
import Database from 'better-sqlite3';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { initializeReplayDatabase } from '../../interviewReplay/replayDbInit';
import { createCardQuestionSpeechStore } from '../cardQuestionSpeechStore';

const logger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
const databases: Database.Database[] = [];
afterEach(() => { for (const db of databases) if (db.open) db.close(); databases.length = 0; });
const setup = (path = ':memory:') => {
  const db = new Database(path); databases.push(db);
  initializeReplayDatabase(db, logger);
  db.prepare("INSERT OR IGNORE INTO InterviewSessions (id,title,startedAt) VALUES ('s','Test',1)").run();
  db.prepare("INSERT OR IGNORE INTO Cards (cardId,interviewId,questionText,createdAt,contentVersion) VALUES ('c','s','Question?',1,1)").run();
  return { db, store: createCardQuestionSpeechStore(db) };
};
const asset = (id = 'audio-1') => ({
  id, cardId: 'c', questionText: 'Question?', createdAt: 1,
  voice: { providerId: 'local-kokoro', serviceId: 'kokoro-v1_1', model: 'kokoro-v1_1', voiceId: '3' },
  audio: { bytes: new ArrayBuffer(48), mimeType: 'audio/wav' as const },
});
it('跨关闭恢复完整音频，默认保存保持首份资产，显式 CAS 才能替换', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'card-speech-'));
  try {
    const first = setup(join(dir, 'data.sqlite'));
    await first.store.saveCardQuestionSpeech({ asset: asset() });
    first.db.close();
    const second = setup(join(dir, 'data.sqlite'));
    expect(await second.store.getCardQuestionSpeech('c')).toEqual(asset());
    expect((await second.store.saveCardQuestionSpeech({ asset: asset('ignored') })).id).toBe('audio-1');
    await second.store.saveCardQuestionSpeech({ asset: asset('audio-2'), replaceAssetId: 'audio-1' });
    await expect(second.store.saveCardQuestionSpeech({ asset: asset('stale'), replaceAssetId: 'audio-1' })).rejects.toThrow('card_speech_conflict');
    expect((await second.store.getCardQuestionSpeech('c'))?.id).toBe('audio-2');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
it('卡片墓碑事务和物理删除均清理语音，迟到写入不能重新创建孤儿资产', async () => {
  const { db, store } = setup();
  await store.saveCardQuestionSpeech({ asset: asset() });
  db.prepare('UPDATE Cards SET deletedAt=2, archivedAt=2 WHERE cardId=?').run('c');
  expect(await store.getCardQuestionSpeech('c')).toBeNull();
  expect(db.prepare('SELECT count(*) AS n FROM CardQuestionSpeech').get()).toEqual({ n: 0 });
  await expect(store.saveCardQuestionSpeech({ asset: asset('late') })).rejects.toThrow('card_speech_card_unavailable');
  db.prepare('UPDATE Cards SET deletedAt=NULL, archivedAt=NULL WHERE cardId=?').run('c');
  await store.saveCardQuestionSpeech({ asset: asset() });
  db.prepare('DELETE FROM Cards WHERE cardId=?').run('c');
  expect(db.prepare('SELECT count(*) AS n FROM CardQuestionSpeech').get()).toEqual({ n: 0 });
});
it('拒绝旧题干和无效音频，失败替换保留原语音', async () => {
  const { store } = setup();
  await store.saveCardQuestionSpeech({ asset: asset() });
  await expect(store.saveCardQuestionSpeech({ asset: { ...asset('new'), questionText: 'Other?' }, replaceAssetId: 'audio-1' })).rejects.toThrow('card_speech_question_changed');
  await expect(store.saveCardQuestionSpeech({ asset: { ...asset('new'), audio: { bytes: new ArrayBuffer(0), mimeType: 'audio/wav' } }, replaceAssetId: 'audio-1' })).rejects.toThrow('card_speech_audio_invalid');
  expect((await store.getCardQuestionSpeech('c'))?.id).toBe('audio-1');
});
it('替换题目语音时保留旧版本，删除题卡后同步清理历史', async () => {
  const { db, store } = setup();
  await store.saveCardQuestionSpeech({ asset: asset() });
  await store.saveCardQuestionSpeech({ asset: asset('audio-2'), replaceAssetId: 'audio-1' });
  expect((await store.getCardQuestionSpeechHistory('c')).map(item => item.id)).toEqual(['audio-1', 'audio-2']);
  db.prepare('UPDATE Cards SET deletedAt=2, archivedAt=2 WHERE cardId=?').run('c');
  expect(await store.getCardQuestionSpeechHistory('c')).toEqual([]);
});
it('删除音频证据时删除对应语音资产，避免已删除音频再次出现', async () => {
  const { store } = setup();
  await store.saveCardQuestionSpeech({ asset: asset() });
  await store.saveCardQuestionSpeech({ asset: asset('audio-2'), replaceAssetId: 'audio-1' });
  await store.deleteCardQuestionSpeech('c', 'audio-1');
  expect((await store.getCardQuestionSpeechHistory('c')).map(item => item.id)).toEqual(['audio-2']);
  await store.deleteCardQuestionSpeech('c', 'audio-2');
  expect(await store.getCardQuestionSpeech('c')).toBeNull();
});
