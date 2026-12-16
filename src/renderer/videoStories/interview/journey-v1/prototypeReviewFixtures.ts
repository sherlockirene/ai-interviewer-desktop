// 可交互原型的 v2 复盘 fixture：三张卡的单卡复盘（用真实 scoring 函数
// 确定性派生 scoreProfile / 完整度）、整轮复盘 Ready 契约与 generating
// 占位。分数设计呈 70 → 76 → 80 上升趋势，供 ECharts 图表展示。
import type {
  CandidateSessionCardSnapshot,
  CandidateSessionNarrative,
  CandidateSessionStudyPlan,
} from 'renderer/application/domain/replay/review/candidateSessionReviewV2';
import type {
  CardReviewDimensions,
  CardReviewMetadata,
  CardReviewOverall,
  ReviewPriority,
  SessionReviewMetadata,
} from 'renderer/application/domain/replay/review/types';
import {
  buildReviewScoreProfile,
  calculateCandidateInsightCompleteness,
  calculateReviewScoringCompleteness,
} from 'renderer/application/domain/replay/scoring';
import { buildCandidateSessionReviewReadyFixture } from './candidateSessionReviewReadyFixtures';

import {
  CAPTURED_AT,
  PROTO_H1_CARD_ID,
  PROTO_H1_QUESTION,
  PROTO_H2_CARD_ID,
  PROTO_H2_QUESTION,
} from './prototypeFixtures';
import { CARD_ID, QUESTION } from './realflowFixtures';

/** 用真实评分函数从五维输入派生完整 v2 单卡复盘元数据。 */
const buildReadyCardReview = (input: {
  intent: string;
  expectedCapabilities: string[];
  dimensions: CardReviewDimensions;
  overall?: CardReviewOverall;
  reviewFocus: string;
  priority: ReviewPriority;
  inputHash: string;
  generatedAt: number;
}): CardReviewMetadata => ({
  version: 2,
  status: 'ready',
  generatedAt: input.generatedAt,
  inputCompleteness: 'with_candidate_answer',
  inputHash: input.inputHash,
  intent: input.intent,
  expectedCapabilities: input.expectedCapabilities,
  dimensions: input.dimensions,
  overall: input.overall,
  reviewFocus: input.reviewFocus,
  priority: input.priority,
  scoreProfile: buildReviewScoreProfile(input.dimensions),
  scoringCompleteness: calculateReviewScoringCompleteness(input.dimensions),
  insightCompleteness: calculateCandidateInsightCompleteness(input),
});

/** 主卡五维：全维度带证据与完整改进闭环，总分 80（good）。 */
const MAIN_DIMENSIONS: CardReviewDimensions = {
  relevance: {
    score: 90,
    evidence: '直接给出写路径顺序与延迟双删方案，紧扣缓存一致性提问',
    detail: {
      strength: '开门见山给出结论，方案与提问高度对齐',
      gap: '没有先确认一致性强度与并发量等场景约束',
      improvementAction: '回答前用一句话确认业务约束，再给出结论',
      rewriteExample: '「如果业务能接受毫秒级不一致，我会按先库后删来设计……」',
    },
  },
  reliability: {
    score: 80,
    evidence: '先库后删、删除幂等的关键顺序描述正确，无事实错误',
    detail: {
      strength: '写路径顺序与幂等性理解准确',
      gap: '未覆盖删除失败后的重试与告警路径',
      improvementAction: '补充删除失败的补偿队列与监控手段',
      rewriteExample: '「删除失败会进重试队列，并监控删除失败率。」',
    },
  },
  coverage: {
    score: 75,
    evidence: '覆盖读写路径与 TTL 兜底，但监控与回滚未展开',
    detail: {
      strength: '主链路（读、写、兜底、补偿）覆盖完整',
      gap: '可观测性与灰度回滚方案缺失',
      improvementAction: '为每个环节补一条可验证的监控指标',
      rewriteExample: '「补偿延迟超过 1s 触发告警，可临时调低 TTL 收敛。」',
    },
  },
  substantiation: {
    score: 70,
    evidence: '延迟窗口 500ms 缺少主从延迟数据支撑',
    detail: {
      strength: '给出了具体的窗口数值而非含糊表述',
      gap: '数值没有对应线上测量依据',
      improvementAction: '引用一次真实压测或线上延迟分布来支撑取值',
      rewriteExample: '「我们线上主从延迟 P99 约 200ms，窗口取 500ms。」',
    },
  },
  clarity: {
    score: 90,
    evidence: '按读路径、写路径、兜底升级的顺序表达，结构清晰',
    detail: {
      strength: '分层递进的结构让方案容易跟随',
      gap: '结尾缺一句对齐提问的总结',
      improvementAction: '收尾时回扣问题：不一致窗口收敛到了多少',
      rewriteExample: '「综上，不一致窗口被收敛到毫秒级且可监控。」',
    },
  },
};

