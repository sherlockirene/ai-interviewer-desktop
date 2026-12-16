import { byokV1Manifest } from './byok-v1/manifest';
import type { VideoStoryManifest } from './contracts/VideoStoryManifest';
import { interviewJourneyV1Manifest } from './interview/journey-v1/manifest';
import { liveInterviewGuidanceV1Manifest } from './interview/live-interview-guidance-v1/manifest';
import { interviewPrepV1Manifest } from './interview/prep-v1/manifest';
import { reviewPlanWorkspaceV1Manifest } from './review-plan/workspace-v1/manifest';
import { reviewTrainingExamV1Manifest } from './review-training-exam-v1/manifest';

/** 纯数据清单；导入本文件不会加载 React 或 Storybook。 */
export const VIDEO_STORY_MANIFESTS = [
  interviewJourneyV1Manifest,
  reviewPlanWorkspaceV1Manifest,
  interviewPrepV1Manifest,
  liveInterviewGuidanceV1Manifest,
  reviewTrainingExamV1Manifest,
  byokV1Manifest,
] as const satisfies readonly VideoStoryManifest[];

export type VideoStoryId = (typeof VIDEO_STORY_MANIFESTS)[number]['id'];

/** 按永久 ID 获取正式基线，未知 ID 返回 undefined。 */
export const getVideoStoryManifest = (
  id: string
): VideoStoryManifest | undefined =>
  VIDEO_STORY_MANIFESTS.find(manifest => manifest.id === id);
