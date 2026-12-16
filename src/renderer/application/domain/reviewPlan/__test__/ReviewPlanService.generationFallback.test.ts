// 复习计划生成校验失败与系统兜底测试。
import { describe, expect, it, vi } from 'vitest';
import type {
  ReviewPlanProposal,
} from 'shared/review-plan/types';
import { ReviewPlanService } from '../ReviewPlanService';
import { createFacade, direction, failedProposalDelivery, proposal, proposalDelivery } from './reviewPlanServiceTestFixtures';
describe('ReviewPlanService · 生成失败与系统兜底', () => {
  it('关键缺失串行重试一次后保留产物并标记生成失败', async () => {
    const state = createFacade();
    const malformedProposal: ReviewPlanProposal = {
      ...proposal(),
      stages: proposal().stages.map((stage, index) =>
        index === 0 ? { ...stage, title: ' ', objective: ' ' } : stage
      ),
    };
    const generateProposal = vi.fn(async () => proposalDelivery(malformedProposal));
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal,
      now: () => 100,
      createId: prefix => `${prefix}-${generateProposal.mock.calls.length + 1}`,
    });

    const result = await service.confirmDirection({
      requestId: 'confirm-failed',
      directionProposalId: direction.id,
      destination: { kind: 'new_plan' },
      cards: [{ cardId: 'card-1', questionTitle: '缓存一致性', reviewFocus: '失败窗口', priority: 'high' }],
    });

    expect(generateProposal).toHaveBeenCalledTimes(2);
    expect(generateProposal).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        repairRequirements: expect.arrayContaining(['训练阶段']),
        previousProposal: expect.objectContaining({ title: '失败恢复训练' }),
      })
    );
    expect(result?.version.createdBy).toBe('system');
    expect([...state.plans.values()][0]?.status).toBe('active');
    expect(state.artifacts.size).toBe(3);
    expect(state.facade.saveGenerationJob).toHaveBeenLastCalledWith(
      expect.objectContaining({
        status: 'succeeded',
        resultMode: 'system_fallback',
        warningCode: 'review_plan_ai_generation_fallback',
      })
    );
  });
  it('repair 阶段 AI rejection 时仍只创建一次系统兜底并提交', async () => {
    const state = createFacade();
    const malformedProposal: ReviewPlanProposal = {
      ...proposal(),
      stages: proposal().stages.map((stage, index) =>
        index === 0 ? { ...stage, title: ' ', objective: ' ' } : stage
      ),
    };
    const generateProposal = vi
      .fn()
      .mockResolvedValueOnce(proposalDelivery(malformedProposal))
      .mockResolvedValueOnce(
        failedProposalDelivery(new Error('repair_provider_failed'))
      );
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal,
      now: () => 100,
    });

    const result = await service.confirmDirection({
      requestId: 'confirm-repair-rejection-fallback',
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

    expect(generateProposal).toHaveBeenCalledTimes(2);
    expect(result?.version.createdBy).toBe('system');
    expect(result?.plan.status).toBe('active');
    expect(state.artifacts.size).toBe(2);
    expect(
      await state.facade.getGenerationJob(
        'review-plan-job:confirm-repair-rejection-fallback'
      )
    ).toMatchObject({
      status: 'succeeded',
      resultMode: 'system_fallback',
      warningCode: 'review_plan_ai_generation_fallback',
    });
  });
  it('校验依赖异常时将任务和新计划收敛为失败而不是悬挂', async () => {
    const state = createFacade();
    const generateProposal = vi.fn(async () => proposalDelivery());
    state.facade.getArtifact.mockRejectedValueOnce(
      new Error('artifact_read_failed')
    );
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal,
      now: () => 100,
    });

    const handle = await service.startDirectionConfirmation({
      requestId: 'confirm-validation-error',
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

    await expect(handle.completion).rejects.toThrow('artifact_read_failed');
    expect(state.plans.get(handle.planId)?.status).toBe('generation_failed');
    expect(state.facade.saveGenerationJob).toHaveBeenLastCalledWith(
      expect.objectContaining({
        id: handle.jobId,
        status: 'failed',
      })
    );
  });
  it('有效但非满分的计划保留真实完整度而不是被成功状态覆盖为100', async () => {
    const state = createFacade();
    state.facade.getStudyDirectionProposal.mockResolvedValue({
      ...direction,
      suggestion: {
        ...direction.suggestion,
        reason: '',
      },
    });
    const generateProposal = vi.fn(async () =>
      proposalDelivery({ ...proposal(), rationale: '' })
    );
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal,
      now: () => 100,
    });

    const handle = await service.startDirectionConfirmation({
      requestId: 'confirm-partial-completeness',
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
    await expect(handle.completion).resolves.toMatchObject({
      plan: { status: 'active' },
    });

    const savedJob = state.facade.saveGenerationJob.mock.calls.at(-1)?.[0];
    expect(savedJob.completenessPercentage).toBeLessThan(100);
    expect(savedJob.missingLabels).toContain('训练依据');
  });
  it('初次新计划的 AI 请求失败时创建可执行系统兜底并保留全部确认卡', async () => {
    const state = createFacade();
    const generateProposal = vi.fn().mockResolvedValue(
      failedProposalDelivery({
        code: 'provider_not_configured',
        phase: 'provider_call',
      })
    );
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal,
      now: () => 100,
    });

    const result = await service.confirmDirection({
      requestId: 'confirm-fallback-request',
      directionProposalId: direction.id,
      destination: { kind: 'new_plan' },
      cards: [
        {
          cardId: 'card-1',
          questionTitle: '缓存一致性',
          reviewFocus: '失败窗口',
          priority: 'high',
        },
        {
          cardId: 'card-2',
          questionTitle: '消息补偿',
          reviewFocus: '验证闭环',
          priority: 'medium',
        },
      ],
    });

    expect(result).toMatchObject({
      plan: { status: 'active' },
      version: { createdBy: 'system' },
    });
    expect(result?.cards.map(card => card.cardId)).toEqual([
      'card-1',
      'card-2',
    ]);
    const savedJob = await state.facade.getGenerationJob(
      'review-plan-job:confirm-fallback-request'
    );
    expect(savedJob).toMatchObject({
      status: 'succeeded',
      resultMode: 'system_fallback',
      warningCode: 'review_plan_ai_generation_fallback',
    });
    const artifact = [...state.artifacts.values()][0];
    expect(artifact?.payload).toMatchObject({ newCardIntents: [] });
    expect(generateProposal).toHaveBeenCalledTimes(1);
  });
  it('初次新计划的 AI 结构化解析失败时同样创建系统兜底', async () => {
    const state = createFacade();
    const generateProposal = vi
      .fn()
      .mockResolvedValue(
        failedProposalDelivery(new Error('review_plan_parse_failed'))
      );
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal,
      now: () => 100,
    });

    const result = await service.confirmDirection({
      requestId: 'confirm-fallback-parse',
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

    expect(result?.version.createdBy).toBe('system');
    expect(
      await state.facade.getGenerationJob('review-plan-job:confirm-fallback-parse')
    ).toMatchObject({
      status: 'succeeded',
      resultMode: 'system_fallback',
      warningCode: 'review_plan_ai_generation_fallback',
    });
  });
  it('系统兜底产物保存失败时不会报告成功或循环兜底', async () => {
    const state = createFacade();
    state.facade.saveArtifact.mockRejectedValueOnce(
      new Error('fallback_artifact_save_failed')
    );
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal: vi.fn(async () => {
        throw new Error('provider_request_failed');
      }),
      now: () => 100,
    });

    const handle = await service.startDirectionConfirmation({
      requestId: 'confirm-fallback-save-failed',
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

    await expect(handle.completion).rejects.toThrow(
      'fallback_artifact_save_failed'
    );
    expect(await state.facade.getGenerationJob(handle.jobId)).toMatchObject({
      status: 'failed',
    });
    expect(state.facade.saveArtifact).toHaveBeenCalledTimes(1);
  });
});
