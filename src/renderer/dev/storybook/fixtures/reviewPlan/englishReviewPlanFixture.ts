// 英文 Full Application Story 的独立复习计划与复盘样例，不改正式演示数据。
import type {
  CardReviewDimensionDetail,
  CardReviewMetadata,
} from 'renderer/application/domain/replay/review/types';
import type { ReviewDimensionId } from 'renderer/application/domain/replay/scoring';
import type { MapReviewPlanOverviewInput } from 'renderer/features/reviewPlan/model/reviewPlanOverviewMapper';
import type { ReviewPracticeCard } from 'shared/review-plan/types';
import {
  WORKSPACE_CARD_TITLES,
  reviewPlanOverviewBeforeInput,
} from './reviewPlanDomainSnapshot';

const QUESTION_TRANSLATIONS: Readonly<Record<string, string>> = {
  '用三分钟介绍你最有挑战的项目。':
    'Tell me about your most challenging project in three minutes.',
  '如何证明这项优化由你推动？':
    'How would you demonstrate that you drove this optimization?',
  '线上慢查询如何定位与优化？':
    'How would you diagnose and optimize a slow production query?',
  '在高并发下如何保证缓存与数据库一致性？':
    'How would you keep a cache and database consistent under high concurrency?',
  '重试机制如何避免重复执行？':
    'How do you prevent duplicate execution when retrying a request?',
  '高并发下如何避免超卖？':
    'How would you prevent overselling under high concurrency?',
  '消息队列如何保证消息不丢失？':
    'How do you prevent message loss in a message queue?',
  '技术选型时如何做权衡与决策？':
    'How do you evaluate tradeoffs when choosing a technology?',
  '服务雪崩时如何降级与限流？':
    'How would you degrade a service and apply rate limits during an outage?',
  '与同事技术分歧时如何推进决策？':
    'How do you move a decision forward when you disagree with a teammate?',
};

export const ENGLISH_REVIEW_PLAN_CARD_TITLES: Readonly<Record<string, string>> =
  Object.fromEntries(
    Object.entries(WORKSPACE_CARD_TITLES).map(([cardId, question]) => [
      cardId,
      QUESTION_TRANSLATIONS[question] ?? question,
    ])
  );

const ENGLISH_CARD_REASONS: Readonly<Record<string, string>> = {
  'card-self-intro': 'A concise opening helps establish a clear first impression.',
  'card-project-evidence': 'Add verifiable evidence of your personal contribution.',
  'card-slow-query': 'Recent reviews show an unclear diagnosis and validation path.',
  'card-cache-consistency': 'Strengthen the compensation path and consistency boundary.',
  'card-idempotency': 'Explain idempotency boundaries and manual recovery evidence.',
  'card-oversell': 'Clarify the tradeoffs between lock scope and idempotency.',
  'card-mq-reliability': 'Cover persistence and reconciliation, not only acknowledgements.',
  'card-tradeoff': 'Support the decision with measurable costs and business impact.',
  'card-degrade': 'Make the degradation order clear under production pressure.',
  'card-behavior-conflict': 'Connect the disagreement to its outcome and what you learned.',
};

