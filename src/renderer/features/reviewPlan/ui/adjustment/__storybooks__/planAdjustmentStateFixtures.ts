// 计划调整异常态在正常详情上原位演化的 Storybook 数据。
import type { PlanAdjustmentDisplayModel } from '../../../model/reviewPlanDisplayModels';
import { approvalRequiredAdjustmentFixture } from './planAdjustmentReadyFixtures';

/** 基础版本已落后，候选补丁不得覆盖最新计划。 */
export const versionConflictAdjustmentFixture: PlanAdjustmentDisplayModel = {
  ...approvalRequiredAdjustmentFixture,
  status: 'conflict',
  provenance: {
    ...approvalRequiredAdjustmentFixture.provenance,
    decisionLabel: '系统拒绝覆盖',
  },
  statusMessage: '当前计划已更新到 v4，这份候选补丁仍基于 v3。',
};

/** 用户已拒绝重大调整，当前版本继续生效。 */
export const rejectedAdjustmentFixture: PlanAdjustmentDisplayModel = {
  ...approvalRequiredAdjustmentFixture,
  status: 'rejected',
  provenance: {
    ...approvalRequiredAdjustmentFixture.provenance,
    decisionLabel: '用户选择保留当前计划',
  },
  statusMessage: '你选择了保留当前计划，候选 v4 不会应用。',
};

/** 调整请求超时，不影响当前业务版本。 */
export const requestTimeoutAdjustmentFixture: PlanAdjustmentDisplayModel = {
  ...approvalRequiredAdjustmentFixture,
  status: 'request_timeout',
  provenance: {
    ...approvalRequiredAdjustmentFixture.provenance,
    decisionLabel: '系统未应用任何变更',
  },
  statusMessage: '调整建议请求超时，未创建新计划版本。',
};

/** 客户端正以业务库当前版本恢复执行游标。 */
export const recoveringAdjustmentFixture: PlanAdjustmentDisplayModel = {
  ...approvalRequiredAdjustmentFixture,
  status: 'recovering',
  provenance: {
    ...approvalRequiredAdjustmentFixture.provenance,
    decisionLabel: '系统正在恢复执行游标',
  },
  statusMessage: '正在从业务库的当前计划版本恢复调整流程。',
};

/** checkpoint 无法继续，但业务计划和历史版本仍完整。 */
export const checkpointErrorAdjustmentFixture: PlanAdjustmentDisplayModel = {
  ...approvalRequiredAdjustmentFixture,
  status: 'checkpoint_error',
  provenance: {
    ...approvalRequiredAdjustmentFixture.provenance,
    decisionLabel: '等待用户恢复调整流程',
  },
  statusMessage: 'checkpoint 无法继续，业务库中的当前计划和历史版本完整。',
};
