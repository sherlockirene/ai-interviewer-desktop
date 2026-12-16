import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { AiTaskType } from '../../types';
import {
  createInterviewAnswerTaskSpec,
} from '../../taskSpecs/interviewAnswerTaskSpec';
import {
  createInterviewContextJobTaskSpec,
  createInterviewContextResumeTaskSpec,
} from '../../taskSpecs/interviewContextTaskSpecs';
import {
  createCandidateAssessmentTaskSpec,
  createInterviewerFirstQuestionTaskSpec,
  createInterviewerSessionReviewTaskSpec,
  createNextQuestionSuggestionTaskSpec,
} from '../../taskSpecs/interviewerReviewTaskSpecs';
import {
  createReplayCardReviewTaskSpec,
  createReplaySessionReviewTaskSpec,
} from '../../taskSpecs/replayReviewTaskSpecs';
import { createReviewPlanGenerationTaskSpec } from '../../taskSpecs/reviewPlanTaskSpecs';
import { createReviewPlanDiagnosisTaskSpec } from '../../taskSpecs/reviewPlanDiagnosisTaskSpec';
import { createReviewPlanAdjustmentTaskSpec } from '../../taskSpecs/reviewPlanAdjustmentTaskSpec';
import { SUPPORTED_AI_TASK_TYPES } from '../../taskTypes';

const projectRoot = process.cwd();

const readSource = (path: string): string =>
  readFileSync(resolve(projectRoot, path), 'utf8');

import { createMockInterviewQuestionTaskSpec } from 'lib/ai/taskSpecs/mockInterviewQuestionTaskSpec';

const createAllTaskSpecs = () => [
  createMockInterviewQuestionTaskSpec(),
  createInterviewAnswerTaskSpec(),
  createInterviewContextResumeTaskSpec(),
  createInterviewContextJobTaskSpec(),
  createReplayCardReviewTaskSpec(),
  createReplaySessionReviewTaskSpec(),
  createReviewPlanGenerationTaskSpec(),
  createReviewPlanDiagnosisTaskSpec({ validEvidenceRefs: [] }),
  createReviewPlanAdjustmentTaskSpec({ validCardRefs: [], validStageRefs: [] }),
  createCandidateAssessmentTaskSpec(),
  createNextQuestionSuggestionTaskSpec(),
  createInterviewerFirstQuestionTaskSpec(),
  createInterviewerSessionReviewTaskSpec(),
];

describe('structuredOutput adoption', () => {
  it('keeps AI JSON parsing centralized outside low-level parser modules', () => {
    const directParserConsumers = [
      'src/lib/ai/extraction/extractionPayloadParser.ts',
    ];

    for (const filePath of directParserConsumers) {
      const source = readSource(filePath);
      expect(source).not.toContain('RobustJsonParser');
      expect(source).toContain('parseAiStructuredObjectResult');
    }
  });

  it('requires replay and interviewer review task specs to use the structured adapter', () => {
    const taskSpecFiles = [
      'src/lib/ai/taskSpecs/replayReviewTaskSpecs.ts',
      'src/lib/ai/taskSpecs/interviewerReviewTaskSpecs.ts',
    ];

    for (const filePath of taskSpecFiles) {
      const source = readSource(filePath);
      expect(source).toContain('createStructuredTaskResultContract');
      expect(source).toContain('selectInput');
    }
  });

  it('covers every declared AI task type with a task spec', () => {
    const expectedTaskTypes: AiTaskType[] = [...SUPPORTED_AI_TASK_TYPES];

    expect(createAllTaskSpecs().map(spec => spec.taskType).sort()).toEqual(
      expectedTaskTypes.sort()
    );
  });

  it('requires every non-realtime task to declare context selection', () => {
    for (const spec of createAllTaskSpecs()) {
      if (spec.taskType === 'interview-answer') {
        continue;
      }
      expect(
        spec.contextPolicy?.selectInput,
        `${spec.taskType} must declare contextPolicy.selectInput`
      ).toBeTypeOf('function');
    }
  });

  it('requires every non-answer task to declare the unified result contract', () => {
    for (const spec of createAllTaskSpecs()) {
      if (spec.taskType === 'interview-answer') {
        continue;
      }

      expect(spec.resultContract, `${spec.taskType} must declare resultContract`).toBeDefined();
    }
  });

  it('keeps manual task interpretation isolated to the task result resolver', () => {
    const productionFiles = [
      'src/renderer/application/domain/interview/InterviewContextExtractionApplicationService.ts',
      'src/renderer/application/domain/replay/review/ReplayReviewApplicationService.ts',
      'src/renderer/application/domain/replay/interviewerReview/InterviewerReviewApplicationService.ts',
    ];

    for (const filePath of productionFiles) {
      const source = readSource(filePath);
      expect(source).not.toContain('.interpretResult(');
    }

    expect(
      readSource(
        'src/renderer/application/flows/ai/aiTaskResultResolver.ts'
      )
    ).toContain('resolveAiTaskResolution');
  });

  it('keeps replay review executors on the shared task runner', () => {
    const executorFiles = [
      'src/renderer/application/domain/replay/review/ReplayReviewApplicationService.ts',
      'src/renderer/application/domain/replay/interviewerReview/InterviewerReviewApplicationService.ts',
    ];

    for (const filePath of executorFiles) {
      const source = readSource(filePath);
      expect(source).toContain('createAiTaskRuntimeFactory');
      expect(source).toContain('createBusinessAdapter');
      expect(source).not.toContain('new AiTaskDeliveryExecutor');
      expect(source).toContain('executeWaitTask');
      expect(source).not.toContain('executeTask');
      expect(source).not.toContain('spec.interpretResult(result)');
    }
  });
});
