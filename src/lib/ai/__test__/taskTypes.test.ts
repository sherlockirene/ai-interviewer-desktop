// Tests for shared AI task type registries.

import { describe, expect, it } from 'vitest';

import { SUPPORTED_AI_TASK_TYPES } from '../taskTypes';

describe('taskTypes', () => {
  it('lists every task that can use model overrides', () => {
    expect(SUPPORTED_AI_TASK_TYPES).toEqual([
      'interview-answer',
      'interview-context-resume',
      'interview-context-job',
      'replay-card-review',
      'replay-session-review',
      'review-plan-generation',
      'review-plan-diagnosis',
      'review-plan-adjustment',
      'interviewer-candidate-assessment',
      'interviewer-next-question-suggestion',
      'interviewer-first-question',
      'mock-interview-question',
      'interviewer-session-review',
    ]);
  });
});
