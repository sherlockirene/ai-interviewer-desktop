// 保存复盘界面当前可绑定 local 音频证据的目标快照。
import type { InterviewMode } from 'renderer/application/domain/interviewMode/interviewModeTypes';

export type LocalAudioBindingTargetSnapshot = {
  /** 当前复盘会话 ID；缺失时不能绑定音频证据。 */
  sessionId: string | null;
  /** 当前复盘卡片 ID；缺失时不能绑定音频证据。 */
  activeCardId: string | null;
  /** 当前面试模式；为空时回退到实时运行时模式。 */
  mode: InterviewMode | null;
};

const EMPTY_TARGET: LocalAudioBindingTargetSnapshot = {
  sessionId: null,
  activeCardId: null,
  mode: null,
};

let currentTarget: LocalAudioBindingTargetSnapshot = EMPTY_TARGET;

export const setLocalAudioBindingTarget = (
  nextTarget: LocalAudioBindingTargetSnapshot
): void => {
  currentTarget = nextTarget;
};

export const getLocalAudioBindingTarget = (): LocalAudioBindingTargetSnapshot =>
  currentTarget;

export const resetLocalAudioBindingTargetForTests = (): void => {
  currentTarget = EMPTY_TARGET;
};
