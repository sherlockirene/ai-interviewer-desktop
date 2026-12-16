import { describe, expect, it } from 'vitest';
import type { InterviewCard } from 'shared/interview-replay/types';
import {
  buildSessionReviewCoverageDecision,
  isIntervieweeCardReviewReady,
  isInterviewerCardAssessmentReady,
} from '../sessionReviewCoverage';

type TestCard = {
  /** 测试卡片 ID。 */
  cardId: string;
  /** 测试用单卡是否已完成。 */
  ready: boolean;
};

describe('sessionReviewCoverage', () => {
  it('allows direct generation when all cards are ready', () => {
    const decision = buildSessionReviewCoverageDecision({
      mode: 'interviewee',
      cards: [
        { cardId: 'card-1', ready: true },
        { cardId: 'card-2', ready: true },
      ],
      isCardReady: card => card.ready,
    });

    expect(decision).toEqual({
      mode: 'interviewee',
      totalCount: 2,
      readyCardIds: ['card-1', 'card-2'],
      missingCardIds: [],
      readyCount: 2,
      missingCount: 0,
      missingTextCardIds: [],
      missingQuestionTextCount: 0,
      missingCandidateAnswerTextCount: 0,
      audioBackedTextFieldCount: 0,
      unavailableTextFieldCount: 0,
      canGenerateDirectly: true,
      shouldConfirm: false,
      recommendedAction: 'generate_directly',
    });
  });

  it('counts missing question and answer text with audio availability', () => {
    const cards: InterviewCard[] = [
      {
        cardId: 'missing-question',
        interviewId: 'session-1',
        questionText: '   ',
        createdAt: 1,
        metadata: {
          candidateAnswerText: '已有回答',
          audioBindings: {
            questionSource: [
              {
                segmentId: 'question-audio',
                audioParty: 'remote',
                semanticRole: 'question_source',
                durationSec: 3,
                effectiveSpeechSec: 2,
                storageRef: '/recordings/question.wav',
                capturedAt: 1,
                boundAt: 2,
                captureConfig: {},
              },
            ],
            candidateAnswerSource: [],
          },
        },
      },
      {
        cardId: 'missing-answer',
        interviewId: 'session-1',
        questionText: '已有问题',
        createdAt: 2,
        metadata: { candidateAnswerText: '  ' },
      },
    ];

    const decision = buildSessionReviewCoverageDecision({
      mode: 'interviewee',
      cards,
      isCardReady: () => true,
    });

    expect(decision).toMatchObject({
      readyCount: 2,
      missingCount: 0,
      missingCardIds: ['missing-question', 'missing-answer'],
      missingTextCardIds: ['missing-question', 'missing-answer'],
      missingQuestionTextCount: 1,
      missingCandidateAnswerTextCount: 1,
      audioBackedTextFieldCount: 1,
      unavailableTextFieldCount: 1,
      shouldConfirm: true,
      recommendedAction: 'confirm_missing',
    });
  });

  it('asks for confirmation when only part of the cards are ready', () => {
    const decision = buildSessionReviewCoverageDecision<TestCard>({
      mode: 'interviewer',
      cards: [
        { cardId: 'card-1', ready: true },
        { cardId: 'card-2', ready: false },
      ],
      isCardReady: card => card.ready,
    });

    expect(decision).toMatchObject({
      mode: 'interviewer',
      readyCardIds: ['card-1'],
      missingCardIds: ['card-2'],
      canGenerateDirectly: true,
      shouldConfirm: true,
      recommendedAction: 'confirm_missing',
    });
  });

  it('requires completing missing cards when no cards are ready', () => {
    const decision = buildSessionReviewCoverageDecision({
      mode: 'interviewer',
      cards: [
        { cardId: 'card-1', ready: false },
        { cardId: 'card-2', ready: false },
      ],
      isCardReady: card => card.ready,
    });

    expect(decision).toMatchObject({
      readyCardIds: [],
      missingCardIds: ['card-1', 'card-2'],
      canGenerateDirectly: false,
      shouldConfirm: true,
      recommendedAction: 'complete_missing_required',
    });
  });

  it('does not prompt when the session has no cards', () => {
    const decision = buildSessionReviewCoverageDecision<TestCard>({
      mode: 'interviewee',
      cards: [],
      isCardReady: card => card.ready,
    });

    expect(decision).toMatchObject({
      totalCount: 0,
      canGenerateDirectly: false,
      shouldConfirm: false,
      recommendedAction: 'empty_session',
    });
  });

  it('does not treat a legacy ready assessment without input hash as current', () => {
    expect(
      isInterviewerCardAssessmentReady({
        cardId: 'card-1',
        interviewId: 'session-1',
        questionText: '问题',
        createdAt: 1,
        metadata: {
          interviewerAssessment: {
            status: 'ready',
            result: { summary: '旧评分' },
            updatedAt: 1,
          },
        },
      })
    ).toBe(false);
  });

  it('only treats scoreable v2 candidate card reviews as ready for session aggregation', () => {
    const card = (review: Record<string, unknown>): InterviewCard => ({
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: '问题',
      createdAt: 1,
      metadata: { candidateAnswerText: '实际回答', review },
    });

    expect(
      isIntervieweeCardReviewReady(
        card({ version: 1, status: 'ready', inputHash: 'legacy' })
      )
    ).toBe(false);
    expect(
      isIntervieweeCardReviewReady(
        card({
          version: 2,
          status: 'ready',
          inputHash: 'partial',
          inputCompleteness: 'with_candidate_answer',
        })
      )
    ).toBe(false);
    expect(
      isIntervieweeCardReviewReady(
        card({
          version: 2,
          status: 'ready',
          inputHash: 'ready',
          inputCompleteness: 'with_candidate_answer',
          scoreProfile: { rubricVersion: 1, totalScore: 75 },
        })
      )
    ).toBe(true);
    expect(
      isIntervieweeCardReviewReady(
        card({
          version: 2,
          status: 'ready',
          inputCompleteness: 'with_candidate_answer',
          scoreProfile: { rubricVersion: 1, totalScore: 75 },
        })
      )
    ).toBe(false);
  });
});
