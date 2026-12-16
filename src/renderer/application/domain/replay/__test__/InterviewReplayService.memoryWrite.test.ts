// Unit tests for replay memory export behavior.
import { describe, expect, it, vi } from 'vitest';

import { InterviewReplayService } from '../core/facade/InterviewReplayService';
import type { InterviewReplayFacade } from 'renderer/facade/domain/InterviewReplayFacade';
import type {
  InterviewSession,
  InterviewCard,
} from 'shared/interview-replay/types';
import { MemoryWriteService } from '../../memory/MemoryWriteService';
import { INTERVIEW_KNOWLEDGE_BASE_ID } from 'lib/memory/knowledgeBase';
import type { MemoryProvider } from 'lib/memory/contracts/MemoryProvider';

const session: InterviewSession = {
  id: 'session-1',
  title: 'Test Session',
  description: '',
  interviewer: '',
  startedAt: 1,
  endedAt: null,
  tags: [],
  metadata: {},
};

const cards: InterviewCard[] = [
  {
    cardId: 'card-1',
    interviewId: 'session-1',
    questionText: 'What is RAG?',
    summary: 'Retrieval-augmented generation.',
    createdAt: 1,
  },
];

const createFacade = (
  overrides: Partial<InterviewReplayFacade> = {}
): InterviewReplayFacade => ({
  listSessions: async () => [session],
  getSession: async () => session,
  upsertSession: async input => ({
    ...session,
    ...input,
  }),
  updateSession: async () => session,
  deleteSession: async () => true,
  deleteCard: async () => true,
  listCardsLite: async () =>
    cards.map(card => ({
      cardId: card.cardId,
      interviewId: card.interviewId,
      questionText: card.questionText,
      createdAt: card.createdAt,
    })),
  listFullCardsForExport: async () => cards,
  upsertCard: async input => ({
    ...cards[0],
    ...input,
  }),
  updateCard: async () => cards[0],
  countCards: async () => cards.length,
  countSessions: async () => 0,
  ...overrides,
});

describe('InterviewReplayService memory export', () => {
  it('writes to interview knowledge base when exporting', async () => {
    const writeInterviewSession = vi.fn(async () => undefined);
    const listFullCardsForExport = vi.fn(async () => cards);
    const memoryWriteService = {
      writeInterviewSession,
    } as unknown as MemoryWriteService;
    const service = new InterviewReplayService({
      facade: createFacade({ listFullCardsForExport }),
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      memoryWriteService,
    });

    await service.selectSession('session-1');
    await service.exportSelectedSessionToMemory();

    expect(writeInterviewSession).toHaveBeenCalledWith({
      sessionId: 'session-1',
      knowledgeBaseId: INTERVIEW_KNOWLEDGE_BASE_ID,
      cards,
    });
    expect(listFullCardsForExport).toHaveBeenCalledTimes(1);
  });

  it('导出时使用设置更新后的 MemoryWriteService，而不是启动时旧实例', async () => {
    /** 中文：启动时注入的旧写入服务，设置更新后不应再执行导出。 */
    const previousWrite = vi.fn(async () => undefined);
    const previousService = {
      writeInterviewSession: previousWrite,
    } as unknown as MemoryWriteService;
    /** 中文：导出发生时取得的新写入服务，内部绑定新的 Embedding Provider。 */
    const currentWrite = vi.fn(async () => undefined);
    const currentService = {
      writeInterviewSession: currentWrite,
    } as unknown as MemoryWriteService;
    const getMemoryWriteService = vi.fn(() => currentService);
    const service = new InterviewReplayService({
      facade: createFacade(),
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      memoryWriteService: previousService,
      getMemoryWriteService,
    });

    await service.selectSession('session-1');
    await service.exportSelectedSessionToMemory();

    expect(getMemoryWriteService).toHaveBeenCalledTimes(1);
    expect(currentWrite).toHaveBeenCalledTimes(1);
    expect(previousWrite).not.toHaveBeenCalled();
  });

  it('does not mutate view state when export fails', async () => {
    const memoryProvider: MemoryProvider = {
      search: vi.fn(async () => []),
      write: vi.fn(async () => {
        throw new Error('boom');
      }),
    };
    const logger = {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };
    const memoryWriteService = new MemoryWriteService({
      memoryProvider,
      logger,
    });
    const service = new InterviewReplayService({
      facade: createFacade(),
      logger,
      memoryWriteService,
    });

    await service.selectSession('session-1');
    const before = service.getViewState();

    await expect(
      service.exportSelectedSessionToMemory()
    ).resolves.toBeUndefined();

    expect(memoryProvider.write).toHaveBeenCalledTimes(1);
    expect(service.getViewState()).toEqual(before);
  });
});
