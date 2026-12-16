// 将持久化调整补丁转换为已确认的调整 UI 模型。
import { createI18nTextProxy } from 'i18n/proxyText';
import type {
  ReviewPlanGraphState,
  ReviewPlanPendingPatchRecord,
  ReviewPlanVersionBundle,
  ValidatedReviewPlanAdjustmentAction,
} from 'shared/review-plan/types';
import type {
  PlanAdjustmentDisplayModel,
  PlanChangeDisplayModel,
} from './reviewPlanDisplayModels';
import {
  formatReviewPlanDateTime,
  reviewPlanModelText,
} from './reviewPlanModelText';

const TEXT = createI18nTextProxy('reviewPlan', 'model.legacy.adjustment', {
  unknown: '未知',
  priority: '卡片优先级',
  stage: '卡片阶段',
  targetStage: '目标阶段',
  remedialStage: '短期补救阶段',
  unassigned: '未安排',
  newCardIntent: '新卡意图',
  mainStages: '主训练阶段',
  planGoal: '计划目标',
  planDuration: '计划周期',
  dailyInvestment: '每日投入',
  intensity: '复习强度',
  evidence: '已持久化计划诊断证据',
  proposal: 'AI 计划调整建议',
  validation: '客户端引用与变更分级规则',
  approval: '等待用户确认',
  applied: '新不可变版本已生效',
  retained: '原计划继续生效',
  conflict: '计划已产生新版本，本次候选未覆盖当前计划。',
  checkpointTitle: '调整暂不可用',
  checkpointSummary: '本次调整没有形成可应用的计划补丁，原计划未受影响。',
  checkpointEvidence: '已持久化练习诊断证据',
  checkpointProposal: 'AI 调整建议未完成',
  checkpointValidation: '未产生可应用补丁',
  stopped: '调整任务已停止（{{errorCode}}），可以恢复或重新生成。',
});

const INTENSITY_LABEL = createI18nTextProxy(
  'reviewPlan',
  'model.overview.intensity',
  { light: '轻量', standard: '标准', intensive: '强化' }
);

const PRIORITY_LABEL = createI18nTextProxy(
  'reviewPlan',
  'model.stages.priority',
  { high: '高优先级', medium: '中优先级', low: '低优先级' }
);

const actionChanges = (
  /** 已校验的声明式动作。 */ action: ValidatedReviewPlanAdjustmentAction,
  /** 当前计划快照。 */ bundle: ReviewPlanVersionBundle,
  /** 差异稳定序号。 */ index: number
): PlanChangeDisplayModel[] => {
  if (action.kind === 'set_card_priority')
    return [
      {
        id: `priority-${action.cardId}-${index}`,
        label: TEXT.priority,
        before:
          PRIORITY_LABEL[
            bundle.cards.find(card => card.cardId === action.cardId)
              ?.priority ?? 'low'
          ] ?? TEXT.unknown,
        after: PRIORITY_LABEL[action.priority] ?? TEXT.unknown,
      },
    ];
  if (action.kind === 'move_card')
    return [
      {
        id: `move-${action.cardId}-${index}`,
        label: TEXT.stage,
        before:
          bundle.stages.find(
            stage =>
              stage.id ===
              bundle.cards.find(card => card.cardId === action.cardId)?.stageId
          )?.title ?? TEXT.unknown,
        after:
          bundle.stages.find(stage => stage.id === action.targetStageId)
            ?.title ?? TEXT.targetStage,
      },
    ];
  if (action.kind === 'create_remedial_stage')
    return [
      {
        id: `remedial-${index}`,
        label: TEXT.remedialStage,
        before: TEXT.unassigned,
        after: reviewPlanModelText(
          'legacy.adjustment.remedialSummary',
          '{{title}} · {{days}} 天 · {{cards}} 张卡',
          {
            title: action.title,
            days: action.durationDays,
            cards: action.cardIds.length,
          }
        ),
      },
    ];
  if (action.kind === 'add_new_card_intent')
    return [
      {
        id: `intent-${index}`,
        label: TEXT.newCardIntent,
        before: TEXT.unassigned,
        after: action.topic,
      },
    ];
  if (action.kind === 'replace_main_stages')
    return [
      {
        id: `stages-${index}`,
        label: TEXT.mainStages,
        before: reviewPlanModelText(
          'legacy.adjustment.stageCount',
          '{{count}} 个阶段',
          { count: bundle.stages.filter(stage => stage.kind === 'main').length }
        ),
        after: reviewPlanModelText(
          'legacy.adjustment.stageCount',
          '{{count}} 个阶段',
          { count: action.stages.length }
        ),
      },
    ];
  return [
    ...(action.goal
      ? [
          {
            id: `goal-${index}`,
            label: TEXT.planGoal,
            before: bundle.version.goal,
            after: action.goal,
          },
        ]
      : []),
    ...(action.durationDays
      ? [
          {
            id: `duration-${index}`,
            label: TEXT.planDuration,
            before: reviewPlanModelText(
              'legacy.adjustment.days',
              '{{count}} 天',
              { count: bundle.version.durationDays }
            ),
            after: reviewPlanModelText(
              'legacy.adjustment.days',
              '{{count}} 天',
              { count: action.durationDays }
            ),
          },
        ]
      : []),
    ...(action.dailyMinutes
      ? [
          {
            id: `minutes-${index}`,
            label: TEXT.dailyInvestment,
            before: reviewPlanModelText(
              'legacy.adjustment.minutes',
              '{{count}} 分钟',
              { count: bundle.version.dailyMinutes }
            ),
            after: reviewPlanModelText(
              'legacy.adjustment.minutes',
              '{{count}} 分钟',
              { count: action.dailyMinutes }
            ),
          },
        ]
      : []),
    ...(action.intensity
      ? [
          {
            id: `intensity-${index}`,
            label: TEXT.intensity,
            before: INTENSITY_LABEL[bundle.version.intensity],
            after: INTENSITY_LABEL[action.intensity],
          },
        ]
      : []),
  ];
};

