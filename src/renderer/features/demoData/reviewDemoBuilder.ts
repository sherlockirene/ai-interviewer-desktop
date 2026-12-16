import { resolveCandidateAssessmentInputHash } from 'renderer/application/domain/replay/interviewerReview/CandidateAssessmentUseCase';
import {
  readInterviewerAssessment,
  writeInterviewerAssessmentReady,
  writeNextQuestionDraftConfirmed,
  writeNextQuestionDraftReady,
} from 'renderer/application/domain/replay/interviewerReview/interviewerReviewMetadata';
import {
  buildInterviewerSessionCardSources,
  buildInterviewerSessionReviewV2,
} from 'renderer/application/domain/replay/interviewerReview/interviewerSessionReviewAggregation';
import type {
  InterviewerAssessmentResult,
  NextQuestionDraft,
} from 'renderer/application/domain/replay/interviewerReview/types';
import {
  buildCandidateSessionCardSources,
  buildCandidateSessionReviewV2,
} from 'renderer/application/domain/replay/review/candidateSessionReviewAggregation';
import { buildCardReviewInput } from 'renderer/application/domain/replay/review/reviewInput';
import { mergeCardReviewReady } from 'renderer/application/domain/replay/review/reviewMetadata';
import type {
  CardReviewMetadata,
  CardReviewResult,
} from 'renderer/application/domain/replay/review/types';
import type { ReviewDimensionId } from 'renderer/application/domain/replay/scoring';
import type { InterviewCard } from 'shared/interview-replay/types';

import { DEMO_DATA_VERSION } from './constants';
import type { DemoCard, DemoDataProvenance, DemoSession } from './types';

/** 一张深度示例卡片中需要人工维护的业务内容。 */
import type {
  DemoReviewCardBlueprint,
  DemoReviewLocale,
  DemoReviewSessionBlueprint,
} from './reviewDemoTypes';
import { getDemoReviewCopy } from './reviewDemoCopy';

const DIMENSION_IDS: ReviewDimensionId[] = [
  'relevance',
  'reliability',
  'coverage',
  'substantiation',
  'clarity',
];

/** 为固定五维生成互不重复、且仍锚定当前卡片事实的诊断。 */
const resolveDimensionNarrative = (
  /** 当前卡片业务蓝图。 */ profile: DemoReviewCardBlueprint,
  /** 当前维度 ID。 */ dimensionId: ReviewDimensionId,
  /** 需要物化的演示文案语言。 */ locale: DemoReviewLocale
) => getDemoReviewCopy(locale).dimensionNarrative(profile, dimensionId);

/** 三组深度示例的生产级内容蓝图。 */
const buildDimensionDetails = (
  /** 当前卡片业务蓝图。 */ profile: DemoReviewCardBlueprint,
  /** 当前维度 ID。 */ dimensionId: ReviewDimensionId,
  /** 需要物化的演示文案语言。 */ locale: DemoReviewLocale
) => {
  const copy = getDemoReviewCopy(locale);
  const label = copy.dimensionLabels[dimensionId];
  const narrative = resolveDimensionNarrative(profile, dimensionId, locale);
  return {
    score: profile.scores[dimensionId],
    evidence: copy.card.dimensionEvidence(label, narrative.strength),
    detail: {
      strength: narrative.strength,
      gap: narrative.gap,
      improvementAction: narrative.action,
      rewriteExample: copy.card.dimensionRewrite(label, profile.competency),
    },
  };
};

const buildCandidateReviewResult = (
  /** 当前基础卡片。 */ card: DemoCard,
  /** 当前卡片业务蓝图。 */ profile: DemoReviewCardBlueprint,
  /** 需要物化的演示文案语言。 */ locale: DemoReviewLocale
): CardReviewResult => ({
  intent: getDemoReviewCopy(locale).card.candidateIntent(card.questionText),
  expectedCapabilities: getDemoReviewCopy(
    locale
  ).card.expectedCapabilities(profile.competency),
  dimensions: Object.fromEntries(
    DIMENSION_IDS.map(id => [id, buildDimensionDetails(profile, id, locale)])
  ),
  overall: {
    summary: getDemoReviewCopy(locale).card.candidateSummary(
      profile.strength,
      profile.gap
    ),
    fullRewriteExample: getDemoReviewCopy(locale).card.fullRewrite(
      profile.candidateAnswerText,
      profile.action
    ),
  },
  candidateAssessment: {
    correctness: profile.scores.reliability >= 85 ? 'correct' : 'partial',
    score: undefined,
    strengths: [profile.strength],
    weaknesses: [profile.gap],
    gapAnalysis: profile.gap,
    improvementAdvice: [profile.action],
  },
  reviewFocus: profile.action,
  priority:
    profile.scores.reliability < 70
      ? 'high'
      : profile.scores.reliability < 85
        ? 'medium'
        : 'low',
});

