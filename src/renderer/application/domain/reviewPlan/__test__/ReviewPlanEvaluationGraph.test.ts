// evaluate Graph 的轻量状态、重放与 checkpoint 恢复测试。
import { describe, expect, it, vi } from 'vitest';
import { ReviewPlanEvaluationGraph } from '../graph/ReviewPlanEvaluationGraph';

describe('ReviewPlanEvaluationGraph', () => {
  it('只用业务标识执行诊断并保存最终轻量checkpoint', async () => {
    const events: string[] = [];
    const saveCheckpoint = vi.fn(async (state: { validationStatus?: string }) => {
      events.push(`checkpoint:${state.validationStatus ?? 'unset'}`);
    });
    const graph = new ReviewPlanEvaluationGraph({
      diagnose: vi.fn(async () => {
        events.push('diagnose');
        return { aiArtifactId: 'artifact-1' };
      }),
      saveCheckpoint,
    });
    const result = await graph.run({
      planId: 'plan-1',
      baseVersionId: 'version-1',
      operation: 'evaluate',
      evaluationId: 'evaluation-1',
      inputFingerprint: 'fingerprint-1',
      retryCount: 0,
      graphSchemaVersion: 1,
    });

    expect(result.aiArtifactId).toBe('artifact-1');
    expect(result.validationStatus).toBe('valid');
    expect(JSON.stringify(result)).not.toContain('questionTitle');
    expect(saveCheckpoint).toHaveBeenCalledWith(result);
    expect(events.slice(0, 2)).toEqual(['checkpoint:pending', 'diagnose']);
  });

  it('已有产物的重放不重复执行副作用，pending checkpoint可继续诊断', async () => {
    const diagnose = vi.fn(async () => ({ aiArtifactId: 'artifact-new' }));
    const graph = new ReviewPlanEvaluationGraph({
      diagnose,
      saveCheckpoint: vi.fn(async () => undefined),
    });
    await graph.run({
      planId: 'plan-1',
      operation: 'evaluate',
      evaluationId: 'evaluation-1',
      aiArtifactId: 'artifact-existing',
      inputFingerprint: 'fingerprint-1',
      retryCount: 0,
      graphSchemaVersion: 1,
    });
    const recovered = await graph.run({
      planId: 'plan-1',
      operation: 'evaluate',
      evaluationId: 'evaluation-2',
      inputFingerprint: 'fingerprint-2',
      retryCount: 0,
      graphSchemaVersion: 1,
    });

    expect(diagnose).toHaveBeenCalledTimes(1);
    expect(recovered.aiArtifactId).toBe('artifact-new');
  });

  it('诊断节点异常时收敛为带稳定错误码的 blocked checkpoint', async () => {
    const saveCheckpoint = vi.fn(async () => undefined);
    const graph = new ReviewPlanEvaluationGraph({
      diagnose: vi.fn(async () => {
        throw new Error('provider_unavailable');
      }),
      saveCheckpoint,
    });

    const result = await graph.run({
      planId: 'plan-1',
      operation: 'evaluate',
      evaluationId: 'evaluation-1',
      inputFingerprint: 'fingerprint-1',
      retryCount: 0,
      graphSchemaVersion: 1,
    });

    expect(result.validationStatus).toBe('blocked');
    expect(result.errorCode).toBe('review_plan_diagnosis_failed');
    expect(saveCheckpoint).toHaveBeenCalledWith(
      expect.objectContaining({
        validationStatus: 'blocked',
        errorCode: 'review_plan_diagnosis_failed',
      })
    );
  });
});
