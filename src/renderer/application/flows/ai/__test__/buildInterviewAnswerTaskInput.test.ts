import { describe, expect, it, vi } from 'vitest';
import type {
  AssembledContextMessages,
  ContextAssembler,
} from 'lib/memory/contracts/ContextAssembler';
import type { AiMessage } from 'lib/ai/types';
import type { MemoryProvider } from 'lib/memory/contracts/MemoryProvider';
import { SessionInterviewCardRepository } from 'renderer/application/cards/SessionInterviewCardRepository';
import { SessionInterviewCardSource } from 'renderer/application/cards/SessionInterviewCardSource';
import { buildInterviewAnswerTaskInput } from '../buildInterviewAnswerTaskInput';

const createLogger = () => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
});

const createMessagesAssembler = (messages: AiMessage[]): ContextAssembler => ({
  assembleAsMessages: vi.fn(async (): Promise<AssembledContextMessages> => ({
    question: '当前问题',
    messages,
  })),
  assembleStructured: vi.fn(async () => ({
    question: '当前问题',
    prompt: 'test prompt',
  })),
  assemble: vi.fn(async () => 'test prompt'),
});

describe('buildInterviewAnswerTaskInput', () => {
  it('records long-term memory degradation on the matching answer task', async () => {
    const contextAssembler: ContextAssembler = {
      assembleAsMessages: vi.fn(async params => {
        params.metadata?.setLongTermDegradedReason?.('timeout');
        return {
          question: '当前问题',
          messages: [{ role: 'user' as const, content: '当前问题' }],
        };
      }),
      assembleStructured: vi.fn(async () => ({
        question: '当前问题',
        prompt: '当前问题',
      })),
      assemble: vi.fn(async () => '当前问题'),
    };
    const deps = {
      aiFacade: {
        generateAnswerResult: vi.fn(),
        cancelAiTask: vi.fn(),
      },
      logger: createLogger(),
      contextAssembler,
      memoryProvider: {
        search: vi.fn(async () => []),
        write: vi.fn(async () => undefined),
      } as MemoryProvider,
      interviewCardRepository: new SessionInterviewCardRepository(
        new SessionInterviewCardSource([])
      ),
      getMemoryConfig: () => ({
        shortTermEnabled: true,
        longTermEnabled: true,
        shortTermN: 2,
        longTermTopK: 3,
      }),
      getAiRequestTimeoutMs: () => 10000,
      requestId: 10,
      sessionId: 'session-degraded',
      cardId: 'card-degraded',
      onMemorySearchDegraded: vi.fn(),
      isRequestActive: () => true,
    };

    const result = await buildInterviewAnswerTaskInput(deps, '原始问题');

    expect(result.memorySearchStatus).toBe('degraded');
    expect(result).not.toHaveProperty('memorySearchDegradedReason');
    expect(deps.onMemorySearchDegraded).toHaveBeenCalledWith({
      reason: 'timeout',
    });
  });

  it('builds scoped request metadata and injects interview context', async () => {
    const contextAssembler = createMessagesAssembler([
      { role: 'user', content: '当前问题' },
    ]);
    const deps = {
      aiFacade: {
        generateAnswerResult: vi.fn(),
        cancelAiTask: vi.fn(),
      },
      logger: createLogger(),
      contextAssembler,
      memoryProvider: {
        search: vi.fn(async () => []),
        write: vi.fn(async () => undefined),
      } as MemoryProvider,
      interviewCardRepository: new SessionInterviewCardRepository(
        new SessionInterviewCardSource([])
      ),
      getMemoryConfig: () => ({
        shortTermEnabled: true,
        longTermEnabled: false,
        shortTermN: 2,
        longTermTopK: 0,
      }),
      getAiRequestTimeoutMs: () => 10000,
      getInterviewContext: () => ({
        enabled: true,
        promptContext: '候选人：张三\n岗位：工业软件工程师',
      }),
      requestId: 9,
      sessionId: 'session-9',
      cardId: 'card-9',
      onMemorySearchDegraded: vi.fn(),
      isRequestActive: () => true,
    };

    const result = await buildInterviewAnswerTaskInput(deps, '原始问题');

    expect(result.structuredInput).toEqual(
      expect.objectContaining({
        question: '当前问题',
        interviewContext: '候选人：张三\n岗位：工业软件工程师',
        requestMeta: {
          taskType: 'interview-answer',
          scopeKey: 'interview-answer:session:session-9:card:card-9',
          cancelPolicy: 'supersede',
        },
      })
    );
    expect(result.requestMetadata).toEqual(
      expect.objectContaining({
        requestId: 9,
        cardId: 'card-9',
        shortTermCount: 0,
      })
    );
  });
});
