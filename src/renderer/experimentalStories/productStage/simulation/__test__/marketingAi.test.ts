// 官网演示结果必须通过正式任务契约，取消后不能继续推送。
import { afterEach, expect, it, vi } from 'vitest';
import { createInterviewAnswerTaskSpec } from 'lib/ai/taskSpecs/interviewAnswerTaskSpec';
import { createInterviewContextResumeTaskSpec, createInterviewContextJobTaskSpec } from 'lib/ai/taskSpecs/interviewContextTaskSpecs';
import { createReplayCardReviewTaskSpec, createReplaySessionReviewTaskSpec } from 'lib/ai/taskSpecs/replayReviewTaskSpecs';
import { createMarketingAi } from '../marketingAi';

afterEach(() => vi.useRealTimers());
it('returns usable answers, extractions and reviews through real task interpreters', async () => {
  const { api } = createMarketingAi(0);
  const specs = [createInterviewAnswerTaskSpec(), createInterviewContextResumeTaskSpec(), createInterviewContextJobTaskSpec(), createReplayCardReviewTaskSpec(), createReplaySessionReviewTaskSpec()];
  for (const spec of specs) {
    const result = await api.executeAiTask({ question: '如何保证缓存一致性？', requestMeta: { taskType: spec.taskType } });
    const resolved = spec.resultContract.resolve(result);
    expect(resolved.state, `${spec.taskType}: ${JSON.stringify(resolved.quality)}`).toBe('complete');
    expect(resolved.result).not.toHaveProperty('status', 'failed');
  }
});
it('streams progressive JSON and completes once; cancellation stops pending events', async () => {
  vi.useFakeTimers();
  const { api, dispose } = createMarketingAi(600);
  const events = vi.fn();
  api.streamAiTask({ question: '缓存一致性' }, events);
  await vi.advanceTimersByTimeAsync(800);
  expect(events.mock.calls.filter(([event]) => event.type === 'text-delta').length).toBeGreaterThan(1);
  expect(events.mock.calls.filter(([event]) => event.type === 'done')).toHaveLength(1);
  const canceled = vi.fn();
  const session = api.streamAiTask({ question: '事务' }, canceled);
  session.cancel();
  await vi.runAllTimersAsync();
  expect(canceled).not.toHaveBeenCalled();
  const unmounted = vi.fn();
  api.streamAiTask({ question: '事务' }, unmounted);
  dispose();
  await vi.runAllTimersAsync();
  expect(unmounted).not.toHaveBeenCalled();
});

it('delivers complete interviewer and plan results through their actual contracts', async () => {
  const {createCandidateAssessmentTaskSpec,createInterviewerFirstQuestionTaskSpec,createNextQuestionSuggestionTaskSpec,createInterviewerSessionReviewTaskSpec}=await import('lib/ai/taskSpecs/interviewerReviewTaskSpecs');
  const {createReviewPlanGenerationTaskSpec}=await import('lib/ai/taskSpecs/reviewPlanTaskSpecs');
  const {createReviewPlanDiagnosisTaskSpec}=await import('lib/ai/taskSpecs/reviewPlanDiagnosisTaskSpec');
  const {createReviewPlanAdjustmentTaskSpec}=await import('lib/ai/taskSpecs/reviewPlanAdjustmentTaskSpec');
  const specs=[createCandidateAssessmentTaskSpec(),createInterviewerFirstQuestionTaskSpec(),createNextQuestionSuggestionTaskSpec(),createInterviewerSessionReviewTaskSpec(),createReviewPlanGenerationTaskSpec(),createReviewPlanDiagnosisTaskSpec({validEvidenceRefs:['C1'],validTriggerCodes:['repeated_difficulty'],triggerEvidenceRefs:{repeated_difficulty:['C1']}}),createReviewPlanAdjustmentTaskSpec({validCardRefs:['C1'],validStageRefs:['S1']})];
  const {api}=createMarketingAi(0);
  for(const spec of specs){
    const result=await api.executeAiTask({question:JSON.stringify({requiredFindings:[{code:'repeated_difficulty',evidenceRefs:['C1']}],cards:[{cardRef:'C1'}],evidence:[{evidenceId:'Q1'}],stageSkeleton:[{order:1},{order:2},{order:3}]}),requestMeta:{taskType:spec.taskType}});
    const resolved=spec.resultContract.resolve(result);
    expect(resolved.state,spec.taskType).toBe('complete');
    expect(resolved.result,spec.taskType).not.toHaveProperty('status','failed');
  }
});