/** 历史卡 1 五维：轻量证据，总分 70（partial）。 */
const H1_DIMENSIONS: CardReviewDimensions = {
  relevance: {
    score: 80,
    evidence: '回答围绕过期删除与内存淘汰两个机制展开，没有跑题',
  },
  reliability: {
    score: 70,
    evidence: '惰性删除与定期删除描述正确，策略选型部分含糊',
    detail: { gap: 'volatile 与 allkeys 系列的适用差异没有说清' },
  },
  coverage: {
    score: 65,
    evidence: '缺少淘汰策略选型依据与监控指标的展开',
    detail: { improvementAction: '补充 evicted_keys、命中率等监控指标' },
  },
  substantiation: {
    score: 60,
    evidence: '没有给出线上参数或真实案例支撑',
  },
  clarity: {
    score: 80,
    evidence: '两种删除机制的对比表达清楚',
  },
};

/** 历史卡 2 五维：轻量证据，总分 76（good）。 */
const H2_DIMENSIONS: CardReviewDimensions = {
  relevance: {
    score: 85,
    evidence: '始终围绕锁的正确性与原子性展开',
  },
  reliability: {
    score: 75,
    evidence: 'SET NX PX 与 Lua 释放描述准确，主从切换风险未提',
    detail: { gap: '单实例锁在故障转移时丢锁的场景没有覆盖' },
  },
  coverage: {
    score: 70,
    evidence: '加锁、释放、续期齐全，RedLock 争议未展开',
    detail: { improvementAction: '补充 RedLock 时钟假设争议与共识替代方案' },
  },
  substantiation: {
    score: 70,
    evidence: '有命令级细节，但缺真实故障案例',
  },
  clarity: {
    score: 85,
    evidence: '按三个原子性组织回答，条理清晰',
  },
};

/** 历史卡 1 单卡复盘（ready）。 */
export const PROTO_H1_CARD_REVIEW = buildReadyCardReview({
  intent: '考察 Redis 内存管理机制的体系化理解',
  expectedCapabilities: ['Redis 原理', '容量规划', '线上运维意识'],
  dimensions: H1_DIMENSIONS,
  reviewFocus: '掌握 volatile/allkeys 系列策略的选型依据与监控指标',
  priority: 'high',
  inputHash: 'proto-hash-h1',
  generatedAt: CAPTURED_AT - 600000,
});

/** 历史卡 2 单卡复盘（ready）。 */
export const PROTO_H2_CARD_REVIEW = buildReadyCardReview({
  intent: '考察分布式锁的正确性边界与工程权衡',
  expectedCapabilities: ['分布式一致性', 'Redis 高级特性', '方案权衡'],
  dimensions: H2_DIMENSIONS,
  reviewFocus: '梳理 RedLock 争议与共识组件的适用边界',
  priority: 'medium',
  inputHash: 'proto-hash-h2',
  generatedAt: CAPTURED_AT - 300000,
});

/** 主卡单卡复盘（ready）：完整改进闭环 + 全局总结与整段改写。 */
export const PROTO_MAIN_CARD_REVIEW = buildReadyCardReview({
  intent: '考察缓存与数据库双写一致性的工程化落地能力',
  expectedCapabilities: ['缓存架构', '一致性权衡', '故障兜底设计'],
  dimensions: MAIN_DIMENSIONS,
  overall: {
    summary: '方案正确、结构清晰，欠缺量化依据与失败路径的完整闭环。',
    fullRewriteExample:
      '如果业务能接受毫秒级不一致，我会采用 Cache Aside：读请求未命中回' +
      '源并回填；写请求先更新数据库再删除缓存，删除幂等。针对删除后回填' +
      '旧值的窗口，参考线上主从延迟 P99 约 200ms，做 500ms 延迟双删。所' +
      '有键统一 TTL 兜底，删除失败进重试队列并监控失败率；订单等强一致' +
      '场景订阅 binlog 异步补偿，补偿延迟超阈值告警并可临时调低 TTL 快速' +
      '收敛。这样不一致窗口被压缩到毫秒级，且每个环节可验证、可回滚。',
  },
  reviewFocus: '补齐删除失败补偿链路，并为延迟双删窗口找量化依据',
  priority: 'medium',
  inputHash: 'proto-hash-main',
  generatedAt: CAPTURED_AT + 90000,
});