const buildInterviewerAssessmentResult = (
  /** 当前基础卡片。 */ card: DemoCard,
  /** 当前卡片业务蓝图。 */ profile: DemoReviewCardBlueprint,
  /** 需要物化的演示文案语言。 */ locale: DemoReviewLocale
): InterviewerAssessmentResult => ({
  dimensions: Object.fromEntries(
    DIMENSION_IDS.map(id => {
      const copy = getDemoReviewCopy(locale);
      const label = copy.dimensionLabels[id];
      const narrative = resolveDimensionNarrative(profile, id, locale);
      return [
        id,
        {
          score: profile.scores[id],
          evidence: copy.card.dimensionEvidence(label, narrative.strength),
          detail: {
            positiveObservation: narrative.strength,
            concern: narrative.gap,
            followUpProbe: copy.card.interviewerFollowUp(
              label,
              narrative.action
            ),
            scoreRationale: copy.card.interviewerRationale(
              label,
              narrative.gap
            ),
          },
        },
      ];
    })
  ),
  correctness:
    profile.scores.reliability >= 90
      ? 'excellent'
      : profile.scores.reliability >= 75
        ? 'good'
        : 'partial',
  summary: getDemoReviewCopy(locale).card.interviewerSummary(
    profile.strength,
    profile.gap
  ),
  strengths: [profile.strength],
  weaknesses: [profile.gap],
  gapAnalysis: profile.gap,
  followUpAdvice: [profile.action],
  capabilityScores: [
    {
      name: profile.competency,
      score: profile.scores.reliability,
      evidence: profile.strength,
    },
  ],
  competencySignals: [
    {
      competency: profile.competency,
      signal: profile.risk ? 'mixed' : 'positive',
      evidence: profile.strength,
    },
  ],
  riskFlags: profile.risk ? [profile.risk] : [],
  suggestedDecision: profile.risk ? 'follow_up' : 'pass',
  decisionRationale: getDemoReviewCopy(locale).card.decisionRationale(
    profile.risk
  ),
});

const toInterviewCard = (
  /** 当前示例会话。 */ demo: DemoSession,
  /** 已物化的示例卡片。 */ card: DemoCard
): InterviewCard => ({
  ...card,
  interviewId: demo.session.id,
  createdAt: demo.session.startedAt + card.createdAtOffsetMs,
});

const buildNextQuestionDraft = (
  /** 当前来源卡。 */ source: DemoCard,
  /** 后续卡片；缺失表示当前是最后一题。 */ next: DemoCard | undefined,
  /** 当前物化时间。 */ now: number,
  /** 需要物化的演示文案语言。 */ locale: DemoReviewLocale
): NextQuestionDraft => ({
  status: 'ready',
  sourceCardId: source.cardId,
  nextQuestionIntent: next ? 'change_topic' : 'follow_up',
  questionText:
    next?.questionText ??
    getDemoReviewCopy(locale).nextQuestion.question,
  referenceAnswer: {
    summary: next?.summary ?? getDemoReviewCopy(locale).nextQuestion.summary,
    keyPoints: next?.keyPoints ?? getDemoReviewCopy(locale).nextQuestion.keyPoints,
    explanation:
      next?.explanation ??
      getDemoReviewCopy(locale).nextQuestion.explanation,
  },
  rationale: getDemoReviewCopy(locale).nextQuestion.rationale(Boolean(next)),
  evaluationFocus:
    next?.keyPoints?.slice(0, 3) ?? getDemoReviewCopy(locale).nextQuestion.evaluationFocus,
  difficulty: 'advanced',
  createdAt: now,
  updatedAt: now,
});

