// 复习计划阶段骨架、策略编译和正常 AI 产物测试。
import { describe, expect, it, vi } from 'vitest';
import type {
  ReviewPlanProposal,
} from 'shared/review-plan/types';
import { ReviewPlanService } from '../ReviewPlanService';
import { createFacade, direction, proposal, proposalDelivery } from './reviewPlanServiceTestFixtures';
describe('ReviewPlanService · 生成策略与正常产物', () => {
  it('按 AI 明确给出的阶段顺序持久化新卡意图', async () => {
    const state = createFacade();
    const proposalWithIntent: ReviewPlanProposal = {
      ...proposal(),
      newCardIntents: [
        {
          stageOrder: 2,
          topic: '补偿机制对比',
          reason: '现有卡片没有覆盖不同补偿方式的边界',
          difficulty: 'intermediate',
          evaluationFocus: ['适用条件', '失败兜底'],
          suggestedCount: 1,
        },
      ],
    };
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal: vi.fn(async () => proposalDelivery(proposalWithIntent)),
      now: () => 100,
    });

    const result = await service.confirmDirection({
      requestId: 'confirm-new-card-stage',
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

    expect(result?.newCardIntents[0]?.stageId).toBe(
      'review-plan-stage:confirm-new-card-stage:2'
    );
  });
  it('用系统策略补齐机械规则与全部卡片归属后直接提交计划', async () => {
    const state = createFacade();
    const incompleteProposal: ReviewPlanProposal = {
      ...proposal(),
      stages: [
        {
          order: 1,
          title: '失败边界',
          objective: '识别失败窗口',
          focusAreas: ['完整度'],
          relatedEvidenceIds: ['Q1', 'Q2'],
          successCriteria: [{ type: 'card_coverage', rate: 1 }],
        },
      ],
      cardAssignments: [],
    };
    const generateProposal = vi.fn(async () => proposalDelivery(incompleteProposal));
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal,
      now: () => 100,
    });

    const result = await service.confirmDirection({
      requestId: 'confirm-policy-normalization',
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

    expect(generateProposal).toHaveBeenCalledTimes(1);
    expect(result?.cards.map(card => card.cardId)).toEqual([
      'card-1',
      'card-2',
    ]);
    expect(result?.stages[0]?.policy).toMatchObject({
      template: 'baseline',
      provenance: 'system_policy',
      scope: 'all_cards',
    });
  });
  it('新策略阶段只把 AI successCriteria 保留在产物中而不作为执行规则', async () => {
    const state = createFacade();
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal: vi.fn(async () => proposalDelivery()),
      now: () => 100,
    });

    const result = await service.confirmDirection({
      requestId: 'confirm-policy-source-of-truth',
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

    expect(result?.version.successCriteria).toEqual([]);
    expect(result?.stages.every(stage => stage.successCriteria.length === 0)).toBe(
      true
    );
    const artifact = [...state.artifacts.values()][0];
    expect((artifact?.payload as ReviewPlanProposal).stages[1]?.successCriteria).toEqual(
      proposal().stages[1]?.successCriteria
    );
  });
  it('生成前传入程序阶段骨架，并将所有确认卡片只持久化一次', async () => {
    const state = createFacade();
    let capturedInput: any;
    const generateProposal = vi.fn(async (input: any) => {
      capturedInput = input;
      return proposalDelivery({ ...proposal(), cardAssignments: [] });
    });
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal,
      now: () => 100,
    });

    const result = await service.confirmDirection({
      requestId: 'confirm-stage-policy-service',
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
        {
          cardId: 'card-3',
          questionTitle: '限流降级',
          reviewFocus: '边界条件',
          priority: 'low',
        },
      ],
      userOverrides: { durationDays: 7, dailyMinutes: 30 },
    });

    expect(result).not.toBeNull();
    expect(capturedInput.stageSkeleton).toEqual([
      expect.objectContaining({ order: 1, template: 'baseline' }),
      expect.objectContaining({ order: 2, template: 'stabilize' }),
      expect.objectContaining({ order: 3, template: 'transfer' }),
    ]);
    expect(result?.stages).toHaveLength(3);
    expect(result?.stages.map(stage => stage.policy?.template)).toEqual([
      'baseline',
      'stabilize',
      'transfer',
    ]);
    expect(result?.cards.map(card => card.cardId)).toEqual([
      'card-1',
      'card-2',
      'card-3',
    ]);
    expect(new Set(result?.cards.map(card => card.cardId)).size).toBe(3);
    expect(result?.version.durationDays).toBe(7);
    expect(result?.version.dailyMinutes).toBe(4);
  });
  it('阶段摘要使用真实 coverage 并明确 transfer 的到期完成门控', async () => {
    const state = createFacade();
    let capturedInput: any;
    const generateProposal = vi.fn(async (input: any) => {
      capturedInput = input;
      return proposalDelivery({ ...proposal(), cardAssignments: [] });
    });
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal,
      now: () => 100,
    });

    await service.confirmDirection({
      requestId: 'confirm-stage-policy-summary',
      directionProposalId: direction.id,
      destination: { kind: 'new_plan' },
      cards: Array.from({ length: 11 }, (_, index) => ({
        cardId: `card-${index + 1}`,
        questionTitle: `问题 ${index + 1}`,
        reviewFocus: '验证闭环',
        priority: 'medium' as const,
      })),
    });

    expect(capturedInput.stageSkeleton).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          order: 1,
          policySummary: expect.stringContaining('有效覆盖率至少 80%'),
        }),
        expect.objectContaining({
          template: 'transfer',
          policySummary: expect.stringContaining('到期卡完成率达到100%'),
        }),
      ])
    );

    const smallState = createFacade();
    let smallCapturedInput: any;
    const smallGenerateProposal = vi.fn(async (input: any) => {
      smallCapturedInput = input;
      return proposalDelivery({ ...proposal(), cardAssignments: [] });
    });
    const smallService = new ReviewPlanService({
      facade: smallState.facade as any,
      generateProposal: smallGenerateProposal,
      now: () => 100,
    });
    await smallService.confirmDirection({
      requestId: 'confirm-stage-policy-summary-small',
      directionProposalId: direction.id,
      destination: { kind: 'new_plan' },
      cards: Array.from({ length: 10 }, (_, index) => ({
        cardId: `small-card-${index + 1}`,
        questionTitle: `小问题 ${index + 1}`,
        reviewFocus: '验证闭环',
        priority: 'medium' as const,
      })),
    });

    expect(
      smallCapturedInput.stageSkeleton.find(
        (stage: { template: string }) => stage.template === 'baseline'
      ).policySummary
    ).toContain('有效覆盖率至少 100%');
  });
  it('AI 正常成功时标记 ai_generated 并由 AI 创建版本', async () => {
    const state = createFacade();
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal: vi.fn(async () => proposalDelivery()),
      now: () => 100,
    });

    const result = await service.confirmDirection({
      requestId: 'confirm-ai-result-mode',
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

    expect(result?.version.createdBy).toBe('ai');
    expect(
      await state.facade.getGenerationJob('review-plan-job:confirm-ai-result-mode')
    ).toMatchObject({ status: 'succeeded', resultMode: 'ai_generated' });
  });
});
