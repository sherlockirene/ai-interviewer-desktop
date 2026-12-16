// Shared replay-review request metadata builders.

import type { AiRequestMeta } from './types';

export type ReplayReviewRequestMetaInput =
  | {
    /** 复盘单卡任务类型。 */
      taskType: 'replay-card-review';
      /** 当前复盘会话 ID，用于隔离不同会话的同名卡片。 */
      sessionId: string;
      /** 当前复盘卡片 ID，用于稳定去重和取消作用域。 */
      cardId: string;
      /** 可选请求分组 ID，用于批量遥测聚合。 */
      groupId?: string;
    }
  | {
      /** 复盘整场任务类型。 */
      taskType: 'replay-session-review';
      /** 当前复盘会话 ID，用于稳定去重和取消作用域。 */
      sessionId: string;
      /** 可选请求分组 ID，用于批量遥测聚合。 */
      groupId?: string;
    };

/**
 * Builds stable request metadata for replay-review requests.
 */
export const buildReplayReviewRequestMeta = (
  input: ReplayReviewRequestMetaInput
): AiRequestMeta => {
  const scopeKey =
    input.taskType === 'replay-card-review'
      ? `replay-card-review:session:${input.sessionId}:card:${input.cardId}`
      : `replay-session-review:session:${input.sessionId}`;
  return {
    taskType: input.taskType,
    scopeKey,
    groupId: input.groupId,
    cancelPolicy: 'supersede',
  };
};
