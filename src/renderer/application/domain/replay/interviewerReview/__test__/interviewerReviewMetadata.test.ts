import { describe, expect, it } from 'vitest';
import {
  clearNextQuestionDraft,
  markInterviewerAssessmentStale,
  markInterviewerSessionReviewStale,
  readInterviewerAssessment,
  readInterviewerSessionReview,
  readNextQuestionDraft,
  writeInterviewerAssessmentError,
  writeInterviewerAssessmentGenerating,
  writeInterviewerAssessmentReady,
  writeInterviewerSessionReviewError,
  writeInterviewerSessionReviewGenerating,
  writeNextQuestionDraftError,
  writeNextQuestionDraftConfirmed,
  writeNextQuestionDraftGenerating,
  writeNextQuestionDraftReady,
} from '../interviewerReviewMetadata';
import type {
  InterviewerAssessmentResult,
  InterviewerSessionReviewResult,
  NextQuestionDraft,
} from '../types';

const readyAssessment: InterviewerAssessmentResult = {
  correctness: 'partial',
  score: 72,
  summary: '候选人理解主流程，但边界说明不足。',
  strengths: ['能说明核心流程'],
  weaknesses: ['缺少异常场景'],
  gapAnalysis: '没有覆盖权限失败和重试。',
  followUpAdvice: ['追问错误恢复'],
  capabilityScores: [
    { name: '系统设计', score: 70, evidence: '能描述主要模块' },
  ],
  riskFlags: ['边界意识不足'],
  suggestedDecision: 'follow_up',
};

const readyDraft: NextQuestionDraft = {
  status: 'ready',
  sourceCardId: 'card-1',
  questionText: '如果权限失败，你会如何恢复？',
  referenceAnswer: {
    summary: '需要提示授权、保留草稿并允许重试。',
    keyPoints: ['权限提示', '草稿保留', '重试'],
    explanation: '恢复链路不能覆盖上一张卡。',
  },
  rationale: '继续考察异常处理能力。',
  createdAt: 100,
  updatedAt: 100,
};

const readySessionReview: InterviewerSessionReviewResult = {
  overallSummary: '整体表现稳定。',
  dimensionSummary: [],
  strengths: ['基础扎实'],
  weaknesses: ['边界经验不足'],
  hiringRecommendation: 'yes',
  nextRoundAdvice: ['继续考察系统设计'],
};

