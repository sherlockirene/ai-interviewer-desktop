import type { ComponentType } from 'react';
import { ByokBaseline, type ByokBaselineProps } from './byok-v1/ByokBaseline';
import {
  JourneyBaseline,
  type JourneyBaselineProps,
} from './interview/journey-v1/JourneyBaseline';
import {
  LiveInterviewGuidanceBaseline,
  type LiveInterviewGuidanceBaselineProps,
} from './interview/live-interview-guidance-v1/LiveInterviewGuidanceBaseline';
import {
  PrepStoryBaseline,
  type PrepStoryBaselineProps,
} from './interview/prep-v1/PrepStoryBaseline';
import type { VideoStoryId } from './manifestRegistry';
import {
  ReviewPlanWorkspaceBaseline,
  type ReviewPlanWorkspaceBaselineProps,
} from './review-plan/workspace-v1/ReviewPlanWorkspaceBaseline';
import {
  ReviewTrainingExamBaseline,
  type ReviewTrainingExamBaselineProps,
} from './review-training-exam-v1/ReviewTrainingExamBaseline';

export interface VideoStoryRuntime {
  component:
    | ComponentType<JourneyBaselineProps>
    | ComponentType<LiveInterviewGuidanceBaselineProps>
    | ComponentType<PrepStoryBaselineProps>
    | ComponentType<ReviewPlanWorkspaceBaselineProps>
    | ComponentType<ReviewTrainingExamBaselineProps>
    | ComponentType<ByokBaselineProps>
    | ComponentType;
}

/** React 运行时单独注册，避免清单查询加载组件树。 */
export const VIDEO_STORY_RUNTIME: Record<VideoStoryId, VideoStoryRuntime> = {
  'interview.journey.v1': {
    component: JourneyBaseline,
  },
  'interview.live-interview-guidance.v1': {
    component: LiveInterviewGuidanceBaseline,
  },
  'interview.prep.v1': {
    component: PrepStoryBaseline,
  },
  'review-plan.workspace.v1': {
    component: ReviewPlanWorkspaceBaseline,
  },
  'review-training-exam.v1': {
    component: ReviewTrainingExamBaseline,
  },
  'interview.byok.v1': {
    component: ByokBaseline,
  },
};
