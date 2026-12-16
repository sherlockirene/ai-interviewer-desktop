import { describe, expect, it, vi } from 'vitest';
import { createTestAiTaskPresentationScope } from 'renderer/application/flows/ai/__test__/createTestAiTaskPresentationScope';
import { CandidateAssessmentUseCase } from '../CandidateAssessmentUseCase';
import type {
  CandidateAssessmentExecutorResult,
  CandidateAssessmentExecutor,
} from '../CandidateAssessmentUseCase';
import {
  completeDelivery,
  failedDelivery,
} from './interviewerReviewTestFixtures';
import {
  createAiTaskBusinessDelivery,
  type AiTaskBusinessDelivery,
} from 'renderer/application/flows/ai/aiTaskBusinessDelivery';

const readyAssessment: CandidateAssessmentExecutorResult['assessment'] = {
  correctness: 'partial',
  score: 72,
  summary: '答出主流程',
  strengths: ['概念正确'],
  weaknesses: ['边界不足'],
  gapAnalysis: '缺少依赖变化说明',
  followUpAdvice: ['追问 React.memo'],
  capabilityScores: [{ name: 'React', score: 72, evidence: '答出 useMemo' }],
  riskFlags: [],
  suggestedDecision: 'follow_up',
};

const readyNextQuestion: CandidateAssessmentExecutorResult['nextQuestion'] = {
  questionText: 'useMemo 和 React.memo 有什么区别？',
  referenceAnswer: {
    summary: '缓存值与缓存组件渲染不同',
    keyPoints: ['useMemo', 'React.memo'],
    explanation: '二者优化对象不同',
  },
  rationale: '继续考察性能优化边界',
  evaluationFocus: ['概念边界', '适用场景'],
  difficulty: 'intermediate',
};

