import type { VideoStoryManifest } from '../../contracts/VideoStoryManifest';
import { JOURNEY_PHASES } from './journeyPhases';

/** 首支完整旅程宣传片批准使用的产品基线。 */
export const interviewJourneyV1Manifest = {
  id: 'interview.journey.v1',
  version: 1,
  title: '面试完整旅程',
  stateIds: JOURNEY_PHASES,
  anchors: [
    'session-list',
    'interview-context',
    'device-controls',
    'answer-area',
    'card-review',
    'session-review',
  ],
  formats: ['landscape', 'vertical'],
  canvas: { width: 1680, height: 980 },
} as const satisfies VideoStoryManifest;
