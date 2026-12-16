// E05 的纯数据 Story 清单；不加载 React 或其它运行时状态机。
import type { VideoStoryManifest } from '../contracts/VideoStoryManifest';
import { REVIEW_TRAINING_EXAM_STATES } from './reviewTrainingExamStates';

export const reviewTrainingExamV1Manifest = {
  id: 'review-training-exam.v1',
  version: 1,
  title: '从复习到模拟考试',
  stateIds: REVIEW_TRAINING_EXAM_STATES,
  anchors: [
    'plan-contract',
    'training-path',
    'today-review',
    'practice-card',
    'practice-submit',
    'exam-entry',
    'exam-result',
  ],
  formats: ['landscape', 'vertical'],
  canvas: { width: 1680, height: 980 },
} as const satisfies VideoStoryManifest;