/** 映射调整状态、版本和用户可读差异。 */
export const mapReviewPlanAdjustmentToDisplay = (
  /** 持久化补丁。 */ record: ReviewPlanPendingPatchRecord,
  /** 当前可见计划快照。 */ bundle: ReviewPlanVersionBundle
): PlanAdjustmentDisplayModel => {
  const status: PlanAdjustmentDisplayModel['status'] =
    record.patch.status === 'pending'
      ? 'approval_required'
      : record.patch.status === 'applied'
        ? 'applied'
        : record.patch.status === 'rejected'
          ? 'rejected'
          : record.patch.status === 'conflict'
            ? 'conflict'
            : 'error';
  return {
    planId: record.patch.planId,
    planTitle: bundle.version.title,
    status,
    patchId: record.patch.id,
    title: record.patch.summary,
    summary: record.patch.rationale,
    changeLevel: record.patch.changeLevel,
    changes: record.validatedPatch.actions.flatMap((action, index) =>
      actionChanges(action, bundle, index)
    ),
    baseVersionLabel: reviewPlanModelText(
      'legacy.adjustment.version',
      'v{{version}}',
      {
        version:
          record.patch.baseVersionId === bundle.version.id
            ? bundle.version.versionNumber
            : Math.max(1, bundle.version.versionNumber - 1),
      }
    ),
    targetVersionLabel:
      status === 'approval_required'
        ? reviewPlanModelText(
            'legacy.adjustment.candidateVersion',
            '候选 v{{version}}',
            {
              version: bundle.version.versionNumber + 1,
            }
          )
        : reviewPlanModelText('legacy.adjustment.version', 'v{{version}}', {
            version: bundle.version.versionNumber,
          }),
    provenance: {
      evidenceLabel: TEXT.evidence,
      proposalLabel: TEXT.proposal,
      validationLabel: TEXT.validation,
      decisionLabel:
        status === 'approval_required'
          ? TEXT.approval
          : status === 'applied'
            ? TEXT.applied
            : TEXT.retained,
    },
    createdAtLabel: formatReviewPlanDateTime(new Date(record.patch.createdAt)),
    ...(status === 'conflict' ? { statusMessage: TEXT.conflict } : {}),
  };
};

/** 将没有业务补丁的失败 checkpoint 映射为可恢复的错误状态。 */
export const mapReviewPlanAdjustmentCheckpointToDisplay = (
  /** 调整 Graph 的轻量失败游标。 */
  state: ReviewPlanGraphState,
  /** 当前可见计划快照。 */
  bundle: ReviewPlanVersionBundle,
  /** checkpoint 最近更新时间。 */
  updatedAt: number
): PlanAdjustmentDisplayModel => ({
  planId: state.planId,
  planTitle: bundle.version.title,
  status: 'error',
  patchId: `checkpoint:${state.planId}:${state.inputFingerprint ?? 'unknown'}`,
  title: TEXT.checkpointTitle,
  summary: TEXT.checkpointSummary,
  changeLevel: 'minor',
  changes: [],
  baseVersionLabel: reviewPlanModelText(
    'legacy.adjustment.version',
    'v{{version}}',
    {
      version: bundle.version.versionNumber,
    }
  ),
  targetVersionLabel: reviewPlanModelText(
    'legacy.adjustment.version',
    'v{{version}}',
    {
      version: bundle.version.versionNumber,
    }
  ),
  provenance: {
    evidenceLabel: TEXT.checkpointEvidence,
    proposalLabel: TEXT.checkpointProposal,
    validationLabel: TEXT.checkpointValidation,
    decisionLabel: TEXT.retained,
  },
  createdAtLabel: formatReviewPlanDateTime(new Date(updatedAt)),
  statusMessage: reviewPlanModelText(
    'legacy.adjustment.stopped',
    TEXT.stopped,
    {
      errorCode: state.errorCode ?? 'unknown_error',
    }
  ),
});