/** 返回当前 Story 语言对应的完整总览快照。 */
export const createEnglishReviewPlanOverviewInput = (
  language: 'zh-CN' | 'en'
): MapReviewPlanOverviewInput => {
  const source = structuredClone(reviewPlanOverviewBeforeInput);
  if (language !== 'en') return source;

  const bundle = {
    ...source.bundle,
    version: {
      ...source.bundle.version,
      title: 'Backend Interview Sprint',
      goal: 'Build clear answers with evidence, tradeoffs, and recovery paths in four weeks.',
      rationale: 'Recent reviews show gaps in failure windows and reliable compensation.',
    },
    stages: source.bundle.stages.map(stage => {
      if (stage.order === 1) {
        return {
          ...stage,
          title: 'Lead with the conclusion',
          objective: 'State the choice first, then explain the context and reasoning.',
          focusAreas: ['Relevance', 'Clarity'],
        };
      }
      if (stage.order === 2) {
        return {
          ...stage,
          title: 'Evidence and boundaries',
          objective: 'Support key claims with numbers, ownership, and failure paths.',
          focusAreas: ['Substantiation', 'Coverage', 'Reliability'],
        };
      }
      return {
        ...stage,
        title: 'End-to-end interview',
        objective: 'Practice the full interview sequence, including behavioral and pressure questions.',
        focusAreas: ['Stability', 'Coverage'],
      };
    }),
    cards: source.bundle.cards.map(card => ({
      ...card,
      reason: ENGLISH_CARD_REASONS[card.cardId] ?? card.reason,
    })),
  };
  source.bundle = bundle;
  source.availableBundles = [bundle];
  source.cardTitles = ENGLISH_REVIEW_PLAN_CARD_TITLES;
  source.attempts = source.attempts?.map(attempt => ({
    ...attempt,
    answerText:
      'I would state the consistency target first, then explain the write path, failure compensation, and how I would verify the remaining inconsistency window.',
    cardSnapshot: {
      ...attempt.cardSnapshot,
      questionText:
        ENGLISH_REVIEW_PLAN_CARD_TITLES[attempt.cardId] ??
        attempt.cardSnapshot.questionText,
    },
  }));
  if (source.evaluation) {
    source.evaluation.diagnoses = [
      {
        ...source.evaluation.diagnoses[0],
        title: 'Cache consistency answers are improving',
        detail:
          'The average AI score rose from 45 to 75 over four weeks. Keep reinforcing conflict handling and read-back validation.',
      },
      {
        ...source.evaluation.diagnoses[1],
        title: 'Overall AI scores are trending upward',
        detail:
          'The average score rose from 45 to 75 as answers added clearer boundaries and evidence.',
      },
      {
        ...source.evaluation.diagnoses[2],
        title: 'The current practice pace is sustainable',
        detail:
          'Due-card completion has stayed steady over the past week; there is no need to increase the daily workload yet.',
      },
    ];
  }
  return source;
};

const ENGLISH_DIMENSION_COPY: Record<
  ReviewDimensionId,
  { evidence: string; detail: Required<CardReviewDimensionDetail> }
> = {
  relevance: {
    evidence: 'The answer stayed focused on the cache and database consistency goal.',
    detail: {
      strength: 'The answer stayed on the consistency problem without drifting into unrelated components.',
      gap: 'It did not state the acceptable inconsistency window before choosing an approach.',
      improvementAction: 'Open with the consistency target and business cost, then explain the design.',
      rewriteExample: '“This workflow allows a short inconsistency window, so I would use a cache-aside strategy…”',
    },
  },
  reliability: {
    evidence: 'The answer mentioned retries but not durable compensation when cache deletion fails.',
    detail: {
      strength: 'It recognized that cache deletion can fail and proposed a retry.',
      gap: 'There was no durable fallback after retries fail, leaving a risk of stale reads.',
      improvementAction: 'Persist failed work and retry it idempotently through a reliable queue.',
      rewriteExample: '“A failed deletion is written to a task table, then retried idempotently by a consumer.”',
    },
  },
  coverage: {
    evidence: 'The write path and recovery were covered, but concurrent read/write races were not.',
    detail: {
      strength: 'The answer covered both the normal path and failure recovery.',
      gap: 'It did not explain the race where a concurrent read repopulates an old value.',
      improvementAction: 'Explain how committing the database write before deleting the cache reduces that race.',
      rewriteExample: '“Commit the database update first, then delete the cache to narrow the stale refill window.”',
    },
  },
  substantiation: {
    evidence: 'The answer proposed binlog reconciliation but lacked measurable monitoring signals.',
    detail: {
      strength: 'Binlog reconciliation is a concrete, implementable fallback.',
      gap: 'Without metrics, the inconsistency window cannot be verified.',
      improvementAction: 'Track compensation backlog, failure rate, and stale-read duration.',
      rewriteExample: '“I would use compensation backlog and stale-read duration to quantify the inconsistency window.”',
    },
  },
  clarity: {
    evidence: 'The answer followed a mostly clear solution, failure handling, and fallback sequence.',
    detail: {
      strength: 'The explanation moved from the main path to exceptions in a stable order.',
      gap: 'Terms such as idempotency key and reconciliation were not explained.',
      improvementAction: 'Add one sentence explaining why each key mechanism is needed.',
      rewriteExample: '“Use a business key for idempotency so duplicate messages cannot repeat the cache deletion.”',
    },
  },
};

