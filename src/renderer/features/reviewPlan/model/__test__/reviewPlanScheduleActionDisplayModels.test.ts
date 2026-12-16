import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, expectTypeOf, it } from 'vitest';
import type {
  ReviewPlanNextActionDisplayModel,
  ReviewPlanScheduleSummaryDisplayModel,
  ReviewPlanFutureLoadDisplayModel,
} from '../display/reviewPlanScheduleActionDisplayModels';

const modelPath = resolve(
  process.cwd(),
  'src/renderer/features/reviewPlan/model/display/reviewPlanScheduleActionDisplayModels.ts'
);

const action: ReviewPlanNextActionDisplayModel = {
  state: 'ready',
  title: '开始复习',
  detail: '有 2 张卡建议今天完成。',
  actionLabel: '开始复习',
  action: 'practice',
  remainingCount: 2,
};

const summary: ReviewPlanScheduleSummaryDisplayModel = {
  budgetMinutes: 20,
  plannedMinutes: 8,
  readyCount: 2,
  laterCount: 1,
  earlyExposureCount: 0,
  completedCount: 0,
  explanation: '今日建议先完成到期卡。',
};

const futureLoad: ReviewPlanFutureLoadDisplayModel = {
  title: '未来七天负载',
  explanation: '正式排期由 FSRS 到期时间决定。',
  nextReviewLabel: '明天',
  refreshExplanation: '完成正式复习后刷新。',
  days: [],
};

describe('reviewPlanScheduleActionDisplayModels', () => {
  it('时间负载与行动模型拥有独立文件且不依赖 UI', () => {
    expect(existsSync(modelPath)).toBe(true);
    const source = readFileSync(modelPath, 'utf8');
    expect(source).not.toContain("from 'react'");
    expect(source).toContain('ReviewPlanNextActionDisplayModel');
    expect(source).toContain('ReviewPlanFutureLoadDisplayModel');
  });

  it('行动、今日摘要和未来负载保持公共字段契约', () => {
    expectTypeOf(action).toMatchTypeOf<ReviewPlanNextActionDisplayModel>();
    expectTypeOf(summary).toMatchTypeOf<ReviewPlanScheduleSummaryDisplayModel>();
    expectTypeOf(futureLoad).toMatchTypeOf<ReviewPlanFutureLoadDisplayModel>();
  });
});
