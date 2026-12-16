// 用真实 SQLite 和正式会话服务验证模拟会话的保存与恢复。
import Database from 'better-sqlite3';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { InterviewReplayService } from 'renderer/application/domain/replay/core/facade/InterviewReplayService';
import type { ReplayAiRuntime } from 'renderer/application/domain/replay/core/ai/replayAiRuntime';
import { getInterviewSessionKind } from 'renderer/application/domain/interviewMode/interviewSessionKind';
import type { InterviewReplayFacade } from 'renderer/facade/domain/InterviewReplayFacade';
import { createInterviewReplayStore } from '../InterviewReplayStore';
import { createCardQuestionSpeechStore } from '../../reviewPlan/cardQuestionSpeechStore';
import { restoreGeneratedQuestionEvidence } from 'renderer/application/domain/replay/audio/restoreGeneratedQuestionEvidence';
import { readAudioBindings } from 'renderer/application/domain/replay/audioBindings';

vi.mock('electron', () => ({ app: { getPath: () => '/mock/userData' } }));

it('新服务实例能够从数据库恢复模拟会话来源、难度与当前回答', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'mock-interview-'));
  const dbPath = join(directory, 'interviews.sqlite');
  let db = new Database(dbPath);
  const logger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  /** 中文：模拟生产桥，将批量读取及卡片详情转接到真实 SQLite。 */
  const createFacade = (): InterviewReplayFacade => {
    const store = createInterviewReplayStore({ logger, deps: { db } });
    return { ...store, listFullCardsForExport: store.listCards, getCardDetail: (sessionId, cardId) => store.getCardDetail(sessionId, cardId) };
  };
  try {
    const facade = createFacade();
    await facade.upsertSession({ id: 'legacy', title: '历史面试', startedAt: 1 });
    const first = new InterviewReplayService({ facade, logger });
    const created = await first.createSession({ metadata: { kind: 'mock' } });
    expect(created).not.toBeNull();
    if (!created) return;
    await first.updateSession(created.id, { metadata: { kind: 'mock', mockDifficulty: 'challenge', interviewContext: { resume: { rawText: '简历' }, jobDescription: { rawText: '岗位' } } } });
    await facade.upsertCard({ interviewId: created.id, cardId: 'q1', questionText: '请介绍项目', createdAt: 2, metadata: { candidateAnswerText: '已保存的回答' } });
    db.close();
    db = new Database(dbPath);
    const second = new InterviewReplayService({ facade: createFacade(), logger });
    await second.loadSessions();
    const sessions = second.getViewState().sessions;
    expect(getInterviewSessionKind(sessions.find(item => item.id === 'legacy')?.metadata)).toBe('live');
    expect(getInterviewSessionKind(sessions.find(item => item.id === created.id)?.metadata)).toBe('mock');
    await second.selectSession(created.id);
    expect(second.getViewState().selectedSession).toMatchObject({ endedAt: null, metadata: { kind: 'mock', mockDifficulty: 'challenge', interviewContext: { resume: { rawText: '简历' } } } });
    expect(second.getViewState().activeCardDetail).toMatchObject({ cardId: 'q1', metadata: { candidateAnswerText: '已保存的回答' } });
  } finally { db.close(); rmSync(directory, { recursive: true, force: true }); }
});

