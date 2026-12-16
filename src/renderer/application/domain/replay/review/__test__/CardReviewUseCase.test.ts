import { describe, expect, it, vi } from 'vitest';

import {
  createAiTaskBusinessDelivery,
  type AiTaskBusinessDelivery,
} from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import { createAiTaskDeliveryContext } from 'renderer/application/flows/ai/aiTaskOutcome';
import type { AiTaskBusinessResultHandler } from 'renderer/application/flows/ai/aiTaskDeliveryTypes';
import {
  CardReviewUseCase,
  type CardReviewGenerateResult,
  type CardReviewUseCaseDeps,
} from '../CardReviewUseCase';
import { mergeCardReviewReady } from '../reviewMetadata';
import type { CardReviewResult } from '../types';

/** 构造测试用的统一成功交付对象，模拟公共执行器已经完成 TaskSpec 解释。 */
const createCompleteDelivery = (
  /** 中文：测试任务已经解释出的卡片复盘结果。 */
  result: CardReviewResult,
  /** 中文：测试用的提交上下文；默认使用无条件公共上下文。 */
  context = createAiTaskDeliveryContext()
): AiTaskBusinessDelivery<CardReviewResult> =>
  createAiTaskBusinessDelivery({
    outcome: {
      status: 'complete',
      result,
      terminalReason: 'completed',
    },
    context,
    presentationScope: {
      sessionId: 'session-1',
      taskType: 'replay-card-review',
      target: 'card',
      cardId: 'card-1',
      requestId: 'test-card-review',
    },
  });

/** 将测试结果接到新的业务 Handler 边界，不再模拟 onDeliveryContext 旁路。 */
const executeWithResult = (
  /** 中文：公共 TaskSpec 已解释的卡片复盘结果。 */
  result: CardReviewResult
): CardReviewUseCaseDeps['executeReviewTask'] =>
  vi.fn(
    async (
      /** 中文：测试输入；不参与本单元的结果交付断言。 */
      _input: unknown,
      /** 中文：由 UseCase 负责领域校验和提交的 Handler。 */
      handler: AiTaskBusinessResultHandler<
        CardReviewResult,
        CardReviewGenerateResult
      >
    ) => handler.handle(createCompleteDelivery({ candidateAssessment: { correctness: 'partial', strengths: [], weaknesses: [], gapAnalysis: '需要更多细节', improvementAdvice: [] }, ...result }))
  ) as CardReviewUseCaseDeps['executeReviewTask'];

