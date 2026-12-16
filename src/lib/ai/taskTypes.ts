// Shared AI task type registries for model override and routing features.

import type { AiTaskType } from './types';

/** 支持独立模型覆盖配置的 AI 任务类型清单。 */
export const SUPPORTED_AI_TASK_TYPES = [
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
] as const satisfies readonly AiTaskType[];

/** 判断未知值是否为程序支持的 AI 任务类型。 */
export const isAiTaskType = (value: unknown): value is AiTaskType =>
  typeof value === 'string' &&
  (SUPPORTED_AI_TASK_TYPES as readonly string[]).includes(value);