const buildCandidateSessionMetadata = (
  /** 当前会话原 metadata。 */ metadata: Record<string, unknown>,
  /** 已物化的全部卡片。 */ cards: DemoCard[],
  /** 当前生成时间。 */ now: number,
  /** 需要物化的演示文案语言。 */ locale: DemoReviewLocale
): Record<string, unknown> => {
  const copy = getDemoReviewCopy(locale);
  const sources = buildCandidateSessionCardSources(
    cards.map((card, index) => ({
      cardId: card.cardId,
      order: index + 1,
      questionText: card.questionText,
      reviewInputMatches: true,
      review: card.metadata?.review as CardReviewMetadata,
    }))
  );
  const included = sources.filter(card => card.included);
  const firstId = included[0]?.cardId ?? '';
  const lastId = included.at(-1)?.cardId ?? firstId;
  const result = buildCandidateSessionReviewV2({
    cards: sources,
    narrative: {
      overallSummary: copy.candidateSession.overallSummary,
      trendExplanation: copy.candidateSession.trendExplanation,
      stableStrengths: copy.candidateSession.stableStrengths,
      recurringGaps: copy.candidateSession.recurringGaps,
      dimensionInsights: Object.fromEntries(
        DIMENSION_IDS.map(id => [
          id,
          {
            summary: copy.candidateSession.dimensionSummary(
              copy.dimensionLabels[id]
            ),
            representativeEvidence: [
              {
                cardId: id === 'substantiation' ? lastId : firstId,
                evidence: copy.candidateSession.representativeEvidence(
                  copy.dimensionLabels[id]
                ),
              },
            ],
            recurringGap: copy.candidateSession.recurringGap(
              copy.dimensionLabels[id]
            ),
            nextAction: copy.candidateSession.nextAction(
              copy.dimensionLabels[id]
            ),
          },
        ])
      ),
    },
    studyPlan: {
      priorityCards: included
        .slice()
        .sort((left, right) => (left.totalScore ?? 0) - (right.totalScore ?? 0))
        .slice(0, 2)
        .map(card => ({
          cardId: card.cardId,
          reason: card.gap,
          reviewFocus: card.reviewFocus,
          priority: 'high' as const,
        })),
      phases: copy.candidateSession.phases.map((phase, index) => ({
        order: index + 1,
        ...phase,
        relatedCardIds: [index === 0 ? firstId : lastId],
      })),
    },
  });
  return {
    ...metadata,
    review: {
      version: 2,
      status: 'ready',
      generatedAt: now,
      sourceCardCount: result.report.aggregate.includedCardIds.length,
      sourceCardIds: result.report.aggregate.includedCardIds,
      unreviewedCardIds: result.report.aggregate.excludedCardIds,
      provider: { id: 'demo', displayName: copy.candidateSession.providerName },
      model: 'curated-demo-v1',
      result,
    },
  };
};

const buildInterviewerSessionMetadata = (
  /** 当前会话原 metadata。 */ metadata: Record<string, unknown>,
  /** 已物化的全部卡片。 */ cards: DemoCard[],
  /** 当前生成时间。 */ now: number,
  /** 需要物化的演示文案语言。 */ locale: DemoReviewLocale
): Record<string, unknown> => {
  const copy = getDemoReviewCopy(locale);
  const sources = buildInterviewerSessionCardSources(
    cards.map((card, index) => ({
      cardId: card.cardId,
      order: index + 1,
      questionText: card.questionText,
      assessmentInputMatches: true,
      assessment: readInterviewerAssessment(card.metadata),
    }))
  );
  const includedIds = sources
    .filter(card => card.included)
    .map(card => card.cardId);
  const firstId = includedIds[0] ?? '';
  const lastId = includedIds.at(-1) ?? firstId;
  const result = buildInterviewerSessionReviewV2({
    cards: sources,
    hasJobContext: true,
    narrative: {
      overallSummary: copy.interviewerSession.overallSummary,
      competencyThemes: [
        {
          id: 'engineering',
          name: copy.interviewerSession.engineeringTheme.name,
          verdict: 'strength',
          summary: copy.interviewerSession.engineeringTheme.summary,
          supportingCardIds: [firstId],
          concernCardIds: [],
          nextProbe: copy.interviewerSession.engineeringTheme.nextProbe,
        },
        {
          id: 'architecture',
          name: copy.interviewerSession.architectureTheme.name,
          verdict: 'mixed',
          summary: copy.interviewerSession.architectureTheme.summary,
          supportingCardIds: includedIds.slice(1, 3),
          concernCardIds: [lastId],
          nextProbe: copy.interviewerSession.architectureTheme.nextProbe,
        },
      ],
      riskThemes: [
        {
          id: 'boundary-risk',
          title: copy.interviewerSession.riskTheme.title,
          severity: 'medium',
          summary: copy.interviewerSession.riskTheme.summary,
          evidenceCardIds: [lastId],
          verification: copy.interviewerSession.riskTheme.verification,
        },
      ],
      recommendation: {
        decision: 'mixed',
        rationale: copy.interviewerSession.recommendation.rationale,
        supportingCardIds: includedIds.slice(0, 3),
        reservations: [copy.interviewerSession.recommendation.reservation],
      },
    },
    nextRoundPlan: copy.interviewerSession.nextRoundPlan.map(
      (item, index) => ({ priority: index + 1, ...item })
    ),
  });
  return {
    ...metadata,
    interviewerReview: {
      status: 'ready',
      result,
      assessedCardIds: result.report.aggregate.includedCardIds,
      unassessedCardIds: result.report.aggregate.excludedCardIds,
      updatedAt: now,
    },
  };
};