/** 为英文练习样例提供完整、可读的参考答案。 */
export const getEnglishReviewPracticeContent = (
  questionText: string,
  language: 'zh-CN' | 'en'
): Pick<ReviewPracticeCard, 'summary' | 'keyPoints' | 'explanation'> => {
  if (language !== 'en') {
    return {
      summary: `围绕“${questionText}”，先明确目标与约束，再组织可验证的解决方案。`,
      keyPoints: [
        '先给出结论，并说明问题目标、前提和关键约束。',
        '展开核心步骤与方案取舍，解释适用边界和主要风险。',
        '补充失败处理、验证指标、监控信号与回退方式。',
      ],
      explanation:
        '复习时检查回答是否形成“目标—依据—行动—验证”闭环，避免只罗列术语；涉及失败场景时，应说明如何发现问题、控制影响并恢复。',
    };
  }
  if (questionText === ENGLISH_REVIEW_PLAN_CARD_TITLES['card-cache-consistency']) {
    return {
      summary:
        'Choose an acceptable consistency window, then combine cache-aside writes with reliable deletion and asynchronous compensation.',
      keyPoints: [
        'Commit the database write before deleting the cache to avoid repopulating stale data.',
        'Persist failed deletions and retry them with an idempotency key.',
        'Use change-log reconciliation and metrics to verify the remaining inconsistency window.',
      ],
      explanation:
        'A complete answer states the consistency target, normal read/write path, concurrent races, and failure recovery. If the business requires strong consistency, the cache should not remain the authoritative read path.',
    };
  }
  if (questionText === ENGLISH_REVIEW_PLAN_CARD_TITLES['card-slow-query']) {
    return {
      summary:
        'Use slow-query evidence and execution plans to locate the bottleneck, then validate an index or query change under comparable traffic.',
      keyPoints: [
        'Confirm latency, rows scanned, call volume, and affected users before changing the query.',
        'Inspect the execution plan, index selectivity, table lookups, sorting, and lock waits.',
        'Compare latency and resource use after the change, with a rollout and rollback plan.',
      ],
      explanation:
        'A sound investigation follows symptom, evidence, hypothesis, verification, and regression checks. Indexes also add write costs and can become less effective as data distribution changes.',
    };
  }
  return {
    summary: `Clarify the goal and constraints, then build a solution for: ${questionText}`,
    keyPoints: [
      'State the conclusion and the key assumptions first.',
      'Explain the main steps, tradeoffs, and where the approach applies.',
      'Cover failure handling, verification signals, and recovery.',
    ],
    explanation:
      'Check that the answer connects the goal, evidence, action, and verification instead of listing terms. For failure scenarios, explain how to detect the problem, limit impact, and recover.',
  };
};

/** 为 Full Application Story 里的练习记录按语言生成诊断文本。 */
export const localizeReviewMetadataForStory = (
  review: CardReviewMetadata,
  language: 'zh-CN' | 'en'
): CardReviewMetadata => {
  if (language !== 'en') return review;
  const dimensions = review.dimensions
    ? Object.fromEntries(
        Object.entries(review.dimensions).map(([id, dimension]) => {
          const copy = ENGLISH_DIMENSION_COPY[id as ReviewDimensionId];
          return [
            id,
            copy
              ? {
                  ...dimension,
                  evidence: copy.evidence,
                  detail: copy.detail,
                }
              : dimension,
          ];
        })
      )
    : undefined;
  return {
    ...review,
    intent: 'Demonstrate a complete cache and database consistency strategy.',
    expectedCapabilities: [
      'Solution choice',
      'Failure boundaries',
      'Compensation strategy',
    ],
    dimensions,
    overall: review.overall
      ? {
          ...review.overall,
          summary:
            'The main path is sound; the biggest gaps are durable failure compensation and measurable evidence.',
          fullRewriteExample:
            'I would first state the acceptable inconsistency window, then use cache-aside: commit the database write, delete the cache, and persist failed deletions for idempotent retries. I would reconcile changes from the database log and track the compensation backlog, failure rate, and stale-read duration.',
        }
      : undefined,
    reviewFocus:
      'Clarify the failure window and add a reliable compensation path.',
  };
};
