import { describe, expect, it } from 'vitest';
import { buildReviewScoreProfile } from '../../scoring';
import {
  buildInterviewerSessionCardSources,
  buildInterviewerSessionReviewV2,
} from '../interviewerSessionReviewAggregation';
import type { InterviewerAssessmentMetadata } from '../types';

const dimensions = {
  relevance: { score: 80, evidence: '回答围绕问题目标。' },
  reliability: { score: 75, evidence: '关键事实能够核对。' },
  coverage: { score: 70, evidence: '覆盖主要流程。' },
  substantiation: { score: 65, evidence: '给出部分结果依据。' },
  clarity: { score: 85, evidence: '表达层次清晰。' },
} as const;

const readyAssessment = (input?: {
  /** 覆盖单卡结构版本。 */
  version?: 1 | 2;
  /** 覆盖单卡评分状态。 */
  status?: InterviewerAssessmentMetadata['status'];
  /** 是否保留完整五维评分档案。 */
  withScoreProfile?: boolean;
}): InterviewerAssessmentMetadata => ({
  version: input?.version ?? 2,
  status: input?.status ?? 'ready',
  result: {
    dimensions,
    correctness: 'good',
    score: 12,
    summary: '能够给出主要方案，但量化证据仍需补充。',
    strengths: ['结构清晰'],
    weaknesses: ['缺少量化结果'],
    gapAnalysis: '缺少验收指标。',
    followUpAdvice: ['追问上线前后指标'],
    capabilityScores: [],
    riskFlags: ['量化不足'],
    suggestedDecision: 'follow_up',
    competencySignals: [
      {
        competency: '方案分析',
        signal: 'mixed',
        evidence: '能够比较两个方案，但没有最终数据。',
      },
    ],
    decisionRationale: '主要方向成立，仍需补齐结果证据。',
  },
  scoreProfile:
    input?.withScoreProfile === false
      ? undefined
      : buildReviewScoreProfile(dimensions),
  scoringCompleteness: { completed: 5, expected: 5, ratio: 1 },
  insightCompleteness: { completed: 21, expected: 22, ratio: 21 / 22 },
  updatedAt: 100,
});

