// review-plan.workspace.v1 状态模型与清单合同：锁定 12 态顺序与画幅能力。
import { describe, expect, it } from 'vitest';
import { reviewPlanWorkspaceV1Manifest } from '../manifest';
import { REVIEW_PLAN_WORKSPACE_STATES } from '../reviewPlanWorkspaceStates';

describe('review-plan.workspace.v1 manifest', () => {
  it('按叙事顺序声明 12 个页面状态', () => {
    expect(REVIEW_PLAN_WORKSPACE_STATES).toEqual([
      'directions',
      'destination',
      'generating',
      'overview-initial',
      'practice-answering',
      'practice-revealed',
      'practice-history',
      'practice-current',
      'practice-progress',
      'practice-final',
      'practice-rated',
      'overview-updated',
    ]);
  });

  it('清单固定 ID、状态、画幅与画布', () => {
    expect(reviewPlanWorkspaceV1Manifest.id).toBe('review-plan.workspace.v1');
    expect(reviewPlanWorkspaceV1Manifest.version).toBe(1);
    expect(reviewPlanWorkspaceV1Manifest.stateIds).toEqual(
      REVIEW_PLAN_WORKSPACE_STATES
    );
    expect(reviewPlanWorkspaceV1Manifest.formats).toEqual([
      'landscape',
      'vertical',
    ]);
    expect(reviewPlanWorkspaceV1Manifest.canvas).toEqual({
      width: 1680,
      height: 980,
    });
    expect(reviewPlanWorkspaceV1Manifest.anchors).toHaveLength(7);
  });
});
