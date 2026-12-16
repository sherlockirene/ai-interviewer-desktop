import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { createInterviewAnswerTaskSpec } from '../taskSpecs/interviewAnswerTaskSpec';
import {
  createInterviewContextJobTaskSpec,
  createInterviewContextResumeTaskSpec,
} from '../taskSpecs/interviewContextTaskSpecs';
import {
  createInterviewerFirstQuestionTaskSpec,
  createCandidateAssessmentTaskSpec,
  createInterviewerSessionReviewTaskSpec,
  createNextQuestionSuggestionTaskSpec,
} from '../taskSpecs/interviewerReviewTaskSpecs';
import {
  createReplayCardReviewTaskSpec,
  createReplaySessionReviewTaskSpec,
} from '../taskSpecs/replayReviewTaskSpecs';
import { createReviewPlanAdjustmentTaskSpec } from '../taskSpecs/reviewPlanAdjustmentTaskSpec';
import { createReviewPlanDiagnosisTaskSpec } from '../taskSpecs/reviewPlanDiagnosisTaskSpec';
import { createReviewPlanGenerationTaskSpec } from '../taskSpecs/reviewPlanTaskSpecs';

/** 当前所有文本任务的实例；选项只使用最小合法短引用边界。 */
const createTextTaskSpecs = () => [
  createInterviewAnswerTaskSpec(),
  createInterviewContextResumeTaskSpec(),
  createInterviewContextJobTaskSpec(),
  createReplayCardReviewTaskSpec(),
  createReplaySessionReviewTaskSpec(),
  createReviewPlanGenerationTaskSpec(),
  createReviewPlanDiagnosisTaskSpec({ validEvidenceRefs: [] }),
  createReviewPlanAdjustmentTaskSpec({
    validCardRefs: [],
    validStageRefs: [],
  }),
  createInterviewerFirstQuestionTaskSpec(),
  createCandidateAssessmentTaskSpec(),
  createNextQuestionSuggestionTaskSpec(),
  createInterviewerSessionReviewTaskSpec(),
];

describe('AI 任务结果契约结构守卫', () => {
  it('所有文本 TaskSpec 只通过 resultContract 处理结果', () => {
    for (const spec of createTextTaskSpecs()) {
      expect(spec.resultContract).toBeDefined();
      expect(spec).not.toHaveProperty('structuredOutput');
      expect(spec).not.toHaveProperty('interpretResult');
      expect(spec).not.toHaveProperty('recoverPartialResult');
      expect(spec).not.toHaveProperty('projectStreamDelta');
    }
  });

  it('AiTaskSpec 类型不再声明旧结果字段', () => {
    const source = fs.readFileSync(
      path.join(__dirname, '../taskSpecs/AiTaskSpec.ts'),
      'utf8'
    );

    expect(source).not.toMatch(/^\s+structuredOutput\??\s*:/m);
    expect(source).not.toMatch(/^\s+interpretResult\??\s*:/m);
    expect(source).not.toMatch(/^\s+recoverPartialResult\??\s*:/m);
    expect(source).not.toMatch(/^\s+projectStreamDelta\??\s*:/m);
  });

  it('公共执行器不直接导入解析器或识别旧 TaskSpec 字段', () => {
    const source = fs.readFileSync(
      path.join(
        __dirname,
        '../../../renderer/application/flows/ai/executeAiTask.ts'
      ),
      'utf8'
    );

    expect(source).not.toContain('parseAiStructuredObject');
    expect(source).not.toContain('spec.structuredOutput');
    expect(source).not.toContain('spec.interpretResult');
    expect(source).not.toContain('spec.recoverPartialResult');
    expect(source).not.toContain('spec.projectStreamDelta');
  });

  it('公共任务执行器不再保留裸结果兼容出口', () => {
    const outcomeSource = fs.readFileSync(
      path.join(
        __dirname,
        '../../../renderer/application/flows/ai/aiTaskOutcome.ts'
      ),
      'utf8'
    );
    const executorSource = fs.readFileSync(
      path.join(
        __dirname,
        '../../../renderer/application/flows/ai/executeAiTask.ts'
      ),
      'utf8'
    );
    const orchestratorSource = fs.readFileSync(
      path.join(
        __dirname,
        '../../../renderer/application/flows/ai/aiRequestExecution.ts'
      ),
      'utf8'
    );

    expect(outcomeSource).not.toMatch(
      /export const requireAiTaskDeliveredOutcome\s*=/
    );
    expect(executorSource).not.toMatch(/export const executeAiTask\s*=/);
    expect(executorSource).not.toContain('tryRecoverAiTaskResult');
    expect(executorSource).not.toMatch(/export const executeAiTaskWithDeps\s*=/);
    // 中文：当前 executeWaitTask 是统一 TaskRunner 的正式入口，不是旧裸结果兼容出口。
    expect(orchestratorSource).toMatch(/public async executeWaitTask\s*</);
    expect(orchestratorSource).not.toContain('tryRecoverAiTaskResult');
  });

  it('结构守卫覆盖业务生产层的结果绕过入口', () => {
    const source = fs.readFileSync(
      path.join(__dirname, '../../../../scripts/check-ai-task-policy.ts'),
      'utf8'
    );

    expect(source).toContain('BUSINESS_PRODUCTION_ROOT');
    expect(source).toContain('BUSINESS_RESULT_BYPASS_PATTERN');
    expect(source).toContain('parseAiStructuredObject');
    expect(source).toContain('tryInterpretAiTaskResult');
  });
});
