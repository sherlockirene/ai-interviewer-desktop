// 手动计划诊断生命周期的状态写回和请求边界测试。
// @vitest-environment jsdom
import { renderHook, act } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import type {
  ReviewPlanAiDiagnosisResult,
  ReviewPlanEvaluation,
} from 'shared/review-plan/types';
import {
  useReviewPlanManualDiagnosis,
  type ReviewPlanManualDiagnosisController,
} from '../useReviewPlanManualDiagnosis';
import type { ReviewPlanDiagnosisArtifactView } from '../useReviewPlanDiagnosisController';

const evaluation: ReviewPlanEvaluation = {
  id: 'evaluation-1',
  planId: 'plan-1',
  planVersionId: 'version-1',
  windowStartAt: 1,
  windowEndAt: 2,
  evaluatedAttemptIds: [],
  diagnoses: [],
  triggerMode: 'automatic',
  triggerReasons: [
    { code: 'repeated_difficulty', tone: 'focus', evidence: [] },
  ],
  aiStatus: 'failed',
  aiErrorCode: 'review_plan_ai_diagnosis_failed',
  inputFingerprint: 'fingerprint-1',
  createdAt: 2,
};

const aiResult: ReviewPlanEvaluation = {
  ...evaluation,
  triggerMode: 'manual',
  aiStatus: 'ready',
  aiErrorCode: undefined,
  aiArtifactId: 'artifact-1',
};

describe('useReviewPlanManualDiagnosis', () => {
  it('同一计划的手动诊断未结束前不会重复派发', async () => {
    let resolveEnhance: ((value: ReviewPlanEvaluation) => void) | undefined;
    const pendingEnhance = new Promise<ReviewPlanEvaluation>(resolve => {
      resolveEnhance = resolve;
    });
    const enhanceEvaluation = vi.fn(
      () => pendingEnhance
    );
    const controller = {
      enhanceEvaluation,
      loadArtifact: vi.fn(async () => null),
    } as unknown as ReviewPlanManualDiagnosisController;
    const selected = {
      plan: { id: 'plan-1' },
      version: { id: 'version-1' },
    } as never;
    const { result } = renderHook(() => {
      const [evaluations, setEvaluations] = React.useState(
        new Map([[evaluation.planId, evaluation]])
      );
      const retry = useReviewPlanManualDiagnosis({
        selected,
        selectedEvaluation: evaluations.get('plan-1'),
        diagnosisController: controller,
        attempts: [],
        reviewsByAttemptId: {},
        cardsById: {},
        memoryStates: [],
        reviewLogs: [],
        queue: undefined,
        setEvaluations,
        setDiagnosisArtifacts: vi.fn(),
      });
      return { retry };
    });

    let firstRun: Promise<void> | undefined;
    act(() => {
      firstRun = result.current.retry();
    });
    act(() => {
      void result.current.retry();
    });
    expect(enhanceEvaluation).toHaveBeenCalledTimes(1);
    resolveEnhance?.(aiResult);
    await act(async () => {
      await firstRun;
    });
  });

  it('手动重试只执行一次并写回成功的诊断与产物', async () => {
    const enhanceEvaluation = vi.fn(async () => aiResult);
    const loadArtifact = vi.fn(async () => ({
      result: {
        status: 'ready',
        proposal: {
          summary: '已恢复',
          confidence: { level: 'high', reason: '证据充分' },
          insights: [],
          actionIntents: [],
        },
      } as ReviewPlanAiDiagnosisResult,
    }));
    const controller = {
      enhanceEvaluation,
      loadArtifact,
    } as unknown as ReviewPlanManualDiagnosisController;
    const selected = {
      plan: { id: 'plan-1' },
      version: { id: 'version-1' },
    } as never;

    const { result } = renderHook(() => {
      const [evaluations, setEvaluations] = React.useState(
        new Map([[evaluation.planId, evaluation]])
      );
      const [artifacts, setArtifacts] = React.useState(new Map());
      const retry = useReviewPlanManualDiagnosis({
        selected,
        selectedEvaluation: evaluations.get('plan-1'),
        diagnosisController: controller,
        attempts: [],
        reviewsByAttemptId: {},
        cardsById: {},
        memoryStates: [],
        reviewLogs: [],
        queue: undefined,
        setEvaluations,
        setDiagnosisArtifacts: setArtifacts,
      });
      return { retry, evaluation: evaluations.get('plan-1'), artifacts };
    });

    await act(async () => {
      await result.current.retry();
    });

    expect(enhanceEvaluation).toHaveBeenCalledTimes(1);
    expect(enhanceEvaluation).toHaveBeenCalledWith(
      expect.objectContaining({
        evaluation: expect.objectContaining({
          triggerMode: 'manual',
          aiStatus: 'pending',
        }),
      })
    );
    expect(result.current.evaluation).toMatchObject({
      aiStatus: 'ready',
      aiArtifactId: 'artifact-1',
    });
    expect(result.current.artifacts.get('plan-1')).toBeDefined();
  });

  it('手动重试失败后保留失败状态，不自动再次派发', async () => {
    const enhanceEvaluation = vi.fn(async () => {
      throw new Error('provider_unavailable');
    });
    const controller = {
      enhanceEvaluation,
      loadArtifact: vi.fn(),
    } as unknown as ReviewPlanManualDiagnosisController;
    const selected = { plan: { id: 'plan-1' } } as never;

    const staleArtifact = {
      result: { status: 'ready' },
    } as ReviewPlanDiagnosisArtifactView;
    const { result } = renderHook(() => {
      const [evaluations, setEvaluations] = React.useState(
        new Map([[evaluation.planId, evaluation]])
      );
      const [artifacts, setArtifacts] = React.useState<
        Map<string, ReviewPlanDiagnosisArtifactView>
      >(new Map([['plan-1', staleArtifact]]));
      const retry = useReviewPlanManualDiagnosis({
        selected,
        selectedEvaluation: evaluations.get('plan-1'),
        diagnosisController: controller,
        attempts: [],
        reviewsByAttemptId: {},
        cardsById: {},
        memoryStates: [],
        reviewLogs: [],
        queue: undefined,
        setEvaluations,
        setDiagnosisArtifacts: setArtifacts,
      });
      return { retry, evaluation: evaluations.get('plan-1'), artifacts };
    });

    await act(async () => {
      await result.current.retry();
    });

    expect(enhanceEvaluation).toHaveBeenCalledTimes(1);
    expect(result.current.evaluation).toMatchObject({
      aiStatus: 'failed',
      aiErrorCode: 'review_plan_diagnosis_persistence_failed',
    });
    expect(result.current.artifacts.has('plan-1')).toBe(false);
  });
});
