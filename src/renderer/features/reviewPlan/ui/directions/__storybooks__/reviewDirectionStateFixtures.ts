// 方向建议非正常态使用的生产形状 fixture。
import type { ReviewDirectionSectionDisplayModel } from '../../../model/reviewPlanDisplayModels';
import { reviewDirectionReadyFixture } from './reviewDirectionReadyFixture';

/** 生成中状态保持正常布局但不伪造方向。 */
export const reviewDirectionLoadingFixture: ReviewDirectionSectionDisplayModel =
  {
    ...reviewDirectionReadyFixture,
    status: 'loading',
    directions: [],
    statusMessage: '正在根据本轮 8 道有效题归纳复习方向。',
  };

/** 弱模型只返回一个完整方向时按实际数据展示。 */
export const reviewDirectionPartialFixture: ReviewDirectionSectionDisplayModel =
  {
    ...reviewDirectionReadyFixture,
    status: 'partial',
    directions: reviewDirectionReadyFixture.directions.slice(0, 1),
    statusMessage:
      '当前仅得到 1 个完整方向，可以先使用有效结果，或换用更强模型补充建议。',
  };

/** 复盘输入变化后保留旧方向用于解释，但不允许继续创建计划。 */
export const reviewDirectionStaleFixture: ReviewDirectionSectionDisplayModel = {
  ...reviewDirectionReadyFixture,
  status: 'stale',
  statusMessage: '整轮复盘已经更新，请重新生成方向后再创建或调整计划。',
};

/** 当前会话证据不足时引导用户从跨会话卡池寻找方向。 */
export const reviewDirectionEmptyFixture: ReviewDirectionSectionDisplayModel = {
  ...reviewDirectionReadyFixture,
  status: 'empty',
  directions: [],
  statusMessage:
    '本轮可验证证据不足，暂时没有可靠方向；可以改从已完成复盘的卡片中推荐。',
};

/** 方向请求失败不影响已经完成的整轮复盘报告。 */
export const reviewDirectionErrorFixture: ReviewDirectionSectionDisplayModel = {
  ...reviewDirectionReadyFixture,
  status: 'error',
  directions: [],
  statusMessage: '方向建议生成失败，整轮复盘报告仍可正常查看。',
};
