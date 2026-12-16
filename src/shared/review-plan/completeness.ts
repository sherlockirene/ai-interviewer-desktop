// 完整计划 AI 产物的确定性完整度与激活门槛。

import type { ReviewPlanCompleteness, StageSuccessRule } from './planTypes';

type UnknownRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is UnknownRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isText = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;

const isPositiveNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;

const isRate = (value: unknown): value is number =>
  isPositiveNumber(value) && value <= 1;

const isPercentageScore = (value: unknown): value is number =>
  isPositiveNumber(value) && value >= 1 && value <= 100;

const isExplicitArray = (record: UnknownRecord, key: string): boolean =>
  Object.hasOwn(record, key) && Array.isArray(record[key]);

const isSuccessRule = (value: unknown): value is StageSuccessRule => {
  if (!isRecord(value) || !isText(value.type)) return false;
  switch (value.type) {
    case 'minimum_attempts':
      return isPositiveNumber(value.count);
    case 'rating_streak':
      return (
        ['good', 'easy'].includes(String(value.rating)) &&
        isPositiveNumber(value.count)
      );
    case 'ai_score_threshold':
      return isPercentageScore(value.score) && isRate(value.minimumCoverage);
    case 'due_completion_rate':
    case 'card_coverage':
      return isRate(value.rate);
    default:
      return false;
  }
};

const validRuleList = (value: unknown): boolean =>
  Array.isArray(value) && value.length > 0 && value.every(isSuccessRule);

/** 主阶段必须同时证明练习覆盖和能力掌握，避免只刷次数就自动毕业。 */
const hasDualStageExitRules = (value: unknown): boolean => {
  if (!validRuleList(value)) return false;
  const rules = value as StageSuccessRule[];
  const hasExposure = rules.some(rule =>
    ['minimum_attempts', 'card_coverage'].includes(rule.type)
  );
  const hasMastery = rules.some(rule =>
    ['rating_streak', 'ai_score_threshold'].includes(rule.type)
  );
  return hasExposure && hasMastery;
};

const average = (values: readonly number[]): number =>
  values.length === 0
    ? 0
    : values.reduce((total, value) => total + value, 0) / values.length;

const ratio = (checks: readonly boolean[]): number =>
  average(checks.map(check => (check ? 1 : 0)));

/** 完整度计算所使用的计划契约模式。 */
export interface ReviewPlanCompletenessOptions {
  /** 新阶段策略模式不把 AI 语义提案当作执行规则。 */
  mode?: 'legacy' | 'stage_policy';
}