describe('CardReviewUseCase', () => {
  it('持久化失败时保留已生成复盘并返回唯一未保存终态', async () => {
    const updateCard = vi
      .fn()
      .mockRejectedValue(new Error('card_review_save_failed'));
    const useCase = new CardReviewUseCase({
      executeReviewTask: executeWithResult({
        intent: '考察缓存边界',
        expectedCapabilities: ['React'],
        reviewFocus: '复习缓存',
        priority: 'medium',
      }),
      updateCard,
      now: () => 123,
    });

    const outcome = await useCase.generate({
      sessionId: 'session-1',
      card: {
        cardId: 'card-1',
        interviewId: 'session-1',
        questionText: 'Q',
        summary: 'A',
        createdAt: 1,
        metadata: { candidateAnswerText: '实际回答' },
      },
    });

    expect(outcome).toMatchObject({
      review: {
        status: 'ready',
        intent: '考察缓存边界',
      },
      skipped: false,
      terminalEvent: {
        status: 'persistence_failed',
        hasUsableResult: true,
        persistence: 'failed',
      },
    });
    expect(updateCard).toHaveBeenCalledOnce();
  });

  it('writes ready review metadata after successful AI review', async () => {
    const updateCard = vi.fn().mockResolvedValue(undefined);
    const executeReviewTask = executeWithResult({
      intent: '考察 React 性能优化',
      expectedCapabilities: ['前端性能'],
      candidateAssessment: {
        correctness: 'partial',
        strengths: ['提到缓存'],
        weaknesses: ['混淆 rerender'],
        gapAnalysis: '把 useMemo 误认为阻止组件重新渲染。',
        improvementAdvice: ['补充 React render 触发机制'],
      },
      reviewFocus: '区分计算缓存和渲染控制',
      priority: 'high',
    });
    const useCase = new CardReviewUseCase({
      executeReviewTask,
      updateCard,
      now: () => 123,
    });

    await useCase.generate({
      sessionId: 'session-1',
      card: {
        cardId: 'card-1',
        interviewId: 'session-1',
        questionText: 'useMemo 有什么作用？',
        summary: '缓存计算结果',
        keyPoints: ['依赖变化时重算'],
        explanation: 'useMemo 不阻止组件重新渲染。',
        createdAt: 1,
        metadata: { candidateAnswerText: '可以避免所有重新渲染。' },
      },
    });

    expect(executeReviewTask).toHaveBeenCalledTimes(1);
    expect(updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          review: expect.objectContaining({
            status: 'ready',
            generatedAt: 123,
            priority: 'high',
          }),
        }),
      })
    );
  });

  it('输入在请求期间变化时只写入带有效结果的 stale 终态', async () => {
    const updateCard = vi.fn().mockResolvedValue(undefined);
    const useCase = new CardReviewUseCase({
      executeReviewTask: executeWithResult({
        intent: '考察缓存边界',
        expectedCapabilities: ['前端性能'],
        reviewFocus: '区分缓存和渲染控制',
        priority: 'high',
      }),
      updateCard,
      now: () => 123,
    });
    const isInputCurrent = vi.fn().mockResolvedValue(false);

    const outcome = await useCase.generate({
      sessionId: 'session-1',
      card: {
        cardId: 'card-1',
        interviewId: 'session-1',
        questionText: 'useMemo 有什么作用？',
        summary: '缓存计算结果',
        keyPoints: ['依赖变化时重算'],
        explanation: 'useMemo 不阻止组件重新渲染。',
        createdAt: 1,
        metadata: { candidateAnswerText: '实际回答' },
      },
      isInputCurrent,
    });

    expect(isInputCurrent).toHaveBeenCalledOnce();
    expect(outcome.review).toMatchObject({
      status: 'stale',
      intent: '考察缓存边界',
    });
    expect(updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          review: expect.objectContaining({ status: 'stale' }),
        }),
      })
    );
  });

  it('skips ready review when input hash is unchanged', async () => {
    const executeReviewTask = executeWithResult({
      intent: '考察缓存',
      expectedCapabilities: [],
      reviewFocus: '复习缓存',
      priority: 'medium',
    });
    const updateCard = vi.fn();
    const useCase = new CardReviewUseCase({
      executeReviewTask,
      updateCard,
      now: () => 1,
    });
    const card = {
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: 'Q',
      summary: 'A',
      createdAt: 1,
      metadata: { candidateAnswerText: '实际回答' },
    };
    const first = await useCase.generate({ sessionId: 'session-1', card });
    const reviewedCard = {
      ...card,
      metadata: {
        candidateAnswerText: '实际回答',
        review: {
          ...first.review,
          status: 'ready' as const,
        },
      },
    };

    await useCase.generate({ sessionId: 'session-1', card: reviewedCard });

    expect(executeReviewTask).toHaveBeenCalledTimes(1);
  });

  it('force 重新生成时不会跳过已有的同输入单卡复盘', async () => {
    const updateCard = vi.fn().mockResolvedValue(undefined);
    const executeReviewTask = executeWithResult({
      intent: '考察缓存',
      expectedCapabilities: [],
      reviewFocus: '复习缓存',
      priority: 'medium',
    });
    const useCase = new CardReviewUseCase({
      executeReviewTask,
      updateCard,
      now: () => 1,
    });
    const card = {
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: 'Q',
      summary: 'A',
      createdAt: 1,
      metadata: { candidateAnswerText: '实际回答' },
    };
    const first = await useCase.generate({ sessionId: 'session-1', card });
    const reviewedCard = {
      ...card,
      metadata: {
        candidateAnswerText: '实际回答',
        review: first.review,
      },
    };

    await useCase.generate({
      sessionId: 'session-1',
      card: reviewedCard,
      force: true,
    });

    expect(executeReviewTask).toHaveBeenCalledTimes(2);
  });

  it('已有单卡结果重新生成失败时保留旧结果并记录本次尝试错误', async () => {
    const updateCard = vi.fn().mockResolvedValue(undefined);
    const executeReviewTask = vi.fn(
      async (
        /** 中文：测试用卡片输入；真实输入由 UseCase 生成。 */
        _input: unknown,
        /** 中文：接收统一业务交付对象的单卡结果处理器。 */
        handler: AiTaskBusinessResultHandler<
          CardReviewResult,
          CardReviewGenerateResult
        >
      ) =>
        handler.handle(
          createAiTaskBusinessDelivery({
            outcome: {
              status: 'failed',
              error: new Error('provider_failed'),
            },
            context: createAiTaskDeliveryContext(),
            presentationScope: {
              sessionId: 'session-1',
              taskType: 'replay-card-review',
              target: 'card',
              cardId: 'card-1',
              requestId: 'test-card-review-existing-failed',
            },
          })
        )
    ) as CardReviewUseCaseDeps['executeReviewTask'];
    const previousMetadata = mergeCardReviewReady(
      { source: 'previous', candidateAnswerText: '实际回答' },
      {
        inputHash: 'previous-hash',
        inputCompleteness: 'with_reference',
        result: {
          intent: '旧的考察意图',
          expectedCapabilities: ['旧能力'],
          reviewFocus: '旧复习重点',
          priority: 'high',
        },
        generatedAt: 100,
      }
    );
    const useCase = new CardReviewUseCase({
      executeReviewTask,
      updateCard,
      now: () => 200,
    });

    await useCase.generate({
      sessionId: 'session-1',
      card: {
        cardId: 'card-1',
        interviewId: 'session-1',
        questionText: 'Q',
        summary: 'A',
        createdAt: 1,
        metadata: previousMetadata,
      },
      force: true,
    });

    expect(updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          review: expect.objectContaining({
            status: 'ready',
            intent: '旧的考察意图',
            attempt: expect.objectContaining({
              status: 'error',
              error: expect.objectContaining({
                code: 'provider_error',
                retryable: true,
              }),
            }),
          }),
        }),
      })
    );
  });

  it('does not turn a cancelled AI request into card review error metadata', async () => {
    const updateCard = vi.fn().mockResolvedValue(undefined);
    const cancelled = { code: 'retryable', reason: 'cancelled' };
    const useCase = new CardReviewUseCase({
      executeReviewTask: vi.fn().mockRejectedValue(cancelled) as CardReviewUseCaseDeps['executeReviewTask'],
      updateCard,
      now: () => 1,
    });

    await expect(
      useCase.generate({
        sessionId: 'session-1',
        card: {
          cardId: 'card-1',
          interviewId: 'session-1',
          questionText: 'Q',
          summary: 'A',
          createdAt: 1,
          metadata: { candidateAnswerText: '实际回答' },
        },
      })
    ).rejects.toBe(cancelled);
    expect(updateCard).not.toHaveBeenCalled();
  });

  it('公共交付上下文失效时不写入迟到的单卡复盘结果', async () => {
    const updateCard = vi.fn().mockResolvedValue(undefined);
    const executeReviewTask = vi.fn(
      async (
        _input: unknown,
        handler: AiTaskBusinessResultHandler<
          CardReviewResult,
          CardReviewGenerateResult
        >
      ) => {
        const delivery = createCompleteDelivery({
          intent: '考察缓存',
          expectedCapabilities: ['React'],
          reviewFocus: '复习缓存',
          priority: 'medium',
        }, {
          ...createAiTaskDeliveryContext(),
          runGuardedCommit: vi.fn(async () => false),
        });
        return handler.handle(delivery);
      }
    ) as CardReviewUseCaseDeps['executeReviewTask'];
    const useCase = new CardReviewUseCase({
      executeReviewTask,
      updateCard,
      now: () => 1,
    });

    await expect(
      useCase.generate({
        sessionId: 'session-1',
        card: {
          cardId: 'card-1',
          interviewId: 'session-1',
          questionText: 'Q',
          summary: 'A',
          createdAt: 1,
          metadata: { candidateAnswerText: '回答' },
        },
      })
    ).rejects.toMatchObject({ reason: 'cancelled' });

    expect(updateCard).not.toHaveBeenCalled();
  });

  it('单卡复盘成功结果通过公共受保护提交边界写入', async () => {
    const updateCard = vi.fn().mockResolvedValue(undefined);
    const commit = vi.fn(async (operation: () => boolean | Promise<boolean>) => {
      await operation();
      return true;
    });
    const executeReviewTask = vi.fn(
      async (
        _input: unknown,
        handler: AiTaskBusinessResultHandler<
          CardReviewResult,
          CardReviewGenerateResult
        >
      ) => {
        const delivery = createCompleteDelivery({
          intent: '考察缓存',
          expectedCapabilities: ['React'],
          reviewFocus: '复习缓存',
          priority: 'medium',
        }, {
          ...createAiTaskDeliveryContext(),
          runGuardedCommit: commit,
        });
        return handler.handle(delivery);
      }
    ) as CardReviewUseCaseDeps['executeReviewTask'];
    const useCase = new CardReviewUseCase({
      executeReviewTask,
      updateCard,
      now: () => 1,
    });

    await useCase.generate({
      sessionId: 'session-1',
      card: {
        cardId: 'card-1',
        interviewId: 'session-1',
        questionText: 'Q',
        summary: 'A',
        createdAt: 1,
        metadata: { candidateAnswerText: '回答' },
      },
    });

    expect(commit).toHaveBeenCalledOnce();
    expect(updateCard).toHaveBeenCalledOnce();
  });

  it('writes a safe model-output error instead of the provider message', async () => {
    const updateCard = vi.fn().mockResolvedValue(undefined);
    const executeReviewTask = vi.fn(
      async (
        _input: unknown,
        handler: AiTaskBusinessResultHandler<
          CardReviewResult,
          CardReviewGenerateResult
        >
      ) =>
        handler.handle(
          createAiTaskBusinessDelivery({
            outcome: {
              status: 'failed',
              error: new Error('invalid_replay_card_review'),
            },
            context: createAiTaskDeliveryContext(),
            presentationScope: {
              sessionId: 'session-1',
              taskType: 'replay-card-review',
              target: 'card',
              cardId: 'card-1',
              requestId: 'test-card-review-failed',
            },
          })
        )
    ) as CardReviewUseCaseDeps['executeReviewTask'];
    const useCase = new CardReviewUseCase({
      executeReviewTask,
      updateCard,
      now: () => 1,
    });

    await useCase.generate({
      sessionId: 'session-1',
      card: {
        cardId: 'card-1',
        interviewId: 'session-1',
        questionText: 'Q',
        summary: 'A',
        createdAt: 1,
        metadata: { candidateAnswerText: '实际回答' },
      },
    });

    expect(updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          review: expect.objectContaining({
            error: {
              code: 'invalid_replay_card_review',
              message: '模型未生成有效的单卡复盘，请重试或更换模型。',
              retryable: true,
            },
          }),
        }),
      })
    );
  });

  it('does not mark a candidate review ready when only question metadata is returned', async () => {
    const updateCard = vi.fn().mockResolvedValue(undefined);
    const useCase = new CardReviewUseCase({
      executeReviewTask: executeWithResult({
        candidateAssessment: undefined,
        intent: '评估优化方案理解能力',
        expectedCapabilities: ['识别技术手段'],
        reviewFocus: '补齐实施细节',
        priority: 'high',
      }),
      updateCard,
      now: () => 1,
    });

    await useCase.generate({
      sessionId: 'session-1',
      card: {
        cardId: 'card-1',
        interviewId: 'session-1',
        questionText: '如何优化首屏加载？',
        summary: '通过资源和代码优化降低首屏耗时。',
        createdAt: 1,
        metadata: { candidateAnswerText: '我会做代码分割。' },
      },
    });

    expect(updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          review: expect.objectContaining({
            status: 'error',
            error: expect.objectContaining({
              code: 'invalid_replay_card_review',
              retryable: true,
            }),
          }),
        }),
      })
    );
  });


});

it('没有实际回答时不发起单题复盘', async () => {
  const executeReviewTask = vi.fn();
  const useCase = new CardReviewUseCase({ executeReviewTask, updateCard: vi.fn(), now: () => 1 });
  await expect(useCase.generate({ sessionId: 's1', card: { cardId: 'q1', interviewId: 's1', questionText: '问题', summary: '参考答案', createdAt: 1, metadata: { candidateAnswerText: '  ' } } })).rejects.toThrow('candidate_answer_required');
  expect(executeReviewTask).not.toHaveBeenCalled();
});
