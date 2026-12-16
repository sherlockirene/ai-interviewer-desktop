// Pending submit action converts top pending text into a mode-aware user action.

import type { AiQuestionInput } from 'lib/ai/types';
import type { InterviewUserAction } from 'renderer/application/types/InterviewApplicationTypes';
import { buildRemoteCaptureDraft } from './captureDraftInput';
import type { InterviewMode } from './interviewModeTypes';

export type BuildPendingSubmitActionInput = {
  /** 当前面试模式；决定待提交文本写入问题链路还是候选人回答链路。 */
  mode: InterviewMode;
  /** Pending 区当前文本；通常来自 remote STT 或用户编辑。 */
  text: string;
  /** Pending 文本来源；编辑行为会把来源更新为 user。 */
  source?: 'stt' | 'user';
  /** 当前卡片 ID；面试官模式写候选人回答时必须存在。 */
  activeCardId: string | null;
  /** 可选多模态输入；只允许面试者 QA 链路携带。 */
  aiInput?: AiQuestionInput;
  /** 测试注入时间；用于稳定草稿时间戳。 */
  now?: number;
  /** 测试注入 ID 生成器；用于稳定草稿 ID。 */
  createId?: () => string;
};

export type PendingSubmitActionResult = {
  /** 需要派发到 replay overlay 的动作；null 表示当前状态禁止提交。 */
  action: InterviewUserAction | null;
  /** UI 是否应禁用提交按钮。 */
  submitDisabled: boolean;
};

export type PendingSubmitUiText = {
  /** 面试官模式下 Pending 区模式标签。 */
  modeLabel: string;
  /** 面试官模式缺少当前卡时的提示。 */
  missingActiveCardHint: string;
  /** 面试官模式提交按钮文案。 */
  submitForAssessment: string;
};

export type BuildPendingSubmitUiStateInput = {
  /** 当前面试模式；决定 Pending 区展示问题草稿还是候选人回答草稿。 */
  mode: InterviewMode;
  /** 当前卡片 ID；面试官模式缺失时禁用提交。 */
  activeCardId: string | null;
  /** UI 文案输入；由调用层从 i18n 文案源注入。 */
  text: PendingSubmitUiText;
};

export type PendingSubmitUiState = {
  /** Pending 区模式标签；默认模式不展示。 */
  modeLabel?: string;
  /** Pending 区辅助提示；仅缺少当前卡时展示。 */
  helperText?: string;
  /** 提交按钮文案；默认模式使用组件默认值。 */
  sendLabel?: string;
  /** 是否禁用提交按钮。 */
  submitDisabled: boolean;
};

export const buildPendingSubmitAction = (
  input: BuildPendingSubmitActionInput
): PendingSubmitActionResult => {
  const text = input.text.trim();

  if (input.mode === 'interviewer') {
    if (!input.activeCardId) {
      return {
        action: null,
        submitDisabled: true,
      };
    }
    return {
      action: {
        type: 'SUBMIT_CAPTURE_DRAFT',
        draft: buildRemoteCaptureDraft({
          mode: 'interviewer',
          text,
          source: input.source,
          now: input.now,
          createId: input.createId,
        }),
      },
      submitDisabled: false,
    };
  }

  const question = input.aiInput?.question.trim() || text;
  return {
    action: {
      type: 'AI_REQUEST_ANSWER',
      question,
      forceCreateCard: true,
      ...(input.aiInput ? { aiInput: input.aiInput } : {}),
    },
    submitDisabled: false,
  };
};

export const buildPendingSubmitUiState = (
  input: BuildPendingSubmitUiStateInput
): PendingSubmitUiState => {
  if (input.mode !== 'interviewer') {
    return { submitDisabled: false };
  }

  const missingActiveCard = !input.activeCardId;
  return {
    modeLabel: input.text.modeLabel,
    ...(missingActiveCard
      ? { helperText: input.text.missingActiveCardHint }
      : {}),
    sendLabel: input.text.submitForAssessment,
    submitDisabled: missingActiveCard,
  };
};
