// 根据稳定诊断类型把领域事实映射为当前语言的展示文案。
import type { ReviewPlanDiagnosis } from 'shared/review-plan/types';
import { reviewPlanModelText } from './reviewPlanModelText';

export type DeterministicDiagnosisKind =
  | 'ai_coverage_gap'
  | 'ai_score_decline'
  | 'plan_overdue'
  | 'progress_checkpoint'
  | 'queue_overload'
  | 'stage_stagnation';

const metricValue = (
  diagnosis: ReviewPlanDiagnosis,
  metricId: string
): number | undefined => {
  const evidence = diagnosis.evidence.find(
    item => item.kind === 'metric' && item.metricId === metricId
  );
  return evidence?.kind === 'metric' ? evidence.value : undefined;
};

/** 根据稳定类别与证据指标生成本地化文案；不改写持久化诊断。 */
export const formatReviewPlanDeterministicDiagnosis = (
  diagnosis: ReviewPlanDiagnosis,
  kind: DeterministicDiagnosisKind
): Pick<ReviewPlanDiagnosis, 'title' | 'detail'> | undefined => {
  if (kind === 'progress_checkpoint') {
    const count = metricValue(diagnosis, 'completed_attempt_count');
    if (count === undefined) return undefined;
    return {
      title: reviewPlanModelText(
        'diagnosis.deterministic.progressTitle',
        '训练证据正在持续积累'
      ),
      detail: reviewPlanModelText(
        'diagnosis.deterministic.progressDetail',
        '当前版本已完成 {{count}} 次有效练习，系统会继续根据新自评、复盘和排期更新诊断。',
        { count }
      ),
    };
  }

  if (kind === 'ai_coverage_gap') {
    const coverage = metricValue(diagnosis, 'ai_review_coverage');
    if (coverage === undefined) return undefined;
    return {
      title: reviewPlanModelText(
        'diagnosis.deterministic.aiCoverageTitle',
        '跨练习判断缺少足够 AI 复盘'
      ),
      detail: reviewPlanModelText(
        'diagnosis.deterministic.aiCoverageDetail',
        '当前只有 {{coverage}}% 的完成态练习包含可用 AI 复盘；自评和排期仍有效，但能力趋势的解释会受限。',
        { coverage }
      ),
    };
  }

  if (kind === 'ai_score_decline') {
    const decline = metricValue(diagnosis, 'ai_score_decline');
    if (decline === undefined) return undefined;
    return {
      title: reviewPlanModelText(
        'diagnosis.deterministic.aiScoreDeclineTitle',
        '近期 AI 评分出现明显回落'
      ),
      detail: reviewPlanModelText(
        'diagnosis.deterministic.aiScoreDeclineDetail',
        '最近两次平均分比此前两次下降 {{decline}} 分，建议核对最近回答中反复丢失的证据或结构。',
        { decline }
      ),
    };
  }

  if (kind === 'plan_overdue') {
    const elapsed = metricValue(diagnosis, 'plan_elapsed_days');
    const duration = metricValue(diagnosis, 'plan_duration_days');
    if (elapsed === undefined || duration === undefined) return undefined;
    const overdue = metricValue(diagnosis, 'overdue_card_count') ?? 0;
    const detailKey = overdue > 0
      ? 'diagnosis.deterministic.planOverdueDetailWithCards'
      : 'diagnosis.deterministic.planOverdueDetail';
    const fallback = overdue > 0
      ? '计划已运行 {{elapsed}} 天，超过原定 {{duration}} 天周期，仍有 {{overdue}} 张卡逾期。建议先完成当前计划收尾，再决定顺延或调整。'
      : '计划已运行 {{elapsed}} 天，超过原定 {{duration}} 天周期。建议先完成当前计划收尾，再决定顺延或调整。';
    return {
      title: reviewPlanModelText(
        'diagnosis.deterministic.planOverdueTitle',
        '计划已超过原定周期'
      ),
      detail: reviewPlanModelText(detailKey, fallback, {
        elapsed,
        duration,
        overdue,
      }),
    };
  }

  if (kind === 'queue_overload') {
    const count = metricValue(diagnosis, 'deferred_card_count');
    if (count === undefined) return undefined;
    return {
      title: reviewPlanModelText(
        'diagnosis.deterministic.queueOverloadTitle',
        '今日负担已触发顺延保护'
      ),
      detail: reviewPlanModelText(
        'diagnosis.deterministic.queueOverloadDetail',
        '{{count}} candidate cards exceeded today’s time budget. Their order is preserved in upcoming queues.',
        { count }
      ),
    };
  }

  if (kind === 'stage_stagnation') {
    const days = metricValue(diagnosis, 'inactive_days');
    if (days === undefined) return undefined;
    return {
      title: reviewPlanModelText(
        'diagnosis.deterministic.stageStagnationTitle',
        '当前阶段连续多日没有新增证据'
      ),
      detail: reviewPlanModelText(
        'diagnosis.deterministic.stageStagnationDetail',
        'The active stage has had no new completed practice for {{days}} days. Resume with a card from this stage.',
        { days }
      ),
    };
  }

  return undefined;
};