describe('CandidateAssessmentUseCase', () => {
  it('有效评分保存失败时保留可用卡片补丁并只发布一次未保存终态', async () => {
    const updateCard = vi.fn().mockRejectedValue(new Error('persist failed'));
    const aiExecutor: CandidateAssessmentExecutor = {
      assessCandidateAnswer: vi.fn().mockResolvedValue(
        completeDelivery({
          assessment: readyAssessment,
          nextQuestion: readyNextQuestion,
        })
      ),
    };
    const useCase = new CandidateAssessmentUseCase({
      aiExecutor,
      now: () => 100,
      updateCard,
    });

    const result = await useCase.generate({
      session: { id: 'session-1', metadata: {} },
      card: {
        cardId: 'card-1',
        questionText: '解释 useMemo',
        metadata: { candidateAnswerText: 'useMemo 可以缓存计算。' },
      },
    });

    expect(result).toMatchObject({
      result: {
        patch: {
          metadata: {
            interviewerAssessment: { status: 'ready' },
            nextQuestionDraft: { status: 'error' },
          },
        },
      },
      terminalEvent: {
        status: 'persistence_failed',
        hasUsableResult: true,
        persistence: 'failed',
      },
    });
    expect(updateCard).toHaveBeenCalledOnce();
  });

  it('评分保存失败时不把尚未发起的下一题补偿请求留在生成中', async () => {
    const updateCard = vi.fn().mockRejectedValue(new Error('persist failed'));
    const nextQuestionExecutor = {
      /** 中文：评分补丁未落盘时，不应继续启动下一题补偿请求。 */
      suggestNextQuestion: vi.fn(),
    };
    const aiExecutor: CandidateAssessmentExecutor = {
      assessCandidateAnswer: vi
        .fn()
        .mockResolvedValue(completeDelivery({ assessment: readyAssessment })),
    };
    const useCase = new CandidateAssessmentUseCase({
      aiExecutor,
      nextQuestionExecutor,
      now: () => 100,
      updateCard,
    });

    const result = await useCase.generate({
      session: { id: 'session-1', metadata: {} },
      card: {
        cardId: 'card-1',
        questionText: '解释 useMemo',
        metadata: { candidateAnswerText: 'useMemo 可以缓存计算。' },
      },
    });

    expect(result).toMatchObject({
      result: {
        patch: {
          metadata: {
            interviewerAssessment: { status: 'ready' },
            nextQuestionDraft: undefined,
          },
        },
      },
      terminalEvent: {
        status: 'persistence_failed',
        hasUsableResult: true,
      },
    });
    expect(nextQuestionExecutor.suggestNextQuestion).not.toHaveBeenCalled();
    expect(updateCard).toHaveBeenCalledOnce();
  });

  it('writes assessment and next question draft into current card metadata', async () => {
    const updateCard = vi.fn().mockResolvedValue(undefined);
    const aiExecutor: CandidateAssessmentExecutor = {
      assessCandidateAnswer: vi
        .fn()
        .mockResolvedValue(
          completeDelivery({
            assessment: readyAssessment,
            nextQuestion: readyNextQuestion,
          })
        ),
    };
    const useCase = new CandidateAssessmentUseCase({
      aiExecutor,
      nextQuestionExecutor: { suggestNextQuestion: vi.fn().mockResolvedValue(completeDelivery(readyNextQuestion)) },
      now: () => 100,
      updateCard,
    });

    await useCase.generate({
      session: {
        id: 'session-1',
        metadata: {
          interviewContext: {
            promptContext: '候选人完整简历上下文\n岗位完整 JD 上下文',
            resume: { compactSummary: '3 年前端经验，擅长 React' },
            jobDescription: { compactSummary: '招聘 React 工程师' },
          },
        },
      },
      card: {
        cardId: 'card-1',
        questionText: '解释 useMemo',
        summary: '缓存计算结果',
        keyPoints: ['依赖变化才重新计算'],
        explanation: '适合昂贵计算',
        reasoning: '不得进入评分输入',
        metadata: { candidateAnswerText: 'useMemo 可以缓存计算。' },
      },
    });

    expect(aiExecutor.assessCandidateAnswer).toHaveBeenCalledWith(
      expect.objectContaining({
        candidateAnswerText: 'useMemo 可以缓存计算。',
        resumeSummary: '3 年前端经验，擅长 React',
        jobSummary: '招聘 React 工程师',
        interviewContext: '候选人完整简历上下文\n岗位完整 JD 上下文',
      })
    );
    expect(
      vi.mocked(aiExecutor.assessCandidateAnswer).mock.calls[0]?.[0]
        .referenceAnswer.reasoning
    ).toBeUndefined();
    expect(updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          interviewerAssessment: expect.objectContaining({ status: 'ready' }),
          nextQuestionDraft: expect.objectContaining({
            status: 'ready',
            sourceCardId: 'card-1',
            nextQuestionIntent: 'follow_up',
            origin: 'ai_recommendation',
          }),
        }),
      })
    );
  });

  it('缺少统一业务交付对象时不走卡片直接写入兜底', async () => {
    /** 中文：模拟评分执行器违反交付契约，未返回本次请求的业务交付对象。 */
    const assessCandidateAnswer = vi.fn().mockResolvedValue(
      undefined as unknown as Awaited<
        ReturnType<CandidateAssessmentExecutor['assessCandidateAnswer']>
      >
    );
    const updateCard = vi.fn().mockResolvedValue(undefined);
    const useCase = new CandidateAssessmentUseCase({
      aiExecutor: { assessCandidateAnswer },
      now: () => 100,
      updateCard,
    });

    await expect(
      useCase.generate({
        session: { id: 'session-1', metadata: {} },
        card: {
          cardId: 'card-1',
          questionText: '解释 useMemo',
          metadata: { candidateAnswerText: 'useMemo 可以缓存计算。' },
        },
      })
    ).rejects.toThrow('interviewer_assessment_delivery_missing');
    expect(updateCard).not.toHaveBeenCalled();
  });

  it('公共交付上下文失效时不写入迟到的面试官评分', async () => {
    const updateCard = vi.fn().mockResolvedValue(undefined);
    const assessCandidateAnswer = vi.fn(async () =>
      createAiTaskBusinessDelivery({
        outcome: {
          status: 'complete',
          result: {
            assessment: readyAssessment,
            nextQuestion: readyNextQuestion,
          },
          terminalReason: 'completed',
        },
        // 中文：失效上下文测试仍需提供可识别的请求作用域。
        presentationScope: createTestAiTaskPresentationScope({
          sessionId: 'session-1',
          taskType: 'interviewer-candidate-assessment',
          target: 'card',
          cardId: 'card-1',
          requestIdPrefix: 'candidate-assessment-invalid',
        }),
        context: {
          canCommit: () => false,
          acceptCommit: () => false,
          runGuardedCommit: vi.fn().mockResolvedValue(false),
          registerAfterCommit: vi.fn(),
          completeCommit: vi.fn().mockResolvedValue(false),
        },
      })
    );
    const useCase = new CandidateAssessmentUseCase({
      aiExecutor: { assessCandidateAnswer },
      now: () => 100,
      updateCard,
    });

    const result = await useCase.generate({
      session: { id: 'session-1', metadata: {} },
      card: {
        cardId: 'card-1',
        questionText: '解释 useMemo',
        metadata: { candidateAnswerText: 'useMemo 可以缓存计算。' },
      },
    });

    expect(result).toBe('discarded');
    expect(updateCard).not.toHaveBeenCalled();
  });

  it('有效评分和外层联动写入统一经过公共受保护提交边界', async () => {
    const updateCard = vi.fn().mockResolvedValue(undefined);
    const runGuardedCommit = vi.fn(
      async (operation: () => boolean | Promise<boolean>) => {
        await operation();
        return true;
      }
    );
    const onCommit = vi.fn().mockResolvedValue(undefined);
    const aiExecutor: CandidateAssessmentExecutor = {
      assessCandidateAnswer: vi.fn(async () =>
        createAiTaskBusinessDelivery({
          outcome: {
            status: 'complete',
            result: {
              assessment: readyAssessment,
              nextQuestion: readyNextQuestion,
            },
            terminalReason: 'completed',
          },
          // 中文：成功写入测试使用独立的候选人评分请求作用域。
          presentationScope: createTestAiTaskPresentationScope({
            sessionId: 'session-1',
            taskType: 'interviewer-candidate-assessment',
            target: 'card',
            cardId: 'card-1',
            requestIdPrefix: 'candidate-assessment-commit',
          }),
          context: {
            canCommit: () => true,
            acceptCommit: vi.fn(() => true),
            runGuardedCommit,
            registerAfterCommit: vi.fn(),
            completeCommit: vi.fn().mockResolvedValue(true),
          },
        })
      ),
    };
    const useCase = new CandidateAssessmentUseCase({
      aiExecutor,
      now: () => 100,
      updateCard,
    });

    await expect(
      useCase.generate({
        session: { id: 'session-1', metadata: {} },
        card: {
          cardId: 'card-1',
          questionText: '解释 useMemo',
          metadata: { candidateAnswerText: 'useMemo 可以缓存计算。' },
        },
        onCommit,
      })
    ).resolves.toBe('ready');

    expect(runGuardedCommit).toHaveBeenCalledTimes(1);
    expect(updateCard).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith(undefined);
  });

  it('keeps a next question draft ready when rationale is omitted by provider', async () => {
    const updateCard = vi.fn().mockResolvedValue(undefined);
    const aiExecutor: CandidateAssessmentExecutor = {
      assessCandidateAnswer: vi.fn().mockResolvedValue(
        completeDelivery({
          assessment: readyAssessment,
          nextQuestion: {
            ...readyNextQuestion,
            rationale: '',
          },
        })
      ),
    };
    const useCase = new CandidateAssessmentUseCase({
      aiExecutor,
      nextQuestionExecutor: { suggestNextQuestion: vi.fn().mockResolvedValue(completeDelivery(readyNextQuestion)) },
      now: () => 100,
      updateCard,
    });

    await useCase.generate({
      session: { id: 'session-1', metadata: {} },
      card: {
        cardId: 'card-1',
        questionText: '解释 useMemo',
        metadata: { candidateAnswerText: 'useMemo 可以缓存计算。' },
      },
    });

    expect(updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          interviewerAssessment: expect.objectContaining({ status: 'ready' }),
          nextQuestionDraft: expect.objectContaining({
            status: 'ready',
            questionText: readyNextQuestion.questionText,
            referenceAnswer: readyNextQuestion.referenceAnswer,
            rationale: readyAssessment.summary,
          }),
        }),
      })
    );
  });

  it('does not call AI when candidate answer is missing', async () => {
    const aiExecutor: CandidateAssessmentExecutor = {
      assessCandidateAnswer: vi.fn(),
    };
    const updateCard = vi.fn();
    const useCase = new CandidateAssessmentUseCase({
      aiExecutor,
      now: () => 100,
      updateCard,
    });

    await expect(
      useCase.generate({
        session: { id: 'session-1', metadata: {} },
        card: { cardId: 'card-1', questionText: 'Q', metadata: {} },
      })
    ).rejects.toThrow('candidate_answer_required');

    expect(aiExecutor.assessCandidateAnswer).not.toHaveBeenCalled();
    expect(updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          interviewerAssessment: expect.objectContaining({
            status: 'error',
            error: expect.objectContaining({
              code: 'candidate_answer_required',
              message: '请先保存候选人的实际回答。',
              retryable: false,
            }),
          }),
          nextQuestionDraft: undefined,
        }),
      })
    );
  });

  it('keeps a ready assessment when next question generation is unavailable', async () => {
    const updateCard = vi.fn().mockResolvedValue(undefined);
    const aiExecutor: CandidateAssessmentExecutor = {
      assessCandidateAnswer: vi
        .fn()
        .mockResolvedValue(completeDelivery({ assessment: readyAssessment })),
    };
    const useCase = new CandidateAssessmentUseCase({
      aiExecutor,
      now: () => 100,
      updateCard,
    });

    await useCase.generate({
      session: { id: 'session-1', metadata: {} },
      card: {
        cardId: 'card-1',
        questionText: '解释 useMemo',
        metadata: { candidateAnswerText: 'useMemo 可以缓存计算。' },
      },
    });

    expect(updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          interviewerAssessment: expect.objectContaining({
            status: 'ready',
            result: readyAssessment,
          }),
          nextQuestionDraft: expect.objectContaining({
            status: 'error',
            error: expect.objectContaining({
              code: 'invalid_next_question_draft',
            }),
          }),
        }),
      })
    );
  });

  it('评分有效但组合草稿缺少参考要点时只串行补偿一次且不重复评分', async () => {
    const updateCard = vi.fn().mockResolvedValue(undefined);
    const aiExecutor: CandidateAssessmentExecutor = {
      assessCandidateAnswer: vi.fn().mockResolvedValue(
        completeDelivery({
          assessment: readyAssessment,
          nextQuestion: {
            ...readyNextQuestion,
            referenceAnswer: {
              ...readyNextQuestion.referenceAnswer,
              keyPoints: [],
            },
          },
        })
      ),
    };
    const nextQuestionExecutor = {
      suggestNextQuestion: vi
        .fn()
        .mockResolvedValue(completeDelivery(readyNextQuestion)),
    };
    const useCase = new CandidateAssessmentUseCase({
      aiExecutor,
      nextQuestionExecutor,
      now: () => 100,
      updateCard,
    });

    await useCase.generate({
      session: { id: 'session-1', metadata: {} },
      card: {
        cardId: 'card-1',
        questionText: '解释 useMemo',
        metadata: { candidateAnswerText: 'useMemo 可以缓存计算。' },
      },
    });

    expect(aiExecutor.assessCandidateAnswer).toHaveBeenCalledTimes(1);
    expect(nextQuestionExecutor.suggestNextQuestion).toHaveBeenCalledTimes(1);
    expect(nextQuestionExecutor.suggestNextQuestion).toHaveBeenCalledWith(expect.objectContaining({ questionContext: expect.objectContaining({ evaluationSummary: expect.stringContaining(readyAssessment.summary) }) }));
    expect(updateCard).toHaveBeenCalledTimes(2);
    expect(updateCard.mock.calls[0]?.[2]).toMatchObject({
      metadata: {
        interviewerAssessment: { status: 'ready', result: readyAssessment },
        nextQuestionDraft: { status: 'generating' },
      },
    });
    expect(updateCard.mock.calls[1]?.[2]).toMatchObject({
      metadata: {
        interviewerAssessment: { status: 'ready', result: readyAssessment },
        nextQuestionDraft: {
          status: 'ready',
          questionText: readyNextQuestion.questionText,
          evaluationFocus: readyNextQuestion.evaluationFocus,
          difficulty: readyNextQuestion.difficulty,
        },
      },
    });
  });

  it('串行补偿期间输入变化时丢弃迟到的下一题且保留已保存评分', async () => {
    let resolveNextQuestion:
      | ((
          value: AiTaskBusinessDelivery<
            NonNullable<CandidateAssessmentExecutorResult['nextQuestion']>
          >
        ) => void)
      | undefined;
    const updateCard = vi.fn().mockResolvedValue(undefined);
    const aiExecutor: CandidateAssessmentExecutor = {
      assessCandidateAnswer: vi
        .fn()
        .mockResolvedValue(completeDelivery({ assessment: readyAssessment })),
    };
    const nextQuestionExecutor = {
      suggestNextQuestion: vi.fn(
        () =>
          new Promise<
            AiTaskBusinessDelivery<
              NonNullable<CandidateAssessmentExecutorResult['nextQuestion']>
            >
          >(resolve => {
            resolveNextQuestion = resolve;
          })
      ),
    };
    let latestCard = {
      cardId: 'card-1',
      questionText: '解释 useMemo',
      metadata: { candidateAnswerText: '旧回答' },
    };
    const useCase = new CandidateAssessmentUseCase({
      aiExecutor,
      nextQuestionExecutor,
      now: () => 100,
      updateCard,
      getCard: () => latestCard,
    });

    const pending = useCase.generate({
      session: { id: 'session-1', metadata: {} },
      card: latestCard,
    });
    await vi.waitFor(() => {
      expect(nextQuestionExecutor.suggestNextQuestion).toHaveBeenCalledTimes(1);
    });
    latestCard = {
      ...latestCard,
      metadata: { candidateAnswerText: '新回答' },
    };
    resolveNextQuestion?.(completeDelivery(readyNextQuestion));

    await expect(pending).resolves.toBe('discarded');
    expect(updateCard).toHaveBeenCalledTimes(1);
    expect(updateCard.mock.calls[0]?.[2]).toMatchObject({
      metadata: {
        interviewerAssessment: { status: 'ready' },
        nextQuestionDraft: { status: 'generating' },
      },
    });
  });

  it('discards a late assessment when the candidate answer changed in flight', async () => {
    let resolveAssessment:
      | ((value: AiTaskBusinessDelivery<CandidateAssessmentExecutorResult>) => void)
      | undefined;
    const aiExecutor: CandidateAssessmentExecutor = {
      assessCandidateAnswer: vi.fn(
        () =>
          new Promise<AiTaskBusinessDelivery<CandidateAssessmentExecutorResult>>(
            resolve => {
            resolveAssessment = resolve;
            }
          )
      ),
    };
    const updateCard = vi.fn().mockResolvedValue(undefined);
    let latestCard = {
      cardId: 'card-1',
      questionText: '解释 useMemo',
      summary: '缓存计算结果',
      keyPoints: ['依赖变化才重新计算'],
      explanation: '适合昂贵计算',
      metadata: { candidateAnswerText: '旧回答' },
    };
    const deps = {
      aiExecutor,
      now: () => 100,
      updateCard,
      getCard: () => latestCard,
    };
    const useCase = new CandidateAssessmentUseCase(deps);

    const pending = useCase.generate({
      session: { id: 'session-1', metadata: {} },
      card: latestCard,
    });
    await vi.waitFor(() => {
      expect(aiExecutor.assessCandidateAnswer).toHaveBeenCalledTimes(1);
    });
    latestCard = {
      ...latestCard,
      metadata: { candidateAnswerText: '新回答' },
    };
    resolveAssessment?.(
      completeDelivery({
        assessment: readyAssessment,
        nextQuestion: readyNextQuestion,
      })
    );
    await pending;

    expect(updateCard).not.toHaveBeenCalled();
  });

  it('discards a late assessment when the reference explanation changed in flight', async () => {
    const aiExecutor: CandidateAssessmentExecutor = {
      assessCandidateAnswer: vi.fn().mockResolvedValue(
        completeDelivery({
          assessment: readyAssessment,
          nextQuestion: readyNextQuestion,
        })
      ),
    };
    const updateCard = vi.fn().mockResolvedValue(undefined);
    let latestCard = {
      cardId: 'card-1',
      questionText: '解释 useMemo',
      summary: '缓存计算结果',
      keyPoints: ['依赖变化才重新计算'],
      explanation: '旧说明',
      metadata: { candidateAnswerText: '候选人回答' },
    };
    const useCase = new CandidateAssessmentUseCase({
      aiExecutor,
      now: () => 100,
      updateCard,
      getCard: () => {
        latestCard = { ...latestCard, explanation: '新说明' };
        return latestCard;
      },
    });

    await useCase.generate({
      session: { id: 'session-1', metadata: {} },
      card: { ...latestCard, explanation: '旧说明' },
    });

    expect(updateCard).not.toHaveBeenCalled();
  });

  it('regenerates only the next question and preserves a ready assessment', async () => {
    const updateCard = vi.fn().mockResolvedValue(undefined);
    const aiExecutor: CandidateAssessmentExecutor = {
      assessCandidateAnswer: vi.fn().mockResolvedValue(
        completeDelivery({
          assessment: { ...readyAssessment, score: 10 },
          nextQuestion: readyNextQuestion,
        })
      ),
    };
    const nextQuestionExecutor = {
      /** 独立换题只返回下一题草稿，禁止重新计算当前评分。 */
      suggestNextQuestion: vi
        .fn()
        .mockResolvedValue(completeDelivery(readyNextQuestion)),
    };
    const useCase = new CandidateAssessmentUseCase({
      aiExecutor,
      nextQuestionExecutor,
      now: () => 200,
      updateCard,
    } as ConstructorParameters<typeof CandidateAssessmentUseCase>[0] & {
      /** 测试期望的独立换题执行器。 */
      nextQuestionExecutor: typeof nextQuestionExecutor;
    });
    const originalAssessment = {
      status: 'ready' as const,
      result: readyAssessment,
      updatedAt: 100,
    };

    await useCase.regenerateNextQuestion({
      session: { id: 'session-1', metadata: {} },
      nextQuestionIntent: 'change_topic',
      difficulty: 'challenge',
      card: {
        cardId: 'card-1',
        questionText: '解释 useMemo',
        metadata: {
          candidateAnswerText: 'useMemo 可以缓存计算。',
          interviewerAssessment: originalAssessment,
          nextQuestionDraft: { status: 'error' },
        },
      },
    });

    expect(updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          interviewerAssessment: originalAssessment,
          nextQuestionDraft: expect.objectContaining({
            status: 'ready',
            nextQuestionIntent: 'change_topic',
            origin: 'manual',
          }),
        }),
      })
    );
    expect(nextQuestionExecutor.suggestNextQuestion).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: 'session-1',
        cardId: 'card-1',
        candidateAnswerText: 'useMemo 可以缓存计算。',
        nextQuestionIntent: 'change_topic',
        questionContext: expect.objectContaining({ difficulty: 'challenge', evaluationSummary: expect.any(String) }),
      })
    );
    expect(aiExecutor.assessCandidateAnswer).not.toHaveBeenCalled();
  });

  it('keeps a ready assessment when next-question regeneration fails', async () => {
    const updateCard = vi.fn().mockResolvedValue(undefined);
    const aiExecutor: CandidateAssessmentExecutor = {
      assessCandidateAnswer: vi.fn(),
    };
    const nextQuestionExecutor = {
      /** 独立换题失败不得覆盖已有的单题评分。 */
      suggestNextQuestion: vi
        .fn()
        .mockResolvedValue(failedDelivery(new Error('network'))),
    };
    const useCase = new CandidateAssessmentUseCase({
      aiExecutor,
      nextQuestionExecutor,
      now: () => 200,
      updateCard,
    } as ConstructorParameters<typeof CandidateAssessmentUseCase>[0] & {
      /** 测试期望的独立换题执行器。 */
      nextQuestionExecutor: typeof nextQuestionExecutor;
    });
    const originalAssessment = {
      status: 'ready' as const,
      result: readyAssessment,
      updatedAt: 100,
    };

    await expect(
      (
        useCase as CandidateAssessmentUseCase & {
          regenerateNextQuestion: CandidateAssessmentUseCase['generate'];
        }
      ).regenerateNextQuestion({
        session: { id: 'session-1', metadata: {} },
        nextQuestionIntent: 'follow_up',
        card: {
          cardId: 'card-1',
          questionText: '解释 useMemo',
          metadata: {
            candidateAnswerText: 'useMemo 可以缓存计算。',
            interviewerAssessment: originalAssessment,
          },
        },
      })
    ).rejects.toThrow('network');

    expect(updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          interviewerAssessment: originalAssessment,
          nextQuestionDraft: expect.objectContaining({
            status: 'error',
          }),
        }),
      })
    );
  });

  it('does not write a late assessment after the source card was deleted', async () => {
    let resolveAssessment:
      | ((value: AiTaskBusinessDelivery<CandidateAssessmentExecutorResult>) => void)
      | undefined;
    const aiExecutor: CandidateAssessmentExecutor = {
      assessCandidateAnswer: vi.fn(
        () =>
          new Promise<AiTaskBusinessDelivery<CandidateAssessmentExecutorResult>>(
            resolve => {
            resolveAssessment = resolve;
            }
          )
      ),
    };
    const updateCard = vi.fn().mockResolvedValue(undefined);
    let latestCard:
      | {
          cardId: string;
          questionText: string;
          metadata: { candidateAnswerText: string };
        }
      | undefined = {
      cardId: 'card-1',
      questionText: '解释 useMemo',
      metadata: { candidateAnswerText: '候选人回答' },
    };
    const useCase = new CandidateAssessmentUseCase({
      aiExecutor,
      now: () => 100,
      updateCard,
      getCard: () => latestCard,
    });

    const pending = useCase.generate({
      session: { id: 'session-1', metadata: {} },
      card: latestCard,
    });
    await vi.waitFor(() => {
      expect(aiExecutor.assessCandidateAnswer).toHaveBeenCalledTimes(1);
    });
    latestCard = undefined;
    resolveAssessment?.(
      completeDelivery({
        assessment: readyAssessment,
        nextQuestion: readyNextQuestion,
      })
    );
    await pending;

    expect(updateCard).not.toHaveBeenCalled();
  });
});

