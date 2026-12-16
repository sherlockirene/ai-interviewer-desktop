import { describe, expect, it } from 'vitest';

import {
  buildReplayOverlayViewState,
  createReplayOverlayViewModelBuilder,
} from '../replayOverlayViewModel';

describe('buildReplayOverlayViewState', () => {
  it('AI 增量变化时只重建受影响卡片的 ViewModel', () => {
    const builder = createReplayOverlayViewModelBuilder();
    const replayViewState = {
      status: 'ready' as const,
      sessions: [],
      selectedSessionId: 'session-1',
      selectedSession: null,
      cards: [
        {
          cardId: 'card-1',
          interviewId: 'session-1',
          questionText: 'Q1',
          createdAt: 1,
        },
        {
          cardId: 'card-2',
          interviewId: 'session-1',
          questionText: 'Q2',
          createdAt: 2,
        },
      ],
      cardsStatus: 'ready' as const,
      cardsTotalCount: 2,
      cardsHasMore: false,
      sessionsTotalCount: 0,
      sessionsHasMore: false,
      sessionQuery: '',
      cardQuery: '',
    };
    const firstState = builder.build({
      replayViewState,
      activeCardId: 'card-1',
      pendingQuestion: undefined,
      aiState: {
        status: 'streaming',
        generation: 1,
        question: 'Q1',
        cardId: 'card-1',
        partialAnswer: {
          summary: 'A',
          keyPoints: [],
          explanation: '',
          fieldStatus: {
            summary: 'streaming',
            keyPoints: 'pending',
            explanation: 'pending',
          },
        },
        stream: {
          partialAnswer: {
            summary: 'A',
            keyPoints: [],
            explanation: '',
            fieldStatus: {
              summary: 'streaming',
              keyPoints: 'pending',
              explanation: 'pending',
            },
          },
          phase: 'streaming',
          deltaCount: 1,
        },
      },
      errorStatus: null,
    });
    const secondState = builder.build({
      replayViewState,
      activeCardId: 'card-1',
      pendingQuestion: undefined,
      aiState: {
        status: 'streaming',
        generation: 1,
        question: 'Q1',
        cardId: 'card-1',
        partialAnswer: {
          summary: 'AB',
          keyPoints: [],
          explanation: '',
          fieldStatus: {
            summary: 'streaming',
            keyPoints: 'pending',
            explanation: 'pending',
          },
        },
        stream: {
          partialAnswer: {
            summary: 'AB',
            keyPoints: [],
            explanation: '',
            fieldStatus: {
              summary: 'streaming',
              keyPoints: 'pending',
              explanation: 'pending',
            },
          },
          phase: 'streaming',
          deltaCount: 2,
        },
      },
      errorStatus: null,
    });

    expect(secondState.cards?.all[0]).not.toBe(firstState.cards?.all[0]);
    expect(secondState.cards?.all[1]).toBe(firstState.cards?.all[1]);
  });

  it('projects session review metadata for UI consumption', () => {
    const next = buildReplayOverlayViewState({
      replayViewState: {
        status: 'ready',
        sessions: [],
        selectedSessionId: 'session-1',
        selectedSession: {
          id: 'session-1',
          title: 'Session',
          description: '',
          interviewer: '',
          startedAt: 1,
          endedAt: null,
          tags: [],
          metadata: {
            review: {
              version: 1,
              status: 'ready',
              sourceCardCount: 1,
              sourceCardIds: ['card-1'],
              unreviewedCardIds: [],
            },
            interviewerReview: {
              status: 'generating',
              assessedCardIds: [],
              unassessedCardIds: ['card-1'],
              updatedAt: 2,
            },
          },
        },
        cards: [],
        cardsStatus: 'ready',
        cardsTotalCount: 0,
        cardsHasMore: false,
        sessionsTotalCount: 0,
        sessionsHasMore: false,
        sessionQuery: '',
        cardQuery: '',
      },
      activeCardId: null,
      pendingQuestion: undefined,
      aiState: { status: 'idle' },
      errorStatus: null,
    });

    expect(next.sessionReview).toMatchObject({
      status: 'ready',
      sourceCardIds: ['card-1'],
    });
    expect(next.interviewerSessionReview).toMatchObject({
      status: 'generating',
      unassessedCardIds: ['card-1'],
    });
  });

  it('maps bound audio transcription state into the UI view state', () => {
    const next = buildReplayOverlayViewState({
      replayViewState: {
        status: 'ready',
        sessions: [],
        selectedSessionId: 'session-1',
        selectedSession: null,
        cards: [],
        cardsStatus: 'ready',
        cardsTotalCount: 0,
        cardsHasMore: false,
        sessionsTotalCount: 0,
        sessionsHasMore: false,
        sessionQuery: '',
        cardQuery: '',
        boundAudioTranscription: {
          status: 'transcribing',
          cardId: 'card-1',
          slot: 'questionSource',
          segmentId: 'audio-1',
          completedSegments: 0,
          totalSegments: 1,
        },
      },
      activeCardId: null,
      pendingQuestion: undefined,
      aiState: { status: 'idle' },
      errorStatus: null,
    });

    expect(
      (
        next as typeof next & {
          /** UI 使用的绑定音频转写任务状态。 */
          boundAudioTranscription?: { status: string; segmentId?: string };
        }
      ).boundAudioTranscription
    ).toEqual(
      expect.objectContaining({
        status: 'transcribing',
        segmentId: 'audio-1',
      })
    );
  });

  it('uses latest card as active when activeCardId is empty', () => {
    const next = buildReplayOverlayViewState({
      replayViewState: {
        status: 'ready',
        sessions: [],
        selectedSessionId: 'session-1',
        selectedSession: null,
        cards: [
          {
            cardId: 'card-1',
            interviewId: 'session-1',
            questionText: 'Q1',
            answerText: 'A1',
            createdAt: 1,
          },
          {
            cardId: 'card-2',
            interviewId: 'session-1',
            questionText: 'Q2',
            answerText: 'A2',
            createdAt: 2,
          },
        ],
        cardsStatus: 'ready',
        cardsTotalCount: 0,
        cardsHasMore: false,
        sessionsTotalCount: 0,
        sessionsHasMore: false,
        sessionQuery: '',
        cardQuery: '',
      },
      activeCardId: null,
      pendingQuestion: undefined,
      aiState: {
        status: 'idle',
      },
      errorStatus: null,
    });

    expect(next.cards?.activeCardId).toBe('card-2');
    expect(next.cards?.all[1]?.isActive).toBe(true);
  });

  it('maps replay metadata partial marker into card answer status', () => {
    const next = buildReplayOverlayViewState({
      replayViewState: {
        status: 'ready',
        sessions: [],
        selectedSessionId: 'session-1',
        selectedSession: null,
        cards: [
          {
            cardId: 'card-1',
            interviewId: 'session-1',
            questionText: 'Q1',
            answerText: 'A1',
            createdAt: 1,
            metadata: {
              answerStatus: 'partial',
            },
          },
        ],
        cardsStatus: 'ready',
        cardsTotalCount: 0,
        cardsHasMore: false,
        sessionsTotalCount: 0,
        sessionsHasMore: false,
        sessionQuery: '',
        cardQuery: '',
      },
      activeCardId: 'card-1',
      pendingQuestion: undefined,
      aiState: {
        status: 'idle',
      },
      errorStatus: null,
    });

    expect(next.cards?.all[0]).toMatchObject({
      cardId: 'card-1',
      answerStatus: 'partial',
    });
  });

  it('maps a persisted memory degradation marker onto the same replay answer', () => {
    const next = buildReplayOverlayViewState({
      replayViewState: {
        status: 'ready',
        sessions: [],
        selectedSessionId: 'session-1',
        selectedSession: null,
        cards: [
          {
            cardId: 'card-1',
            interviewId: 'session-1',
            questionText: 'Q1',
            summary: 'A1',
            keyPoints: [],
            explanation: '',
            answerText: 'A1',
            createdAt: 1,
            metadata: { memorySearchStatus: 'degraded' },
          },
        ],
        cardsStatus: 'ready',
        cardsTotalCount: 1,
        cardsHasMore: false,
        sessionsTotalCount: 1,
        sessionsHasMore: false,
        sessionQuery: '',
        cardQuery: '',
      },
      activeCardId: 'card-1',
      pendingQuestion: undefined,
      aiState: { status: 'idle' },
      errorStatus: null,
    });

    expect(next.cards?.all[0]?.answer?.memorySearchStatus).toBe('degraded');
  });

  it('falls back to the card snapshot when cached detail has no answer', () => {
    const next = buildReplayOverlayViewState({
      replayViewState: {
        status: 'ready',
        sessions: [],
        selectedSessionId: 'session-1',
        selectedSession: null,
        cards: [
          {
            cardId: 'card-1',
            interviewId: 'session-1',
            questionText: 'Q1',
            summary: '取消前已经保存的摘要',
            keyPoints: [],
            explanation: '',
            answerText: '取消前已经保存的摘要',
            createdAt: 1,
          },
        ],
        activeCardDetail: {
          cardId: 'card-1',
          interviewId: 'session-1',
          summary: '',
          keyPoints: [],
          explanation: '',
          reasoning: '',
        },
        cardsStatus: 'ready',
        cardsTotalCount: 1,
        cardsHasMore: false,
        sessionsTotalCount: 0,
        sessionsHasMore: false,
        sessionQuery: '',
        cardQuery: '',
      },
      activeCardId: 'card-1',
      pendingQuestion: undefined,
      aiState: { status: 'idle' },
      errorStatus: null,
    });

    expect(next.cards?.all[0]?.answer).toMatchObject({
      summary: '取消前已经保存的摘要',
    });
  });

  it('maps candidate answer and card review metadata into card view model', () => {
    const next = buildReplayOverlayViewState({
      replayViewState: {
        status: 'ready',
        sessions: [],
        selectedSessionId: 'session-1',
        selectedSession: null,
        cards: [
          {
            cardId: 'card-1',
            interviewId: 'session-1',
            questionText: 'Q1',
            answerText: 'A1',
            createdAt: 1,
            metadata: {
              candidateAnswerText: '我的实际回答',
              review: {
                version: 1,
                status: 'ready',
                intent: '考察状态管理',
                expectedCapabilities: ['React'],
                reviewFocus: '区分本地状态和全局状态',
                priority: 'high',
                inputCompleteness: 'with_candidate_answer',
                inputHash: 'hash-1',
              },
            },
          },
        ],
        cardsStatus: 'ready',
        cardsTotalCount: 0,
        cardsHasMore: false,
        sessionsTotalCount: 0,
        sessionsHasMore: false,
        sessionQuery: '',
        cardQuery: '',
      },
      activeCardId: 'card-1',
      pendingQuestion: undefined,
      aiState: {
        status: 'idle',
      },
      errorStatus: null,
    });

    expect(next.cards?.all[0]).toMatchObject({
      candidateAnswerText: '我的实际回答',
      review: {
        status: 'ready',
        intent: '考察状态管理',
        priority: 'high',
      },
    });
  });

  it('maps replay audio binding metadata into card view model', () => {
    const next = buildReplayOverlayViewState({
      replayViewState: {
        status: 'ready',
        sessions: [],
        selectedSessionId: 'session-1',
        selectedSession: null,
        cards: [
          {
            cardId: 'card-1',
            interviewId: 'session-1',
            questionText: 'Q1',
            answerText: 'A1',
            createdAt: 1,
            metadata: {
              audioBindings: {
                questionSource: [],
                candidateAnswerSource: [
                  {
                    segmentId: 'local-audio-1',
                    audioParty: 'local',
                    semanticRole: 'candidate_answer_source',
                    durationSec: 3,
                    effectiveSpeechSec: 2,
                    storageRef: '/tmp/local.wav',
                    capturedAt: 10,
                    boundAt: 20,
                    captureConfig: { mode: 'device' },
                  },
                ],
              },
            },
          },
        ],
        cardsStatus: 'ready',
        cardsTotalCount: 0,
        cardsHasMore: false,
        sessionsTotalCount: 0,
        sessionsHasMore: false,
        sessionQuery: '',
        cardQuery: '',
      },
      activeCardId: 'card-1',
      pendingQuestion: undefined,
      aiState: {
        status: 'idle',
      },
      errorStatus: null,
    });

    expect(next.cards?.all[0]).toMatchObject({
      audioBindings: {
        questionSource: [],
        candidateAnswerSource: [
          {
            segmentId: 'local-audio-1',
            semanticRole: 'candidate_answer_source',
          },
        ],
      },
    });
  });

  it('maps interviewer assessment metadata into card view model', () => {
    const next = buildReplayOverlayViewState({
      replayViewState: {
        status: 'ready',
        sessions: [],
        selectedSessionId: 'session-1',
        selectedSession: null,
        cards: [
          {
            cardId: 'card-1',
            interviewId: 'session-1',
            questionText: 'Q1',
            createdAt: 1,
            metadata: {
              interviewerAssessment: {
                status: 'ready',
                updatedAt: 10,
                result: {
                  correctness: 'partial',
                  score: 72,
                  summary: '候选人理解基础用途。',
                  strengths: ['表达清晰'],
                  weaknesses: ['边界不足'],
                  gapAnalysis: '缺少依赖变化说明。',
                  followUpAdvice: ['追问依赖数组'],
                  capabilityScores: [
                    {
                      name: 'React 基础',
                      score: 70,
                      evidence: '能说明 useMemo 用途。',
                    },
                  ],
                  riskFlags: [],
                  suggestedDecision: 'follow_up',
                },
              },
            },
          },
        ],
        cardsStatus: 'ready',
        cardsTotalCount: 0,
        cardsHasMore: false,
        sessionsTotalCount: 0,
        sessionsHasMore: false,
        sessionQuery: '',
        cardQuery: '',
      },
      activeCardId: 'card-1',
      pendingQuestion: undefined,
      aiState: {
        status: 'idle',
      },
      errorStatus: null,
    });

    expect(next.cards?.all[0]).toMatchObject({
      interviewerAssessment: {
        status: 'ready',
        result: {
          correctness: 'partial',
          score: 72,
          suggestedDecision: 'follow_up',
        },
      },
    });
  });

  it.each(['ready', 'confirmed'] as const)(
    'maps %s interviewer next question draft metadata into card view model',
    status => {
    const next = buildReplayOverlayViewState({
      replayViewState: {
        status: 'ready',
        sessions: [],
        selectedSessionId: 'session-1',
        selectedSession: null,
        cards: [
          {
            cardId: 'card-1',
            interviewId: 'session-1',
            questionText: 'Q1',
            createdAt: 1,
            metadata: {
              nextQuestionDraft: {
                status,
                sourceCardId: 'card-1',
                questionText: '追问 useMemo 失效条件',
                referenceAnswer: {
                  summary: '依赖变化会重新计算。',
                  keyPoints: ['依赖数组', '重新计算'],
                  explanation: 'React 会比较依赖数组。',
                },
                rationale: '继续考察缓存边界。',
                createdAt: 10,
                updatedAt: 10,
              },
            },
          },
        ],
        cardsStatus: 'ready',
        cardsTotalCount: 0,
        cardsHasMore: false,
        sessionsTotalCount: 0,
        sessionsHasMore: false,
        sessionQuery: '',
        cardQuery: '',
      },
      activeCardId: 'card-1',
      pendingQuestion: undefined,
      aiState: {
        status: 'idle',
      },
      errorStatus: null,
    });

    expect(next.cards?.all[0]).toMatchObject({
      nextQuestionDraft: {
        status,
        sourceCardId: 'card-1',
        questionText: '追问 useMemo 失效条件',
      },
    });
    }
  );

  it('preserves reasoning-only answers from replay cards', () => {
    const next = buildReplayOverlayViewState({
      replayViewState: {
        status: 'ready',
        sessions: [],
        selectedSessionId: 'session-1',
        selectedSession: null,
        cards: [
          {
            cardId: 'card-1',
            interviewId: 'session-1',
            questionText: 'Q1',
            answerText: '',
            summary: '',
            keyPoints: [],
            explanation: '',
            reasoning: 'reasoning only',
            createdAt: 1,
          },
        ],
        cardsStatus: 'ready',
        cardsTotalCount: 0,
        cardsHasMore: false,
        sessionsTotalCount: 0,
        sessionsHasMore: false,
        sessionQuery: '',
        cardQuery: '',
      },
      activeCardId: 'card-1',
      pendingQuestion: undefined,
      aiState: {
        status: 'idle',
      },
      errorStatus: null,
    });

    expect(next.cards?.all[0]?.answer).toMatchObject({
      summary: '',
      keyPoints: [],
      explanation: '',
      reasoning: 'reasoning only',
    });
  });

  it('does not fallback to answerText summary when structured fields already exist', () => {
    const next = buildReplayOverlayViewState({
      replayViewState: {
        status: 'ready',
        sessions: [],
        selectedSessionId: 'session-1',
        selectedSession: null,
        cards: [
          {
            cardId: 'card-1',
            interviewId: 'session-1',
            questionText: 'Q1',
            answerText: 'Legacy summary from answerText',
            summary: '',
            keyPoints: ['Structured point'],
            explanation: 'Structured explanation',
            createdAt: 1,
          },
        ],
        cardsStatus: 'ready',
        cardsTotalCount: 0,
        cardsHasMore: false,
        sessionsTotalCount: 0,
        sessionsHasMore: false,
        sessionQuery: '',
        cardQuery: '',
      },
      activeCardId: 'card-1',
      pendingQuestion: undefined,
      aiState: {
        status: 'idle',
      },
      errorStatus: null,
    });

    expect(next.cards?.all[0]?.answer).toMatchObject({
      summary: '',
      keyPoints: ['Structured point'],
      explanation: 'Structured explanation',
    });
  });

  it('preserves multimodal usage fields from completed replay AI state', () => {
    const next = buildReplayOverlayViewState({
      replayViewState: {
        status: 'ready',
        sessions: [],
        selectedSessionId: 'session-1',
        selectedSession: null,
        cards: [
          {
            cardId: 'card-1',
            interviewId: 'session-1',
            questionText: 'Q1',
            createdAt: 1,
          },
        ],
        cardsStatus: 'ready',
        cardsTotalCount: 0,
        cardsHasMore: false,
        sessionsTotalCount: 0,
        sessionsHasMore: false,
        sessionQuery: '',
        cardQuery: '',
      },
      activeCardId: 'card-1',
      pendingQuestion: undefined,
      aiState: {
        status: 'completed',
        generation: 1,
        question: 'Q1',
        cardId: 'card-1',
        answer: {
          summary: 'Done',
          keyPoints: [],
          explanation: '',
          usage: {
            unit: 'token',
            inputQuantity: 120,
            outputQuantity: 30,
            textInputTokens: 70,
            imageInputTokens: 50,
          },
        },
        performance: {
          totalDurationMs: 100,
          streamDeltaCount: 1,
          streamFallbackOccurred: false,
        },
      },
      errorStatus: null,
    });

    expect(next.cards?.all[0]?.answer?.usage).toEqual({
      input: 120,
      output: 30,
      textInputTokens: 70,
      imageInputTokens: 50,
    });
  });
});
