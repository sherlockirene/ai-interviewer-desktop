// 复习计划各 UI 模块共享的展示值类型。

import type { ReviewDataSource } from 'shared/review-plan/types';

/** 复习计划 UI 可以稳定渲染的领域状态。 */
export type ReviewPlanDisplayStatus =
  | 'loading'
  | 'ready'
  | 'partial'
  | 'stale'
  | 'empty'
  | 'error';

/** 用户可查看的一项数据来源说明。 */
export interface ReviewDataProvenanceDisplayModel {
  /** AI、确定性聚合、调度算法或用户决定。 */
  source: ReviewDataSource;
  /** 在 UI 中展示的简短来源名称。 */
  label: string;
  /** 当前数据为什么属于该来源。 */
  explanation: string;
}