/** 计算完整计划产物的完整度，并独立判断能否激活。 */
export const calculateReviewPlanCompleteness = (
  /** 尚未信任的结构化 AI 计划产物。 */ proposal: unknown,
  /** 本次计划要求覆盖的真实卡片短证据编号。 */ expectedEvidenceIds: readonly string[],
  /** 可选的版本化契约模式。 */ options?: ReviewPlanCompletenessOptions
): ReviewPlanCompleteness => {
  const isStagePolicyMode = options?.mode === 'stage_policy';
  const source = isRecord(proposal) ? proposal : {};
  const stages = Array.isArray(source.stages)
    ? source.stages.filter(isRecord)
    : [];
  const assignments = Array.isArray(source.cardAssignments)
    ? source.cardAssignments.filter(isRecord)
    : [];
  const stageOrders = new Set(
    stages
      .map(stage => stage.order)
      .filter((order): order is number => isPositiveNumber(order))
  );

  const identityScore = ratio([
    isText(source.title),
    isText(source.goal),
    isText(source.rationale),
  ]);
  const timingScore = isStagePolicyMode
    ? 1
    : ratio([
        isPositiveNumber(source.suggestedDurationDays),
        isPositiveNumber(source.suggestedDailyMinutes),
      ]);
  const stageCountValid = stages.length >= 1 && stages.length <= 5;
  const stageStructureValid =
    stageCountValid && stageOrders.size === stages.length;
  const stageExitRulesValid = isStagePolicyMode
    ? stageStructureValid
    : stageStructureValid &&
      stages.every(stage => hasDualStageExitRules(stage.successCriteria));
  const stageDetailScore = average(
    stages.map(stage =>
      ratio([
        isPositiveNumber(stage.order),
        isText(stage.title),
        isText(stage.objective),
        Array.isArray(stage.focusAreas) && stage.focusAreas.length > 0,
        Array.isArray(stage.relatedEvidenceIds),
        isStagePolicyMode || validRuleList(stage.successCriteria),
      ])
    )
  );
  const stageScore = average([stageStructureValid ? 1 : 0, stageDetailScore]);

  const mappedEvidenceIds = new Set(
    assignments
      .filter(assignment => stageOrders.has(Number(assignment.stageOrder)))
      .map(assignment => assignment.evidenceId)
      .filter(isText)
  );
  const assignmentCounts = new Map<string, number>();
  for (const assignment of assignments) {
    if (!isText(assignment.evidenceId)) continue;
    assignmentCounts.set(
      assignment.evidenceId,
      (assignmentCounts.get(assignment.evidenceId) ?? 0) + 1
    );
  }
  const assignmentUniquenessValid = isStagePolicyMode
    ? true
    : [...assignmentCounts.values()].every(count => count === 1);
  const evidenceCoverage = isStagePolicyMode
    ? 1
    : expectedEvidenceIds.length === 0
      ? 0
      : expectedEvidenceIds.filter(id => mappedEvidenceIds.has(id)).length /
        expectedEvidenceIds.length;
  const assignmentDetailScore = isStagePolicyMode
    ? 1
    : average(
        assignments.map(assignment =>
          ratio([
            isText(assignment.evidenceId),
            stageOrders.has(Number(assignment.stageOrder)),
            ['high', 'medium', 'low'].includes(String(assignment.priority)),
            isText(assignment.reason),
          ])
        )
      );
  const assignmentScore = isStagePolicyMode
    ? 1
    : average([
        isExplicitArray(source, 'cardAssignments') ? 1 : 0,
        evidenceCoverage,
        assignmentDetailScore,
      ]);

  const intents = Array.isArray(source.newCardIntents)
    ? source.newCardIntents.filter(isRecord)
    : [];
  const intentStageAssignmentValid = intents.every(intent =>
    stageOrders.has(Number(intent.stageOrder))
  );
  const intentDetailScore =
    intents.length === 0
      ? isExplicitArray(source, 'newCardIntents')
        ? 1
        : 0
      : average(
          intents.map(intent =>
            ratio([
              isText(intent.topic),
              stageOrders.has(Number(intent.stageOrder)),
              isText(intent.reason),
              ['basic', 'intermediate', 'advanced'].includes(
                String(intent.difficulty)
              ),
              Array.isArray(intent.evaluationFocus) &&
                intent.evaluationFocus.length > 0,
              isPositiveNumber(intent.suggestedCount),
            ])
          )
        );
  const completionScore = isStagePolicyMode
    ? average([
        isExplicitArray(source, 'newCardIntents') ? 1 : 0,
        intentDetailScore,
      ])
    : average([
        validRuleList(source.successCriteria) ? 1 : 0,
        isExplicitArray(source, 'newCardIntents') ? 1 : 0,
        intentDetailScore,
      ]);

  const missingLabels: string[] = [];
  if (!isText(source.title)) missingLabels.push('计划标题');
  if (!isText(source.goal)) missingLabels.push('计划目标');
  if (!isText(source.rationale)) missingLabels.push('训练依据');
  if (
    !isStagePolicyMode &&
    (!isPositiveNumber(source.suggestedDurationDays) ||
      !isPositiveNumber(source.suggestedDailyMinutes))
  ) {
    missingLabels.push('时间安排');
  }
  if (
    !stageStructureValid ||
    stages.some(
      stage =>
        !isText(stage.title) ||
        !isText(stage.objective) ||
        (!isStagePolicyMode && !validRuleList(stage.successCriteria))
    )
  ) {
    missingLabels.push('训练阶段');
  }
  if (!isStagePolicyMode) {
    if (!stageExitRulesValid) missingLabels.push('阶段退出条件');
    if (evidenceCoverage < 1) missingLabels.push('卡片阶段归属');
    if (!assignmentUniquenessValid) {
      missingLabels.push('卡片阶段唯一归属');
    }
    if (assignments.some(assignment => !isText(assignment.reason))) {
      missingLabels.push('卡片安排原因');
    }
    if (!validRuleList(source.successCriteria)) {
      missingLabels.push('计划成功标准');
    }
  }
  if (!isExplicitArray(source, 'newCardIntents')) {
    missingLabels.push('新卡需求判断');
  }
  if (!intentStageAssignmentValid) missingLabels.push('新卡阶段归属');

  const hasCriticalMissing =
    !isText(source.title) ||
    !isText(source.goal) ||
    (!isStagePolicyMode &&
      (!isPositiveNumber(source.suggestedDurationDays) ||
        !isPositiveNumber(source.suggestedDailyMinutes))) ||
    !stageStructureValid ||
    stages.some(
      stage =>
        !isText(stage.title) ||
        !isText(stage.objective) ||
        (!isStagePolicyMode && !validRuleList(stage.successCriteria))
    ) ||
    !intentStageAssignmentValid ||
    (!isStagePolicyMode &&
      (!stageExitRulesValid ||
        evidenceCoverage < 1 ||
        !assignmentUniquenessValid ||
        !intentStageAssignmentValid ||
        !validRuleList(source.successCriteria)));
  const percentage = Math.round(
    average([
      identityScore,
      timingScore,
      stageScore,
      assignmentScore,
      completionScore,
    ]) * 100
  );

  return {
    percentage,
    level: hasCriticalMissing
      ? 'blocked'
      : percentage === 100
        ? 'complete'
        : 'usable',
    missingLabels: [...new Set(missingLabels)],
    hasCriticalMissing,
  };
};
