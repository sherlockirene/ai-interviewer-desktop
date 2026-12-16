// 面试官整轮评分 Ready Story 的生产级数据与客户端确定性派生。
import { buildInterviewerSessionReviewV2 } from 'renderer/application/domain/replay/interviewerReview/interviewerSessionReviewAggregation';
import type {
  InterviewerSessionCardAggregationInput,
  InterviewerSessionNarrative,
} from './interviewerSessionReviewReadyContracts';

/** Storybook 保留旧命名，实际行为由生产聚合器提供。 */
export const buildInterviewerSessionReviewReadyFixture =
  buildInterviewerSessionReviewV2;

const cards: InterviewerSessionCardAggregationInput[] = [
  {
    cardId: 'card-1', order: 1, questionTitle: '缓存一致性设计', included: true,
    dimensions: { relevance: 65, reliability: 65, coverage: 55, substantiation: 55, clarity: 70 },
    summary: '识别了性能目标，但没有完整说明失效、回源和一致性边界。',
    decision: 'follow_up',
    competencySignals: [{ competency: '架构推理', signal: 'mixed', evidence: '能够解释缓存用途，但缺少异常链路。' }],
    riskFlags: ['边界条件不足', '缺少验证指标'],
  },
  {
    cardId: 'card-2', order: 2, questionTitle: '跨团队项目推进', included: true,
    dimensions: { relevance: 70, reliability: 70, coverage: 60, substantiation: 60, clarity: 75 },
    summary: '过程组织清楚，但缺少结果数据和关键冲突的处理证据。',
    decision: 'follow_up',
    competencySignals: [{ competency: '协作推进', signal: 'mixed', evidence: '说明了同步机制，但结果证据偏弱。' }],
    riskFlags: ['结果量化不足'],
  },
  {
    cardId: 'card-3', order: 3, questionTitle: '需求优先级取舍', included: true,
    dimensions: { relevance: 80, reliability: 75, coverage: 70, substantiation: 65, clarity: 80 },
    summary: '能够围绕收益、成本和目标进行取舍，仍需补充落地指标。',
    decision: 'pass',
    competencySignals: [{ competency: '决策判断', signal: 'positive', evidence: '明确比较收益、成本和交付风险。' }],
    riskFlags: [],
  },
  {
    cardId: 'card-4', order: 4, questionTitle: '线上故障处理', included: true,
    dimensions: { relevance: 70, reliability: 65, coverage: 60, substantiation: 55, clarity: 70 },
    summary: '处理顺序基本合理，但缺少验证、回滚和防复发闭环。',
    decision: 'risk',
    competencySignals: [{ competency: '可靠性治理', signal: 'negative', evidence: '没有形成可验证的恢复与防复发方案。' }],
    riskFlags: ['验证闭环不足', '风险处理不完整'],
  },
  {
    cardId: 'card-5', order: 5, questionTitle: '系统方案取舍', included: true,
    dimensions: { relevance: 85, reliability: 80, coverage: 75, substantiation: 70, clarity: 85 },
    summary: '方案边界与取舍清楚，具备较稳定的架构推理能力。',
    decision: 'pass',
    competencySignals: [{ competency: '架构推理', signal: 'positive', evidence: '能比较复杂度、成本和可演进性。' }],
    riskFlags: ['上线指标不足'],
  },
  {
    cardId: 'card-6', order: 6, questionTitle: '性能瓶颈定位', included: true,
    dimensions: { relevance: 75, reliability: 75, coverage: 70, substantiation: 65, clarity: 80 },
    summary: '定位路径清晰，但基线、压测方法和验收阈值仍需核验。',
    decision: 'follow_up',
    competencySignals: [{ competency: '问题定位', signal: 'mixed', evidence: '有分层定位思路，缺少量化验收。' }],
    riskFlags: ['缺少基线数据'],
  },
  {
    cardId: 'card-7', order: 7, questionTitle: '遗留系统迁移', included: false,
    exclusionReason: 'stale',
    summary: '评分已过期，未纳入本轮聚合。',
    decision: 'change_topic',
    competencySignals: [], riskFlags: [],
  },
  {
    cardId: 'card-8', order: 8, questionTitle: '客户异议回应', included: true,
    dimensions: { relevance: 85, reliability: 85, coverage: 80, substantiation: 75, clarity: 85 },
    summary: '能够复述诉求、说明事实依据并给出可交换方案。',
    decision: 'pass',
    competencySignals: [{ competency: '沟通协商', signal: 'positive', evidence: '保持清晰主线并回应关键异议。' }],
    riskFlags: [],
  },
  {
    cardId: 'card-9', order: 9, questionTitle: '成长与复盘', included: true,
    dimensions: { relevance: 80, reliability: 80, coverage: 75, substantiation: 70, clarity: 80 },
    summary: '反思方向明确，但成长幅度缺少基线与变化数据。',
    decision: 'change_topic',
    competencySignals: [{ competency: '学习复盘', signal: 'mixed', evidence: '能描述调整过程，缺少量化结果。' }],
    riskFlags: ['成长证据不足'],
  },
];

