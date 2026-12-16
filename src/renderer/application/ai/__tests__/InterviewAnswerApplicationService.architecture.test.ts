// src/renderer/application/ai/__tests__/InterviewAnswerApplicationService.architecture.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { InterviewAnswerApplicationService } from '../InterviewAnswerApplicationService';
import type { InterviewAnswerInput } from '../InterviewAnswerApplicationService';
import { createTestAiTaskRequestController } from '../../flows/ai/__test__/testAiTaskRequestController';
import type { AiTaskBusinessAdapter } from '../../flows/ai/aiTaskBusinessAdapter';
import type { LoggerPort } from '../../../domain/ports/logger';
import type { ConfigPort } from '../../../domain/ports/config';
import type { CardStrategyFactory, CardStrategy } from '../CardStrategyFactory';

describe('InterviewAnswerApplicationService architecture', () => {
  it('业务服务不通过 Provider 能力旁路参与 AI 执行', () => {
    const serviceSource = readFileSync(
      new URL('../InterviewAnswerApplicationService.ts', import.meta.url),
      'utf8'
    );

    expect(serviceSource).not.toContain('getProviderCapability');
  });

  it('业务输入不携带 Provider 或模型选择字段', () => {
    const serviceSource = readFileSync(
      new URL('../InterviewAnswerApplicationService.ts', import.meta.url),
      'utf8'
    );

    expect(serviceSource).not.toMatch(/providerId\??:\s*string/);
    expect(serviceSource).not.toMatch(/model\??:\s*string/);
    expect(serviceSource).not.toContain('input.providerId');
    expect(serviceSource).not.toContain('input.model');
  });

  // Mock dependencies
  const createMockDeps = () => {
    /** 中文：测试用的统一业务适配器，不暴露通用编排器实现。 */
    const aiTaskBusinessAdapter = {
      prepareTaskInput: vi.fn().mockResolvedValue({
        prompt: 'test prompt',
        structuredInput: { question: 'test question' },
        requestMetadata: {
          requestId: 1,
          cardId: 'card-1',
          shortTermEnabled: false,
          longTermEnabled: false,
          shortTermCount: 0,
          longTermTopK: 0,
          knowledgeBaseCount: 0,
        },
        requestLogBase: {
          requestId: 1,
          cardId: 'card-1',
          shortTermEnabled: false,
          longTermEnabled: false,
          shortTermCount: 0,
          longTermTopK: 0,
          knowledgeBaseCount: 0,
          timeoutMs: 60000,
        },
        buildPromptDigestMeta: vi.fn(),
        longTermBlockCount: 0,
      }),
      executeWaitTask: vi.fn(),
      executeStreamTask: vi.fn(() => ({
        cancelMode: 'hard' as const,
        cancel: vi.fn(),
        unsubscribe: vi.fn(),
        completion: Promise.resolve(undefined),
      })),
    } as unknown as AiTaskBusinessAdapter;

    return {
      aiTaskBusinessAdapter,
    logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } as unknown as LoggerPort,
    config: {
      getMaxConcurrentRequests: vi.fn().mockReturnValue(4),
    } as unknown as ConfigPort,
      cardStrategyFactory: { create: vi.fn().mockReturnValue({ resolveCardId: vi.fn().mockResolvedValue('card-1'), saveAnswer: vi.fn().mockResolvedValue(undefined) }) } as unknown as CardStrategyFactory,
    };
  };

  let mockDeps: ReturnType<typeof createMockDeps>;

  beforeEach(() => {
    InterviewAnswerApplicationService.resetInFlightForTest();
    mockDeps = createMockDeps();
    vi.clearAllMocks();
  });

  describe('Constructor Architecture', () => {
    it('should have correct constructor signature without orchestrator', () => {
      // After refactor, constructor should NOT accept orchestrator
      expect(() => {
        new InterviewAnswerApplicationService(
          mockDeps.aiTaskBusinessAdapter,
          mockDeps.logger,
          mockDeps.config,
          mockDeps.cardStrategyFactory
        );
      }).not.toThrow();
    });

    it('should have requestIdCounter instance variable initialized to 0', () => {
      const service = new InterviewAnswerApplicationService(
        mockDeps.aiTaskBusinessAdapter,
        mockDeps.logger,
        mockDeps.config,
        mockDeps.cardStrategyFactory
      );

      // Verify the service has the requestIdCounter property
      expect(service).toHaveProperty('requestIdCounter');
      // Should start at 0
      expect((service as unknown as { requestIdCounter: number }).requestIdCounter).toBe(0);
    });
  });

  describe('execute() Input Architecture', () => {
    it('should accept the generic request controller as execute input parameter', async () => {
      const service = new InterviewAnswerApplicationService(
        mockDeps.aiTaskBusinessAdapter,
        mockDeps.logger,
        mockDeps.config,
        mockDeps.cardStrategyFactory
      );

      const requestController = createTestAiTaskRequestController();

      await service.execute({
        source: 'replay',
        question: 'test question',
        cardId: 'card-1',
        requestController,
      });

      expect(requestController.getState()).toMatchObject({
        status: 'streaming',
        taskType: 'interview-answer',
        cardId: 'card-1',
      });
    });

    it('should fail if request controller is not provided in execute input', async () => {
      const service = new InterviewAnswerApplicationService(
        mockDeps.aiTaskBusinessAdapter,
        mockDeps.logger,
        mockDeps.config,
        mockDeps.cardStrategyFactory
      );

      await expect(service.execute({
        source: 'replay',
        question: 'test',
        // requestController: NOT PROVIDED - testing error case
      } as unknown as InterviewAnswerInput)).rejects.toThrow('requestController is required in execute input');
    });
  });
});