it('真实存储中首题、回答、追问和结束能够组成一轮模拟面试', async () => {
  const db = new Database(':memory:');
  const logger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const store = createInterviewReplayStore({ logger, deps: { db } });
  const facade: InterviewReplayFacade = { ...store, listFullCardsForExport: store.listCards, getCardDetail: (sessionId, cardId) => store.getCardDetail(sessionId, cardId) };
  const questions = ['请介绍你的缓存设计。', '如何验证缓存一致性？'];
  const runtime: ReplayAiRuntime = {
    aiFacade: { executeAiTask: vi.fn(async input => ({ rawText: JSON.stringify(input.requestMeta?.taskType === 'replay-card-review' ? { intent: '缓存一致性', expectedCapabilities: ['缓存'], dimensions: { coverage: { score: 60, evidence: '缺少失败保障', detail: { strength: '提到重试', gap: '未说明重试失败后的保障', improvementAction: '说明补偿', rewriteExample: '加入可靠补偿' } } }, overall: { summary: '需要补充失败保障', fullRewriteExample: '使用可靠消息和补偿' }, reviewFocus: '失败保障', priority: 'high' } : { questionText: questions.shift(), referenceAnswer: { summary: '说明设计', keyPoints: ['一致性'], explanation: '结合验证' }, evaluationFocus: ['设计'], difficulty: 'intermediate', rationale: '针对岗位' }), answer: { summary: '', keyPoints: [], explanation: '' }, requestMeta: input.requestMeta })), cancelAiTask: vi.fn() },
    contextAssembler: { assembleAsMessages: vi.fn(), assembleStructured: vi.fn(), assemble: vi.fn() }, memoryProvider: { search: vi.fn(), write: vi.fn() },
    getMemoryConfig: () => ({ shortTermEnabled: false, longTermEnabled: false, shortTermN: 0, longTermTopK: 0 }), getAiRequestTimeoutMs: () => 10000,
    getInterviewContext: () => ({ enabled: true, promptContext: '后端岗位与缓存经历' }),
  };
  try {
    const service = new InterviewReplayService({ facade, ai: runtime, logger });
    const session = await service.createSession({ metadata: { kind: 'mock', mockDifficulty: 'standard' } });
    expect(session).not.toBeNull();
    if (!session) return;
    const first = await service.generateInterviewerFirstQuestion(session.id);
    expect(first?.questionText).toBe('请介绍你的缓存设计。');
    if (!first) return;
    await service.updateCandidateAnswer(session.id, first.cardId, '使用重试和对账');
    const next = await service.generateMockNextQuestion(session.id, first.cardId);
    expect(next?.questionText).toBe('如何验证缓存一致性？');
    expect(next?.metadata?.questionStrategy).toMatchObject({ direction: 'follow_up', sourceCardId: first.cardId });
    expect(await store.listCards(session.id)).toHaveLength(2);
    expect(await store.getCardDetail(session.id, first.cardId)).toMatchObject({ metadata: { candidateAnswerText: '使用重试和对账' } });
    await service.updateSession(session.id, { endedAt: 100 });
    expect(await store.getSession(session.id)).toMatchObject({ endedAt: 100, metadata: { kind: 'mock' } });
  } finally { db.close(); }
});

it('历史模拟朗读可恢复到正式问题音频绑定并由既有删除链移除', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'mock-speech-evidence-'));
  const db = new Database(':memory:');
  const logger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const store = createInterviewReplayStore({ logger, deps: { db } });
  const facade: InterviewReplayFacade = { ...store, listFullCardsForExport: store.listCards, getCardDetail: (sessionId, cardId) => store.getCardDetail(sessionId, cardId) };
  try {
    const replay = new InterviewReplayService({ facade, logger });
    const session = await replay.createSession({ metadata: { kind: 'mock' } });
    if (!session) throw new Error('session_missing');
    await facade.upsertCard({ interviewId: session.id, cardId: 'q1', questionText: '问题', createdAt: 1 });
    const speech = createCardQuestionSpeechStore(db);
    const audio = new ArrayBuffer(48);
    await speech.saveCardQuestionSpeech({ asset: { id: 'a1', cardId: 'q1', questionText: '问题', createdAt: 1, voice: { providerId: 'p', serviceId: 's', model: 'm', voiceId: 'v' }, audio: { bytes: audio, mimeType: 'audio/wav' } } });
    await replay.selectSession(session.id);
    const file = join(directory, 'q1.wav');
    await restoreGeneratedQuestionEvidence({ sessionId: session.id, cardId: 'q1', boundSegmentIds: [], load: speech.getCardQuestionSpeechHistory, save: async input => { writeFileSync(file, Buffer.from(input.audio)); return { path: file }; }, bind: input => replay.bindAudioSegment(input) });
    const detail = await store.getCardDetail(session.id, 'q1');
    expect(readAudioBindings(detail?.metadata).questionSource).toEqual([expect.objectContaining({ segmentId: 'a1', storageRef: file, captureConfig: expect.objectContaining({ source: 'generated_tts' }) })]);
    expect(readFileSync(file).byteLength).toBe(48);
    await replay.deleteAudioBindingSegment({ sessionId: session.id, cardId: 'q1', slot: 'questionSource', segmentId: 'a1' });
    expect(readAudioBindings((await store.getCardDetail(session.id, 'q1'))?.metadata).questionSource).toEqual([]);
  } finally { db.close(); rmSync(directory, { recursive: true, force: true }); }
});
