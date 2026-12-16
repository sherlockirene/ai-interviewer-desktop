// Unit tests for strategy update guard behavior.
import { describe, expect, it, vi } from 'vitest';

import type { Logger } from 'lib/logger/Logger';
import { updateMemoryConfig } from '../strategyUpdates';
import type { MemoryConfig } from 'renderer/application/state/interviewState';

const createDeps = () => {
  const strategyManager = {
    getAiTriggerStrategy: vi.fn(),
    setAiTriggerStrategy: vi.fn(),
    setSttStreamingMode: vi.fn(),
    setSttAutoCommitConfig: vi.fn(),
    setQuestionFormatStrategy: vi.fn(),
    getAiRequestTimeoutMs: vi.fn(),
    setAiRequestTimeoutMs: vi.fn(),
    setMemoryConfig: vi.fn(),
  };
  const coordinator = {
    resetAutoTriggeredFinalText: vi.fn(),
    updateSttConfig: vi.fn(),
  };
  const logger: Logger = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };

  return { strategyManager, coordinator, logger };
};

describe('updateMemoryConfig', () => {
  it('guards long-term memory when no knowledge bases selected', () => {
    const deps = createDeps();
    const config: MemoryConfig = {
      shortTermEnabled: false,
      longTermEnabled: true,
      shortTermN: 0,
      longTermTopK: 3,
      knowledgeBaseIds: [],
    };

    updateMemoryConfig(deps, config);

    expect(deps.logger.warn).toHaveBeenCalledWith('memory.config.guard', {
      reason: 'no_knowledge_base',
      longTermEnabled: true,
      knowledgeBaseCount: 0,
    });
    expect(deps.strategyManager.setMemoryConfig).toHaveBeenCalledWith({
      ...config,
      longTermEnabled: false,
      knowledgeBaseIds: [],
    });
  });

  it('keeps long-term enabled when knowledge bases are selected', () => {
    const deps = createDeps();
    const config: MemoryConfig = {
      shortTermEnabled: false,
      longTermEnabled: true,
      shortTermN: 0,
      longTermTopK: 3,
      knowledgeBaseIds: ['kb-1'],
    };

    updateMemoryConfig(deps, config);

    expect(deps.logger.warn).not.toHaveBeenCalled();
    expect(deps.strategyManager.setMemoryConfig).toHaveBeenCalledWith({
      ...config,
      knowledgeBaseIds: ['kb-1'],
    });
  });
});
