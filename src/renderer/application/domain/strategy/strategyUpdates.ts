// strategyUpdates centralizes strategy-related updates for the service.
import type { Logger } from 'lib/logger/Logger';
import type { SttStreamingMode } from '../../flows/shared/streamingFlow';
import type { QuestionFormatStrategy } from '../../mapping/questionFormat';
import type {
  AiTriggerStrategy,
  MemoryConfig,
  SttAutoCommitConfig,
} from '../../state/interviewState';

export type StrategyUpdateDeps = {
  strategyManager: {
    getAiTriggerStrategy: () => AiTriggerStrategy;
    setAiTriggerStrategy: (value: AiTriggerStrategy) => void;
    setSttStreamingMode: (value: SttStreamingMode) => void;
    setSttAutoCommitConfig: (value: SttAutoCommitConfig) => void;
    setQuestionFormatStrategy: (value: QuestionFormatStrategy) => void;
    getAiRequestTimeoutMs: () => number;
    setAiRequestTimeoutMs: (value: number) => void;
    setMemoryConfig: (config: MemoryConfig) => void;
  };
  coordinator: {
    resetAutoTriggeredFinalText: () => void;
    updateSttConfig: (config: { autoCommitSilenceMs: number }) => void;
  };
  logger: Logger;
};

/**
 * Updates the STT streaming mode.
 */
export const updateSttStreamingMode = (
  deps: StrategyUpdateDeps,
  mode: SttStreamingMode
): void => {
  deps.strategyManager.setSttStreamingMode(mode);
};

/**
 * Updates the AI trigger strategy and resets auto-triggered state.
 */
export const updateAiTriggerStrategy = (
  deps: StrategyUpdateDeps,
  strategy: AiTriggerStrategy
): void => {
  if (deps.strategyManager.getAiTriggerStrategy() === strategy) {
    return;
  }
  deps.strategyManager.setAiTriggerStrategy(strategy);
  deps.coordinator.resetAutoTriggeredFinalText();
};

/**
 * Updates the STT auto-commit configuration.
 */
export const updateSttAutoCommitConfig = (
  deps: StrategyUpdateDeps,
  config: SttAutoCommitConfig
): void => {
  deps.strategyManager.setSttAutoCommitConfig(config);
  deps.coordinator.updateSttConfig({
    autoCommitSilenceMs: config.silenceMs,
  });
};

/**
 * Updates the question format strategy.
 */
export const updateQuestionFormatStrategy = (
  deps: StrategyUpdateDeps,
  strategy: QuestionFormatStrategy
): void => {
  deps.strategyManager.setQuestionFormatStrategy(strategy);
};

/**
 * Updates AI request timeout and logs the change.
 */
export const updateAiRequestTimeout = (
  deps: StrategyUpdateDeps,
  value: number
): void => {
  const previous = deps.strategyManager.getAiRequestTimeoutMs();
  if (previous === value) {
    return;
  }
  deps.strategyManager.setAiRequestTimeoutMs(value);
  deps.logger.info('[ai] request timeout updated', {
    previousMs: previous,
    nextMs: value,
  });
};

/**
 * Updates memory config for prompt assembly.
 */
export const updateMemoryConfig = (
  deps: StrategyUpdateDeps,
  config: MemoryConfig
): void => {
  const knowledgeBaseIds = config.knowledgeBaseIds ?? [];
  if (config.longTermEnabled && knowledgeBaseIds.length === 0) {
    deps.logger.warn('memory.config.guard', {
      reason: 'no_knowledge_base',
      longTermEnabled: config.longTermEnabled,
      knowledgeBaseCount: knowledgeBaseIds.length,
    });
    deps.strategyManager.setMemoryConfig({
      ...config,
      longTermEnabled: false,
      knowledgeBaseIds,
    });
    return;
  }
  deps.strategyManager.setMemoryConfig({
    ...config,
    knowledgeBaseIds,
  });
};
