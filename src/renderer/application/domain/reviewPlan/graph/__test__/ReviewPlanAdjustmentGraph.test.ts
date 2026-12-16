// 计划调整 Graph 的中断、恢复和幂等回放测试。
import type { ReviewPlanGraphState } from 'shared/review-plan/types';
import { describe, expect, it, vi } from 'vitest';
import { ReviewPlanAdjustmentGraph } from '../ReviewPlanAdjustmentGraph';

const initial: ReviewPlanGraphState = {
  planId: 'plan-1',
  baseVersionId: 'version-1',
  operation: 'adjust',
  aiArtifactId: 'diagnosis-1',
  inputFingerprint: 'fingerprint-1',
  retryCount: 0,
  graphSchemaVersion: 1,
};

describe('ReviewPlanAdjustmentGraph', () => {
  it('首次运行持久化补丁游标，节点回放不重复生成', async () => {
    const deps = {
      propose: vi.fn(async () => ({ pendingPatchId: 'patch-1' })),
      approve: vi.fn(async () => undefined),
      reject: vi.fn(async () => undefined),
      saveCheckpoint: vi.fn(async () => undefined),
    };
    const graph = new ReviewPlanAdjustmentGraph(deps);

    const first = await graph.run(initial);
    const replay = await graph.run(first);

    expect(first.pendingPatchId).toBe('patch-1');
    expect(replay.pendingPatchId).toBe('patch-1');
    expect(deps.propose).toHaveBeenCalledTimes(1);
    expect(deps.saveCheckpoint).toHaveBeenCalledTimes(3);
  });

  it('调用调整服务前先持久化 pending 游标，关闭后可以知道仍需恢复', async () => {
    const saveCheckpoint = vi.fn(async () => undefined);
    let resolveProposal: ((value: { pendingPatchId: string }) => void) | undefined;
    let resolveProposalStarted: (() => void) | undefined;
    const proposalStarted = new Promise<void>(resolve => {
      resolveProposalStarted = resolve;
    });
    const graph = new ReviewPlanAdjustmentGraph({
      propose: vi.fn(
        () =>
          new Promise<{ pendingPatchId: string }>(resolve => {
            resolveProposalStarted?.();
            resolveProposal = resolve;
          })
      ),
      approve: vi.fn(async () => undefined),
      reject: vi.fn(async () => undefined),
      saveCheckpoint,
    });

    const running = graph.run(initial);
    await proposalStarted;

    expect(saveCheckpoint).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: 'adjust',
        inputFingerprint: 'fingerprint-1',
        validationStatus: 'pending',
      })
    );
    resolveProposal?.({ pendingPatchId: 'patch-1' });
    await running;
  });

  it('批准或拒绝后保留轻量补丁 ID 并更新 checkpoint', async () => {
    const deps = {
      propose: vi.fn(async () => ({ pendingPatchId: 'patch-1' })),
      approve: vi.fn(async () => undefined),
      reject: vi.fn(async () => undefined),
      saveCheckpoint: vi.fn(async () => undefined),
    };
    const graph = new ReviewPlanAdjustmentGraph(deps);
    const waiting = { ...initial, pendingPatchId: 'patch-1' };

    await graph.approve(waiting);
    await graph.reject(waiting);

    expect(deps.approve).toHaveBeenCalledWith('patch-1');
    expect(deps.reject).toHaveBeenCalledWith('patch-1');
    expect(deps.saveCheckpoint).toHaveBeenCalledTimes(2);
  });

  it('调整节点异常时保存 blocked checkpoint，避免页面永久等待', async () => {
    const saveCheckpoint = vi.fn(async () => undefined);
    const graph = new ReviewPlanAdjustmentGraph({
      propose: vi.fn(async () => {
        throw new Error('invalid_reference');
      }),
      approve: vi.fn(async () => undefined),
      reject: vi.fn(async () => undefined),
      saveCheckpoint,
    });

    const result = await graph.run({
      planId: 'plan-1',
      operation: 'adjust',
      inputFingerprint: 'fingerprint-1',
      retryCount: 0,
      graphSchemaVersion: 1,
    });

    expect(result.validationStatus).toBe('blocked');
    expect(result.errorCode).toBe('invalid_reference');
    expect(saveCheckpoint).toHaveBeenCalledWith(
      expect.objectContaining({
        validationStatus: 'blocked',
        errorCode: 'invalid_reference',
      })
    );
  });

  it('批准或拒绝后清理待处理补丁游标，避免重启重复恢复', async () => {
    const saveCheckpoint = vi.fn(async () => undefined);
    const graph = new ReviewPlanAdjustmentGraph({
      propose: vi.fn(async () => ({ pendingPatchId: 'patch-1' })),
      approve: vi.fn(async () => undefined),
      reject: vi.fn(async () => undefined),
      saveCheckpoint,
    });

    await graph.approve({ ...initial, pendingPatchId: 'patch-1' });
    await graph.reject({ ...initial, pendingPatchId: 'patch-1' });

    expect(saveCheckpoint).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        pendingPatchId: undefined,
        validationStatus: 'valid',
      })
    );
    expect(saveCheckpoint).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        pendingPatchId: undefined,
        validationStatus: 'valid',
      })
    );
  });

  it('批准发生版本冲突时保留补丁游标并保存 blocked 状态', async () => {
    const saveCheckpoint = vi.fn(async () => undefined);
    const graph = new ReviewPlanAdjustmentGraph({
      propose: vi.fn(async () => ({ pendingPatchId: 'patch-1' })),
      approve: vi.fn(async () => {
        throw new Error('review_plan_version_conflict');
      }),
      reject: vi.fn(async () => undefined),
      saveCheckpoint,
    });

    const result = await graph.approve({ ...initial, pendingPatchId: 'patch-1' });

    expect(result).toMatchObject({
      pendingPatchId: 'patch-1',
      validationStatus: 'blocked',
      errorCode: 'review_plan_version_conflict',
    });
    expect(saveCheckpoint).toHaveBeenCalledWith(expect.objectContaining({
      pendingPatchId: 'patch-1',
      validationStatus: 'blocked',
      errorCode: 'review_plan_version_conflict',
    }));
  });

  it('重放 blocked checkpoint 时不能因为存在补丁 ID 自动恢复为 valid', async () => {
    const deps = {
      propose: vi.fn(async () => ({ pendingPatchId: 'patch-1' })),
      approve: vi.fn(async () => undefined),
      reject: vi.fn(async () => undefined),
      saveCheckpoint: vi.fn(async () => undefined),
    };
    const graph = new ReviewPlanAdjustmentGraph(deps);

    const result = await graph.run({
      ...initial,
      pendingPatchId: 'patch-1',
      validationStatus: 'blocked',
      errorCode: 'review_plan_version_conflict',
    });

    expect(result).toMatchObject({
      pendingPatchId: 'patch-1',
      validationStatus: 'blocked',
      errorCode: 'review_plan_version_conflict',
    });
    expect(deps.propose).not.toHaveBeenCalled();
  });

  it('保留版本策略错误码而不是降级为通用失败', async () => {
    const graph = new ReviewPlanAdjustmentGraph({
      propose: vi.fn(async () => {
        throw new Error('review_plan_stage_policy_replacement_count_mismatch');
      }),
      approve: vi.fn(async () => undefined),
      reject: vi.fn(async () => undefined),
      saveCheckpoint: vi.fn(async () => undefined),
    });

    const result = await graph.run({
      ...initial,
      pendingPatchId: undefined,
    });

    expect(result.errorCode).toBe(
      'review_plan_stage_policy_replacement_count_mismatch'
    );
  });
});
