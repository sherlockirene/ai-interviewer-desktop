// @vitest-environment jsdom
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type {
  ReviewPlanDiagnosisArtifactView,
  ReviewPlanDiagnosisController,
} from '../useReviewPlanAutomaticDiagnosis';
import { useReviewPlanAutomaticDiagnosis } from '../useReviewPlanAutomaticDiagnosis';

describe('useReviewPlanAutomaticDiagnosis', () => {
  it('稳定 pending 评估失败后保持失败状态，不因重渲染立即重复请求', async () => {
    const selected = { plan: { id: 'plan-1' } } as never;
    const selectedEvaluation = {
      planId: 'plan-1',
      inputFingerprint: 'fingerprint-1',
      aiStatus: 'pending',
      triggerReasons: [
        { code: 'progress_checkpoint', tone: 'stable', evidence: [] },
      ],
    } as never;
    const enhanceEvaluation = vi
      .fn()
      .mockRejectedValue(new Error('checkpoint_write_failed'));
    const diagnosisController = {
      enhanceEvaluation,
      loadArtifact: vi.fn(),
    } as unknown as ReviewPlanDiagnosisController;
    const setEvaluations = vi.fn();
    const setDiagnosisArtifacts = vi.fn();

    const { rerender } = renderHook(
      ({ evaluation }) =>
        useReviewPlanAutomaticDiagnosis({
          selected,
          selectedEvaluation: evaluation,
          diagnosisController,
          attempts: [],
          reviewsByAttemptId: {},
          cardsById: {},
          memoryStates: [],
          reviewLogs: [],
          queue: undefined,
          practiceCards: new Map(),
          setEvaluations,
          setDiagnosisArtifacts,
        }),
      { initialProps: { evaluation: selectedEvaluation } }
    );

    await waitFor(() => expect(enhanceEvaluation).toHaveBeenCalledTimes(1));
    expect(setEvaluations).toHaveBeenCalledWith(expect.any(Function));

    rerender({ evaluation: selectedEvaluation });
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(enhanceEvaluation).toHaveBeenCalledTimes(1);
  });

  it('手动重试进入 pending 后不被自动诊断 Hook 重复派发', async () => {
    const selected = { plan: { id: 'plan-1' } } as never;
    const manualPending = {
      planId: 'plan-1',
      inputFingerprint: 'fingerprint-manual',
      triggerMode: 'manual',
      aiStatus: 'pending',
      triggerReasons: [
        { code: 'repeated_difficulty', tone: 'focus', evidence: [] },
      ],
    } as never;
    const enhanceEvaluation = vi.fn(async () => manualPending);
    const diagnosisController = {
      enhanceEvaluation,
      loadArtifact: vi.fn(),
    } as unknown as ReviewPlanDiagnosisController;

    renderHook(() =>
      useReviewPlanAutomaticDiagnosis({
        selected,
        selectedEvaluation: manualPending,
        diagnosisController,
        attempts: [],
        reviewsByAttemptId: {},
        cardsById: {},
        memoryStates: [],
        reviewLogs: [],
        queue: undefined,
        practiceCards: new Map(),
        setEvaluations: vi.fn(),
        setDiagnosisArtifacts: vi.fn(),
      })
    );

    await new Promise(resolve => setTimeout(resolve, 20));
    expect(enhanceEvaluation).not.toHaveBeenCalled();
  });
});
