// E04 专属叙事阶段：痛点快闪 → 三题连续追问 → 二次设置 → 证据回放。
// 这里只声明本集 Story 的阶段，不复用 Journey v1 的阶段枚举或交互状态机。
import type { TeleprompterViewMode } from 'renderer/features/interview/ui/answerArea/teleprompter/TeleprompterViewToggle';
import type { JourneyPhase } from '../journey-v1/state';

export const LIVE_INTERVIEW_GUIDANCE_STAGES = [
  'pain-flash-1',
  'pain-flash-2',
  'pain-flash-3',
  'pain-flash-4',
  'q1-editor-close',
  'q1-active',
  'q2-editor-close',
  'q2-active',
  'q3-editor-close',
  'q3-active',
  'dock-review-q1',
  'dock-review-q2',
  'dock-review-q3',
  'dock-select-q2',
  'preflight-devices',
  'replay-evidence',
] as const;

export type LiveInterviewGuidanceStage =
  (typeof LIVE_INTERVIEW_GUIDANCE_STAGES)[number];

export const LIVE_INTERVIEW_GUIDANCE_VIEW_MODE: Record<
  LiveInterviewGuidanceStage,
  TeleprompterViewMode
> = {
  'pain-flash-1': 'standard',
  'pain-flash-2': 'standard',
  'pain-flash-3': 'standard',
  'pain-flash-4': 'standard',
  'q1-editor-close': 'standard',
  'q1-active': 'teleprompter',
  'q2-editor-close': 'teleprompter',
  'q2-active': 'teleprompter',
  'q3-editor-close': 'teleprompter',
  'q3-active': 'teleprompter',
  'dock-review-q1': 'teleprompter',
  'dock-review-q2': 'teleprompter',
  'dock-review-q3': 'teleprompter',
  'dock-select-q2': 'teleprompter',
  'preflight-devices': 'standard',
  'replay-evidence': 'standard',
};

export const LIVE_INTERVIEW_GUIDANCE_STAGE_LABELS: Record<
  LiveInterviewGuidanceStage,
  string
> = {
  'pain-flash-1': '① 痛点快闪 · 没理顺',
  'pain-flash-2': '② 痛点快闪 · 又来了',
  'pain-flash-3': '③ 痛点快闪 · 漏掉关键点',
  'pain-flash-4': '④ 痛点快闪 · 整理思路',
  'q1-editor-close': '⑤ Q1·转写',
  'q1-active': '⑥ Q1·回答',
  'q2-editor-close': '⑦ Q2·转写',
  'q2-active': '⑧ Q2·回答',
  'q3-editor-close': '⑨ Q3·转写',
  'q3-active': '⑩ Q3·回答',
  'dock-review-q1': '⑪ 回看问题·悬停 Q1',
  'dock-review-q2': '⑫ 回看问题·悬停 Q2',
  'dock-review-q3': '⑬ 回看问题·悬停 Q3',
  'dock-select-q2': '⑭ 回看问题·切换 Q2',
  'preflight-devices': '⑮ 两次点击·设置音频',
  'replay-evidence': '⑯ 双音频回放',
};

/** E04 画面需要兼容共享面试舱布局的最小阶段适配，不是 E04 的导航状态机。 */
export const LIVE_INTERVIEW_GUIDANCE_JOURNEY_PHASE: Record<
  LiveInterviewGuidanceStage,
  JourneyPhase
> = {
  'pain-flash-1': 'answered',
  'pain-flash-2': 'answered',
  'pain-flash-3': 'answered',
  'pain-flash-4': 'answered',
  'q1-editor-close': 'listening',
  'q1-active': 'answered',
  'q2-editor-close': 'listening',
  'q2-active': 'answered',
  'q3-editor-close': 'listening',
  'q3-active': 'answered',
  'dock-review-q1': 'answered',
  'dock-review-q2': 'answered',
  'dock-review-q3': 'answered',
  'dock-select-q2': 'answered',
  'preflight-devices': 'devices',
  'replay-evidence': 'answered',
};

export const LIVE_INTERVIEW_GUIDANCE_QUESTION: Record<
  LiveInterviewGuidanceStage,
  'q1' | 'q2' | 'q3'
> = {
  'pain-flash-1': 'q1',
  'pain-flash-2': 'q1',
  'pain-flash-3': 'q1',
  'pain-flash-4': 'q1',
  'q1-editor-close': 'q1',
  'q1-active': 'q1',
  'q2-editor-close': 'q2',
  'q2-active': 'q2',
  'q3-editor-close': 'q3',
  'q3-active': 'q3',
  'dock-review-q1': 'q3',
  'dock-review-q2': 'q3',
  'dock-review-q3': 'q3',
  'dock-select-q2': 'q3',
  'preflight-devices': 'q3',
  'replay-evidence': 'q3',
};
