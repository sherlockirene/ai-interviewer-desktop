// 复习方向建议与计划目标选择展示模型。

import type { ReviewPriority } from 'shared/review-plan/types';
import type {
  ReviewDataProvenanceDisplayModel,
  ReviewPlanDisplayStatus,
} from './commonDisplayModels';

/** 单个可选择的复习方向。 */
export interface ReviewDirectionDisplayModel {
  /** 方向提案标识。 */
  id: string;
  /** 方向标题。 */
  title: string;
  /** 方向推荐原因。 */
  reason: string;
  /** 方向预期改善。 */
  expectedOutcome: string;
  /** 用户可理解的关注维度。 */
  focusDimensions: string[];
  /** 方向优先级。 */
  priority: ReviewPriority;
  /** 方向关联的有效卡片数量。 */
  relatedCardCount: number;
}

/** 创建或加入计划时可选择的一份已有计划。 */
export interface ExistingReviewPlanDisplayModel {
  /** 已有计划标识。 */
  id: string;
  /** 已有计划标题。 */
  title: string;
  /** 已格式化的计划状态。 */
  statusLabel: string;
}

/** 整轮复盘或顶层卡池中的方向建议区域。 */
export interface ReviewDirectionSectionDisplayModel {
  /** 方向建议区域当前状态。 */
  status: ReviewPlanDisplayStatus;
  /** 当前建议来自整轮复盘还是顶层卡池。 */
  sourceLabel: string;
  /** 当前可选择的有效方向。 */
  directions: ReviewDirectionDisplayModel[];
  /** 用户可选择加入的已有计划。 */
  existingPlans: ExistingReviewPlanDisplayModel[];
  /** 方向建议的数据来源说明。 */
  provenance: ReviewDataProvenanceDisplayModel;
  /** 部分缺失、过期或失败时的用户可读信息。 */
  statusMessage?: string;
}
