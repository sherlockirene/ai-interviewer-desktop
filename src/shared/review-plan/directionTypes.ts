// 复习方向建议的 AI 输出与持久化契约。

import type { ReviewPriority } from './commonTypes';

/** 由 AI 返回、尚未映射真实卡片的轻量复习方向。 */
export interface StudyDirectionSuggestion {
  /** 当前方向在本次结果中的客户端标识。 */
  id: string;
  /** 用户可理解的复习方向名称。 */
  title: string;
  /** AI 推荐该方向的证据化原因。 */
  reason: string;
  /** 完成该方向后预期获得的改善。 */
  expectedOutcome: string;
  /** AI 请求中引用的短证据编号，不包含真实卡片 ID。 */
  relatedEvidenceIds: string[];
  /** 建议优先改善的能力维度。 */
  focusDimensions: string[];
  /** 当前方向相对其他建议的优先级。 */
  priority: ReviewPriority;
}

/** 复习方向建议的生成来源。 */
export type StudyDirectionSource =
  | {
      /** 表示方向来自一次整轮复盘。 */
      kind: 'session_review';
      /** 产生方向建议的面试会话标识。 */
      sessionId: string;
      /** 生成方向时整轮复盘输入的稳定指纹。 */
      reviewFingerprint: string;
    }
  | {
      /** 表示方向来自顶层卡池分析。 */
      kind: 'card_pool';
      /** 进入本次分析候选集的真实卡片标识。 */
      cardIds: string[];
      /** 生成方向时卡池输入的稳定指纹。 */
      inputFingerprint: string;
    };

/** 可跨关闭保留的复习方向提案。 */
export interface StudyDirectionProposal {
  /** 方向提案唯一标识。 */
  id: string;
  /** 方向提案的业务来源。 */
  source: StudyDirectionSource;
  /** AI 返回并通过解析校验的方向内容。 */
  suggestion: StudyDirectionSuggestion;
  /** 短证据编号经过客户端校验后映射出的真实卡片。 */
  relatedCardIds: string[];
  /** 整个方向生成输入的稳定指纹。 */
  inputFingerprint: string;
  /** 方向提案的可用状态。 */
  status: 'available' | 'selected' | 'dismissed' | 'stale';
  /** 方向提案创建时间。 */
  createdAt: number;
  /** 用户选择该方向的时间。 */
  selectedAt?: number;
}