describe('interviewerReviewMetadata', () => {
  it('人工改选重生成后仍保留原始方向决策', () => {
    const strategyDecision = { version: 1 as const, recommendedDirection: 'follow_up' as const, reason: '缺少边界', target: '失败恢复' };
    const original = writeNextQuestionDraftReady({}, { ...readyDraft, strategyDecision });
    const generating = writeNextQuestionDraftGenerating(original, { sourceCardId: 'card-1', nextQuestionIntent: 'change_topic', now: 140 });
    const updated = writeNextQuestionDraftReady(generating, { ...readyDraft, origin: 'manual', nextQuestionIntent: 'change_topic' });
    expect(readNextQuestionDraft(updated)).toMatchObject({ strategyDecision, nextQuestionIntent: 'change_topic', origin: 'manual' });
  });
  it('重生成中与失败后保留上一份完整草稿及其来源，成功后替换', () => {
    const previous = writeNextQuestionDraftReady({}, { ...readyDraft, origin: 'ai_recommendation', nextQuestionIntent: 'follow_up' });
    const generating = writeNextQuestionDraftGenerating(previous, { sourceCardId: 'card-1', nextQuestionIntent: 'change_topic', now: 140 });
    expect(readNextQuestionDraft(generating)).toMatchObject({ status: 'generating', nextQuestionIntent: 'change_topic', previousDraft: { ...readyDraft, origin: 'ai_recommendation', nextQuestionIntent: 'follow_up' } });
    const failed = writeNextQuestionDraftError(generating, { sourceCardId: 'card-1', now: 150, error: { code: 'invalid_interviewer_assessment', message: '失败', retryable: true } });
    expect(readNextQuestionDraft(failed)).toMatchObject({ status: 'error', previousDraft: { questionText: readyDraft.questionText, origin: 'ai_recommendation' } });
    const retried = writeNextQuestionDraftGenerating(failed, { sourceCardId: 'card-1', nextQuestionIntent: 'change_topic', now: 160 });
    expect(readNextQuestionDraft(retried)?.previousDraft?.questionText).toBe(readyDraft.questionText);
    const next = writeNextQuestionDraftReady(retried, { ...readyDraft, questionText: '新问题', origin: 'manual', nextQuestionIntent: 'change_topic' });
    expect(readNextQuestionDraft(next)).toMatchObject({ status: 'ready', questionText: '新问题', origin: 'manual' });
    expect(readNextQuestionDraft(next)?.previousDraft).toBeUndefined();
  });
  it('确认下一题后保留草稿内容并记录生成的新卡片', () => {
    const confirmed = writeNextQuestionDraftConfirmed(
      writeNextQuestionDraftReady({}, readyDraft),
      {
        confirmedCardId: 'card-2',
        now: 180,
      }
    );

    expect(readNextQuestionDraft(confirmed)).toMatchObject({
      status: 'confirmed',
      confirmedCardId: 'card-2',
      questionText: readyDraft.questionText,
      referenceAnswer: readyDraft.referenceAnswer,
      updatedAt: 180,
    });
  });

  it('写入新版五维评分时由客户端派生总分和两类完整度', () => {
    const detail = {
      positiveObservation: '回答方向正确。',
      concern: '仍需核验边界。',
      followUpProbe: '请补充边界条件。',
      scoreRationale: '当前证据支持该分数。',
    };
    const result: InterviewerAssessmentResult = {
      ...readyAssessment,
      dimensions: {
        relevance: { score: 80, evidence: '切题。', detail },
        reliability: { score: 75, evidence: '可信。', detail },
        coverage: { score: 65, evidence: '覆盖部分内容。', detail },
        substantiation: { score: 55, evidence: '结果证据不足。', detail },
        clarity: { score: 75, evidence: '表达清楚。', detail },
      },
      competencySignals: [
        {
          competency: '风险判断',
          signal: 'mixed',
          evidence: '给出方案但缺少退出条件。',
        },
      ],
      decisionRationale: '继续追问可以补齐关键证据。',
    };

    expect(
      readInterviewerAssessment(
        writeInterviewerAssessmentReady({}, result, 100, 'hash-v2')
      )
    ).toMatchObject({
      version: 2,
      scoreProfile: { totalScore: 70, scoreBand: 'partial' },
      scoringCompleteness: { completed: 5, expected: 5, ratio: 1 },
      insightCompleteness: { completed: 29, expected: 29, ratio: 1 },
    });
  });

  it('writes generating assessment with the complete input hash', () => {
    expect(
      readInterviewerAssessment(
        writeInterviewerAssessmentGenerating({}, 'assessment-hash-1', 90)
      )
    ).toEqual({
      version: 2,
      status: 'generating',
      inputHash: 'assessment-hash-1',
      updatedAt: 90,
    });
  });

  it('writes interviewer assessment without touching replay review metadata', () => {
    const metadata = writeInterviewerAssessmentReady(
      {
        review: { status: 'ready', intent: '原有面试者复盘' },
      },
      readyAssessment,
      100,
      'assessment-hash-1'
    );

    expect(metadata.review).toMatchObject({ intent: '原有面试者复盘' });
    expect(readInterviewerAssessment(metadata)).toMatchObject({
      status: 'ready',
      result: readyAssessment,
      inputHash: 'assessment-hash-1',
      updatedAt: 100,
    });
  });

  it('marks an existing assessment stale when candidate answer changes', () => {
    const metadata = markInterviewerAssessmentStale(
      writeInterviewerAssessmentReady(
        {},
        readyAssessment,
        100,
        'assessment-hash-1'
      ),
      120
    );

    expect(readInterviewerAssessment(metadata)).toMatchObject({
      status: 'stale',
      result: readyAssessment,
      inputHash: 'assessment-hash-1',
      updatedAt: 120,
    });
  });

  it('marks a generating assessment stale when candidate answer changes', () => {
    const metadata = markInterviewerAssessmentStale(
      {
        interviewerAssessment: {
          status: 'generating',
          updatedAt: 100,
        },
      },
      120
    );

    expect(readInterviewerAssessment(metadata)).toMatchObject({
      status: 'stale',
      updatedAt: 120,
    });
  });

  it('writes safe assessment errors without raw provider output', () => {
    const metadata = writeInterviewerAssessmentError(
      {},
      {
        code: 'invalid_interviewer_assessment',
        message: '评分结果解析失败',
        retryable: true,
      },
      130
    );

    expect(readInterviewerAssessment(metadata)).toMatchObject({
      version: 2,
      status: 'error',
      error: {
        code: 'invalid_interviewer_assessment',
        message: '评分结果解析失败',
        retryable: true,
      },
    });
  });

  it('stores and clears next question draft on card metadata independently from card review', () => {
    const cardMetadata = writeNextQuestionDraftReady({}, readyDraft);
    expect(readNextQuestionDraft(cardMetadata)).toMatchObject({
      ...readyDraft,
      draftId: 'next-card-1-100',
    });

    const cleared = clearNextQuestionDraft(cardMetadata);
    expect(readNextQuestionDraft(cleared)).toBeUndefined();
  });

  it('reuses an existing draft ID when the same source draft is written again', () => {
    const first = writeNextQuestionDraftReady({}, {
      ...readyDraft,
      draftId: 'stable-draft-1',
    });
    const second = writeNextQuestionDraftReady(first, {
      ...readyDraft,
      draftId: undefined,
      updatedAt: 120,
    });

    expect(readNextQuestionDraft(second)?.draftId).toBe('stable-draft-1');
  });

  it('writes card-level next question draft generating and error states', () => {
    const generating = writeNextQuestionDraftGenerating(
      { review: { status: 'ready' } },
      {
        sourceCardId: 'card-1',
        now: 140,
      }
    );

    expect(generating.review).toMatchObject({ status: 'ready' });
    expect(readNextQuestionDraft(generating)).toMatchObject({
      status: 'generating',
      sourceCardId: 'card-1',
      createdAt: 140,
      updatedAt: 140,
    });

    const failed = writeNextQuestionDraftError(
      generating,
      {
        sourceCardId: 'card-1',
        error: {
          code: 'invalid_interviewer_assessment',
          message: '下一题生成失败',
          retryable: true,
        },
        now: 150,
      }
    );

    expect(readNextQuestionDraft(failed)).toMatchObject({
      status: 'error',
      sourceCardId: 'card-1',
      error: {
        code: 'invalid_interviewer_assessment',
        message: '下一题生成失败',
        retryable: true,
      },
      createdAt: 140,
      updatedAt: 150,
    });
  });

  it('writes interviewer session review generating and error states', () => {
    const generating = writeInterviewerSessionReviewGenerating(
      { review: { status: 'ready' } },
      {
        assessedCardIds: ['card-1'],
        unassessedCardIds: ['card-2'],
        now: 160,
      }
    );

    expect(generating.review).toMatchObject({ status: 'ready' });
    expect(readInterviewerSessionReview(generating)).toMatchObject({
      status: 'generating',
      assessedCardIds: ['card-1'],
      unassessedCardIds: ['card-2'],
      updatedAt: 160,
    });

    const failed = writeInterviewerSessionReviewError(
      generating,
      {
        assessedCardIds: ['card-1'],
        unassessedCardIds: ['card-2'],
        error: {
          code: 'provider_error',
          message: '整轮评价失败',
          retryable: true,
        },
        now: 170,
      }
    );

    expect(readInterviewerSessionReview(failed)).toMatchObject({
      status: 'error',
      error: {
        code: 'provider_error',
        message: '整轮评价失败',
        retryable: true,
      },
      assessedCardIds: ['card-1'],
      unassessedCardIds: ['card-2'],
      updatedAt: 170,
    });
  });

  it('marks an existing session review stale while preserving its result', () => {
    const metadata = markInterviewerSessionReviewStale(
      {
        interviewerReview: {
          status: 'ready',
          result: readySessionReview,
          assessedCardIds: ['card-1'],
          unassessedCardIds: ['card-2'],
          updatedAt: 180,
        },
      },
      200
    );

    expect(readInterviewerSessionReview(metadata)).toEqual({
      status: 'stale',
      result: readySessionReview,
      assessedCardIds: ['card-1'],
      unassessedCardIds: ['card-2'],
      updatedAt: 200,
    });
  });

  it('does not create a stale session review when no review exists', () => {
    expect(markInterviewerSessionReviewStale({ custom: true }, 200)).toEqual({
      custom: true,
    });
  });
});
