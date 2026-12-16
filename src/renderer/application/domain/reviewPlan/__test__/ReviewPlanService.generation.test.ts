// 复习计划初次确认、方向快照和幂等生成测试。
import { describe, expect, it, vi } from 'vitest';
import type { AiTaskDeliveryContext } from 'renderer/application/flows/ai/aiTaskOutcome';
import { createAiTaskBusinessDelivery } from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import { createTestAiTaskPresentationScope } from 'renderer/application/flows/ai/__test__/createTestAiTaskPresentationScope';
import { bindAiTaskTerminalNotifications } from 'renderer/application/flows/ai/aiTaskTerminalNotification';
import { createAiTaskUserFacingStateRegistry } from 'renderer/application/flows/ai/aiTaskUserFacingState';
import type { ReviewPlanProposal } from 'shared/review-plan/types';
import { ReviewPlanService, type ConfirmReviewDirectionInput } from '../ReviewPlanService';
import {
  createFacade,
  direction,
  proposal,
  proposalDelivery,
  reportTestAiTaskFailure,
} from './reviewPlanServiceTestFixtures';
describe('ReviewPlanService · 初次生成与确认', () => {
  it('计划最终版本保存失败时记录稳定的未保存任务错误码', async () => {
    const state = createFacade();
    state.facade.commitPlanVersion.mockRejectedValueOnce(
      new Error('database unavailable')
    );
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal: vi.fn(async () => proposalDelivery()),
      now: () => 100,
    });

    const handle = await service.startDirectionConfirmation({
      requestId: 'confirm-persistence-failed',
      directionProposalId: direction.id,
      destination: { kind: 'new_plan' },
      cards: [
        {
          cardId: 'card-1',
          questionTitle: '缓存一致性',
          reviewFocus: '失败窗口',
          priority: 'high',
        },
      ],
    });

    await expect(handle.completion).rejects.toThrow('database unavailable');
    await expect(state.facade.getGenerationJob(handle.jobId)).resolves.toMatchObject({
      status: 'failed',
      errorCode: 'review_plan_generation_persistence_failed',
    });
  });

  it('计划最终版本提交后才收口 AI 交付上下文', async () => {
    const state = createFacade();
    const events: string[] = [];
    let commitAccepted = false;
    const deliveryContext: AiTaskDeliveryContext = {
      /** 测试中的请求生命周期；由生成器模拟注入。 */
      lifecycle: undefined,
      /** 测试用的当前性判断。 */
      canCommit: vi.fn(() => true),
      /** 测试用的一次性提交资格。 */
      acceptCommit: vi.fn(() => {
        commitAccepted = true;
        return true;
      }),
      /** 通过公共受保护提交保持业务写入顺序。 */
      runGuardedCommit: vi.fn(async operation => {
        events.push('guarded');
        await operation();
        return true;
      }),
      /** 测试用的提交后回调登记。 */
      registerAfterCommit: vi.fn(),
      /** 记录最终业务提交完成时机。 */
      completeCommit: vi.fn(async (committed?: boolean) => {
        events.push(committed ? 'complete' : 'complete-failed');
        return committed === true && commitAccepted;
      }),
    } satisfies AiTaskDeliveryContext;
    const generateProposal = vi.fn(async (_input: unknown) =>
      createAiTaskBusinessDelivery({
        outcome: {
          status: 'complete',
          result: proposal(),
          terminalReason: 'completed',
        },
        // 中文：顺序测试模拟执行器已绑定的计划生成请求作用域。
        presentationScope: createTestAiTaskPresentationScope({
          sessionId: 'session-1',
          taskType: 'review-plan-generation',
          target: 'plan',
          requestIdPrefix: 'review-plan-generation-order',
        }),
        context: deliveryContext,
      })
    );
    const commitPlanVersion = state.facade.commitPlanVersion.getMockImplementation();
    state.facade.commitPlanVersion.mockImplementation(async input => {
      events.push('persist');
      return commitPlanVersion!(input);
    });
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal,
      now: () => 100,
    });

    const handle = await service.startDirectionConfirmation({
      requestId: 'confirm-delivery-order',
      directionProposalId: direction.id,
      destination: { kind: 'new_plan' },
      cards: [
        {
          cardId: 'card-1',
          questionTitle: '缓存一致性',
          reviewFocus: '失败窗口',
          priority: 'high',
        },
      ],
    });

    await expect(handle.completion).resolves.toBeTruthy();
    expect(events).toEqual(['guarded', 'persist']);
    expect(deliveryContext.runGuardedCommit).toHaveBeenCalledOnce();
    expect(deliveryContext.acceptCommit).not.toHaveBeenCalled();
    expect(generateProposal).toHaveBeenCalledWith(expect.anything());
  });

  it('新计划未填写时长使用按卡量推荐周期，并由阶段排卡推导每日建议分钟数', async () => {
    const state = createFacade();
    const cards = Array.from({ length: 30 }, (_, index) => ({
      cardId: `card-${index + 1}`,
      questionTitle: `题目 ${index + 1}`,
      reviewFocus: '失败窗口',
      priority: 'medium' as const,
    }));
    const generateProposal = vi.fn(async () => proposalDelivery());
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal,
      now: () => 100,
    });

    const handle = await service.startDirectionConfirmation({
      requestId: 'confirm-derived-schedule',
      directionProposalId: direction.id,
      destination: { kind: 'new_plan' },
      cards,
    });

    await expect(handle.completion).resolves.toBeTruthy();
    const committed = state.bundles.get(handle.planId);
    expect(committed?.version).toMatchObject({
      durationDays: 7,
      dailyMinutes: 32,
    });
    expect(generateProposal).toHaveBeenCalledWith(
      expect.objectContaining({ userOverrides: undefined })
    );
  });
  it('先持久化生成任务并返回句柄，不等待 AI 完成', async () => {
    const state = createFacade();
    let release: ((value: ReviewPlanProposal) => void) | undefined;
    const generateProposal = vi.fn(
      () =>
        new Promise<ReturnType<typeof proposalDelivery>>(resolve => {
          release = value => resolve(proposalDelivery(value));
        })
    );
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal,
      now: () => 100,
    });

    const handle = await service.startDirectionConfirmation({
      requestId: 'confirm-start',
      directionProposalId: direction.id,
      destination: { kind: 'new_plan' },
      cards: [
        {
          cardId: 'card-1',
          questionTitle: '缓存一致性',
          reviewFocus: '失败窗口',
          priority: 'high',
        },
      ],
    });

    expect(handle).toMatchObject({
      planId: 'review-plan:confirm-start',
      jobId: 'review-plan-job:confirm-start',
    });
    expect(state.facade.saveGenerationJob).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'queued', attempt: 0 })
    );
    await vi.waitFor(() => expect(generateProposal).toHaveBeenCalledTimes(1));
    release?.(proposal());
    await expect(handle.completion).resolves.toMatchObject({
      plan: { status: 'active' },
    });
  });
  it('手动创建不依赖伪造方向提案并持久化最终方向与选卡快照', async () => {
    const state = createFacade();
    state.facade.getStudyDirectionProposal.mockResolvedValue(null);
    const generateProposal = vi.fn(async () => proposalDelivery());
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal,
      now: () => 100,
    });
    const cards = [
      {
        cardId: 'card-2',
        questionTitle: '消息补偿',
        reviewFocus: '验证闭环',
        priority: 'medium' as const,
      },
    ];
    const directionSnapshot = {
      title: '本轮重点复习',
      reason: '根据本轮有效单卡复盘确定性整理',
      expectedOutcome: '逐题形成完整稳定的回答',
      focusDimensions: ['完整度'],
      priority: 'high' as const,
      provenance: 'deterministic' as const,
    };

    const handle = await service.startDirectionConfirmation({
      requestId: 'confirm-manual',
      destination: { kind: 'new_plan' },
      direction: directionSnapshot,
      directionInputFingerprint: 'review-manual-1',
      cards,
    });
    await handle.completion;

    expect(state.facade.getStudyDirectionProposal).not.toHaveBeenCalled();
    expect(state.facade.saveGenerationJob).toHaveBeenCalledWith(
      expect.objectContaining({
        directionProposalId: undefined,
        direction: directionSnapshot,
        directionInputFingerprint: 'review-manual-1',
        cards,
      })
    );
    expect(generateProposal).toHaveBeenCalledWith(
      expect.objectContaining({
        directionProposalId: undefined,
        direction: expect.objectContaining({
          title: directionSnapshot.title,
          reason: directionSnapshot.reason,
        }),
        evidence: [expect.objectContaining({ questionTitle: '消息补偿' })],
      })
    );
  });
  it.each([
    'provider_not_configured',
    'provider_source_not_selected',
  ] as const)('selection 配置错误 %s 不创建系统兜底并发送设置通知', async code => {
    const state = createFacade();
    const notify = vi.fn();
    const userFacingStateRegistry = createAiTaskUserFacingStateRegistry();
    const disposeNotifications = bindAiTaskTerminalNotifications({
      registry: userFacingStateRegistry,
      notificationCenter: { notify } as any,
    });
    const generateProposal = vi.fn().mockRejectedValue({
      code,
      phase: 'selection',
    });
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal,
      reportFailure: reportTestAiTaskFailure(userFacingStateRegistry),
      now: () => 100,
    });

    const handle = await service.startDirectionConfirmation({
      requestId: `confirm-selection-${code}`,
      directionProposalId: direction.id,
      destination: { kind: 'new_plan' },
      cards: [
        {
          cardId: 'card-1',
          questionTitle: '缓存一致性',
          reviewFocus: '失败窗口',
          priority: 'high',
        },
      ],
    });

    await expect(handle.completion).rejects.toMatchObject({
      code,
      phase: 'selection',
    });
    expect(state.facade.commitPlanVersion).not.toHaveBeenCalled();
    expect(state.artifacts.size).toBe(0);
    expect(await state.facade.getGenerationJob(handle.jobId)).toMatchObject({
      status: 'failed',
      errorCode: code,
    });
    expect(
      userFacingStateRegistry.get({
        taskType: 'review-plan-generation',
        target: 'plan',
        requestId: `confirm-selection-${code}`,
      })
    ).toMatchObject({ status: 'failed', failure: { category: 'configuration' } });
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({
        code,
        action: expect.objectContaining({ id: 'open_settings' }),
      })
    );
    disposeNotifications();
  });
  it('真实 Electron bridge 编码的 selection 错误不创建系统兜底', async () => {
    const state = createFacade();
    const notify = vi.fn();
    const userFacingStateRegistry = createAiTaskUserFacingStateRegistry();
    const disposeNotifications = bindAiTaskTerminalNotifications({
      registry: userFacingStateRegistry,
      notificationCenter: { notify } as any,
    });
    const bridgeError = Object.assign(
      new Error('ai_selection:provider_not_configured'),
      { code: 'ai_selection:provider_not_configured' }
    );
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal: vi.fn().mockRejectedValue(bridgeError),
      reportFailure: reportTestAiTaskFailure(userFacingStateRegistry),
      now: () => 100,
    });

    const handle = await service.startDirectionConfirmation({
      requestId: 'confirm-electron-selection-error',
      directionProposalId: direction.id,
      destination: { kind: 'new_plan' },
      cards: [
        {
          cardId: 'card-1',
          questionTitle: '缓存一致性',
          reviewFocus: '失败窗口',
          priority: 'high',
        },
      ],
    });

    await expect(handle.completion).rejects.toMatchObject({
      code: 'provider_not_configured',
      phase: 'selection',
    });
    expect(state.facade.commitPlanVersion).not.toHaveBeenCalled();
    expect(state.artifacts.size).toBe(0);
    expect(await state.facade.getGenerationJob(handle.jobId)).toMatchObject({
      status: 'failed',
      errorCode: 'provider_not_configured',
    });
    expect(
      userFacingStateRegistry.get({
        taskType: 'review-plan-generation',
        target: 'plan',
        requestId: 'confirm-electron-selection-error',
      })
    ).toMatchObject({ status: 'failed', failure: { category: 'configuration' } });
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'provider_not_configured',
        action: expect.objectContaining({ id: 'open_settings' }),
      })
    );
    disposeNotifications();
  });
  it('确认新计划后独立生成、持久化产物并原子激活首个版本', async () => {
    const state = createFacade();
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal: vi.fn(async () => proposalDelivery()),
      now: () => 100,
      createId: prefix => `${prefix}-1`,
    });

    const result = await service.confirmDirection({
      requestId: 'confirm-1',
      directionProposalId: direction.id,
      destination: { kind: 'new_plan' },
      cards: [
        {
          cardId: 'card-1',
          questionTitle: '缓存一致性',
          reviewFocus: '失败窗口',
          priority: 'high',
          baselineScore: 52,
        },
        {
          cardId: 'card-2',
          questionTitle: '消息补偿',
          reviewFocus: '验证闭环',
          priority: 'medium',
          baselineScore: 64,
        },
      ],
    });

    if (!result) throw new Error('expected_active_plan');
    expect(result.plan.status).toBe('active');
    expect(result.version.versionNumber).toBe(1);
    expect(result.version.proposalArtifactId).toBe(
      'review-plan-artifact:confirm-1:0'
    );
    expect(result.cards.map(item => item.cardId)).toEqual(['card-1', 'card-2']);
    expect(result.cards.map(item => item.baselineScore)).toEqual([52, 64]);
    expect(
      state.artifacts.get('review-plan-artifact:confirm-1:0')?.payload
    ).toMatchObject({
      title: proposal().title,
      stages: expect.arrayContaining([
        expect.objectContaining({ order: 3, title: '迁移验证' }),
      ]),
    });
  });
  it('相同请求标识但选卡输入变化时拒绝返回旧计划版本', async () => {
    const state = createFacade();
    const generateProposal = vi.fn(async () => proposalDelivery());
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal,
      now: () => 100,
    });
    const firstInput = {
      requestId: 'confirm-collision',
      directionProposalId: direction.id,
      destination: { kind: 'new_plan' as const },
      cards: [
        {
          cardId: 'card-1',
          questionTitle: '缓存一致性',
          reviewFocus: '失败窗口',
          priority: 'high' as const,
        },
        {
          cardId: 'card-2',
          questionTitle: '消息补偿',
          reviewFocus: '验证闭环',
          priority: 'medium' as const,
        },
      ],
    };

    await service.confirmDirection(firstInput);
    const collision = await service.startDirectionConfirmation({
      ...firstInput,
      cards: firstInput.cards.slice(0, 1),
    });

    await expect(collision.completion).rejects.toThrow(
      'review_plan_idempotency_conflict'
    );
    expect(generateProposal).toHaveBeenCalledTimes(1);
  });
  it('完全相同的新计划请求幂等恢复时不把已激活计划改回生成中', async () => {
    const state = createFacade();
    const generateProposal = vi.fn(async () => proposalDelivery());
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal,
      now: () => 100,
    });
    const input: ConfirmReviewDirectionInput = {
      requestId: 'confirm-idempotent-new',
      directionProposalId: direction.id,
      destination: { kind: 'new_plan' as const },
      cards: [
        {
          cardId: 'card-1',
          questionTitle: '缓存一致性',
          reviewFocus: '失败窗口',
          priority: 'high' as const,
        },
        {
          cardId: 'card-2',
          questionTitle: '消息补偿',
          reviewFocus: '验证闭环',
          priority: 'medium' as const,
        },
      ],
    };

    const first = await service.confirmDirection(input);
    const second = await service.confirmDirection(input);

    expect(second?.version.id).toBe(first?.version.id);
    expect(state.plans.get(first?.plan.id ?? '')?.status).toBe('active');
    expect(generateProposal).toHaveBeenCalledTimes(1);
  });
});

