// Strategy update helpers for InterviewApplicationService.

import type { Logger } from 'lib/logger/Logger';

import type { SttStreamingMode } from '../../flows/shared/streamingFlow';
import type { QuestionFormatStrategy } from '../../mapping/questionFormat';
import type {
  AiTriggerStrategy,
  MemoryConfig,
  SttAutoCommitConfig,
} from '../../state/interviewState';
import type { InterviewCoordinator } from '../coordinator/core/interviewCoordinator';
import type { InterviewStrategyManager } from './interviewStrategyManager';
import {
  updateAiRequestTimeout,
  updateAiTriggerStrategy,
  updateMemoryConfig,
  updateQuestionFormatStrategy,
  updateSttAutoCommitConfig,
  updateSttStreamingMode,
} from './strategyUpdates';

export type StrategyDeps = {
  strategyManager: InterviewStrategyManager;
  coordinator: InterviewCoordinator;
  logger: Logger;
};

/**
 * Creates the dependencies needed by strategy update helpers.
 */
export const createStrategyDeps = (
  strategyManager: InterviewStrategyManager,
  coordinator: InterviewCoordinator,
  logger: Logger
): StrategyDeps => ({
  strategyManager,
  coordinator,
  logger,
});

/**
 * Applies a streaming mode update via the strategy manager.
 */
export const applySttStreamingMode = (
  deps: StrategyDeps,
  mode: SttStreamingMode
): void => {
  updateSttStreamingMode(deps, mode);
};

/**
 * Applies an AI trigger strategy update via the strategy manager.
 */
export const applyAiTriggerStrategy = (
  deps: StrategyDeps,
  strategy: AiTriggerStrategy
): void => {
  updateAiTriggerStrategy(deps, strategy);
};

/**
 * Applies an STT auto-commit configuration update.
 */
export const applySttAutoCommitConfig = (
  deps: StrategyDeps,
  config: SttAutoCommitConfig
): void => {
  updateSttAutoCommitConfig(deps, config);
};

/**
 * Applies a question format strategy update.
 */
export const applyQuestionFormatStrategy = (
  deps: StrategyDeps,
  strategy: QuestionFormatStrategy
): void => {
  updateQuestionFormatStrategy(deps, strategy);
};

/**
 * Applies an AI request timeout update.
 */
export const applyAiRequestTimeout = (
  deps: StrategyDeps,
  value: number
): void => {
  updateAiRequestTimeout(deps, value);
};

/**
 * Applies memory configuration updates.
 */
export const applyMemoryConfig = (
  deps: StrategyDeps,
  config: MemoryConfig
): void => {
  updateMemoryConfig(deps, config);
};
