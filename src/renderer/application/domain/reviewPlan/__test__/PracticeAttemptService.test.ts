// 专注复习 Attempt 服务必须持久化草稿、复用单卡复盘并完成一次练习。
import { describe, expect, it, vi } from 'vitest';
import type {
  PracticeAttempt,
  ReviewPlanArtifact,
  ReviewPracticeCard,
} from 'shared/review-plan/types';
import { PracticeAttemptService } from '../PracticeAttemptService';
import type { PracticeAttemptReviewResult } from '../PracticeAttemptService';
import type { CardReviewResult } from '../../replay/review/types';
import type { CardReviewInput } from '../../replay/review/types';
import type { AiTaskBusinessResultHandler } from 'renderer/application/flows/ai/aiTaskDeliveryTypes';
import {
  createAiTaskBusinessDelivery,
  type AiTaskBusinessDelivery,
} from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import { createTestAiTaskPresentationScope } from 'renderer/application/flows/ai/__test__/createTestAiTaskPresentationScope';

/** 创建专注复习测试使用的完整 AI 业务交付对象。 */
const createCompleteDelivery = (
  /** 中文：模拟 TaskSpec 已经解释出的卡片复盘结果。 */
  result: CardReviewResult
): AiTaskBusinessDelivery<CardReviewResult> =>
  createAiTaskBusinessDelivery({
    outcome: {
      status: 'complete',
      result,
      terminalReason: 'completed',
    },
    // 中文：直接构造 Delivery 的测试必须提供真实形状的请求作用域。
    presentationScope: createTestAiTaskPresentationScope({
      sessionId: 'session-1',
      taskType: 'replay-card-review',
      target: 'card',
      cardId: 'card-1',
      requestIdPrefix: 'practice-attempt',
    }),
    context: {
      canCommit: vi.fn(() => true),
      acceptCommit: vi.fn(() => true),
      runGuardedCommit: vi.fn(async operation => operation()),
      registerAfterCommit: vi.fn(),
      completeCommit: vi.fn(async committed => committed !== false),
    },
  });

const card: ReviewPracticeCard = {
  cardId: 'card-1',
  sourceSessionId: 'session-1',
  questionText: '如何保证缓存一致性？',
  summary: '先确定一致性目标。',
  keyPoints: ['提交后可靠删除缓存。'],
  explanation: '说明失败补偿和幂等。',
  metadata: {},
  contentVersion: 3,
};

const createDeps = () => {
  const attempts: PracticeAttempt[] = [];
  const artifacts: ReviewPlanArtifact[] = [];
  const executeCardReview = vi.fn(
    async (
      /** 中文：复用生产单卡复盘的完整输入。 */
      _input: CardReviewInput,
      /** 中文：Attempt 业务层唯一结果交付 Handler。 */
      handler: AiTaskBusinessResultHandler<
        CardReviewResult,
        PracticeAttemptReviewResult
      >
    ): Promise<PracticeAttemptReviewResult> =>
      handler.handle(
        createCompleteDelivery({
          intent: '考察一致性闭环',
          expectedCapabilities: ['并发控制'],
          reviewFocus: '补齐失败补偿',
          overall: { summary: '方向正确，但失败闭环不足。' },
        })
      )
  );
  return {
    attempts,
    artifacts,
    deps: {
      listPracticeAttempts: vi.fn(async () => attempts),
      savePracticeAttempt: vi.fn(async (value: PracticeAttempt) => {
        const index = attempts.findIndex(item => item.id === value.id);
        if (index >= 0) attempts[index] = value;
        else attempts.push(value);
        return value;
      }),
      saveArtifact: vi.fn(async (value: ReviewPlanArtifact) => {
        artifacts.push(value);
        return value;
      }),
      cancelAiRequest: vi.fn(),
      executeCardReview,
      resolveCardReviewIntensity: vi.fn(async () => 'intensive' as const),
      listCardMemoryStates: vi.fn(async () => []),
      saveCardMemoryState: vi.fn(async value => value),
      commitPracticeReview: vi.fn(async ({ attempt }: any) => attempt),
      now: vi.fn(() => 1000),
      createId: vi.fn((prefix: string) => `${prefix}-1`),
    },
  };
};