const narrative: InterviewerSessionNarrative = {
  overallSummary:
    '候选人的方案分析和沟通表达达到可继续推进水平，但可靠性闭环与量化证据在多道题中反复不足，当前结论应保留验证条件。',
  competencyThemes: [
    {
      id: 'architecture', name: '架构推理', verdict: 'strength',
      summary: '能够在多道方案题中解释边界、成本和演进取舍。',
      supportingCardIds: ['card-3', 'card-5', 'card-8'], concernCardIds: ['card-1'],
      nextProbe: '进一步核验复杂约束下的降级、迁移与验证策略。',
    },
    {
      id: 'evidence-quality', name: '证据量化', verdict: 'risk',
      summary: '上线前后指标、基线和结果数据在多道题中持续缺失。',
      supportingCardIds: ['card-8'], concernCardIds: ['card-1', 'card-2', 'card-4', 'card-9'],
      nextProbe: '下一轮要求候选人用基线、目标值和最终结果复述一个完整案例。',
    },
    {
      id: 'communication', name: '沟通协商', verdict: 'strength',
      summary: '复杂问题中能够保持主线，并针对约束提出可交换方案。',
      supportingCardIds: ['card-3', 'card-5', 'card-8'], concernCardIds: ['card-2'],
      nextProbe: '核验高压冲突场景下是否仍能明确承诺、边界和跟进机制。',
    },
    {
      id: 'reliability', name: '可靠性闭环', verdict: 'mixed',
      summary: '具备基本处理顺序，但验证、回滚和防复发动作不够稳定。',
      supportingCardIds: ['card-5', 'card-6'], concernCardIds: ['card-1', 'card-4', 'card-9'],
      nextProbe: '要求完整说明失败条件、监控指标、回滚阈值和防复发动作。',
    },
  ],
  riskThemes: [
    {
      id: 'verification-gap', title: '验证闭环不足', severity: 'high',
      summary: '多个方案缺少基线、监控指标、失败条件或回滚阈值。',
      evidenceCardIds: ['card-1', 'card-4', 'card-6'],
      verification: '下一轮使用真实故障案例，要求给出可观察指标与恢复验收标准。',
    },
    {
      id: 'outcome-evidence', title: '结果证据不足', severity: 'medium',
      summary: '项目与成长案例较少提供可核对的最终结果。',
      evidenceCardIds: ['card-2', 'card-5', 'card-9'],
      verification: '要求补充上线前后数据、业务影响和他人反馈。',
    },
  ],
  recommendation: {
    decision: 'mixed',
    rationale: '核心方案能力基本成立，可谨慎推进到下一轮；但录用判断仍受可靠性闭环和量化证据不足影响。',
    supportingCardIds: ['card-3', 'card-5', 'card-8'],
    reservations: ['量化证据不足', '故障与风险治理闭环需再次核验'],
  },
};

/** 面试官整轮 Ready 高保真视觉使用的完整生产级 fixture。 */
export const interviewerSessionReviewReadyFixture =
  buildInterviewerSessionReviewReadyFixture({
    cards,
    narrative,
    nextRoundPlan: [
      {
        id: 'reliability-loop', priority: 1,
        objective: '验证候选人能否建立完整的故障发现、恢复与防复发闭环。',
        suggestedQuestion: '请复盘一次影响较大的线上故障，并说明发现、止损、验证恢复和防复发的完整过程。',
        positiveSignal: '明确给出监控指标、回滚阈值、责任边界和防复发验证结果。',
        riskSignal: '仍只描述处理步骤，无法说明失败条件、验证方式或最终效果。',
      },
      {
        id: 'quantified-impact', priority: 2,
        objective: '核验候选人是否能用数据证明方案或项目产生的实际价值。',
        suggestedQuestion: '选择一个你主导的项目，说明上线前基线、目标指标、最终结果和未达预期的部分。',
        positiveSignal: '能给出可信基线、量化结果、数据来源和个人贡献边界。',
        riskSignal: '继续使用原则、过程或模糊评价代替可核对的结果证据。',
      },
      {
        id: 'constraint-tradeoff', priority: 3,
        objective: '验证复杂约束变化时能否保持清晰取舍并主动调整方案。',
        suggestedQuestion: '如果预算减半且交付时间提前，你会如何调整刚才的系统方案，并保留哪些不可妥协的边界？',
        positiveSignal: '主动量化约束，说明舍弃项、风险、补偿措施和阶段性验收。',
        riskSignal: '只缩减功能或延长时间，没有建立明确的优先级和风险边界。',
      },
    ],
  });
