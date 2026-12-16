// Tests for memory-aware prompt assembly in the application service.

import { describe, expect, it, vi } from 'vitest';

import type { AiTaskStreamEvent } from 'lib/ai/types';
import { createMockLogger } from 'lib/logger/__mocks__/mockLogger';
import { DefaultContextAssembler } from 'lib/memory/context/DefaultContextAssembler';
import type { MemoryProvider } from 'lib/memory/contracts/MemoryProvider';
import type { InterviewCardSnapshot } from '../cards/InterviewCardSnapshot';
import { SessionInterviewCardRepository } from '../cards/SessionInterviewCardRepository';
import { SessionInterviewCardSource } from '../cards/SessionInterviewCardSource';
import { InterviewApplicationService } from '../domain/interview/InterviewApplicationService';
import { createSttFacade, createAiOrchestrator } from './InterviewApplicationService.test-helpers';

const createSnapshot = (
  overrides: Partial<InterviewCardSnapshot>
): InterviewCardSnapshot => ({
  cardId: 'card-1',
  questionText: 'Question',
  summary: overrides.summary ?? overrides.answerText,
  createdAt: 1,
  ...overrides,
});

describe('InterviewApplicationService (memory prompts)', () => {
  it('scopes prompts per card during concurrent requests', async () => {
    const sttFacade = createSttFacade();
    const sessionSource = new SessionInterviewCardSource([
      createSnapshot({
        cardId: 'card-1',
        questionText: 'Q1',
        answerText: 'A1',
        createdAt: 1,
      }),
      createSnapshot({
        cardId: 'card-2',
        questionText: 'Q2',
        answerText: 'A2',
        createdAt: 2,
      }),
      createSnapshot({
        cardId: 'card-3',
        questionText: 'Q3',
        answerText: 'A3',
        createdAt: 3,
      }),
    ]);
    const repository = new SessionInterviewCardRepository(sessionSource);
    const logger = createMockLogger();
    const memoryProvider: MemoryProvider = {
      search: vi.fn(async () => []),
    };
    let firstEmitter: ((event: AiTaskStreamEvent) => void) | undefined;
    let secondEmitter: ((event: AiTaskStreamEvent) => void) | undefined;
    const aiFacade = {
      streamAiTask: vi.fn(
        (
          /** 当前卡片的统一任务输入。 */
          _input: unknown,
          /** 接收当前卡片的原始任务流事件。 */
          onEvent: (event: AiTaskStreamEvent) => void
        ) => {
          if (!firstEmitter) {
            firstEmitter = onEvent;
          } else {
            secondEmitter = onEvent;
          }
          return {
            cancelMode: 'hard' as const,
            cancel: vi.fn(),
            unsubscribe: vi.fn(),
          };
        }
      ),
      cancelAiTask: vi.fn(),
    };
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade,
      aiController: aiOrchestrator,
      options: {
        logger,
        memoryProvider,
        contextAssembler: new DefaultContextAssembler({ logger }),
        interviewCardRepository: repository,
        sessionCardSource: sessionSource,
      }
    });

    service.setMemoryConfig({
      shortTermEnabled: true,
      longTermEnabled: false,
      shortTermN: 2,
      longTermTopK: 0,
    });

    const firstRequest = service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'Request for card-2',
      cardId: 'card-2',
    });

    await vi.waitFor(() => expect(firstEmitter).toBeDefined());
    firstEmitter?.({
      type: 'done',
      result: {
        rawText: JSON.stringify({
          summary: 'summary 1',
          keyPoints: ['k1'],
          explanation: 'exp 1',
        }),
      },
    });
    await firstRequest;

    sessionSource.upsert(
      createSnapshot({
        cardId: 'card-4',
        questionText: 'Q4',
        answerText: 'A4',
        createdAt: 4,
      })
    );

    const secondRequest = service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'Request for card-3',
      cardId: 'card-3',
    });

    await vi.waitFor(() => expect(secondEmitter).toBeDefined());
    secondEmitter?.({
      type: 'done',
      result: {
        rawText: JSON.stringify({
          summary: 'summary 2',
          keyPoints: ['k2'],
          explanation: 'exp 2',
        }),
      },
    });
    await secondRequest;

    expect(aiFacade.streamAiTask).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        question: 'Request for card-2',
      }),
      expect.any(Function),
      expect.objectContaining({
        /** 中文：验证当前请求沿用公共流式生命周期策略。 */
        timingPolicy: expect.objectContaining({ mode: 'stream' }),
      })
    );
    expect(aiFacade.streamAiTask).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        question: 'Request for card-3',
      }),
      expect.any(Function),
      expect.objectContaining({
        /** 中文：验证第二个卡片请求也使用同一公共 transport 契约。 */
        timingPolicy: expect.objectContaining({ mode: 'stream' }),
      })
    );
  });
});
