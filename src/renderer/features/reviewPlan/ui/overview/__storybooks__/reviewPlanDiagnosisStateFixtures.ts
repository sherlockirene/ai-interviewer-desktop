import { reviewPlanOverviewReadyFixture } from 'renderer/videoStories/review-plan/shared';
// 复习总览六类确定性诊断与练习刷新对照 Story 数据。
import type { ReviewPlanOverviewDisplayModel } from '../../../model/reviewPlanDisplayModels';

type Diagnosis = ReviewPlanOverviewDisplayModel['diagnoses'][number];

/** 用同一份 Ready 总览布局替换诊断，避免场景 Story 演化成另一套页面。 */
const withDiagnosis = (
  /** 当前场景唯一需要突出的确定性诊断。 */ diagnosis: Diagnosis
): ReviewPlanOverviewDisplayModel => ({
  ...reviewPlanOverviewReadyFixture,
  completionDelta: undefined,
  diagnoses: [diagnosis],
});

/** 多卡连续困难：默认显示三张，可展开全部并进入卡片详情。 */
export const repeatedDifficultyDiagnosisFixture = withDiagnosis({
  id: 'repeated-difficulty',
  title: '5 张卡连续复习仍然吃力',
  detail:
    '多张卡连续复习仍然吃力；以下题目最近两次都选择了“重来”或“困难”，建议逐卡核对证据缺口。',
  provenance: 'aggregate',
  tone: 'focus',
  relatedCards: [
    {
      cardId: 'card-cache-consistency',
      title: '如何保证缓存与数据库一致性，并说明补偿任务失败后的兜底？',
      ratingPathLabel: '困难 → 重来',
    },
    {
      cardId: 'card-idempotency',
      title: '重试机制如何避免重复执行？',
      ratingPathLabel: '重来 → 困难',
    },
    {
      cardId: 'card-failure-window',
      title: '如何定义失败窗口并保证最终一致性？',
      ratingPathLabel: '困难 → 困难',
    },
    {
      cardId: 'card-project-evidence',
      title: '如何证明这项优化由你推动？',
      ratingPathLabel: '重来 → 困难',
    },
    {
      cardId: 'card-followup-1',
      title: '如果补偿任务本身也失败，你会如何继续收敛风险？',
      ratingPathLabel: '困难 → 重来',
    },
  ],
});

/** 单卡连续困难：标题只显示聚合数量，题目保留在证据列表。 */
export const singleRepeatedDifficultyDiagnosisFixture = withDiagnosis({
  id: 'repeated-difficulty',
  title: '1 张卡连续复习仍然吃力',
  detail: '这张卡最近两次都选择了“重来”或“困难”，建议核对题目证据和自评轨迹。',
  provenance: 'aggregate',
  tone: 'focus',
  relatedCards: [
    {
      cardId: 'card-cache-consistency',
      title: '如何保证缓存与数据库一致性，并说明补偿任务失败后的兜底？',
      ratingPathLabel: '困难 → 重来',
    },
  ],
});

/** 阶段停滞：使用真实阶段名称和无新增证据天数。 */
export const stageStagnationDiagnosisFixture = withDiagnosis({
  id: 'stage-stagnation:stage-2',
  title: '当前阶段连续多日没有新增证据',
  detail:
    '“证据与边界”已有 4 天没有完成新的有效练习；可以从该阶段的高优先级卡恢复推进。',
  provenance: 'aggregate',
  tone: 'watch',
});

/** 队列超载：明确顺延数量、原因和后续处理。 */
export const queueOverloadDiagnosisFixture = withDiagnosis({
  id: 'queue-overload',
  title: '今日负担已触发顺延保护',
  detail:
    '有 3 张候选卡超过每日 25 分钟预算，系统已保留优先级并顺延到后续队列。',
  provenance: 'scheduler',
  tone: 'watch',
});

/** AI 评分回落：只展示真实分差，不补造缺失分数。 */
export const aiScoreDeclineDiagnosisFixture = withDiagnosis({
  id: 'ai-score-decline',
  title: '近期 AI 评分出现明显回落',
  detail:
    '最近两次平均分比此前两次下降 14 分；建议核对近期回答反复遗漏的证据和表达结构。',
  provenance: 'aggregate',
  tone: 'focus',
});

/** AI 覆盖不足：强调本地自评和排期仍然有效。 */
export const aiCoverageGapDiagnosisFixture = withDiagnosis({
  id: 'ai-coverage-gap',
  title: '跨练习判断缺少足够 AI 复盘',
  detail:
    '当前只有 42% 的完成态练习包含可用 AI 复盘；自评与 FSRS 排期仍有效，但能力趋势解释受限。',
  provenance: 'aggregate',
  tone: 'watch',
});

/** 稳定推进：没有风险条件时仍给出可核对的进展结论。 */
export const progressCheckpointDiagnosisFixture = withDiagnosis({
  id: 'progress-checkpoint',
  title: '训练证据正在持续积累',
  detail:
    '当前版本已完成 8 次有效练习；系统会继续根据新自评、AI 复盘和正式排期更新诊断。',
  provenance: 'aggregate',
  tone: 'stable',
});

/** 完成本次正式复习前，尚无“最近一次复习”结果。 */
export const beforePracticeRefreshFixture: ReviewPlanOverviewDisplayModel = {
  ...reviewPlanOverviewReadyFixture,
  completionDelta: undefined,
  queue: reviewPlanOverviewReadyFixture.queue.map(item =>
    item.id === 'queue-1'
      ? {
          id: item.id,
          cardId: item.cardId,
          title: item.title,
          reasonLabels: ['建议现在复习'],
          estimatedMinutes: item.estimatedMinutes,
          scheduleLabel: '现在可复习',
          availability: 'ready',
          status: 'pending',
          stageLabel: item.stageLabel,
          memoryLabel: '学习中',
          arrangementExplanation:
            '这张卡已到 FSRS 建议复习时间，完成后会刷新最近结果、记忆状态和诊断。',
        }
      : item
  ),
  recentGrowth: {
    ...reviewPlanOverviewReadyFixture.recentGrowth,
    coverageLabel: '近 5 次练习 · 4 次有 AI 评分',
    points: reviewPlanOverviewReadyFixture.recentGrowth.points.slice(0, -1),
  },
  diagnoses: [
    {
      id: 'progress-checkpoint-before',
      title: '训练证据正在持续积累',
      detail: '当前版本已完成 4 次有效练习，下一次结果保存后会重新评估。',
      provenance: 'aggregate',
      tone: 'stable',
    },
  ],
};

/** 完成本次正式复习后，最近结果、成长点和诊断同步刷新。 */
export const afterPracticeRefreshFixture: ReviewPlanOverviewDisplayModel = {
  ...reviewPlanOverviewReadyFixture,
};
