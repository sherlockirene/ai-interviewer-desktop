import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, expectTypeOf, it } from 'vitest';
import type {
  ReviewQueueItemDisplayModel,
  ReviewTodayActivityDisplayModel,
} from '../display/reviewPlanQueueActivityDisplayModels';

const modelPath = resolve(
  process.cwd(),
  'src/renderer/features/reviewPlan/model/display/reviewPlanQueueActivityDisplayModels.ts'
);

const queueItem: ReviewQueueItemDisplayModel = {
  id: 'queue-1',
  cardId: 'card-1',
  title: '缓存一致性',
  reasonLabels: ['正式到期', '阶段补强'],
  estimatedMinutes: 4,
  scheduleLabel: '现在可复习',
  availability: 'ready',
  status: 'pending',
  stageLabel: '重点强化',
  memoryLabel: '学习中',
  arrangementExplanation: '正式到期与阶段补强合并为一张卡。',
};

const activity: ReviewTodayActivityDisplayModel = {
  cardCount: 1,
  practiceCount: 2,
  progressedCriteriaCount: 1,
  records: [
    {
      id: 'record-1',
      cardId: queueItem.cardId,
      title: queueItem.title,
      resultTones: ['again', 'mastery'],
      practiceCount: 2,
    },
  ],
};

describe('reviewPlanQueueActivityDisplayModels', () => {
  it('今日队列和练习活动拥有独立展示模型文件', () => {
    expect(existsSync(modelPath)).toBe(true);
    const source = readFileSync(modelPath, 'utf8');
    expect(source).not.toContain("from 'react'");
    expect(source).toContain('ReviewQueueItemDisplayModel');
    expect(source).toContain('ReviewTodayActivityDisplayModel');
  });

  it('队列来源标签与活动圆点保留稳定类型', () => {
    expectTypeOf(queueItem).toMatchTypeOf<ReviewQueueItemDisplayModel>();
    expectTypeOf(activity).toMatchTypeOf<ReviewTodayActivityDisplayModel>();
  });
});