describe('PracticeAttemptService', () => {
  it('为同一卡片和计划恢复已有草稿并保存最新回答', async () => {
    const { deps, attempts } = createDeps();
    attempts.push({
      id: 'draft-existing',
      cardId: card.cardId,
      planId: 'plan-1',
      answerText: '旧草稿',
      audioBindings: [],
      cardSnapshot: {
        cardId: card.cardId,
        contentVersion: 3,
        questionText: card.questionText,
        capturedAt: 900,
      },
      status: 'draft',
      startedAt: 900,
    });
    const service = new PracticeAttemptService(deps);

    const draft = await service.openDraft({ card, planId: 'plan-1' });
    const saved = await service.saveAnswer(draft, '用户刚刚编辑的回答');

    expect(draft.id).toBe('draft-existing');
    expect(saved.answerText).toBe('用户刚刚编辑的回答');
    expect(deps.savePracticeAttempt).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'draft-existing', status: 'draft' })
    );
  });

  it('生成复盘时复用单卡输入并把结构化结果绑定到 Attempt', async () => {
    const { deps, artifacts } = createDeps();
    const service = new PracticeAttemptService(deps);
    const draft = await service.openDraft({ card, planId: 'plan-1' });
    const answered = await service.saveAnswer(draft, '我会先更新数据库。');

    const result = await service.generateReview({ attempt: answered, card });

    expect(deps.executeCardReview).toHaveBeenCalledWith(
      expect.objectContaining({
        cardId: card.cardId,
        candidateAnswerText: '我会先更新数据库。',
        inputCompleteness: 'with_candidate_answer',
      }),
      { handle: expect.any(Function) }
    );
    expect(artifacts[0]).toMatchObject({ kind: 'attempt_review' });
    expect(result.attempt.aiReviewArtifactId).toBe(artifacts[0]?.id);
    expect(result.review.status).toBe('ready');
  });

  it('专注复习的最终产物写入通过公共受保护提交边界', async () => {
    const { deps, artifacts } = createDeps();
    const acceptCommit = vi.fn().mockReturnValue(true);
    const runGuardedCommit = vi.fn(async (operation: () => boolean | Promise<boolean>) => {
      await operation();
      return true;
    });
    deps.executeCardReview.mockImplementationOnce(
      async (
        /** 中文：测试用的单卡复盘输入。 */
        _input: CardReviewInput,
        /** 中文：测试用的 Attempt 业务结果 Handler。 */
        handler: AiTaskBusinessResultHandler<
          CardReviewResult,
          PracticeAttemptReviewResult
        >
      ) =>
        handler.handle(
          createAiTaskBusinessDelivery({
            outcome: {
              status: 'complete',
              result: {
                intent: '考察一致性闭环',
                expectedCapabilities: ['并发控制'],
                reviewFocus: '补齐失败补偿',
                overall: { summary: '方向正确，但失败闭环不足。' },
              },
              terminalReason: 'completed',
            },
            // 中文：集成夹具同样模拟公共执行器已经绑定的请求作用域。
            presentationScope: createTestAiTaskPresentationScope({
              sessionId: 'session-1',
              taskType: 'replay-card-review',
              target: 'card',
              cardId: 'card-1',
              requestIdPrefix: 'practice-attempt',
            }),
            context: {
              canCommit: vi.fn().mockReturnValue(true),
              acceptCommit,
              runGuardedCommit,
              registerAfterCommit: vi.fn(),
              completeCommit: vi.fn().mockResolvedValue(true),
            },
          })
        )
    );
    const service = new PracticeAttemptService(deps);
    const draft = await service.openDraft({ card, planId: 'plan-1' });
    const answered = await service.saveAnswer(draft, '我会先更新数据库。');

    const result = await service.generateReview({ attempt: answered, card });

    expect(result.attempt.aiReviewArtifactId).toBe(artifacts[0]?.id);
    expect(runGuardedCommit).toHaveBeenCalledOnce();
    expect(acceptCommit).not.toHaveBeenCalled();
  });

  it('复盘结果写入失败时保留有效结果并返回未保存终态', async () => {
    const { deps } = createDeps();
    const persistenceError = new Error('复盘产物写入失败');
    deps.saveArtifact.mockRejectedValue(persistenceError);
    const service = new PracticeAttemptService(deps);
    const draft = await service.openDraft({ card, planId: 'plan-1' });
    const answered = await service.saveAnswer(draft, '我会先更新数据库。');

    const result = await service.generateReview({ attempt: answered, card });
    const terminalResult = result as PracticeAttemptReviewResult & {
      /** 中文：公共未保存终态，供页面保留本地有效复盘结果。 */
      terminalEvent?: {
        /** 中文：公共终态名称。 */
        status: string;
        /** 中文：是否存在可展示的领域结果。 */
        hasUsableResult: boolean;
        /** 中文：本次持久化的最终状态。 */
        persistence: string;
      };
    };

    expect(result.attempt.id).toBe(answered.id);
    expect(result.review.status).toBe('ready');
    expect(terminalResult.terminalEvent).toMatchObject({
      status: 'persistence_failed',
      hasUsableResult: true,
      persistence: 'failed',
    });
  });

  it('取消生成中的复盘会中止请求且迟到结果不会保存复盘产物', async () => {
    const { deps, artifacts } = createDeps();
    let resolveReview: ((value: AiTaskBusinessDelivery<CardReviewResult>) => void) | undefined;
    deps.executeCardReview = vi.fn(
      (
        /** 中文：测试用的单卡复盘输入。 */
        _input: CardReviewInput,
        /** 中文：测试用的 Attempt 业务结果 Handler。 */
        handler: AiTaskBusinessResultHandler<
          CardReviewResult,
          PracticeAttemptReviewResult
        >
      ): Promise<PracticeAttemptReviewResult> =>
        new Promise<PracticeAttemptReviewResult>((resolve, reject) => {
          resolveReview = delivery => {
            void Promise.resolve(handler.handle(delivery)).then(resolve, reject);
          };
        })
    );
    const service = new PracticeAttemptService(deps);
    const draft = await service.openDraft({ card, planId: 'plan-1' });
    const answered = await service.saveAnswer(draft, '我会先更新数据库。');
    const generation = service.generateReview({ attempt: answered, card });

    await vi.waitFor(() =>
      expect(deps.executeCardReview).toHaveBeenCalledTimes(1)
    );
    service.cancelReview(card.cardId);
    expect(deps.cancelAiRequest).toHaveBeenCalledWith(
      'replay-card-review:session:session-1:card:card-1'
    );

    resolveReview?.(createCompleteDelivery({
      intent: '考察一致性闭环',
      expectedCapabilities: ['并发控制'],
      reviewFocus: '补齐失败补偿',
      priority: 'high',
      overall: { summary: '迟到结果不应写入。' },
    }));

    await expect(generation).rejects.toMatchObject({
      reason: 'cancelled',
    });
    expect(artifacts).toHaveLength(0);
  });

  it('候选回答存在但模型只返回题目元数据时保存可重试错误而不是 ready', async () => {
    const { deps } = createDeps();
    deps.executeCardReview = vi.fn(async (_input, handler) =>
      handler.handle(
        createCompleteDelivery({
          intent: '评估优化方案理解能力',
          expectedCapabilities: ['识别技术手段'],
          reviewFocus: '补齐实施细节',
          priority: 'high' as const,
        })
      )
    );
    const service = new PracticeAttemptService(deps);
    const draft = await service.openDraft({ card, planId: 'plan-1' });
    const answered = await service.saveAnswer(draft, '我会先更新数据库。');

    const result = await service.generateReview({ attempt: answered, card });

    expect(result.review.status).toBe('error');
    expect(result.review.error).toMatchObject({
      code: 'invalid_replay_card_review',
      retryable: true,
    });
  });

  it('没有有效回答文字时拒绝发起 AI 复盘请求', async () => {
    const { deps } = createDeps();
    const service = new PracticeAttemptService(deps);
    const draft = await service.openDraft({ card, planId: 'plan-1' });

    await expect(
      service.generateReview({ attempt: { ...draft, answerText: '   ' }, card })
    ).rejects.toThrow('practice_answer_required');
    expect(deps.executeCardReview).not.toHaveBeenCalled();
  });

  it('稍后再答只放弃当前草稿，不产生 FSRS 状态迁移', async () => {
    const { deps } = createDeps();
    const service = new PracticeAttemptService(deps);
    const draft = await service.openDraft({ card, planId: 'plan-1' });

    const abandoned = await service.abandon(draft);

    expect(abandoned).toMatchObject({ status: 'abandoned' });
    expect(deps.savePracticeAttempt).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: draft.id, status: 'abandoned' })
    );
    expect(deps.commitPracticeReview).not.toHaveBeenCalled();
    expect(deps.listCardMemoryStates).not.toHaveBeenCalled();
  });

  it('完成练习时原子提交 Attempt、FSRS 状态和迁移日志', async () => {
    const { deps } = createDeps();
    const service = new PracticeAttemptService(deps);
    const draft = await service.openDraft({ card, planId: 'plan-1' });

    const completed = await service.complete(draft, 'good');

    expect(completed).toMatchObject({
      status: 'completed',
      selfRating: 'good',
      completedAt: 1000,
    });
    expect(deps.commitPracticeReview).toHaveBeenCalledWith(
      expect.objectContaining({
        attempt: expect.objectContaining({
          status: 'completed',
          selfRating: 'good',
        }),
        memoryState: expect.objectContaining({
          cardId: 'card-1',
          repetitions: 1,
          scheduledDays: 3,
        }),
        reviewLog: expect.objectContaining({
          attemptId: 'practice-attempt-1',
          rating: 'good',
        }),
        expectedMemoryVersion: 0,
      })
    );
    expect(deps.saveCardMemoryState).not.toHaveBeenCalled();
    expect(deps.resolveCardReviewIntensity).toHaveBeenCalledWith('card-1');
  });

  it('额外强化独立建草稿且完成后不推进正式 FSRS 排期', async () => {
    const { deps, attempts } = createDeps();
    attempts.push({
      id: 'scheduled-draft',
      cardId: card.cardId,
      planId: 'plan-1',
      practiceMode: 'scheduled',
      answerText: '正式复习草稿',
      audioBindings: [],
      cardSnapshot: {
        cardId: card.cardId,
        contentVersion: 3,
        questionText: card.questionText,
        capturedAt: 900,
      },
      status: 'draft',
      startedAt: 900,
    });
    const service = new PracticeAttemptService(deps);

    const reinforcement = await service.openDraft({
      card,
      planId: 'plan-1',
      practiceMode: 'reinforcement',
    });
    const completed = await service.complete(reinforcement, 'hard');

    expect(reinforcement).toMatchObject({
      practiceMode: 'reinforcement',
      status: 'draft',
    });
    expect(reinforcement.id).not.toBe('scheduled-draft');
    expect(completed).toMatchObject({
      practiceMode: 'reinforcement',
      status: 'completed',
      selfRating: 'hard',
    });
    expect(deps.savePracticeAttempt).toHaveBeenLastCalledWith(
      expect.objectContaining({
        practiceMode: 'reinforcement',
        status: 'completed',
      })
    );
    expect(deps.commitPracticeReview).not.toHaveBeenCalled();
    expect(deps.listCardMemoryStates).not.toHaveBeenCalled();
    expect(deps.resolveCardReviewIntensity).not.toHaveBeenCalled();
  });

  it('模拟考试完成只保存 Attempt，不推进 FSRS', async () => {
    const { deps } = createDeps();
    const service = new PracticeAttemptService(deps);
    const examDraft = await service.openDraft({
      card,
      planId: 'plan-1',
      planVersionId: 'version-1',
      practiceMode: 'exam',
    });

    const completed = await service.complete(examDraft, 'good');

    expect(completed).toMatchObject({
      practiceMode: 'exam',
      status: 'completed',
      selfRating: 'good',
    });
    expect(deps.savePracticeAttempt).toHaveBeenLastCalledWith(
      expect.objectContaining({ practiceMode: 'exam', status: 'completed' })
    );
    expect(deps.commitPracticeReview).not.toHaveBeenCalled();
    expect(deps.listCardMemoryStates).not.toHaveBeenCalled();
    expect(deps.resolveCardReviewIntensity).not.toHaveBeenCalled();
  });

  it('巩固练习完成只保存今日记录，不推进 FSRS', async () => {
    const { deps } = createDeps();
    const service = new PracticeAttemptService(deps);
    const consolidationDraft = await service.openDraft({
      card,
      planId: 'plan-1',
      planVersionId: 'version-1',
      practiceMode: 'consolidation',
    });

    const completed = await service.complete(consolidationDraft, 'again');

    expect(completed).toMatchObject({
      practiceMode: 'consolidation',
      status: 'completed',
      selfRating: 'again',
    });
    expect(deps.savePracticeAttempt).toHaveBeenLastCalledWith(
      expect.objectContaining({
        practiceMode: 'consolidation',
        status: 'completed',
      })
    );
    expect(deps.commitPracticeReview).not.toHaveBeenCalled();
    expect(deps.listCardMemoryStates).not.toHaveBeenCalled();
    expect(deps.resolveCardReviewIntensity).not.toHaveBeenCalled();
  });

  it('把语音识别文字和音频证据同时合并进当前草稿', async () => {
    const { deps } = createDeps();
    const service = new PracticeAttemptService(deps);
    const draft = await service.openDraft({ card, planId: 'plan-1' });

    const saved = await service.appendSpeech(draft, {
      text: '语音识别回答',
      bindings: [
        {
          segmentId: 'segment-1',
          storageRef: '/tmp/answer.wav',
          durationSec: 8,
          effectiveSpeechSec: 7,
          capturedAt: 1000,
          boundAt: 1000,
          providerId: 'tencent-asr',
        },
      ],
    });

    expect(saved.answerText).toBe('语音识别回答');
    expect(saved.audioBindings).toHaveLength(1);
  });

  it('提交识别时按 segmentId 更新已经保存的音频证据', async () => {
    const { deps } = createDeps();
    const service = new PracticeAttemptService(deps);
    const draft = await service.openDraft({ card, planId: 'plan-1' });
    const captured = await service.appendSpeech(draft, {
      text: '',
      bindings: [
        {
          segmentId: 'segment-1',
          storageRef: '/tmp/answer.wav',
          durationSec: 8,
          effectiveSpeechSec: 7,
          capturedAt: 1000,
          boundAt: 1000,
          providerId: 'tencent-asr',
        },
      ],
    });

    const transcribed = await service.appendSpeech(captured, {
      text: '识别完成的回答',
      bindings: [
        {
          segmentId: 'segment-1',
          storageRef: '/tmp/answer.wav',
          durationSec: 8,
          effectiveSpeechSec: 7,
          capturedAt: 1000,
          boundAt: 1000,
          providerId: 'tencent-asr',
          transcriptionText: '识别完成的回答',
          transcriptionAppliedAt: 1100,
        },
      ],
    });

    expect(transcribed.audioBindings).toEqual([
      expect.objectContaining({
        segmentId: 'segment-1',
        transcriptionText: '识别完成的回答',
        transcriptionAppliedAt: 1100,
      }),
    ]);
    expect(transcribed.answerText).toBe('识别完成的回答');
  });

  it('提交识别时发现相同文字已经存在则不重复写入', async () => {
    const { deps } = createDeps();
    const service = new PracticeAttemptService(deps);
    const draft = await service.openDraft({ card, planId: 'plan-1' });
    const existing = {
      ...draft,
      answerText: '已有手动回答\n识别完成的回答',
    };

    const transcribed = await service.appendSpeech(existing, {
      text: '识别完成的回答',
      bindings: [],
    });

    expect(transcribed.answerText).toBe('已有手动回答\n识别完成的回答');
  });
});
