// 验证统一 AI 运行时工厂只负责公共编排和交付接线。
import { describe, expect, it, vi } from 'vitest';
import type { AiTaskSpec } from 'lib/ai/taskSpecs/AiTaskSpec';
import type {
  AiProviderTransportResult,
  AiQuestionInput,
} from 'lib/ai/types';
import type { InterviewCardSnapshot } from 'renderer/application/cards/InterviewCardSnapshot';
import { createAiTaskRuntimeFactory } from '../createAiTaskRuntime';

const createCard = (cardId: string): InterviewCardSnapshot => ({
  cardId,
  questionText: `${cardId}-question`,
  answerText: `${cardId}-answer`,
  createdAt: 1,
});

const createSpec = (): AiTaskSpec<
  { value: string },
  AiQuestionInput,
  AiProviderTransportResult,
  string
> => ({
  taskType: 'review-plan-generation',
  promptContractVersion: 'test-v1',
  composeRequest: input => ({ question: input.value }),
  resultContract: {
    resolve: result => ({
      result: result.rawText,
      state: 'complete',
      diagnostics: {},
    }),
  },
});

describe('createAiTaskRuntimeFactory', () => {
  it('为不同会话创建业务适配器并保持卡片读取隔离', async () => {
    const cardsBySession = {
      sessionA: [createCard('card-a')],
      sessionB: [createCard('card-b')],
    };
    const createFactory = createAiTaskRuntimeFactory({
      aiFacade: {
        executeAiTask: vi.fn().mockResolvedValue({ rawText: 'ok' }),
      },
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      contextAssembler: {
        assemble: vi.fn().mockResolvedValue(''),
      },
      memoryProvider: {
        search: vi.fn().mockResolvedValue([]),
        write: vi.fn().mockResolvedValue(undefined),
      },
      getMemoryConfig: () => ({
        shortTermEnabled: false,
        longTermEnabled: false,
        shortTermN: 0,
        longTermTopK: 0,
        knowledgeBaseIds: [],
      }),
      getAiRequestTimeoutMs: () => 1_000,
      getCards: sessionId =>
        cardsBySession[sessionId as keyof typeof cardsBySession] ?? [],
    });

    const sessionACards: InterviewCardSnapshot[] = [];
    const sessionBCards: InterviewCardSnapshot[] = [];
    const execute = async (sessionId: string, target: InterviewCardSnapshot[]) => {
      const delivery = await createFactory
        .createBusinessAdapter({ sessionId })
        .executeWaitTaskWithDelivery({
          spec: createSpec(),
          prepareInput: deps => {
            expect(deps).not.toHaveProperty('aiFacade');
            expect(deps).not.toHaveProperty('getAiRequestIdleTimeoutMs');
            target.push(...deps.interviewCardRepository.getAll());
            return { value: sessionId };
          },
        });
      expect(delivery.outcome.status).toBe('complete');
      await delivery.discard();
    };

    await execute('sessionA', sessionACards);
    await execute('sessionB', sessionBCards);

    expect(sessionACards.map(card => card.cardId)).toEqual(['card-a']);
    expect(sessionBCards.map(card => card.cardId)).toEqual(['card-b']);
    expect(createFactory).not.toHaveProperty('createOrchestrator');
    expect(createFactory).not.toHaveProperty('createDeliveryExecutor');
  });

  it('从同一运行时工厂创建业务适配器，避免业务服务自行拼接公共接线', () => {
    const createFactory = createAiTaskRuntimeFactory({
      aiFacade: {},
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      contextAssembler: { assemble: vi.fn().mockResolvedValue('') },
      memoryProvider: {
        search: vi.fn().mockResolvedValue([]),
        write: vi.fn().mockResolvedValue(undefined),
      },
      getMemoryConfig: () => ({
        shortTermEnabled: false,
        longTermEnabled: false,
        shortTermN: 0,
        longTermTopK: 0,
      }),
      getAiRequestTimeoutMs: () => 1_000,
    });

    expect(createFactory.createBusinessAdapter).toEqual(expect.any(Function));
    const adapter = createFactory.createBusinessAdapter({
      sessionId: 'session-a',
    });
    expect(adapter).toEqual(expect.objectContaining({
      prepareTaskInput: expect.any(Function),
      executeWaitTaskWithDelivery: expect.any(Function),
      executeWaitTask: expect.any(Function),
      executeStreamTask: expect.any(Function),
    }));
    expect(adapter).not.toHaveProperty('executeWait');
    expect(adapter).not.toHaveProperty('executeWaitWithHandler');
    expect(adapter).not.toHaveProperty('startStream');
  });

  it('更新记忆依赖后只影响后续业务适配器请求', async () => {
    /** 中文：第一次请求使用的记忆依赖。 */
    const firstMemoryProvider = {
      search: vi.fn().mockResolvedValue([]),
      write: vi.fn().mockResolvedValue(undefined),
    };
    /** 中文：第二次请求使用的记忆依赖。 */
    const secondMemoryProvider = {
      search: vi.fn().mockResolvedValue([]),
      write: vi.fn().mockResolvedValue(undefined),
    };
    /** 中文：第一次请求使用的上下文组装器。 */
    const firstContextAssembler = { assemble: vi.fn().mockResolvedValue('') };
    /** 中文：第二次请求使用的上下文组装器。 */
    const secondContextAssembler = { assemble: vi.fn().mockResolvedValue('') };
    const createFactory = createAiTaskRuntimeFactory({
      aiFacade: {},
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      contextAssembler: firstContextAssembler,
      memoryProvider: firstMemoryProvider,
      getMemoryConfig: () => ({
        shortTermEnabled: false,
        longTermEnabled: false,
        shortTermN: 0,
        longTermTopK: 0,
      }),
      getAiRequestTimeoutMs: () => 1_000,
    });
    const adapter = createFactory.createBusinessAdapter();
    const observed: Array<{
      /** 中文：输入准备时实际读取的记忆 Provider。 */
      memoryProvider: unknown;
      /** 中文：输入准备时实际读取的上下文组装器。 */
      contextAssembler: unknown;
    }> = [];
    const prepare = async (): Promise<void> => {
      await adapter.prepareTaskInput({
        prepareInput: deps => {
          observed.push({
            memoryProvider: deps.memoryProvider,
            contextAssembler: deps.contextAssembler,
          });
          return { value: 'ok' };
        },
      });
    };

    await prepare();
    createFactory.updateMemoryDeps(secondMemoryProvider, secondContextAssembler);
    await prepare();

    expect(observed).toEqual([
      {
        memoryProvider: firstMemoryProvider,
        contextAssembler: firstContextAssembler,
      },
      {
        memoryProvider: secondMemoryProvider,
        contextAssembler: secondContextAssembler,
      },
    ]);
  });
});
