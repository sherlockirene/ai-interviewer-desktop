// 计划调整正常态的生产级 Storybook 数据。
import type { PlanAdjustmentDisplayModel } from '../../../model/reviewPlanDisplayModels';

/** 符合自动应用边界的小幅调整。 */
export const autoAppliedAdjustmentFixture: PlanAdjustmentDisplayModel = {
  planId: 'plan-backend-sprint',
  planTitle: '后端工程师冲刺计划',
  status: 'applied',
  patchId: 'patch-auto-applied-20260722',
  title: '优先消化到期卡，降低明日新卡密度',
  summary:
    '近三天到期卡上升，且“失败补偿”连续两次低于 70 分。本次只调整短期队列与新卡上限，不改变目标和主阶段。',
  changeLevel: 'minor',
  changes: [
    {
      id: 'daily-new-card-limit',
      label: '每日新卡上限',
      before: '5 张',
      after: '3 张',
    },
    {
      id: 'due-card-priority',
      label: '明日队列优先级',
      before: '到期卡优先',
      after: '逾期 → 到期 → 新卡',
    },
    {
      id: 'short-recovery-branch',
      label: '短期补强分支',
      before: '未安排',
      after: '3 张已有卡·3 天',
    },
  ],
  baseVersionLabel: 'v3',
  targetVersionLabel: 'v4',
  provenance: {
    evidenceLabel: '近 7 天练习聚合 + FSRS 到期分布',
    proposalLabel: 'AI 计划调整建议',
    validationLabel: '客户端自动应用规则',
    decisionLabel: '系统自动应用',
  },
  createdAtLabel: '今天 20:40',
};

/** 会改变主阶段和计划周期的待批准重大调整。 */
export const approvalRequiredAdjustmentFixture: PlanAdjustmentDisplayModel = {
  planId: 'plan-backend-sprint',
  planTitle: '后端工程师冲刺计划',
  status: 'approval_required',
  patchId: 'patch-approval-required-20260722',
  title: '增加“并发失败恢复”专项阶段',
  summary:
    '最近两轮练习中，失败窗口、补偿边界和可观测性证据反复缺失。该方案会改变主阶段和总周期，必须由你决定。',
  changeLevel: 'major',
  changes: [
    {
      id: 'main-stages',
      label: '主训练阶段',
      before: '3 个阶段',
      after: '4 个阶段',
    },
    {
      id: 'plan-duration',
      label: '计划周期',
      before: '14 天',
      after: '18 天',
    },
    {
      id: 'focused-card-set',
      label: '专项卡组',
      before: '未设置',
      after: '6 张旧卡 + 2 个新卡意图',
    },
    {
      id: 'stage-exit-rule',
      label: '阶段退出条件',
      before: '不适用',
      after: '连续 2 次自评掌握且 AI 均分 ≥ 80',
    },
  ],
  baseVersionLabel: 'v3',
  targetVersionLabel: '候选 v4',
  provenance: {
    evidenceLabel: '最近 2 轮面试复盘 + 9 次卡片练习',
    proposalLabel: 'AI 计划调整建议',
    validationLabel: '客户端重大变更规则',
    decisionLabel: '等待用户确认',
  },
  createdAtLabel: '今天 20:42',
};
