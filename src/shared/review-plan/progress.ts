// 复习计划成功规则的唯一确定性进度计算入口。

import type {
  ReviewPlanProgressInput,
  ReviewPlanProgressSnapshot,
  ReviewPlanStageProgress,
} from './progressTypes';

/** 将规则数量转换为有限的整数百分比。 */
const calculatePercent = (
  /** 已满足规则数。 */ satisfied: number,
  /** 全部规则数。 */ total: number
): number => (total > 0 ? Math.round((satisfied / total) * 100) : 0);

/** 根据成功规则评估生成计划进度。 */
export const calculateReviewPlanProgress = (
  /** 包含阶段、规则结果与补救游标的计算输入。 */ input: ReviewPlanProgressInput
): ReviewPlanProgressSnapshot => {
  const evaluationsByRule = new Map(
    input.ruleEvaluations.map(evaluation => [
      `${evaluation.stageId}:${evaluation.ruleIndex}`,
      evaluation,
    ])
  );
  const stageCounts = input.stages.map(stage => {
    const policyEvaluations = (input.policyEvaluations ?? []).filter(
      evaluation => evaluation.stageId === stage.id
    );
    const totalRuleCount = stage.policy
      ? policyEvaluations.length
      : stage.successCriteria.length;
    const satisfiedRuleCount = stage.policy
      ? policyEvaluations.filter(evaluation => evaluation.satisfied).length
      : stage.successCriteria.reduce(
          (count, _rule, ruleIndex) =>
            evaluationsByRule.get(`${stage.id}:${ruleIndex}`)?.satisfied
              ? count + 1
              : count,
          0
        );
    return {
      stage,
      satisfiedRuleCount,
      totalRuleCount,
      completed: totalRuleCount > 0 && satisfiedRuleCount === totalRuleCount,
    };
  });
  /** 主阶段按顺序解锁；未轮到的阶段不提前计入完成进度。 */
  const effectiveMainStageCounts = new Map<
    string,
    { satisfiedRuleCount: number; totalRuleCount: number; completed: boolean }
  >();
  let previousMainCompleted = true;
  for (const item of [...stageCounts]
    .filter(item => item.stage.kind === 'main')
    .sort((left, right) => left.stage.order - right.stage.order)) {
    const isUnlocked = previousMainCompleted;
    effectiveMainStageCounts.set(item.stage.id, {
      satisfiedRuleCount: isUnlocked ? item.satisfiedRuleCount : 0,
      totalRuleCount: item.totalRuleCount,
      completed: isUnlocked && item.completed,
    });
    previousMainCompleted = previousMainCompleted && item.completed;
  }
  const activeRemedial = stageCounts.find(
    item =>
      item.stage.kind === 'remedial' &&
      item.stage.id === input.activeRemedialStageId &&
      !item.completed
  );
  const firstIncompleteMain = [...stageCounts]
    .filter(item => item.stage.kind === 'main' && !item.completed)
    .sort((left, right) => left.stage.order - right.stage.order)[0];
  const currentStageId =
    activeRemedial?.stage.id ?? firstIncompleteMain?.stage.id;
  const stages: ReviewPlanStageProgress[] = stageCounts.map(item => {
    const effective = effectiveMainStageCounts.get(item.stage.id);
    const satisfiedRuleCount =
      effective?.satisfiedRuleCount ?? item.satisfiedRuleCount;
    const totalRuleCount = effective?.totalRuleCount ?? item.totalRuleCount;
    const completed = effective?.completed ?? item.completed;
    return {
      stageId: item.stage.id,
      satisfiedRuleCount,
      totalRuleCount,
      progressPercent: calculatePercent(satisfiedRuleCount, totalRuleCount),
      status: completed
        ? 'completed'
        : item.stage.id === currentStageId
          ? 'active'
          : 'pending',
    };
  });
  const mainStages = stageCounts.filter(item => item.stage.kind === 'main');
  const totalRuleCount = mainStages.reduce(
    (total, item) => total + item.totalRuleCount,
    0
  );
  const satisfiedRuleCount = mainStages.reduce(
    (total, item) =>
      total +
      (effectiveMainStageCounts.get(item.stage.id)?.satisfiedRuleCount ??
        item.satisfiedRuleCount),
    0
  );

  return {
    planVersionId: input.planVersionId,
    currentStageId,
    satisfiedRuleCount,
    totalRuleCount,
    progressPercent: calculatePercent(satisfiedRuleCount, totalRuleCount),
    stages,
    evaluatedAt: input.evaluatedAt,
  };
};
