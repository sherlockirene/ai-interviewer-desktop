import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('InterviewCoordinator 持久化接线边界', () => {
  it('使用唯一 AI 结果持久化适配器，不保留占位保存函数', () => {
    const source = readFileSync(
      new URL('../coordinatorOrchestration.ts', import.meta.url),
      'utf8'
    );

    expect(source).toContain('createInterviewAiPersistencePort');
    expect(source).not.toContain('saveAnswer: async');
    expect(source).not.toContain('savePartial: async');
  });
});
