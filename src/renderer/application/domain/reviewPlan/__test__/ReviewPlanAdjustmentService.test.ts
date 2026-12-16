// 计划调整服务的版本事务、确认和冲突测试。
import type {
  CommitReviewPlanVersionInput,
  ReviewPlanAdjustmentResult,
  ReviewPlanAiDiagnosisProposal,
  ReviewPlanPendingPatchRecord,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { describe, expect, it, vi } from 'vitest';

import type { ReviewPlanDiagnosisReferenceMap } from '../ReviewPlanDiagnosisSnapshotBuilder';
import {
  ReviewPlanAdjustmentService,
  type ReviewPlanAdjustmentServiceDependencies,
} from '../ReviewPlanAdjustmentService';
import {
  createAiTaskBusinessDelivery,
  type AiTaskBusinessDelivery,
} from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import type {
  AiTaskDeliveryContext,
} from 'renderer/application/flows/ai/aiTaskOutcome';
import { createTestAiTaskPresentationScope } from 'renderer/application/flows/ai/__test__/createTestAiTaskPresentationScope';
import {
  acquireReviewPlanOperation,
  releaseReviewPlanOperation,
} from '../reviewPlanOperationLock';

type ExecuteAdjustment =
  ReviewPlanAdjustmentServiceDependencies['executeAdjustment'];

const bundle: ReviewPlanVersionBundle = {
  plan: {
    id: 'plan-1', status: 'active', currentVersionId: 'version-1',
    graphSchemaVersion: 1, createdAt: 1, updatedAt: 2,
  },
  version: {
    id: 'version-1', planId: 'plan-1', versionNumber: 1,
    title: '后端面试补强', goal: '补齐失败恢复', rationale: '初始计划',
    durationDays: 7, dailyMinutes: 20, intensity: 'standard',
    successCriteria: [{ type: 'minimum_attempts', count: 2 }],
    createdBy: 'ai', createdAt: 2,
  },
  stages: [{
    id: 'stage-1', planVersionId: 'version-1', order: 1,
    title: '失败闭环', objective: '说清补偿路径', focusAreas: ['补偿'],
    successCriteria: [{ type: 'minimum_attempts', count: 2 }], kind: 'main',
  }],
  cards: [{
    planVersionId: 'version-1', stageId: 'stage-1', cardId: 'card-1',
    priority: 'medium', reason: '初始卡片', source: 'existing_card', baselineScore: 55,
  }],
  newCardIntents: [],
};

const diagnosis: ReviewPlanAiDiagnosisProposal = {
  summary: '失败恢复证据不足',
  confidence: { level: 'high', reason: '有三次完整练习' },
  insights: [{
    title: '闭环不足', detail: '连续未说清补偿', tone: 'focus', evidenceRefs: ['C1'],
  }],
  actionIntents: [{
    kind: 'reprioritize_cards', summary: '优先复习', rationale: '连续困难', targetRefs: ['C1'],
  }],
};

const referenceMap: ReviewPlanDiagnosisReferenceMap = {
  stages: { S1: 'stage-1' }, cards: { C1: 'card-1' }, attempts: {}, metrics: {},
};

const result = (
  /** AI 候选动作。 */ actions: NonNullable<ReviewPlanAdjustmentResult['proposal']>['actions']
): ReviewPlanAdjustmentResult => ({
  status: 'ready',
  proposal: { summary: '调整计划', rationale: '诊断证据充分', actions },
});

/** 创建调整测试使用的统一业务交付对象。 */
const createDelivery = (
  /** 中文：模拟结果契约解释出的完整、partial 或失败业务结果。 */
  value: ReviewPlanAdjustmentResult,
  /** 中文：可选的公共提交上下文，用于模拟请求失效或提交审计。 */
  context?: AiTaskDeliveryContext
): AiTaskBusinessDelivery<ReviewPlanAdjustmentResult> =>
  createAiTaskBusinessDelivery({
    outcome: { status: 'complete', result: value, terminalReason: 'completed' },
    // 中文：调整结果必须归属于独立的计划调整请求作用域。
    presentationScope: createTestAiTaskPresentationScope({
      sessionId: 'session-1',
      taskType: 'review-plan-adjustment',
      target: 'plan',
      requestIdPrefix: 'review-plan-adjustment',
    }),
    context: context ?? {
      canCommit: vi.fn(() => true),
      acceptCommit: vi.fn(() => true),
      runGuardedCommit: vi.fn(async operation => operation()),
      registerAfterCommit: vi.fn(),
      completeCommit: vi.fn(async committed => committed !== false),
    },
  });

const createDeps = (
  /** AI 调整结果。 */ aiResult: ReviewPlanAdjustmentResult
) => {
  let current = bundle;
  const patches = new Map<string, ReviewPlanPendingPatchRecord>();
  const executeAdjustment = vi.fn(
    async (
      /** 中文：测试用的计划调整输入。 */
      _input: Parameters<
        ReviewPlanAdjustmentServiceDependencies['executeAdjustment']
      >[0],
      /** 中文：测试用的统一业务结果 Handler。 */
      handler: Parameters<
        ReviewPlanAdjustmentServiceDependencies['executeAdjustment']
      >[1]
    ): ReturnType<
      ReviewPlanAdjustmentServiceDependencies['executeAdjustment']
    > => handler.handle(createDelivery(aiResult))
  );
  return {
    deps: {
      executeAdjustment,
      saveArtifact: vi.fn(async value => value),
      savePendingPatch: vi.fn(async (value: ReviewPlanPendingPatchRecord) => {
        patches.set(value.patch.id, value);
        return value;
      }),
      getPendingPatch: vi.fn(async (id: string) => patches.get(id) ?? null),
      getPendingPatchByInputFingerprint: vi.fn(async () => null),
      getCurrentPlanBundle: vi.fn(async () => current),
      commitPlanVersion: vi.fn(async (input: CommitReviewPlanVersionInput) => {
        if (current.version.id !== input.expectedBaseVersionId)
          throw new Error('review_plan_version_conflict');
        current = {
          plan: { ...current.plan, currentVersionId: input.version.id },
          version: input.version,
          stages: input.stages,
          cards: input.cards,
          newCardIntents: input.newCardIntents,
        };
        return current;
      }),
      now: () => 100,
      createId: (scope: string) => `${scope}-id`,
    },
    patches,
    getCurrent: () => current,
    setCurrent: (next: ReviewPlanVersionBundle) => { current = next; },
  };
};

describe('ReviewPlanAdjustmentService', () => {
  it('调整候选保存失败时返回稳定的未保存错误码而不是底层异常', async () => {
    const state = createDeps(result([
      { kind: 'set_card_priority', cardRef: 'C1', priority: 'high' },
    ]));
    state.deps.savePendingPatch.mockRejectedValueOnce(
      new Error('database unavailable')
    );
    const service = new ReviewPlanAdjustmentService(state.deps);

    await expect(
      service.propose({
        bundle,
        diagnosisStatus: 'ready',
        diagnosis,
        referenceMap,
        diagnosisArtifactId: 'diagnosis-persistence-failed',
        inputFingerprint: 'fingerprint-persistence-failed',
      })
    ).rejects.toMatchObject({
      code: 'review_plan_patch_not_saved',
      message: 'review_plan_patch_not_saved',
    });
    expect(state.deps.saveArtifact).toHaveBeenCalledOnce();
    expect(state.deps.savePendingPatch).toHaveBeenCalledOnce();
  });

  it('计划正在诊断时拒绝生成调整候选', async () => {
    const state = createDeps(result([
      { kind: 'set_card_priority', cardRef: 'C1', priority: 'high' },
    ]));
    const service = new ReviewPlanAdjustmentService(state.deps);
    expect(acquireReviewPlanOperation('plan-1', 'diagnosis')).toBe(true);

    await expect(
      service.propose({
        bundle,
        diagnosisStatus: 'ready',
        diagnosis,
        referenceMap,
        diagnosisArtifactId: 'diagnosis-1',
        inputFingerprint: 'fingerprint-lock',
      })
    ).rejects.toThrow('review_plan_operation_in_progress');

    releaseReviewPlanOperation('plan-1');
    expect(state.deps.executeAdjustment).not.toHaveBeenCalled();
  });

  it('小调整自动创建新版本且不改写旧版本事实', async () => {
    const state = createDeps(result([
      { kind: 'set_card_priority', cardRef: 'C1', priority: 'high' },
    ]));
    const service = new ReviewPlanAdjustmentService(state.deps);

    const output = await service.propose({
      bundle, diagnosisStatus: 'ready', diagnosis, referenceMap,
      diagnosisArtifactId: 'diagnosis-1', inputFingerprint: 'fingerprint-1',
    });

    expect(output.patch.status).toBe('applied');
    expect(state.getCurrent().version.id).not.toBe('version-1');
    expect(state.getCurrent().version.baseVersionId).toBe('version-1');
    expect(state.getCurrent().cards[0]).toMatchObject({
      cardId: 'card-1', priority: 'high', baselineScore: 55,
    });
    expect(bundle.cards[0]?.priority).toBe('medium');
  });

  it('预算裁剪后只把证据映射中存在的卡片发送给调整请求', async () => {
    const state = createDeps(result([
      { kind: 'set_card_priority', cardRef: 'C1', priority: 'high' },
    ]));
    const bundleWithExtraCard: ReviewPlanVersionBundle = {
      ...bundle,
      cards: [
        ...bundle.cards,
        {
          planVersionId: 'version-1', stageId: 'stage-1', cardId: 'card-2',
          priority: 'low', reason: '预算外卡片', source: 'existing_card', baselineScore: 40,
        },
      ],
    };
    const executeAdjustment = state.deps.executeAdjustment as ReturnType<typeof vi.fn>;
    const service = new ReviewPlanAdjustmentService(state.deps);

    const output = await service.propose({
      bundle: bundleWithExtraCard,
      diagnosisStatus: 'ready',
      diagnosis,
      referenceMap,
      diagnosisArtifactId: 'diagnosis-budget',
      inputFingerprint: 'fingerprint-budget',
    });

    expect(output.patch.status).toBe('applied');
    expect(executeAdjustment).toHaveBeenCalledWith(
      expect.objectContaining({
        input: expect.objectContaining({
          cards: [{ cardRef: 'C1', stageRef: 'S1', priority: 'medium' }],
        }),
      }),
      expect.objectContaining({ handle: expect.any(Function) })
    );
  });

  it('相同计划版本和输入指纹复用已持久化补丁，不重复调用 AI', async () => {
    const state = createDeps(result([
      { kind: 'change_plan_contract', durationDays: 14 },
    ]));
    const service = new ReviewPlanAdjustmentService(state.deps);
    const input = {
      bundle,
      diagnosisStatus: 'ready' as const,
      diagnosis,
      referenceMap,
      diagnosisArtifactId: 'diagnosis-idempotent',
      inputFingerprint: 'fingerprint-idempotent',
    };
    const first = await service.propose(input);
    (state.deps.getPendingPatchByInputFingerprint as ReturnType<typeof vi.fn>)
      .mockResolvedValue(first);

    const second = await service.propose(input);

    expect(second.patch.id).toBe(first.patch.id);
    expect(state.deps.executeAdjustment).toHaveBeenCalledTimes(1);
  });

  it('批准补丁与其他计划调整并发时复用同一计划锁并拒绝交叉写入', async () => {
    const state = createDeps(result([
      { kind: 'change_plan_contract', durationDays: 14 },
    ]));
    const service = new ReviewPlanAdjustmentService(state.deps);
    const pending = await service.propose({
      bundle,
      diagnosisStatus: 'ready',
      diagnosis,
      referenceMap,
      diagnosisArtifactId: 'diagnosis-approve-lock',
      inputFingerprint: 'fingerprint-approve-lock',
    });
    expect(acquireReviewPlanOperation('plan-1', 'adjustment')).toBe(true);

    try {
      await expect(service.approve(pending.patch.id)).rejects.toThrow(
        'review_plan_operation_in_progress'
      );
    } finally {
      releaseReviewPlanOperation('plan-1');
    }
  });

  it('重大调整持久化后等待确认，批准后才创建新版本', async () => {
    const state = createDeps(result([
      { kind: 'change_plan_contract', durationDays: 14, dailyMinutes: 30 },
    ]));
    const service = new ReviewPlanAdjustmentService(state.deps);

    const pending = await service.propose({
      bundle, diagnosisStatus: 'ready', diagnosis, referenceMap,
      diagnosisArtifactId: 'diagnosis-1', inputFingerprint: 'fingerprint-1',
    });
    expect(pending.patch.status).toBe('pending');
    expect(state.deps.commitPlanVersion).not.toHaveBeenCalled();

    const applied = await service.approve(pending.patch.id);
    expect(applied.patch.status).toBe('applied');
    expect(state.getCurrent().version.durationDays).toBe(14);
    expect(state.getCurrent().version.dailyMinutes).toBe(30);
  });

  it('重构主阶段时继续编译程序阶段策略而不退回 legacy', async () => {
    const policyBundle: ReviewPlanVersionBundle = {
      ...bundle,
      stages: [
        {
          ...bundle.stages[0]!,
          policy: {
            policyVersion: 'stage-policy-v1',
            template: 'baseline',
            scope: 'all_cards',
            minCoverage: 1,
            minMastery: 55,
            maxWeakCardRate: 1,
            minSpacedRecallCoverage: 0,
            requireRecentPassForRiskCards: false,
            provenance: 'system_policy',
          },
        },
      ],
    };
    const state = createDeps(result([
      {
        kind: 'replace_main_stages',
        stages: [
          { title: '基础阶段', objective: '统一训练节奏', sourceStageRefs: ['S1'] },
          { title: '稳定阶段', objective: '保持训练节奏', sourceStageRefs: [] },
          { title: '迁移阶段', objective: '验证迁移能力', sourceStageRefs: [] },
        ],
      },
    ]));
    state.setCurrent(policyBundle);
    const service = new ReviewPlanAdjustmentService(state.deps);

    const pending = await service.propose({
      bundle: policyBundle,
      diagnosisStatus: 'ready',
      diagnosis,
      referenceMap,
      diagnosisArtifactId: 'diagnosis-1',
      inputFingerprint: 'fingerprint-policy-stage',
    });
    const applied = await service.approve(pending.patch.id);

    expect(applied.patch.status).toBe('applied');
    expect(state.getCurrent().stages[0]?.policy).toMatchObject({
      policyVersion: 'stage-policy-v1',
      template: 'baseline',
      scope: 'all_cards',
      provenance: 'system_policy',
    });
  });

  it('重构主阶段未声明旧阶段承接关系时拒绝生成，避免卡片静默落入首阶段', async () => {
    const state = createDeps(result([
      {
        kind: 'replace_main_stages',
        stages: [
          { title: '基础阶段', objective: '统一训练节奏', sourceStageRefs: [] },
          { title: '稳定阶段', objective: '保持训练节奏', sourceStageRefs: [] },
          { title: '迁移阶段', objective: '验证迁移能力', sourceStageRefs: [] },
        ],
      },
    ]));
    const service = new ReviewPlanAdjustmentService(state.deps);

    await expect(service.propose({
      bundle,
      diagnosisStatus: 'ready',
      diagnosis,
      referenceMap,
      diagnosisArtifactId: 'diagnosis-stage-mapping',
      inputFingerprint: 'fingerprint-stage-mapping',
    })).rejects.toThrow('stage_mapping_required');
    expect(state.deps.commitPlanVersion).not.toHaveBeenCalled();
  });

  it('阶段重构未承接已有新卡意图时拒绝提交，避免意图静默落入首阶段', async () => {
    const state = createDeps(result([
      {
        kind: 'replace_main_stages',
        stages: [{ title: '新阶段', objective: '重新编排', sourceStageRefs: [] }],
      },
    ]));
    const bundleWithIntent: ReviewPlanVersionBundle = {
      ...bundle,
      cards: [],
      newCardIntents: [{
        id: 'intent-1',
        planVersionId: 'version-1',
        stageId: 'stage-1',
        proposal: {
          stageOrder: 1,
          topic: '失败恢复',
          reason: '补齐边界',
          difficulty: 'intermediate',
          evaluationFocus: ['失败条件'],
          suggestedCount: 1,
        },
        status: 'pending',
        createdAt: 1,
      }],
    };
    state.setCurrent(bundleWithIntent);
    const service = new ReviewPlanAdjustmentService(state.deps);
    await expect(service.propose({
      bundle: bundleWithIntent,
      diagnosisStatus: 'ready',
      diagnosis,
      referenceMap: { ...referenceMap, cards: {} },
      diagnosisArtifactId: 'diagnosis-intent-mapping',
      inputFingerprint: 'fingerprint-intent-mapping',
    })).rejects.toThrow('stage_mapping_required');
    expect(state.deps.commitPlanVersion).not.toHaveBeenCalled();
  });

  it('替换主阶段时保留既有补救阶段、卡片和新卡意图归属', async () => {
    const bundleWithRemedial: ReviewPlanVersionBundle = {
      ...bundle,
      stages: [
        {
          ...bundle.stages[0]!,
          successCriteria: [{ type: 'rating_streak', rating: 'good', count: 2 }],
        },
        {
          id: 'stage-2',
          planVersionId: 'version-1',
          order: 2,
          title: '失败补救',
          objective: '补齐失败闭环',
          focusAreas: ['失败恢复'],
          successCriteria: [{ type: 'minimum_attempts', count: 1 }],
          kind: 'remedial',
          returnToStageId: 'stage-1',
          maximumDurationDays: 2,
        },
      ],
      cards: [
        ...bundle.cards,
        {
          planVersionId: 'version-1',
          stageId: 'stage-2',
          cardId: 'card-2',
          priority: 'high',
          reason: '补救证据',
          source: 'existing_card',
          baselineScore: 42,
        },
      ],
      newCardIntents: [{
        id: 'intent-1',
        planVersionId: 'version-1',
        stageId: 'stage-2',
        proposal: {
          stageOrder: 2,
          topic: '失败恢复',
          reason: '补齐边界',
          difficulty: 'intermediate',
          evaluationFocus: ['失败条件'],
          suggestedCount: 1,
        },
        status: 'pending',
        createdAt: 1,
      }],
    };
    const state = createDeps(result([
      {
        kind: 'replace_main_stages',
        stages: [{
          title: '基础阶段重排',
          objective: '保持主阶段连续性',
          sourceStageRefs: ['S1'],
        }],
      },
    ]));
    state.setCurrent(bundleWithRemedial);
    const service = new ReviewPlanAdjustmentService(state.deps);

    const pending = await service.propose({
      bundle: bundleWithRemedial,
      diagnosisStatus: 'ready',
      diagnosis,
      referenceMap: {
        stages: { S1: 'stage-1', S2: 'stage-2' },
        cards: { C1: 'card-1', C2: 'card-2' },
        attempts: {},
        metrics: {},
      },
      diagnosisArtifactId: 'diagnosis-remedial-preserve',
      inputFingerprint: 'fingerprint-remedial-preserve',
    });
    const applied = await service.approve(pending.patch.id);

    expect(applied.patch.status).toBe('applied');
    const next = state.getCurrent();
    expect(next.stages).toHaveLength(2);
    expect(next.stages[0]?.successCriteria).toEqual([
      { type: 'rating_streak', rating: 'good', count: 2 },
    ]);
    expect(next.stages[0]).not.toHaveProperty('sourceStageIds');
    expect(next.stages[1]).toMatchObject({
      kind: 'remedial',
      title: '失败补救',
      focusAreas: ['失败恢复'],
      maximumDurationDays: 2,
    });
    expect(next.cards.find(card => card.cardId === 'card-2')?.stageId).toBe(
      next.stages[1]?.id
    );
    expect(next.newCardIntents[0]?.stageId).toBe(next.stages[1]?.id);
    expect(next.stages[1]?.returnToStageId).toBe(next.stages[0]?.id);
  });

  it('策略计划修改周期导致阶段数量变化时拒绝静默沿用旧阶段', async () => {
    const policyBundle: ReviewPlanVersionBundle = {
      ...bundle,
      stages: [{
        ...bundle.stages[0]!,
        policy: {
          policyVersion: 'stage-policy-v1',
          template: 'baseline',
          scope: 'all_cards',
          minCoverage: 1,
          minMastery: 55,
          maxWeakCardRate: 1,
          minSpacedRecallCoverage: 0,
          requireRecentPassForRiskCards: false,
          provenance: 'system_policy',
        },
      }],
    };
    const state = createDeps(result([
      { kind: 'change_plan_contract', durationDays: 30 },
    ]));
    state.setCurrent(policyBundle);
    const service = new ReviewPlanAdjustmentService(state.deps);

    const pending = await service.propose({
      bundle: policyBundle,
      diagnosisStatus: 'ready',
      diagnosis,
      referenceMap,
      diagnosisArtifactId: 'diagnosis-policy-contract',
      inputFingerprint: 'fingerprint-policy-contract',
    });
    const applied = await service.approve(pending.patch.id);

    expect(applied.patch.status).toBe('failed');
    expect(applied.patch.errorCode).toBe(
      'review_plan_stage_policy_requires_replacement'
    );
    expect(state.deps.commitPlanVersion).not.toHaveBeenCalled();
  });

  it('策略计划同时修改周期和阶段时拒绝阶段数量与新策略不一致', async () => {
    const policyBundle: ReviewPlanVersionBundle = {
      ...bundle,
      stages: [{
        ...bundle.stages[0]!,
        policy: {
          policyVersion: 'stage-policy-v1',
          template: 'baseline',
          scope: 'all_cards',
          minCoverage: 1,
          minMastery: 55,
          maxWeakCardRate: 1,
          minSpacedRecallCoverage: 0,
          requireRecentPassForRiskCards: false,
          provenance: 'system_policy',
        },
      }],
    };
    const state = createDeps(result([
      { kind: 'change_plan_contract', durationDays: 30 },
      {
        kind: 'replace_main_stages',
        stages: [{ title: '重构阶段', objective: '统一训练节奏', sourceStageRefs: ['S1'] }],
      },
    ]));
    state.setCurrent(policyBundle);
    const service = new ReviewPlanAdjustmentService(state.deps);

    const pending = await service.propose({
      bundle: policyBundle,
      diagnosisStatus: 'ready',
      diagnosis,
      referenceMap,
      diagnosisArtifactId: 'diagnosis-policy-replacement',
      inputFingerprint: 'fingerprint-policy-replacement',
    });
    const applied = await service.approve(pending.patch.id);

    expect(applied.patch.status).toBe('failed');
    expect(state.deps.commitPlanVersion).not.toHaveBeenCalled();
  });

  it('拒绝重大调整保留原计划，基础版本改变时记录冲突', async () => {
    const state = createDeps(result([
      { kind: 'change_plan_contract', durationDays: 14 },
    ]));
    const service = new ReviewPlanAdjustmentService(state.deps);
    const pending = await service.propose({
      bundle, diagnosisStatus: 'ready', diagnosis, referenceMap,
      diagnosisArtifactId: 'diagnosis-1', inputFingerprint: 'fingerprint-1',
    });

    const rejected = await service.reject(pending.patch.id);
    expect(rejected.patch.status).toBe('rejected');
    expect(state.getCurrent().version.id).toBe('version-1');

    const second = createDeps(result([
      { kind: 'change_plan_contract', durationDays: 14 },
    ]));
    const secondService = new ReviewPlanAdjustmentService(second.deps);
    const conflicting = await secondService.propose({
      bundle, diagnosisStatus: 'ready', diagnosis, referenceMap,
      diagnosisArtifactId: 'diagnosis-1', inputFingerprint: 'fingerprint-2',
    });
    second.setCurrent({
      ...bundle,
      plan: { ...bundle.plan, currentVersionId: 'version-2' },
      version: { ...bundle.version, id: 'version-2', versionNumber: 2 },
    });

    const conflict = await secondService.approve(conflicting.patch.id);
    expect(conflict.patch.status).toBe('conflict');
    expect(second.deps.commitPlanVersion).not.toHaveBeenCalled();
  });

  it('不完整诊断不生成、不保存也不应用补丁', async () => {
    const state = createDeps(result([]));
    const service = new ReviewPlanAdjustmentService(state.deps);

    await expect(service.propose({
      bundle, diagnosisStatus: 'partial', diagnosis, referenceMap,
      diagnosisArtifactId: 'diagnosis-1', inputFingerprint: 'fingerprint-1',
    })).rejects.toThrow('review_plan_diagnosis_incomplete');
    expect(state.deps.executeAdjustment).not.toHaveBeenCalled();
    expect(state.deps.savePendingPatch).not.toHaveBeenCalled();
  });

  it('公共交付上下文失效时不保存迟到的调整产物或补丁', async () => {
    const state = createDeps(result([
      { kind: 'set_card_priority', cardRef: 'C1', priority: 'high' },
    ]));
    const deliveryContext: AiTaskDeliveryContext = {
      canCommit: () => false,
      acceptCommit: () => false,
      runGuardedCommit: vi.fn().mockResolvedValue(false),
      registerAfterCommit: vi.fn(),
      completeCommit: vi.fn().mockResolvedValue(false),
    };
    state.deps.executeAdjustment.mockImplementationOnce(
      async (
        /** 中文：测试用的计划调整输入。 */
        _input: Parameters<ExecuteAdjustment>[0],
        /** 中文：测试用的统一业务结果 Handler。 */
        handler: Parameters<ExecuteAdjustment>[1]
      ): ReturnType<ExecuteAdjustment> =>
        handler.handle(
          createDelivery(
            result([
              { kind: 'set_card_priority', cardRef: 'C1', priority: 'high' },
            ]),
            deliveryContext
          )
        )
    );
    const service = new ReviewPlanAdjustmentService(state.deps);

    await expect(service.propose({
      bundle, diagnosisStatus: 'ready', diagnosis, referenceMap,
      diagnosisArtifactId: 'diagnosis-superseded', inputFingerprint: 'fingerprint-superseded',
    })).rejects.toMatchObject({ reason: 'cancelled' });

    expect(state.deps.saveArtifact).not.toHaveBeenCalled();
    expect(state.deps.savePendingPatch).not.toHaveBeenCalled();
  });

  it('调整候选的产物和补丁写入统一经过公共受保护提交边界', async () => {
    const state = createDeps(result([
      { kind: 'change_plan_contract', durationDays: 14 },
    ]));
    const acceptCommit = vi.fn().mockReturnValue(false);
    const runGuardedCommit = vi.fn(async operation => operation());
    const deliveryContext: AiTaskDeliveryContext = {
      canCommit: vi.fn().mockReturnValue(true),
      acceptCommit,
      runGuardedCommit,
      registerAfterCommit: vi.fn(),
      completeCommit: vi.fn().mockResolvedValue(false),
    };
    state.deps.executeAdjustment.mockImplementationOnce(
      async (
        /** 中文：测试用的计划调整输入。 */
        _input: Parameters<ExecuteAdjustment>[0],
        /** 中文：测试用的统一业务结果 Handler。 */
        handler: Parameters<ExecuteAdjustment>[1]
      ): ReturnType<ExecuteAdjustment> =>
        handler.handle(
          createDelivery(
            result([{ kind: 'change_plan_contract', durationDays: 14 }]),
            deliveryContext
          )
        )
    );

    const service = new ReviewPlanAdjustmentService(state.deps);
    const pending = await service.propose({
      bundle, diagnosisStatus: 'ready', diagnosis, referenceMap,
      diagnosisArtifactId: 'diagnosis-guarded', inputFingerprint: 'fingerprint-guarded',
    });

    expect(pending.patch.status).toBe('pending');
    expect(runGuardedCommit).toHaveBeenCalledOnce();
    expect(acceptCommit).not.toHaveBeenCalled();
    expect(state.deps.saveArtifact).toHaveBeenCalledOnce();
    expect(state.deps.savePendingPatch).toHaveBeenCalledOnce();
  });

  it('部分调整候选整体拒绝，避免把剩余动作误当成完整补丁', async () => {
    const state = createDeps({
      status: 'partial',
      errorCode: 'invalid_adjustment_reference_discarded',
      proposal: {
        summary: '部分调整',
        rationale: '有动作引用已被丢弃',
        actions: [{ kind: 'set_card_priority', cardRef: 'C1', priority: 'high' }],
      },
    });
    const service = new ReviewPlanAdjustmentService(state.deps);

    await expect(service.propose({
      bundle, diagnosisStatus: 'ready', diagnosis, referenceMap,
      diagnosisArtifactId: 'diagnosis-partial', inputFingerprint: 'fingerprint-partial',
    })).rejects.toThrow('invalid_adjustment_reference_discarded');
    expect(state.deps.saveArtifact).not.toHaveBeenCalled();
    expect(state.deps.savePendingPatch).not.toHaveBeenCalled();
  });
});