it('空回答时追问和换题均不调用出题任务', async () => {
  const suggestNextQuestion = vi.fn();
  const useCase = new CandidateAssessmentUseCase({
    aiExecutor: { assessCandidateAnswer: vi.fn() },
    nextQuestionExecutor: { suggestNextQuestion },
    updateCard: vi.fn(), now: () => 1,
  });
  for (const nextQuestionIntent of ['follow_up', 'change_topic'] as const) {
    await expect(useCase.regenerateNextQuestion({ session: { id: 's1', metadata: {} }, card: { cardId: 'q1', questionText: '问题', metadata: { candidateAnswerText: '  ' } }, nextQuestionIntent })).rejects.toThrow('candidate_answer_required');
  }
  expect(suggestNextQuestion).not.toHaveBeenCalled();
});

it('评分后依据策略换题并用独立任务生成，而不采用评分附带的题目', async () => {
  const updateCard = vi.fn().mockResolvedValue(undefined);
  const aiExecutor = { assessCandidateAnswer: vi.fn().mockResolvedValue(completeDelivery({ assessment: readyAssessment, nextQuestion: readyNextQuestion })) };
  const independent = { ...readyNextQuestion, questionText: '请解释 JavaScript 事件循环。' };
  const nextQuestionExecutor = { suggestNextQuestion: vi.fn().mockResolvedValue(completeDelivery(independent)) };
  const useCase = new CandidateAssessmentUseCase({ aiExecutor, nextQuestionExecutor, updateCard, now: () => 100 });
  await useCase.generate({ session: { id: 's1', metadata: {} }, card: { cardId: 'q1', questionText: '解释 useMemo', metadata: { candidateAnswerText: '我不会' } } });
  expect(nextQuestionExecutor.suggestNextQuestion).toHaveBeenCalledWith(expect.objectContaining({ nextQuestionIntent: 'change_topic' }));
  expect(updateCard).toHaveBeenLastCalledWith('s1', 'q1', expect.objectContaining({ metadata: expect.objectContaining({ nextQuestionDraft: expect.objectContaining({ status: 'ready', nextQuestionIntent: 'change_topic', questionText: independent.questionText }) }) }));
});

