// 复习入口的纯状态解析，供总览按钮和全局提醒共用。

/** 当前专注复习批次。 */
export type ReviewEntrySegment = 'today' | 'ahead';

/** 复习入口需要呈现的稳定动作。 */
export type ReviewEntryAction =
  | 'start-today'
  | 'start-ahead'
  | 'continue-today'
  | 'continue-ahead';

/** 计算复习入口动作所需的最小事实。 */
export interface ResolveReviewEntryActionInput {
  /** 当前是否存在未完成的 Attempt 草稿。 */
  hasResumableAttempt: boolean;
  /** 当前是否存在持久化活动会话。 */
  hasResumableSession: boolean;
  /** 活动会话当前属于建议今日批次还是提前批次。 */
  resumableSessionSegment?: ReviewEntrySegment;
  /** 当前是否有建议今日卡。 */
  hasTodayReady: boolean;
  /** 当前是否有可提前卡。 */
  hasAheadReady: boolean;
}

/** 只根据当前真相源决定“开始”还是“继续”以及所属批次。 */
export const resolveReviewEntryAction = (
  input: ResolveReviewEntryActionInput
): ReviewEntryAction => {
  if (input.hasResumableSession || input.hasResumableAttempt) {
    return input.resumableSessionSegment === 'ahead'
      ? 'continue-ahead'
      : 'continue-today';
  }
  return input.hasTodayReady || !input.hasAheadReady
    ? 'start-today'
    : 'start-ahead';
};