it('计划提交后准备首个题目语音窗口，语音失败不影响计划生成成功', async () => {
  const state = createFacade();
  const prepareQuestionSpeech = vi.fn(async (_ids: readonly string[]) => { throw new Error('offline'); });
  const service = new ReviewPlanService({ facade: state.facade as any,
    generateProposal: async () => proposalDelivery(), now: () => 100, prepareQuestionSpeech });
  const result = await service.confirmDirection({ requestId: 'speech-warm', directionProposalId: direction.id,
    destination: { kind: 'new_plan' }, cards: [{ cardId: 'card-1', questionTitle: '缓存一致性', reviewFocus: '失败窗口', priority: 'high' }] });
  expect(result).toBeTruthy();
  expect(prepareQuestionSpeech).toHaveBeenCalledWith(['card-1']);
  expect(state.facade.commitPlanVersion.mock.invocationCallOrder[0]).toBeLessThan(prepareQuestionSpeech.mock.invocationCallOrder[0]);
});

it('计划落库后不等待语音即可标记成功', async () => {
  const state = createFacade();
  let release!: () => void;
  const preparing = new Promise<void>(resolve => { release = resolve; });
  const prepareQuestionSpeech = vi.fn(() => preparing);
  const service = new ReviewPlanService({facade: state.facade as any,
    generateProposal: async () => proposalDelivery(), now: () => 100,
    prepareQuestionSpeech});
  const handle = await service.startDirectionConfirmation({requestId: 'speech-pending',
    directionProposalId: direction.id, destination: {kind: 'new_plan'},
    cards: [{cardId: 'card-1', questionTitle: '缓存一致性', reviewFocus: '失败窗口', priority: 'high'}]});
  let completed = false;
  const completion = handle.completion.then(() => {completed = true;});
  try {
    await vi.waitFor(() => expect(completed).toBe(true), {timeout: 200});
    await expect(state.facade.getGenerationJob(handle.jobId)).resolves.toMatchObject({status: 'succeeded'});
    expect(prepareQuestionSpeech).toHaveBeenCalledWith(['card-1']);
  } finally { release(); await completion; }
});
