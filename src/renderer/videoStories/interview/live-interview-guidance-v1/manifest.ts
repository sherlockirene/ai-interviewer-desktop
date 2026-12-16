// E04 版本化 Video Story 清单：状态与镜头合同只属于实时面试指导这一集。
import type { VideoStoryManifest } from '../../contracts/VideoStoryManifest';
import { LIVE_INTERVIEW_GUIDANCE_STAGES } from './liveInterviewGuidanceStages';

export const liveInterviewGuidanceV1Manifest = {
  id: 'interview.live-interview-guidance.v1',
  version: 1,
  title: '实时面试指导 · 高压追问与双音频证据',
  stateIds: LIVE_INTERVIEW_GUIDANCE_STAGES,
  anchors: [
    'pressure-hook',
    'dual-audio-preflight',
    'question-chain',
    'teleprompter-focus',
    'dual-audio-replay',
  ],
  formats: ['landscape', 'vertical'],
  canvas: { width: 1680, height: 980 },
} as const satisfies VideoStoryManifest;
