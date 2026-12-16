import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('InterviewAiSnapshotService 持久化边界', () => {
  it('只维护内存快照，不直接依赖 replay 写入器', () => {
    const source = readFileSync(
      new URL('../coordinator/handlers/interviewAiSnapshotService.ts', import.meta.url),
      'utf8'
    );

    expect(source).not.toContain('InterviewReplayRecorder');
    expect(source).not.toContain('recordCard(');
  });
});
