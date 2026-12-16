// 整轮复盘公开入口的组件边界回归测试。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ENTRY_FILE = resolve(
  process.cwd(),
  'src/renderer/features/interview/ui/reviewInsights/CandidateSessionReviewInsight.tsx'
);

describe('CandidateSessionReviewInsight 结构边界', () => {
  it('公开入口保持精简并组装四个独立报告区块', () => {
    const source = readFileSync(ENTRY_FILE, 'utf8');
    const lineCount = source.split(/\r?\n/u).length;

    expect(lineCount).toBeLessThanOrEqual(300);
    expect(source).toContain('<CandidateSessionReviewOverview');
    expect(source).toContain('<CandidateSessionQuestionReport');
    expect(source).toContain('<CandidateSessionDimensionReport');
    expect(source).toContain('<CandidateSessionStudyPlan');
  });
});
