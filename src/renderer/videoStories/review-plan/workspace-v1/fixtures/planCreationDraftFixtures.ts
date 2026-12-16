// E02 计划创建草稿 fixture：驱动「创建计划」对话框展示被选中卡片、逐卡增删入口，
// 以及计划目标 / 持续天数 / 每日分钟 / 训练强度等真实设置，还原实际页面形态。
// 候选卡按一整轮后端面试（12 问）建模；选中卡与计划总览的 10 张计划卡一一对应，
// 候选分数即计划卡冻结的入池基线分，保证创建页与总览页数字同源。
import type { ReviewPlanCreationDraft } from 'shared/review-plan/types';
import {
  WORKSPACE_CARD_BASELINE_SCORES,
  WORKSPACE_CARD_TITLES,
  WORKSPACE_PLAN_CARD_IDS,
} from './reviewPlanDomainSnapshot';

/** 计划卡之外、本轮面试中已掌握而未入选的两问。 */
const UNSELECTED_CANDIDATES = [
  {
    cardId: 'card-tcp-handshake',
    questionTitle: '讲讲 TCP 三次握手与四次挥手。',
    reviewFocus: '已能完整推导状态机，暂不需要复习',
    totalScore: 85,
  },
  {
    cardId: 'card-http-cache',
    questionTitle: 'HTTP 缓存策略如何设计？',
    reviewFocus: '强缓存与协商缓存表达清晰，暂不入池',
    totalScore: 82,
  },
] as const;

/** 各计划卡在创建对话框里的复习焦点与优先级。 */
const SELECTED_CANDIDATE_FACTS: Readonly<
  Record<string, { reviewFocus: string; priority: 'high' | 'medium' | 'low' }>
> = {
  'card-self-intro': {
    reviewFocus: '三分钟结构化开场与项目难点提炼',
    priority: 'low',
  },
  'card-project-evidence': {
    reviewFocus: '用数字与角色证明优化确由本人推动',
    priority: 'medium',
  },
  'card-slow-query': {
    reviewFocus: '从执行计划到索引的完整定位路径',
    priority: 'high',
  },
  'card-cache-consistency': {
    reviewFocus: '删除失败补偿路径与不一致窗口量化',
    priority: 'high',
  },
  'card-idempotency': {
    reviewFocus: '幂等键设计与人工补偿的证据',
    priority: 'high',
  },
  'card-oversell': {
    reviewFocus: '锁粒度与幂等设计的权衡表达',
    priority: 'medium',
  },
  'card-mq-reliability': {
    reviewFocus: '确认、落盘、对账三层可靠性叙述',
    priority: 'medium',
  },
  'card-tradeoff': {
    reviewFocus: '选型结论补齐数字与业务代价',
    priority: 'low',
  },
  'card-degrade': {
    reviewFocus: '降级顺序与限流阈值的取舍依据',
    priority: 'medium',
  },
  'card-behavior-conflict': {
    reviewFocus: '分歧推进案例补上结果与反思',
    priority: 'low',
  },
};

/** 由整轮复盘方向进入创建计划时的完整草稿；候选卡片来自本轮有效单卡复盘。 */
export const reviewPlanWorkspaceCreationDraftFixture: ReviewPlanCreationDraft =
  {
    source: {
      kind: 'ai_direction',
      proposalId: 'direction-cache-consistency',
      sessionId: 'session-e02',
      reviewFingerprint: 'session-e02:0',
    },
    direction: {
      title: '巩固缓存一致性与失败补偿',
      reason: '连续两次回答都漏掉删除失败后的补偿路径与不一致窗口量化。',
      expectedOutcome: '能完整讲清一致性目标、并发竞争与失败恢复。',
      focusDimensions: ['可靠性', '完整度'],
      priority: 'high',
      provenance: 'ai',
    },
    candidateCards: [
      ...WORKSPACE_PLAN_CARD_IDS.map((cardId, index) => ({
        cardId,
        order: index + 1,
        questionTitle: WORKSPACE_CARD_TITLES[cardId] ?? '题目内容暂不可用',
        reviewFocus: SELECTED_CANDIDATE_FACTS[cardId]?.reviewFocus ?? '',
        priority: SELECTED_CANDIDATE_FACTS[cardId]?.priority ?? 'medium',
        totalScore: WORKSPACE_CARD_BASELINE_SCORES[cardId],
      })),
      ...UNSELECTED_CANDIDATES.map((candidate, index) => ({
        cardId: candidate.cardId,
        order: WORKSPACE_PLAN_CARD_IDS.length + index + 1,
        questionTitle: candidate.questionTitle,
        reviewFocus: candidate.reviewFocus,
        priority: 'low' as const,
        totalScore: candidate.totalScore,
      })),
    ],
    selectedCardIds: [...WORKSPACE_PLAN_CARD_IDS],
    destination: { kind: 'new_plan' },
    userOverrides: {
      goal: '四周内稳定讲清一致性方案与项目证据',
      durationDays: 28,
      dailyMinutes: 25,
      intensity: 'standard',
    },
  };
