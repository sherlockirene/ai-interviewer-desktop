import type { VideoStoryManifest } from '../../contracts/VideoStoryManifest';
import { PREP_STORY_STATES } from './prepStates';

/**
 * E03 「备战下一场」宣传片批准使用的页面基线：面试前一周复盘定位短板 →
 * 同一道题按计划多次训练（第 4 次作答/揭晓/评级 → 练习次数蒙太奇）→ 复习后
 * 总览 → 复盘对比（说服力 70→88）→ 面试当天上场。
 */
export const interviewPrepV1Manifest = {
  id: 'interview.prep.v1',
  version: 1,
  title: '备战下一场 · 面试前一周到上场',
  stateIds: PREP_STORY_STATES,
  anchors: [
    'journey-session-review',
    'practice-card',
    'prep-montage-controls',
    'journey-listening',
  ],
  formats: ['landscape', 'vertical'],
  canvas: { width: 1680, height: 980 },
} as const satisfies VideoStoryManifest;
