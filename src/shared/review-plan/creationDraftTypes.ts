// 复习计划确认前的创建草稿共享契约。

import type { ReviewPriority } from './commonTypes';

/** 一张可由用户纳入当前复习计划的本轮有效卡片。 */
export interface ReviewPlanCreationCardCandidate {
  /** 真实原子卡片标识。 */
  cardId: string;
  /** 当前卡片在面试中的稳定题序。 */
  order: number;
  /** 用户可识别的题目文本。 */
  questionTitle: string;
  /** 单卡复盘已经确定的复习重点。 */
  reviewFocus: string;
  /** 单卡复盘已经确定的优先级。 */
  priority: ReviewPriority;
  /** 客户端固定规则计算的单卡总分。 */
  totalScore: number;
}

/** 创建草稿使用的方向语义及其真实来源。 */
export interface ReviewPlanCreationDirection {
  /** 方向标题。 */
  title: string;
  /** 选择该方向的原因。 */
  reason: string;
  /** 完成训练后的预期改善。 */
  expectedOutcome: string;
  /** 用户可理解的重点能力维度。 */
  focusDimensions: string[];
  /** 当前方向的相对优先级。 */
  priority: ReviewPriority;
  /** 方向来自 AI 还是客户端确定性整理。 */
  provenance: 'ai' | 'deterministic';
}

/** 计划创建草稿的来源。 */
export type ReviewPlanCreationDraftSource =
  | {
      /** 用户选择了整轮复盘中的 AI 方向。 */
      kind: 'ai_direction';
      /** 当前方向提案标识。 */
      proposalId: string;
      /** 方向所属面试会话。 */
      sessionId: string;
      /** 生成方向时整轮复盘输入的稳定指纹。 */
      reviewFingerprint: string;
    }
  | {
      /** 整轮复盘没有有效 AI 方向，用户自行创建。 */
      kind: 'manual_session';
      /** 当前草稿所属面试会话。 */
      sessionId: string;
      /** 建立草稿时整轮复盘输入的稳定指纹。 */
      reviewFingerprint: string;
    };

/** 用户确认前可编辑的完整计划创建草稿。 */
export interface ReviewPlanCreationDraft {
  /** 草稿的业务来源。 */
  source: ReviewPlanCreationDraftSource;
  /** 当前展示和提交使用的方向语义。 */
  direction: ReviewPlanCreationDirection;
  /** 只来自本轮有效复盘的候选卡片。 */
  candidateCards: ReviewPlanCreationCardCandidate[];
  /** 用户最终选择的真实卡片标识，顺序遵循候选题序。 */
  selectedCardIds: string[];
  /** 创建新计划或加入已有计划。 */
  destination:
    | { /** 创建一份新计划。 */ kind: 'new_plan' }
    | {
        /** 加入一份已有计划。 */ kind: 'existing_plan';
        /** 目标计划标识。 */
        planId: string;
      };
  /** 用户可选调整的训练目标和投入。 */
  userOverrides: {
    /** 用户自定义目标。 */
    goal?: string;
    /** 用户自定义持续天数。 */
    durationDays?: number;
    /** 用户自定义每日分钟数。 */
    dailyMinutes?: number;
    /** 用户选择的训练强度。 */
    intensity?: 'light' | 'standard' | 'intensive';
  };
}

/** 创建草稿提交前的确定性校验结果。 */
export type ReviewPlanCreationDraftValidation =
  | { /** 当前草稿可以提交。 */ canSubmit: true }
  | {
      /** 当前草稿禁止提交。 */ canSubmit: false;
      /** 稳定失败原因。 */
      reason: 'no_candidate_cards' | 'no_selected_cards';
    };