it('评分缺少方向依据时保留评分并提示人工选择，不伪造建议', async () => {
  const updateCard = vi.fn().mockResolvedValue(undefined);
  const aiExecutor = { assessCandidateAnswer: vi.fn().mockResolvedValue(completeDelivery({ assessment: { ...readyAssessment, summary: '', decisionRationale: '', followUpAdvice: [], dimensions: undefined } })) };
  const nextQuestionExecutor = { suggestNextQuestion: vi.fn() };
  const useCase = new CandidateAssessmentUseCase({ aiExecutor, nextQuestionExecutor, updateCard, now: () => 100 });
  await useCase.generate({ session: { id: 's1', metadata: {} }, card: { cardId: 'q1', questionText: '问题', metadata: { candidateAnswerText: '实际回答' } } });
  expect(nextQuestionExecutor.suggestNextQuestion).not.toHaveBeenCalled();
  expect(updateCard).toHaveBeenLastCalledWith('s1', 'q1', expect.objectContaining({ metadata: expect.objectContaining({ interviewerAssessment: expect.objectContaining({ status: 'ready' }), nextQuestionDraft: expect.objectContaining({ status: 'error', error: expect.objectContaining({ code: 'question_direction_uncertain', retryable: true }) }) }) }));
});

it('自动追问把策略目标连同评分摘要交给独立出题任务', async () => {
  const aiExecutor = { assessCandidateAnswer: vi.fn().mockResolvedValue(completeDelivery({ assessment: readyAssessment })) };
  const nextQuestionExecutor = { suggestNextQuestion: vi.fn().mockResolvedValue(completeDelivery(readyNextQuestion)) };
  const useCase = new CandidateAssessmentUseCase({ aiExecutor, nextQuestionExecutor, updateCard: vi.fn().mockResolvedValue(undefined), now: () => 1 });
  await useCase.generate({ session: { id: 's1', metadata: {} }, card: { cardId: 'q1', questionText: '问题', metadata: { candidateAnswerText: '实际回答' } } });
  const input = nextQuestionExecutor.suggestNextQuestion.mock.calls[0]?.[0];
  expect(input.questionContext.evaluationSummary).toContain('追问 React.memo');
});

it('已连续追问两次时自动建议换题', async () => {
  const aiExecutor = { assessCandidateAnswer: vi.fn().mockResolvedValue(completeDelivery({ assessment: readyAssessment })) };
  const nextQuestionExecutor = { suggestNextQuestion: vi.fn().mockResolvedValue(completeDelivery(readyNextQuestion)) };
  const useCase = new CandidateAssessmentUseCase({ aiExecutor, nextQuestionExecutor, updateCard: vi.fn().mockResolvedValue(undefined), now: () => 1 });
  await useCase.generate({ session: { id: 's1', metadata: {} }, card: { cardId: 'q1', questionText: '问题', metadata: { candidateAnswerText: '实际回答', questionStrategy: { version: 1, consecutiveFollowUps: 2 } } } });
  expect(nextQuestionExecutor.suggestNextQuestion).toHaveBeenCalledWith(expect.objectContaining({ nextQuestionIntent: 'change_topic' }));
});
