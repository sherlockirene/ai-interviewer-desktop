import { describe, expect, it } from 'vitest';

import type { AiTaskUserFacingStateSnapshot } from '../aiTaskUserFacingState';
import { aggregateAiTaskUserFacingStatus } from '../aiTaskUserFacingStatus';

const createSnapshot = (
  /** 中文：测试快照需要覆盖的任务状态。 */
  status: AiTaskUserFacingStateSnapshot['status'],
  /** 中文：测试快照所属的稳定请求编号。 */
  requestId: string,
  /** 中文：测试快照形成时间，用于验证最近终态窗口。 */
  occurredAt: string,
  /** 中文：测试快照所属任务，缺省使用 QA。 */
  taskType = 'interview-answer'
): AiTaskUserFacingStateSnapshot => ({
  scope: { taskType, requestId },
  status,
  hasUsableResult: false,
  persistence: 'not_required',
  occurredAt,
} as AiTaskUserFacingStateSnapshot);

describe('aggregateAiTaskUserFacingStatus', () => {
  it('按失败、未保存、运行中、部分完成、最近完成、空闲聚合并行任务', () => {
    const now = new Date('2026-08-30T00:00:10.000Z');
    const running = createSnapshot(
      'running',
      'running',
      '2026-08-30T00:00:09.000Z',
      'review-plan-generation'
    );
    const partial = createSnapshot(
      'partial',
      'partial',
      '2026-08-30T00:00:09.500Z'
    );
    const persistenceFailed = createSnapshot(
      'persistence_failed',
      'unsaved',
      '2026-08-30T00:00:09.700Z'
    );
    const failed = createSnapshot(
      'failed',
      'failed',
      '2026-08-30T00:00:09.800Z'
    );

    expect(
      aggregateAiTaskUserFacingStatus(
        [running, partial, persistenceFailed, failed],
        { now }
      )
    ).toMatchObject({ status: 'failed', label: 'AI 回答失败' });
    expect(
      aggregateAiTaskUserFacingStatus(
        [running, partial, persistenceFailed],
        { now }
      )
    ).toMatchObject({ status: 'persistence_failed', label: 'AI 回答未保存' });
    expect(
      aggregateAiTaskUserFacingStatus([running, partial], { now })
    ).toMatchObject({ status: 'running', label: '复习计划生成中' });
    expect(
      aggregateAiTaskUserFacingStatus([partial], { now })
    ).toMatchObject({ status: 'partial', label: 'AI 回答部分完成' });
    expect(
      aggregateAiTaskUserFacingStatus(
        [createSnapshot('completed', 'done', '2026-08-30T00:00:09.000Z')],
        { now }
      )
    ).toMatchObject({ status: 'completed', label: 'AI 回答已完成' });
    expect(
      aggregateAiTaskUserFacingStatus(
        [createSnapshot('completed', 'old', '2026-08-29T23:59:00.000Z')],
        { now }
      )
    ).toMatchObject({ status: 'idle', label: 'AI Ready' });
  });

  it('同时运行多个请求时只显示任务数量，不混淆会话作用域', () => {
    const result = aggregateAiTaskUserFacingStatus([
      createSnapshot('running', 'a', '2026-08-30T00:00:00.000Z'),
      createSnapshot(
        'running',
        'b',
        '2026-08-30T00:00:01.000Z',
        'interview-context-resume'
      ),
    ]);

    expect(result).toMatchObject({
      status: 'running',
      label: '2 个 AI 任务生成中',
      taskCount: 2,
    });
  });
});
