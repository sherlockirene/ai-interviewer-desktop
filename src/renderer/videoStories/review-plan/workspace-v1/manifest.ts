import type { VideoStoryManifest } from '../../contracts/VideoStoryManifest';
import { REVIEW_PLAN_WORKSPACE_STATES } from './reviewPlanWorkspaceStates';

/**
 * 复习计划完整旅程宣传片批准使用的页面基线：从确定方向、落盘计划、生成排期，
 * 到复习答题与掌握度评级，最终回到总览看「前/后」变化。
 */
export const reviewPlanWorkspaceV1Manifest = {
  id: 'review-plan.workspace.v1',
  version: 1,
  title: '复习计划完整旅程',
  stateIds: REVIEW_PLAN_WORKSPACE_STATES,
  anchors: [
    'review-directions',
    'plan-destination',
    'plan-sidebar',
    'today-schedule',
    'practice-card',
    'card-growth',
    'progress-counter',
  ],
  formats: ['landscape', 'vertical'],
  canvas: { width: 1680, height: 980 },
} as const satisfies VideoStoryManifest;
