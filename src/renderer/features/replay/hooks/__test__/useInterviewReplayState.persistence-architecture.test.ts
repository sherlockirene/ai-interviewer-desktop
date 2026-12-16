import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('Replay QA 持久化接线边界', () => {
  it('短期记忆接入按请求会话读取的持久化历史与有效流式答案', () => {
    const source = readFileSync(
      new URL('../useInterviewReplayState.ts', import.meta.url),
      'utf8'
    );
    expect(source).toContain('runtime.service.listContextCardsBefore');
    expect(source).toContain('captureActiveReplayAnswers');
    expect(source).toContain('isReplayAnswerSnapshotCurrent');
  });
  it('只使用统一 AI 结果持久化适配器，不在 Hook 内重复实现结果保存', () => {
    const source = readFileSync(
      new URL('../useInterviewReplayState.ts', import.meta.url),
      'utf8'
    );

    expect(source).toContain('createInterviewAiPersistencePort');
    expect(source).toContain('createInterviewAiReplayCardWriter');
    expect(source).not.toContain('saveAnswer: async');
    expect(source).not.toContain('savePartial: async');
  });
});
