// 用真实评分与完整度算法构造确定性的单卡复盘元数据，避免手写 scoreProfile；
// 供总览 reviewsByAttemptId、练习展示模型与成长详情共用同一份完整复盘。
import type {
  CardReviewDimensionDetail,
  CardReviewMetadata,
} from 'renderer/application/domain/replay/review/types';
import {
  buildReviewScoreProfile,
  calculateCandidateInsightCompleteness,
  calculateReviewScoringCompleteness,
} from 'renderer/application/domain/replay/scoring';

/** 五维维度与相对目标总分的确定性偏移：offset 按固定权重加权后互相抵消
 * （0.15×5 − 0.30×5 + 0.15×5 = 0），保证加权总分恰好等于目标分，同时让
 * 维度图表呈现真实的高低差而不是一条平线。 */
const DIMENSION_SPREAD = [
  { id: 'relevance', offset: 5 },
  { id: 'reliability', offset: -5 },
  { id: 'coverage', offset: 0 },
  { id: 'substantiation', offset: 0 },
  { id: 'clarity', offset: 5 },
] as const;

/** 每个维度的确定性证据与改进闭环文案，铺满面试者洞察契约。 */
const DIMENSION_COPY: Record<
  (typeof DIMENSION_SPREAD)[number]['id'],
  { evidence: string; detail: Required<CardReviewDimensionDetail> }
> = {
  relevance: {
    evidence: '回答围绕缓存与数据库一致性目标展开，没有偏离题干。',
    detail: {
      strength: '始终扣住一致性主线，没有绕到无关组件。',
      gap: '未先声明业务可接受的不一致窗口，方案缺少取舍前提。',
      improvementAction: '开头先给出一致性等级与业务代价，再展开技术方案。',
      rewriteExample: '「本业务允许秒级不一致，因此选择旁路缓存策略……」',
    },
  },
  reliability: {
    evidence: '失败路径仅提到重试，没有覆盖删除缓存失败后的持久化补偿。',
    detail: {
      strength: '意识到删除缓存可能失败，主动提出了重试。',
      gap: '重试失败后的兜底路径缺失，存在长期脏读风险。',
      improvementAction: '把失败写入任务表并投递可靠消息，由消费者幂等重试。',
      rewriteExample:
        '「删除失败先落任务表，再由消息消费者按业务主键幂等重试。」',
    },
  },
  coverage: {
    evidence: '覆盖了写路径与失败恢复，但未主动提及并发读写竞争场景。',
    detail: {
      strength: '主动覆盖了正常路径与失败恢复两个层面。',
      gap: '并发读写下旧值回填缓存的竞争窗口没有展开。',
      improvementAction: '补充「先更新库再删缓存」对并发回填竞争的抑制分析。',
      rewriteExample:
        '「先提交数据库再删除缓存，可显著缩小旧值被读回的窗口。」',
    },
  },
  substantiation: {
    evidence: '给出了 binlog 对账兜底，但缺少可量化的监控指标佐证。',
    detail: {
      strength: '提出 binlog 订阅对账，兜底手段真实可落地。',
      gap: '没有量化指标，无法证明不一致窗口被控制住。',
      improvementAction: '补上补偿积压、失败率、脏读时长三个可观测指标。',
      rewriteExample: '「用补偿积压与脏读时长两个指标量化不一致窗口。」',
    },
  },
  clarity: {
    evidence: '按「方案 → 失败处理 → 兜底」的顺序表达，结构基本清晰。',
    detail: {
      strength: '表达顺序稳定，先主路径后异常，容易跟上。',
      gap: '关键术语（幂等键、对账）一带而过，未解释判断依据。',
      improvementAction: '每个关键术语补一句「为什么需要它」的判断依据。',
      rewriteExample: '「按业务主键幂等，是为了让重复消息不会重复删缓存。」',
    },
  },
};

/** 全卡共享的复盘上下文文案。 */
const REVIEW_INTENT = '考察缓存与数据库一致性方案的完整表达。';
const REVIEW_EXPECTED_CAPABILITIES = ['方案选择', '异常边界', '补偿机制'];
const REVIEW_FOCUS = '补齐失败窗口与可靠补偿路径。';
const REVIEW_OVERALL: NonNullable<CardReviewMetadata['overall']> = {
  summary: '主路径方案正确，短板集中在失败补偿的可靠性与量化证据。',
  fullRewriteExample:
    '先说明业务允许秒级不一致，因此选择旁路缓存：写请求先提交数据库、再删除' +
    '缓存；删除失败写入本地任务表并投递可靠消息，消费者按业务主键幂等重试；' +
    '同时订阅 binlog 做对账兜底，并用补偿积压、失败率与脏读时长三个指标量化' +
    '不一致窗口。',
};

/** 按确定性偏移展开五维输入；分数为 5 的倍数时加权总分恰好等于目标分。 */
const buildSpreadDimensions = (
  /** 目标加权总分；必须是 5 的倍数。 */ score: number
): NonNullable<CardReviewMetadata['dimensions']> =>
  Object.fromEntries(
    DIMENSION_SPREAD.map(({ id, offset }) => [
      id,
      {
        score: score + offset,
        evidence: DIMENSION_COPY[id].evidence,
        detail: DIMENSION_COPY[id].detail,
      },
    ])
  );

/** 构造一条 ready 状态、评分与洞察字段全部铺满的真实复盘元数据。 */
export const buildStoryReadyReview = (input: {
  /** 加权总分目标；必须是 5 的倍数。 */ score: number;
  /** 复盘生成时间。 */ generatedAt: number;
  /** 输入摘要哈希，用于区分不同 Attempt。 */ inputHash: string;
}): CardReviewMetadata => {
  const dimensions = buildSpreadDimensions(input.score);
  const scoreProfile = buildReviewScoreProfile(dimensions);
  if (!scoreProfile || scoreProfile.totalScore !== input.score) {
    throw new Error('story review dimensions must hit the target total score');
  }
  return {
    version: 2,
    status: 'ready',
    generatedAt: input.generatedAt,
    inputCompleteness: 'with_candidate_answer',
    inputHash: input.inputHash,
    intent: REVIEW_INTENT,
    expectedCapabilities: REVIEW_EXPECTED_CAPABILITIES,
    dimensions,
    overall: REVIEW_OVERALL,
    reviewFocus: REVIEW_FOCUS,
    priority: 'high',
    scoreProfile,
    scoringCompleteness: calculateReviewScoringCompleteness(dimensions),
    insightCompleteness: calculateCandidateInsightCompleteness({
      intent: REVIEW_INTENT,
      expectedCapabilities: REVIEW_EXPECTED_CAPABILITIES,
      dimensions,
      overall: REVIEW_OVERALL,
      reviewFocus: REVIEW_FOCUS,
      priority: 'high',
    }),
  };
};
