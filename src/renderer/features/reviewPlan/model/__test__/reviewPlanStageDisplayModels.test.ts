import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, expectTypeOf, it } from 'vitest';
import type {
  ReviewPlanStageDisplayModel,
  ReviewPlanStageCardDisplayModel,
  ReviewPlanStageCriterionDisplayModel,
} from '../display/reviewPlanStageDisplayModels';

const modelPath = resolve(
  process.cwd(),
  'src/renderer/features/reviewPlan/model/display/reviewPlanStageDisplayModels.ts'
);

const criterion: ReviewPlanStageCriterionDisplayModel = {
  id: 'again-clear',
  label: '重来卡清零',
  currentLabel: '0 张',
  targetLabel: '0 张',
  status: 'satisfied',
  explanation: '最近两次正式复习没有重来。',
  kind: 'mastery',
};

const card: ReviewPlanStageCardDisplayModel = {
  cardId: 'card-1',
  title: '缓存一致性',
  priority: 'high',
  priorityLabel: '高优先级',
  reason: '需要在模拟考试前稳定掌握。',
  state: 'active',
};

const stage: ReviewPlanStageDisplayModel = {
  id: 'focus',
  order: 2,
  title: '重点强化',
  objective: '补强薄弱卡片',
  status: 'active',
  progressLabel: '已达成 1 / 3 项通关条件',
  progressPercent: 33,
  criteriaLabels: ['重来卡清零'],
  cardTitles: ['缓存一致性'],
  criteria: [criterion],
  cards: [card],
};

describe('reviewPlanStageDisplayModels', () => {
  it('阶段展示模型拥有独立文件并保持无 UI 运行时依赖', () => {
    expect(existsSync(modelPath)).toBe(true);
    const source = readFileSync(modelPath, 'utf8');
    expect(source).not.toContain("from 'react'");
    expect(source).toContain('ReviewPlanStageCriterionDisplayModel');
    expect(source).toContain('ReviewPlanExamResultNoticeDisplayModel');
  });

  it('阶段条件、阶段卡片和阶段摘要保持类型契约', () => {
    expectTypeOf(criterion).toMatchTypeOf<ReviewPlanStageCriterionDisplayModel>();
    expectTypeOf(card).toMatchTypeOf<ReviewPlanStageCardDisplayModel>();
  });
});