describe('buildInterviewerSessionCardSources', () => {
  it('只使用客户端五维档案构造可聚合快照，不采用模型旧总分', () => {
    const [card] = buildInterviewerSessionCardSources([
      {
        cardId: 'card-1',
        order: 1,
        questionText: '你如何设计一次灰度发布？',
        assessmentInputMatches: true,
        assessment: readyAssessment(),
      },
    ]);

    expect(card).toMatchObject({
      included: true,
      cardId: 'card-1',
      order: 1,
      questionTitle: '你如何设计一次灰度发布？',
      dimensions: {
        relevance: 80,
        reliability: 75,
        coverage: 70,
        substantiation: 65,
        clarity: 85,
      },
      totalScore: 74,
      decision: 'follow_up',
      sourceInsightCompleteness: {
        completed: 21,
        expected: 22,
        ratio: 21 / 22,
      },
    });
    expect(card).not.toHaveProperty('exclusionReason');
  });

  it('为过期、旧版、不完整、错误和未评分卡片保留稳定排除原因', () => {
    const cards = buildInterviewerSessionCardSources([
      {
        cardId: 'stale', order: 1, questionText: '过期题',
        assessmentInputMatches: false, assessment: readyAssessment(),
      },
      {
        cardId: 'legacy', order: 2, questionText: '旧版题',
        assessmentInputMatches: true, assessment: readyAssessment({ version: 1 }),
      },
      {
        cardId: 'incomplete', order: 3, questionText: '不完整题',
        assessmentInputMatches: true,
        assessment: readyAssessment({ withScoreProfile: false }),
      },
      {
        cardId: 'error', order: 4, questionText: '错误题',
        assessmentInputMatches: true,
        assessment: readyAssessment({ status: 'error' }),
      },
      {
        cardId: 'unassessed', order: 5, questionText: '未评分题',
        assessmentInputMatches: true,
      },
    ]);

    expect(cards.map(card => [card.cardId, card.exclusionReason])).toEqual([
      ['stale', 'stale'],
      ['legacy', 'legacy'],
      ['incomplete', 'incomplete'],
      ['error', 'assessment_error'],
      ['unassessed', 'unassessed'],
    ]);
    expect(cards.every(card => card.included === false)).toBe(true);
    expect(cards.every(card => !('totalScore' in card))).toBe(true);
  });

  it('标记 v2 契约和来源洞察完整度，并按岗位上下文限定建议依据', () => {
    const cards = buildInterviewerSessionCardSources(
      ['card-1', 'card-2', 'card-3'].map((cardId, index) => ({
        cardId,
        order: index + 1,
        questionText: `问题 ${index + 1}`,
        assessmentInputMatches: true,
        assessment: readyAssessment(),
      }))
    );
    const review = buildInterviewerSessionReviewV2({
      cards,
      hasJobContext: true,
      narrative: {
        overallSummary: '候选人的主要表现可以进入下一轮核验。',
        competencyThemes: [
          {
            id: 'delivery',
            name: '方案落地',
            verdict: 'mixed',
            summary: '方向成立，但结果证据仍需补齐。',
            supportingCardIds: ['card-1'],
            concernCardIds: ['card-2'],
            nextProbe: '核验验收指标。',
          },
        ],
        riskThemes: [
          {
            id: 'metrics',
            title: '量化不足',
            severity: 'medium',
            summary: '多题没有给出上线前后数据。',
            evidenceCardIds: ['card-2'],
            verification: '要求给出数据来源和结果。',
          },
        ],
        recommendation: {
          decision: 'yes',
          rationale: '现有证据支持继续推进。',
          supportingCardIds: ['card-1'],
          reservations: ['结果证据不足'],
        },
      },
      nextRoundPlan: [
        {
          id: 'metrics',
          priority: 1,
          objective: '补齐结果证据。',
          suggestedQuestion: '请说明上线前后的核心指标。',
          positiveSignal: '能够给出可信基线和结果。',
          riskSignal: '继续使用模糊结论代替数据。',
        },
      ],
    });

    expect(review).toMatchObject({
      contractVersion: 2,
      report: {
        quality: {
          sourceInsightCompleteness: {
            completed: 63,
            expected: 66,
            ratio: 63 / 66,
          },
        },
        narrative: {
          recommendation: { decision: 'yes', basis: 'job_context' },
        },
      },
    });
    expect(review.report.quality.narrativeCompleteness).toEqual({
      completed: 5,
      expected: 5,
      ratio: 1,
    });
  });

  it('有效样本少于三题时不采用模型给出的推进建议', () => {
    const cards = buildInterviewerSessionCardSources(
      ['card-1', 'card-2'].map((cardId, index) => ({
        cardId,
        order: index + 1,
        questionText: `问题 ${index + 1}`,
        assessmentInputMatches: true,
        assessment: readyAssessment(),
      }))
    );
    const source = buildInterviewerSessionReviewV2({
      cards,
      hasJobContext: false,
      narrative: {
        overallSummary: '样本较少。',
        competencyThemes: [],
        riskThemes: [],
        recommendation: {
          decision: 'strong_yes',
          rationale: '模型错误地给出强推荐。',
          supportingCardIds: ['card-1'],
          reservations: [],
        },
      },
      nextRoundPlan: [],
    });

    expect(source.report.narrative.recommendation).toMatchObject({
      decision: 'unknown',
      basis: 'interview_evidence_only',
    });
    expect(source.report.quality.warnings).toContainEqual({
      code: 'insufficient_decision_evidence',
    });
  });

  it('能力、风险和建议没有有效题目引用时不计入报告完整度', () => {
    const cards = buildInterviewerSessionCardSources(
      ['card-1', 'card-2', 'card-3'].map((cardId, index) => ({
        cardId,
        order: index + 1,
        questionText: `问题 ${index + 1}`,
        assessmentInputMatches: true,
        assessment: readyAssessment(),
      }))
    );
    const review = buildInterviewerSessionReviewV2({
      cards,
      narrative: {
        overallSummary: '有文字结论，但引用全部无效。',
        competencyThemes: [
          {
            id: 'delivery',
            name: '方案落地',
            verdict: 'mixed',
            summary: '方向基本成立。',
            supportingCardIds: ['Q1'],
            concernCardIds: ['Q2'],
            nextProbe: '继续核验。',
          },
        ],
        riskThemes: [
          {
            id: 'metrics',
            title: '量化不足',
            severity: 'medium',
            summary: '缺少结果数据。',
            evidenceCardIds: ['Q2'],
            verification: '核验数据来源。',
          },
        ],
        recommendation: {
          decision: 'mixed',
          rationale: '建议继续核验。',
          supportingCardIds: ['Q1'],
          reservations: [],
        },
      },
      nextRoundPlan: [
        {
          id: 'verify',
          priority: 1,
          objective: '补齐证据。',
          suggestedQuestion: '请说明结果数据。',
          positiveSignal: '给出可信数据。',
          riskSignal: '继续模糊描述。',
        },
      ],
    });

    expect(review.report.quality.narrativeCompleteness).toEqual({
      completed: 2,
      expected: 5,
      ratio: 0.4,
    });
    expect(review.report.narrative.competencyThemes[0]).toMatchObject({
      supportingCardIds: [],
      concernCardIds: [],
    });
    expect(review.report.narrative.riskThemes[0]?.evidenceCardIds).toEqual([]);
    expect(review.report.narrative.recommendation.supportingCardIds).toEqual(
      []
    );
  });

  it('保守降级证据极性冲突并拒绝把无效语义计入完整度', () => {
    const cards = buildInterviewerSessionCardSources(
      ['card-1', 'card-2', 'card-3'].map((cardId, index) => ({
        cardId,
        order: index + 1,
        questionText: `问题 ${index + 1}`,
        assessmentInputMatches: true,
        assessment: readyAssessment(),
      }))
    );
    const review = buildInterviewerSessionReviewV2({
      cards,
      narrative: {
        overallSummary: '本轮能够识别主要方向，但实践证据仍需核验。',
        competencyThemes: [
          {
            id: 'tooling',
            name: '工具理解',
            verdict: 'risk',
            summary: '工具选择基本正确，但缺乏选择依据。',
            supportingCardIds: ['card-3'],
            concernCardIds: [],
            nextProbe: '核验工具选择依据。',
          },
        ],
        riskThemes: [
          {
            id: 'experience',
            title: '实践证据不足',
            severity: 'medium',
            summary: '本轮没有提供可验证案例。',
            evidenceCardIds: ['card-1'],
            verification: '',
          },
        ],
        recommendation: {
          decision: 'unknown',
          rationale: '当前证据只支持继续核验。',
          supportingCardIds: ['card-1', 'card-2', 'card-3'],
          reservations: [],
        },
      },
      nextRoundPlan: [
        {
          id: 'metrics',
          priority: 1,
          objective: '补齐量化证据。',
          suggestedQuestion:
            '请说明核心指标？再说明数据来源？重点考察候选人的实践能力。',
          positiveSignal: '给出可信基线和结果。',
          riskSignal: '继续使用模糊结论。',
        },
      ],
    });

    expect(review.report.narrative.competencyThemes[0]?.verdict).toBe('mixed');
    expect(review.report.quality.narrativeCompleteness).toEqual({
      completed: 2,
      expected: 5,
      ratio: 0.4,
    });
  });

  it('明确无风险且证据不足的 unknown 建议可形成完整谨慎报告', () => {
    const cards = buildInterviewerSessionCardSources(
      ['card-1', 'card-2', 'card-3'].map((cardId, index) => ({
        cardId,
        order: index + 1,
        questionText: `问题 ${index + 1}`,
        assessmentInputMatches: true,
        assessment: readyAssessment(),
      }))
    );
    const review = buildInterviewerSessionReviewV2({
      cards,
      narrative: {
        overallSummary: '本轮证据尚不足以形成岗位结论。',
        competencyThemes: [
          {
            id: 'analysis',
            name: '问题分析',
            verdict: 'mixed',
            summary: '能够识别主要问题，但缺少岗位相关背景。',
            supportingCardIds: ['card-1'],
            concernCardIds: [],
            nextProbe: '补充岗位场景下的取舍依据。',
          },
        ],
        riskStatus: 'none',
        riskThemes: [],
        recommendation: {
          decision: 'unknown',
          rationale: '没有岗位上下文，只能建议继续收集证据。',
          supportingCardIds: [],
          reservations: ['缺少岗位上下文'],
        },
      } as Parameters<typeof buildInterviewerSessionReviewV2>[0]['narrative'] & {
        riskStatus: 'none';
      },
      nextRoundPlan: [
        {
          id: 'context',
          priority: 1,
          objective: '补齐岗位场景证据。',
          suggestedQuestion: '请结合目标岗位说明一次关键取舍。',
          positiveSignal: '能够说明场景、依据和结果。',
          riskSignal: '仍然只能给出通用描述。',
        },
      ],
    });

    expect(review.report.quality.narrativeCompleteness).toEqual({
      completed: 5,
      expected: 5,
      ratio: 1,
    });
  });
});