/** 单卡复盘请求态占位：cardReview generating。 */
export const PROTO_CARD_REVIEW_GENERATING: Partial<CardReviewMetadata> & {
  status: 'generating';
} = { version: 2, status: 'generating' };

/** 整轮复盘用的三卡快照：题序 1/2/3，总分 70 → 76 → 80。 */
const SESSION_CARD_SNAPSHOTS: CandidateSessionCardSnapshot[] = [
  {
    cardId: PROTO_H1_CARD_ID,
    order: 1,
    questionTitle: PROTO_H1_QUESTION,
    included: true,
    dimensions: {
      relevance: 80,
      reliability: 70,
      coverage: 65,
      substantiation: 60,
      clarity: 80,
    },
    totalScore: 70,
    summary: '删除机制讲清楚了，但策略选型依据不足。',
    strength: '过期删除与内存淘汰机制描述准确',
    gap: '策略选型差异与监控指标缺失',
    reviewFocus: PROTO_H1_CARD_REVIEW.reviewFocus,
    priority: 'high',
    sourceInsightCompleteness: PROTO_H1_CARD_REVIEW.insightCompleteness,
  },
  {
    cardId: PROTO_H2_CARD_ID,
    order: 2,
    questionTitle: PROTO_H2_QUESTION,
    included: true,
    dimensions: {
      relevance: 85,
      reliability: 75,
      coverage: 70,
      substantiation: 70,
      clarity: 85,
    },
    totalScore: 76,
    summary: '锁的三个原子性回答到位，边界讨论不足。',
    strength: 'SET NX PX 与 Lua 释放的命令级细节准确',
    gap: 'RedLock 争议与共识替代方案未展开',
    reviewFocus: PROTO_H2_CARD_REVIEW.reviewFocus,
    priority: 'medium',
    sourceInsightCompleteness: PROTO_H2_CARD_REVIEW.insightCompleteness,
  },
  {
    cardId: CARD_ID,
    order: 3,
    questionTitle: QUESTION,
    included: true,
    dimensions: {
      relevance: 90,
      reliability: 80,
      coverage: 75,
      substantiation: 70,
      clarity: 90,
    },
    totalScore: 80,
    summary: '一致性方案正确、结构清晰，缺量化依据。',
    strength: '写路径顺序与延迟双删掌握扎实',
    gap: '删除失败补偿与窗口取值依据缺失',
    reviewFocus: PROTO_MAIN_CARD_REVIEW.reviewFocus,
    priority: 'medium',
    sourceInsightCompleteness: PROTO_MAIN_CARD_REVIEW.insightCompleteness,
  },
];

/** AI 跨题解读：只解释客户端确定性数值，不拥有数值。 */
const SESSION_NARRATIVE: CandidateSessionNarrative = {
  overallSummary:
    '整轮呈现稳定上升趋势（70 → 76 → 80）：机制原理扎实、表达结构清晰，' +
    '但三题共同暴露「量化依据不足」的系统性缺口。',
  trendExplanation:
    '首题在选型依据上失分较多，随后两题依托更熟悉的工程场景逐步回升；' +
    '样本仅三题，趋势解读需保守。',
  stableStrengths: [
    '机制与命令级细节描述准确，未出现事实性错误',
    '回答结构分层递进，表达清晰易跟随',
  ],
  recurringGapStatus: 'identified',
  recurringGaps: [
    '关键参数与选型缺少线上数据或案例支撑',
    '失败路径（重试、告警、回滚）覆盖不完整',
  ],
  dimensionInsights: {
    relevance: {
      summary: '三题都能直接切入提问核心，相关性是最稳的维度之一。',
      representativeEvidence: [
        { cardId: CARD_ID, evidence: '开场即给出写路径顺序与双删结论' },
      ],
      recurringGap: '偶尔缺少对场景约束的先行确认',
      nextAction: '回答前先用一句话对齐业务约束再展开',
    },
    reliability: {
      summary: '机制描述基本可靠，但边界场景（故障、切换）易遗漏。',
      representativeEvidence: [
        {
          cardId: PROTO_H2_CARD_ID,
          evidence: '未覆盖主从切换时单实例锁丢失的场景',
        },
      ],
      recurringGap: '异常与故障转移路径的可靠性论述不足',
      nextAction: '每个方案补一条「如果它挂了会怎样」的推演',
    },
    coverage: {
      summary: '主链路覆盖完整，可观测性与运维视角是共同短板。',
      representativeEvidence: [
        {
          cardId: PROTO_H1_CARD_ID,
          evidence: '未提及 evicted_keys、命中率等监控指标',
        },
      ],
      recurringGap: '监控指标与回滚预案经常缺席',
      nextAction: '为每个环节固定补一条监控指标与回滚动作',
    },
    substantiation: {
      summary: '整轮最弱维度：结论多、数据少，量化支撑普遍缺失。',
      representativeEvidence: [
        {
          cardId: CARD_ID,
          evidence: '延迟双删 500ms 窗口无主从延迟数据支撑',
        },
      ],
      recurringGap: '关键数值没有测量或案例来源',
      nextAction: '整理一份个人项目量化档案，答题时直接引用',
    },
    clarity: {
      summary: '表达是全场亮点，分层结构让方案容易被面试官跟随。',
      representativeEvidence: [
        {
          cardId: CARD_ID,
          evidence: '按读路径、写路径、兜底升级的顺序组织回答',
        },
      ],
      recurringGap: '收尾缺少回扣提问的总结句',
      nextAction: '固定用一句总结回扣提问收尾',
    },
  },
};

