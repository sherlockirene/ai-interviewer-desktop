// 初始复习计划 LangGraph 路由与副作用幂等边界测试。
import { describe, expect, it, vi } from 'vitest';
import { ReviewPlanGraphRunner } from '../ReviewPlanGraphRunner';

describe('ReviewPlanGraphRunner', () => {
  it('完整提案按生成、校验、提交顺序执行并保存轻量 checkpoint', async () => {
    const calls: string[] = [];
    const runner = new ReviewPlanGraphRunner({
      generateAndPersistArtifact: vi.fn(async () => {
        calls.push('generate');
        return { proposalArtifactId: 'artifact-1' };
      }),
      createAndPersistFallbackArtifact: vi.fn(async () => 'fallback-artifact'),
      validateArtifact: vi.fn(async () => {
        calls.push('validate');
        return { status: 'valid' as const, missingLabels: [] };
      }),
      persistValidatedPlan: vi.fn(async () => {
        calls.push('persist');
      }),
      markGenerationFailed: vi.fn(async () => {
        calls.push('failed');
      }),
      saveCheckpoint: vi.fn(async () => undefined),
    });

    const result = await runner.run({
      planId: 'plan-1',
      operation: 'initialize',
      directionProposalId: 'direction-1',
      retryCount: 0,
      graphSchemaVersion: 1,
    });

    expect(calls).toEqual(['generate', 'validate', 'persist']);
    expect(result.proposalArtifactId).toBe('artifact-1');
  });

  it('已有计划关键缺失只串行修复一次，仍阻塞时不提交并标记失败', async () => {
    const persist = vi.fn();
    const failed = vi.fn();
    const generate = vi
      .fn()
      .mockResolvedValueOnce({ proposalArtifactId: 'artifact-1' })
      .mockResolvedValueOnce({ proposalArtifactId: 'artifact-2' });
    const createAndPersistFallbackArtifact = vi.fn(async () => 'fallback-artifact');
    const runner = new ReviewPlanGraphRunner({
      generateAndPersistArtifact: generate,
      createAndPersistFallbackArtifact,
      validateArtifact: vi.fn(async () => ({
        status: 'blocked' as const,
        missingLabels: ['训练阶段'],
      })),
      persistValidatedPlan: persist,
      markGenerationFailed: failed,
      saveCheckpoint: vi.fn(async () => undefined),
    });

    const result = await runner.run({
      planId: 'plan-1',
      baseVersionId: 'version-old',
      operation: 'merge_direction',
      directionProposalId: 'direction-1',
      retryCount: 0,
      graphSchemaVersion: 1,
    });

    expect(generate).toHaveBeenCalledTimes(2);
    expect(generate).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        previousProposalArtifactId: 'artifact-1',
        repairMissingLabels: ['训练阶段'],
      })
    );
    expect(persist).not.toHaveBeenCalled();
    expect(failed).toHaveBeenCalledTimes(1);
    expect(result.retryCount).toBe(1);
    expect(result.repairMissingLabels).toEqual(['训练阶段']);
  });

  it('校验节点异常时收敛为失败状态并保存失败 checkpoint', async () => {
    const failed = vi.fn(async () => undefined);
    const saveCheckpoint = vi.fn(async () => undefined);
    const runner = new ReviewPlanGraphRunner({
      generateAndPersistArtifact: vi.fn(async () => ({ proposalArtifactId: 'artifact-1' })),
      createAndPersistFallbackArtifact: vi.fn(async () => 'fallback-artifact'),
      validateArtifact: vi.fn(async () => {
        throw new Error('validation_store_failed');
      }),
      persistValidatedPlan: vi.fn(async () => undefined),
      markGenerationFailed: failed,
      saveCheckpoint,
    });

    await expect(
      runner.run({
        planId: 'plan-1',
        operation: 'initialize',
        retryCount: 0,
        graphSchemaVersion: 1,
      })
    ).rejects.toThrow('validation_store_failed');
    expect(failed).toHaveBeenCalledTimes(1);
    expect(saveCheckpoint).toHaveBeenCalledTimes(1);
  });

  it('提交节点异常时不让生成任务停留在校验中', async () => {
    const failed = vi.fn(async () => undefined);
    const runner = new ReviewPlanGraphRunner({
      generateAndPersistArtifact: vi.fn(async () => ({ proposalArtifactId: 'artifact-1' })),
      createAndPersistFallbackArtifact: vi.fn(async () => 'fallback-artifact'),
      validateArtifact: vi.fn(async () => ({
        status: 'valid' as const,
        missingLabels: [],
      })),
      persistValidatedPlan: vi.fn(async () => {
        throw new Error('commit_failed');
      }),
      markGenerationFailed: failed,
      saveCheckpoint: vi.fn(async () => undefined),
    });

    await expect(
      runner.run({
        planId: 'plan-1',
        operation: 'initialize',
        retryCount: 0,
        graphSchemaVersion: 1,
      })
    ).rejects.toThrow('commit_failed');
    expect(failed).toHaveBeenCalledTimes(1);
  });

  it('业务版本提交成功但 checkpoint 失败时保留成功结果，不反向标记失败', async () => {
    const failed = vi.fn(async () => undefined);
    const runner = new ReviewPlanGraphRunner({
      generateAndPersistArtifact: vi.fn(async () => ({ proposalArtifactId: 'artifact-1' })),
      createAndPersistFallbackArtifact: vi.fn(async () => 'fallback-artifact'),
      validateArtifact: vi.fn(async () => ({
        status: 'valid' as const,
        missingLabels: [],
      })),
      persistValidatedPlan: vi.fn(async () => undefined),
      markGenerationFailed: failed,
      saveCheckpoint: vi.fn(async () => {
        throw new Error('checkpoint_store_failed');
      }),
    });

    const result = await runner.run({
      planId: 'plan-1',
      operation: 'initialize',
      retryCount: 0,
      graphSchemaVersion: 1,
    });

    expect(result.validationStatus).toBe('valid');
    expect(failed).not.toHaveBeenCalled();
  });

  it('修复仍阻塞时只创建一次显式系统兜底并重新校验', async () => {
    const createAndPersistFallbackArtifact = vi.fn(
      async () => 'fallback-artifact'
    );
    const validateArtifact = vi
      .fn()
      .mockResolvedValueOnce({
        status: 'blocked' as const,
        missingLabels: ['训练阶段'],
      })
      .mockResolvedValueOnce({
        status: 'blocked' as const,
        missingLabels: ['训练阶段'],
      })
      .mockResolvedValueOnce({ status: 'valid' as const, missingLabels: [] });
    const persist = vi.fn(async () => undefined);
    const failed = vi.fn(async () => undefined);
    const runner = new ReviewPlanGraphRunner({
      generateAndPersistArtifact: vi
        .fn()
        .mockResolvedValueOnce({ proposalArtifactId: 'artifact-1' })
        .mockResolvedValueOnce({ proposalArtifactId: 'artifact-2' }),
      createAndPersistFallbackArtifact,
      validateArtifact,
      persistValidatedPlan: persist,
      markGenerationFailed: failed,
      saveCheckpoint: vi.fn(async () => undefined),
    });

    const result = await runner.run({
      planId: 'plan-fallback',
      operation: 'initialize',
      retryCount: 0,
      graphSchemaVersion: 1,
    });

    expect(createAndPersistFallbackArtifact).toHaveBeenCalledTimes(1);
    expect(createAndPersistFallbackArtifact).toHaveBeenCalledWith(
      expect.objectContaining({ retryCount: 1 })
    );
    expect(validateArtifact).toHaveBeenCalledTimes(3);
    expect(persist).toHaveBeenCalledTimes(1);
    expect(failed).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      proposalArtifactId: 'fallback-artifact',
      fallbackApplied: true,
      validationStatus: 'valid',
    });
  });

  it('兜底自身仍阻塞时不循环并收敛为失败', async () => {
    const createAndPersistFallbackArtifact = vi.fn(
      async () => 'fallback-artifact'
    );
    const failed = vi.fn(async () => undefined);
    const runner = new ReviewPlanGraphRunner({
      generateAndPersistArtifact: vi
        .fn()
        .mockResolvedValueOnce({ proposalArtifactId: 'artifact-1' })
        .mockResolvedValueOnce({ proposalArtifactId: 'artifact-2' }),
      createAndPersistFallbackArtifact,
      validateArtifact: vi.fn(async () => ({
        status: 'blocked' as const,
        missingLabels: ['训练阶段'],
      })),
      persistValidatedPlan: vi.fn(async () => undefined),
      markGenerationFailed: failed,
      saveCheckpoint: vi.fn(async () => undefined),
    });

    const result = await runner.run({
      planId: 'plan-fallback-blocked',
      operation: 'initialize',
      retryCount: 0,
      graphSchemaVersion: 1,
    });

    expect(createAndPersistFallbackArtifact).toHaveBeenCalledTimes(1);
    expect(failed).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({
      fallbackApplied: true,
      validationStatus: 'blocked',
    });
  });

  it('Graph系统异常完成失败收敛后继续向调用方传播', async () => {
    const failed = vi.fn(async () => undefined);
    const saveCheckpoint = vi.fn(async () => undefined);
    const runner = new ReviewPlanGraphRunner({
      generateAndPersistArtifact: vi.fn(async () => {
        throw new Error('provider_system_failure');
      }),
      createAndPersistFallbackArtifact: vi.fn(async () => 'fallback-artifact'),
      validateArtifact: vi.fn(async () => ({
        status: 'valid' as const,
        missingLabels: [],
      })),
      persistValidatedPlan: vi.fn(async () => undefined),
      markGenerationFailed: failed,
      saveCheckpoint,
    });

    await expect(
      runner.run({
        planId: 'plan-system-error',
        operation: 'initialize',
        retryCount: 0,
        graphSchemaVersion: 1,
      })
    ).rejects.toThrow('provider_system_failure');
    expect(failed).toHaveBeenCalledTimes(1);
    expect(saveCheckpoint).toHaveBeenCalledTimes(1);
  });

  it('失败收敛清理异常时仍重抛原始提交异常并分别尝试清理', async () => {
    const failed = vi.fn(async () => {
      throw new Error('mark_cleanup_failed');
    });
    const saveCheckpoint = vi.fn(async () => {
      throw new Error('checkpoint_cleanup_failed');
    });
    const runner = new ReviewPlanGraphRunner({
      generateAndPersistArtifact: vi.fn(async () => ({
        proposalArtifactId: 'artifact-1',
      })),
      createAndPersistFallbackArtifact: vi.fn(async () => 'fallback-artifact'),
      validateArtifact: vi.fn(async () => ({
        status: 'valid' as const,
        missingLabels: [],
      })),
      persistValidatedPlan: vi.fn(async () => {
        throw new Error('persist_original_failed');
      }),
      markGenerationFailed: failed,
      saveCheckpoint,
    });

    await expect(
      runner.run({
        planId: 'plan-cleanup-error',
        operation: 'initialize',
        retryCount: 0,
        graphSchemaVersion: 1,
      })
    ).rejects.toThrow('persist_original_failed');
    expect(failed).toHaveBeenCalledTimes(1);
    expect(saveCheckpoint).toHaveBeenCalledTimes(1);
  });
});