/** 把一组基础示例会话物化为可被生产 UI 直接读取的复盘/评分 Ready 数据。 */
export const materializeDemoReviewSession = async (
  /** 不含复盘评分 metadata 的基础示例会话。 */ source: DemoSession,
  /** 当前会话对应的深度示例蓝图。 */ blueprint: DemoReviewSessionBlueprint,
  /** 统一生成时间，保证整组数据时间稳定。 */ now: number,
  /** 演示内容语言；正式种子默认保持中文。 */ locale: DemoReviewLocale = 'zh-CN'
): Promise<DemoSession> => {
  if (source.cards.length !== blueprint.cards.length) {
    throw new Error(
      `demo_review_blueprint_card_count_mismatch:${source.session.id}`
    );
  }
  const session = {
    ...source.session,
    metadata: { ...(source.session.metadata ?? {}) },
  };
  const provenance: DemoDataProvenance = {
    version: DEMO_DATA_VERSION,
    origin: 'builtin',
    modes: [
      ...(blueprint.candidateReview ? (['candidate'] as const) : []),
      ...(blueprint.interviewerReview ? (['interviewer'] as const) : []),
    ],
  };
  session.metadata.demoData = provenance;
  const cards: DemoCard[] = [];
  for (const [index, sourceCard] of source.cards.entries()) {
    const profile = blueprint.cards[index];
    if (!profile)
      throw new Error(
        `demo_review_blueprint_card_missing:${sourceCard.cardId}`
      );
    let card: DemoCard = {
      ...sourceCard,
      metadata: {
        ...(sourceCard.metadata ?? {}),
        candidateAnswerText: profile.candidateAnswerText,
        candidateAnswerSource: 'demo',
      },
    };
    if (blueprint.candidateReview) {
      const input = await buildCardReviewInput(
        toInterviewCard({ ...source, session }, card)
      );
      card = {
        ...card,
        metadata: mergeCardReviewReady(card.metadata ?? {}, {
          inputHash: input.inputHash,
          inputCompleteness: input.inputCompleteness,
          result: buildCandidateReviewResult(card, profile, locale),
          generatedAt: now,
        }),
      };
    }
    if (blueprint.interviewerReview) {
      const inputHash = await resolveCandidateAssessmentInputHash(
        toInterviewCard({ ...source, session }, card),
        session
      );
      let metadata = writeInterviewerAssessmentReady(
        card.metadata,
        buildInterviewerAssessmentResult(card, profile, locale),
        now,
        inputHash
      );
      const nextCard = source.cards[index + 1];
      metadata = writeNextQuestionDraftReady(
        metadata,
        buildNextQuestionDraft(card, nextCard, now + index, locale)
      );
      if (nextCard)
        metadata = writeNextQuestionDraftConfirmed(metadata, {
          confirmedCardId: nextCard.cardId,
          now: now + index,
        });
      card = { ...card, metadata };
    }
    cards.push(card);
  }
  let sessionMetadata = session.metadata ?? {};
  if (blueprint.candidateReview)
    sessionMetadata = buildCandidateSessionMetadata(
      sessionMetadata,
      cards,
      now,
      locale
    );
  if (blueprint.interviewerReview)
    sessionMetadata = buildInterviewerSessionMetadata(
      sessionMetadata,
      cards,
      now,
      locale
    );
  return { session: { ...session, metadata: sessionMetadata }, cards };
};