/** 报告后的轻量复习计划。 */
const SESSION_STUDY_PLAN: CandidateSessionStudyPlan = {
  priorityCards: [
    {
      cardId: PROTO_H1_CARD_ID,
      reason: '整轮总分最低，选型依据与监控指标双缺口',
      reviewFocus: PROTO_H1_CARD_REVIEW.reviewFocus,
      priority: 'high',
    },
    {
      cardId: CARD_ID,
      reason: '高频考点，量化依据补齐后可冲击 strong 档',
      reviewFocus: PROTO_MAIN_CARD_REVIEW.reviewFocus,
      priority: 'medium',
    },
  ],
  phases: [
    {
      order: 1,
      title: '补量化档案',
      objective: '为高频结论建立可引用的数据支撑',
      actions: [
        '整理项目中的 QPS、延迟、命中率等关键数值',
        '为延迟双删窗口补一次主从延迟测量记录',
      ],
      relatedCardIds: [CARD_ID],
      successCriteria: '三个高频方案都能脱口给出量化依据',
    },
    {
      order: 2,
      title: '补失败路径',
      objective: '每个方案形成「正常 + 故障」双路径叙述',
      actions: [
        '为缓存删除失败补重试、告警、回滚三段论',
        '推演分布式锁在主从切换下的丢锁场景',
      ],
      relatedCardIds: [CARD_ID, PROTO_H2_CARD_ID],
      successCriteria: '被追问「挂了怎么办」时能直接给出预案',
    },
    {
      order: 3,
      title: '补选型依据',
      objective: '把机制记忆升级为选型决策能力',
      actions: [
        '对比 volatile/allkeys 系列策略的适用场景',
        '梳理 RedLock 争议与 etcd/ZooKeeper 的取舍',
      ],
      relatedCardIds: [PROTO_H1_CARD_ID, PROTO_H2_CARD_ID],
      successCriteria: '能按业务特征给出策略选型结论与理由',
    },
  ],
};

/** 整轮复盘 Ready（v2 契约）：图表数据由客户端函数确定性派生。 */
export const PROTO_SESSION_REVIEW_V2: SessionReviewMetadata = {
  version: 2,
  status: 'ready',
  generatedAt: CAPTURED_AT + 600000,
  sourceCardCount: 3,
  sourceCardIds: [PROTO_H1_CARD_ID, PROTO_H2_CARD_ID, CARD_ID],
  unreviewedCardIds: [],
  provider: { id: 'aliyun', displayName: '阿里云百炼' },
  model: 'qwen-max',
  result: buildCandidateSessionReviewReadyFixture({
    cards: SESSION_CARD_SNAPSHOTS,
    narrative: SESSION_NARRATIVE,
    studyPlan: SESSION_STUDY_PLAN,
  }),
};

/** 整轮复盘 generating 占位：配合进度弹框展示。 */
export const PROTO_SESSION_REVIEW_GENERATING: SessionReviewMetadata = {
  version: 2,
  status: 'generating',
  sourceCardCount: 3,
  sourceCardIds: [PROTO_H1_CARD_ID, PROTO_H2_CARD_ID, CARD_ID],
  unreviewedCardIds: [],
};
