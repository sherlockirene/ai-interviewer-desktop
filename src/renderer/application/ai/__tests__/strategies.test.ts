import { describe, it, expect, vi } from 'vitest';
import type { AiTaskCommitContext } from 'shared/ai/aiTaskCommit';
import type { PersistencePort } from '../../../domain/ports/persistence';
import { InterviewCardStrategy, ReplayCardStrategy } from '../strategies';
import type { UnifiedAiRequestInput } from '../../../domain/ai/contracts';

describe('InterviewCardStrategy', () => {
  it('should create new card via persistence', async () => {
    const mockPersistence: PersistencePort = {
      saveAnswer: vi.fn(),
      savePartial: vi.fn(),
      updateCard: vi.fn(),
      createCard: vi.fn().mockResolvedValue('new-card-id'),
      loadAnswer: vi.fn(),
    };

    const strategy = new InterviewCardStrategy(mockPersistence);
    const input: UnifiedAiRequestInput = {
      question: 'What is TypeScript?',
      source: 'interview',
    };

    const result = await strategy.resolveCardId(input);

    expect(result).toBe('new-card-id');
    expect(mockPersistence.createCard).toHaveBeenCalledWith('What is TypeScript?');
    expect(mockPersistence.createCard).toHaveBeenCalledTimes(1);
  });

  it('forwards the AI commit context only when persistence is versioned', async () => {
    const mockPersistence: PersistencePort = {
      saveAnswer: vi.fn(),
      savePartial: vi.fn(),
      updateCard: vi.fn(),
      createCard: vi.fn(),
      loadAnswer: vi.fn(),
    };
    const strategy = new InterviewCardStrategy(mockPersistence);
    const commitContext: AiTaskCommitContext = {
      /** 测试用的 AI 结果作用域。 */
      scopeKey: 'qa:card-1',
      /** 测试用的同作用域请求版本。 */
      requestVersion: 2,
    };

    await strategy.saveAnswer(
      'card-1',
      { summary: '摘要', keyPoints: [], explanation: '' },
      { totalDurationMs: 1, streamDeltaCount: 1, streamFallbackOccurred: false },
      commitContext
    );

    expect(mockPersistence.saveAnswer).toHaveBeenCalledWith(
      'card-1',
      expect.anything(),
      expect.anything(),
      commitContext
    );
  });

  it('forwards the request session when the AI result has a fixed target', async () => {
    const mockPersistence: PersistencePort = {
      saveAnswer: vi.fn(),
      savePartial: vi.fn(),
      updateCard: vi.fn(),
      createCard: vi.fn(),
      loadAnswer: vi.fn(),
    };
    const strategy = new InterviewCardStrategy(mockPersistence);

    await strategy.saveAnswer(
      'card-1',
      { summary: '摘要', keyPoints: [], explanation: '' },
      { totalDurationMs: 1, streamDeltaCount: 1, streamFallbackOccurred: false },
      undefined,
      'session-started'
    );

    expect(mockPersistence.saveAnswer).toHaveBeenCalledWith(
      'card-1',
      expect.anything(),
      expect.anything(),
      undefined,
      'session-started'
    );
  });
});

describe('ReplayCardStrategy', () => {
  it('should use existing cardId', async () => {
    const mockPersistence: PersistencePort = {
      saveAnswer: vi.fn(),
      savePartial: vi.fn(),
      updateCard: vi.fn(),
      createCard: vi.fn(),
      loadAnswer: vi.fn(),
    };
    const strategy = new ReplayCardStrategy(mockPersistence);
    const input: UnifiedAiRequestInput = {
      question: 'What is TypeScript?',
      cardId: 'existing-card-id',
      source: 'replay',
    };

    const result = await strategy.resolveCardId(input);

    expect(result).toBe('existing-card-id');
  });

  it('should throw if cardId missing', async () => {
    const mockPersistence: PersistencePort = {
      saveAnswer: vi.fn(),
      savePartial: vi.fn(),
      updateCard: vi.fn(),
      createCard: vi.fn(),
      loadAnswer: vi.fn(),
    };
    const strategy = new ReplayCardStrategy(mockPersistence);
    const input: UnifiedAiRequestInput = {
      question: 'What is TypeScript?',
      source: 'replay',
    };

    await expect(strategy.resolveCardId(input)).rejects.toThrow('Replay requires cardId');
  });
});
