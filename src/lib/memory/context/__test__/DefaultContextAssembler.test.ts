// Unit tests for default context assembler behavior.

import { describe, expect, it, vi } from 'vitest';

import { DefaultContextAssembler } from '../DefaultContextAssembler';
import type { MemoryProvider } from '../../contracts/MemoryProvider';
import type { MemoryChunk } from '../../types';
import type { EmbeddingProvider } from '../../contracts/EmbeddingProvider';
import { LangChainMemoryProvider } from '../../providers/LangChainMemoryProvider';

const QUESTION = 'What is dependency inversion?';

const createMemoryProvider = (chunks: MemoryChunk[]): MemoryProvider => {
  return {
    search: vi.fn(async () => chunks),
  };
};

describe('DefaultContextAssembler', () => {
  it('returns structured question, context, and prompt in one pass', async () => {
    const assembler = new DefaultContextAssembler();

    await expect(
      assembler.assembleStructured({
        question: QUESTION,
        shortTermEntries: [{ question: 'Entry Q', answer: 'Entry A' }],
        shortTermEnabled: true,
        longTermEnabled: false,
        shortTermN: 1,
        longTermTopK: 0,
      })
    ).resolves.toEqual({
      question: QUESTION,
      context: `Short-term context:
  Q1: Entry Q
  A1: Entry A`,
      prompt: `Short-term context:
  Q1: Entry Q
  A1: Entry A

Current question:
  ${QUESTION}`,
    });
  });

  it('returns only the question when both contexts are disabled', async () => {
    const assembler = new DefaultContextAssembler();

    await expect(
      assembler.assemble({
        question: QUESTION,
        shortTermEntries: [{ question: 'A' }, { question: 'B' }],
        shortTermEnabled: false,
        longTermEnabled: false,
        shortTermN: 2,
        longTermTopK: 3,
      })
    ).resolves.toBe(`Current question:
  ${QUESTION}`);
  });

  it('logs configuration snapshot every assembly', async () => {
    const logger = {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };
    const assembler = new DefaultContextAssembler({ logger });

    await assembler.assemble({
      question: QUESTION,
      shortTermEntries: [{ question: 'Context' }],
      shortTermEnabled: true,
      longTermEnabled: false,
      shortTermN: 1,
      longTermTopK: 0,
    });

    expect(logger.debug).toHaveBeenCalledWith('memory.assemble.config', {
      shortTermEnabled: true,
      longTermEnabled: false,
      shortTermN: 1,
      longTermTopK: 0,
      knowledgeBaseIds: [],
      shortTermCount: 1,
    });
  });

  it('returns short-term context and question when only short-term is enabled', async () => {
    const assembler = new DefaultContextAssembler();

    await expect(
      assembler.assemble({
        question: QUESTION,
        shortTermEntries: [
          { question: 'Old' },
          { question: 'Mid' },
          { question: 'New' },
        ],
        shortTermEnabled: true,
        longTermEnabled: false,
        shortTermN: 2,
        longTermTopK: 3,
      })
    ).resolves.toBe(`Short-term context:
  Q1: Mid
  A1: 
  Q2: New
  A2: 

Current question:
  ${QUESTION}`);
  });

  it('renders structured short-term entries', async () => {
    const assembler = new DefaultContextAssembler();

    await expect(
      assembler.assemble({
        question: QUESTION,
        shortTermEntries: [{ question: 'Entry Q', answer: 'Entry A' }],
        shortTermEnabled: true,
        longTermEnabled: false,
        shortTermN: 1,
        longTermTopK: 0,
      })
    ).resolves.toBe(`Short-term context:
  Q1: Entry Q
  A1: Entry A

Current question:
  ${QUESTION}`);
  });

  it('returns only the question when long-term is enabled but empty', async () => {
    const assembler = new DefaultContextAssembler();

    await expect(
      assembler.assemble({
        question: QUESTION,
        shortTermEntries: [],
        memoryProvider: createMemoryProvider([]),
        shortTermEnabled: false,
        longTermEnabled: true,
        shortTermN: 1,
        longTermTopK: 2,
      })
    ).resolves.toBe(`Current question:
  ${QUESTION}`);
  });

  it('passes knowledge base filters into memory search', async () => {
    const assembler = new DefaultContextAssembler();
    const search = vi.fn(async () => []);
    const memoryProvider: MemoryProvider = { search };

    await assembler.assemble({
      question: QUESTION,
      shortTermEntries: [],
      memoryProvider,
      shortTermEnabled: false,
      longTermEnabled: true,
      shortTermN: 0,
      longTermTopK: 2,
      knowledgeBaseIds: ['kb-1'],
    });

    expect(search).toHaveBeenCalledWith(
      expect.objectContaining({
      question: QUESTION,
      topK: 2,
      knowledgeBaseIds: ['kb-1'],
      })
    );
  });

  // Guard: Context assembly must never trigger memory writes (read-only boundary)
  it('does not trigger memory writes during assembly', async () => {
    const assembler = new DefaultContextAssembler();
    const search = vi.fn(async () => []);
    const write = vi.fn(async () => undefined);
    const memoryProvider: MemoryProvider = { search, write };

    await assembler.assemble({
      question: QUESTION,
      shortTermEntries: [],
      memoryProvider,
      shortTermEnabled: false,
      longTermEnabled: true,
      shortTermN: 0,
      longTermTopK: 2,
      knowledgeBaseIds: ['kb-1'],
    });

    expect(write).not.toHaveBeenCalled();
  });

  it('returns only the question when vector store has no matches', async () => {
    const assembler = new DefaultContextAssembler();
    const vectorStore = {
      similaritySearch: async () => [],
      addDocuments: async () => undefined,
    };
    const embeddingProvider: EmbeddingProvider = {
      embed: async () => [0.1, 0.2],
      embedMany: async () => [],
    };
    const provider = new LangChainMemoryProvider({
      vectorStore,
      embeddingProvider,
    });

    await expect(
      assembler.assemble({
        question: QUESTION,
        shortTermEntries: [],
        memoryProvider: provider,
        shortTermEnabled: false,
        longTermEnabled: true,
        shortTermN: 0,
        longTermTopK: 2,
      })
    ).resolves.toBe(`Current question:
  ${QUESTION}`);
  });

  it('warns and degrades to no long-term context when embedding fails', async () => {
    const logger = {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };
    const assembler = new DefaultContextAssembler({ logger });
    const provider = new LangChainMemoryProvider({
      vectorStore: {
        similaritySearch: async () => [],
        similaritySearchByVector: async () => [
          {
            pageContent: 'Should not be reached',
            metadata: { id: 'm-3' },
          },
        ],
        addDocuments: async () => undefined,
      },
      embeddingProvider: {
        embed: async () => {
          throw new Error('embedding backend unavailable');
        },
        embedMany: async () => [],
      },
      logger,
    });

    await expect(
      assembler.assemble({
        question: QUESTION,
        shortTermEntries: [{ question: 'Context A', answer: 'Answer A' }],
        memoryProvider: provider,
        shortTermEnabled: true,
        longTermEnabled: true,
        shortTermN: 1,
        longTermTopK: 2,
        metadata: { requestId: 44, cardId: 'card-44' },
      })
    ).resolves.toBe(`Short-term context:
  Q1: Context A
  A1: Answer A

Current question:
  ${QUESTION}`);

    expect(logger.warn).toHaveBeenCalledWith(
      'memory_search_degraded',
      expect.objectContaining({
        requestId: 44,
        cardId: 'card-44',
        status: 'degraded',
        reason: 'embedding backend unavailable',
        fallbackMode: 'without_long_term_memory',
        memoryResultCount: 0,
      })
    );
  });

  it('returns memory contents and question when long-term returns data', async () => {
    const assembler = new DefaultContextAssembler();
    const provider = createMemoryProvider([
      { id: 'm1', content: 'Memory A' },
      { id: 'm2', content: 'Memory B' },
    ]);

    await expect(
      assembler.assemble({
        question: QUESTION,
        shortTermEntries: [],
        memoryProvider: provider,
        shortTermEnabled: false,
        longTermEnabled: true,
        shortTermN: 1,
        longTermTopK: 2,
      })
    ).resolves.toBe(
      `Memory context:\n  Memory A\n\n  Memory B\n\nCurrent question:\n  ${QUESTION}`
    );
  });

  it('records memory search lifecycle with metadata', async () => {
    const logger = {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };
    const assembler = new DefaultContextAssembler({ logger });
    const provider = createMemoryProvider([{ id: 'm1', content: 'Memory A' }]);

    await assembler.assemble({
      question: QUESTION,
      shortTermEntries: [],
      memoryProvider: provider,
      shortTermEnabled: false,
      longTermEnabled: true,
      shortTermN: 0,
      longTermTopK: 1,
      metadata: { requestId: 7, cardId: 'card-7' },
    });

    expect(logger.info).toHaveBeenCalledWith(
      'memory.search.start',
      expect.objectContaining({
        requestId: 7,
        cardId: 'card-7',
        status: 'start',
      })
    );
    expect(logger.info).toHaveBeenCalledWith(
      'memory.search.end',
      expect.objectContaining({
        requestId: 7,
        cardId: 'card-7',
        memoryResultCount: 1,
        status: 'success',
      })
    );
  });

  it('logs provider timing stages with request correlation but without question text', async () => {
    const logger = {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };
    const assembler = new DefaultContextAssembler({ logger });
    const search = vi.fn(
      async (input: Parameters<MemoryProvider['search']>[0]) => {
        input.onTiming?.({ stage: 'query_embedding', durationMs: 73 });
        return [];
      }
    );

    await assembler.assemble({
      question: '日志中不得出现的秘密问题正文',
      shortTermEntries: [],
      memoryProvider: { search },
      shortTermEnabled: false,
      longTermEnabled: true,
      shortTermN: 0,
      longTermTopK: 2,
      metadata: { requestId: 42, cardId: 'card-42' },
    });

    expect(logger.info).toHaveBeenCalledWith(
      'memory.search.stage',
      expect.objectContaining({
        requestId: 42,
        cardId: 'card-42',
        stage: 'query_embedding',
        durationMs: 73,
      })
    );
    const timingLogs = logger.info.mock.calls.filter(
      ([eventName]) => eventName === 'memory.search.stage'
    );
    expect(JSON.stringify(timingLogs)).not.toContain(
      '日志中不得出现的秘密问题正文'
    );
  });

  it('degrades on search errors with debug log and returns short-term + question', async () => {
    const logger = {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };
    const assembler = new DefaultContextAssembler({ logger });
    const provider: MemoryProvider = {
      search: vi.fn(async () => {
        throw new Error('boom');
      }),
    };

    await expect(
      assembler.assemble({
        question: QUESTION,
        shortTermEntries: [
          { question: 'Context A' },
          { question: 'Context B' },
        ],
        memoryProvider: provider,
        shortTermEnabled: true,
        longTermEnabled: true,
        shortTermN: 1,
        longTermTopK: 2,
        metadata: { requestId: 32, cardId: 'card-32' },
      })
    ).resolves.toBe(`Short-term context:
  Q1: Context B
  A1: 

Current question:
  ${QUESTION}`);

    expect(logger.debug).toHaveBeenNthCalledWith(1, 'memory.assemble.config', {
      shortTermEnabled: true,
      longTermEnabled: true,
      shortTermN: 1,
      longTermTopK: 2,
      knowledgeBaseIds: [],
      shortTermCount: 2,
    });
    expect(logger.debug).toHaveBeenNthCalledWith(
      2,
      'memory_search_degraded',
      expect.objectContaining({
        requestId: 32,
        cardId: 'card-32',
        shortTermEnabled: true,
        longTermEnabled: true,
        shortTermCount: 2,
        longTermTopK: 2,
        status: 'degraded',
        durationMs: expect.any(Number),
        memoryResultCount: 0,
      })
    );
  });

  it('assembles in memory, short-term, then question order', async () => {
    const assembler = new DefaultContextAssembler();
    const provider = createMemoryProvider([{ id: 'm1', content: 'Memory' }]);

    await expect(
      assembler.assemble({
        question: QUESTION,
        shortTermEntries: [
          { question: 'Context A' },
          { question: 'Context B' },
        ],
        memoryProvider: provider,
        shortTermEnabled: true,
        longTermEnabled: true,
        shortTermN: 2,
        longTermTopK: 1,
      })
    ).resolves.toBe(`Memory context:
  Memory

Short-term context:
  Q1: Context A
  A1: 
  Q2: Context B
  A2: 

Current question:
  ${QUESTION}`);
  });

  it('does not include short-term when shortTermN is zero', async () => {
    const assembler = new DefaultContextAssembler();

    await expect(
      assembler.assemble({
        question: QUESTION,
        shortTermEntries: [
          { question: 'Context A' },
          { question: 'Context B' },
        ],
        shortTermEnabled: true,
        longTermEnabled: false,
        shortTermN: 0,
        longTermTopK: 2,
      })
    ).resolves.toBe(`Current question:
  ${QUESTION}`);
  });

  it('uses all short-term entries when shortTermN exceeds length', async () => {
    const assembler = new DefaultContextAssembler();

    await expect(
      assembler.assemble({
        question: QUESTION,
        shortTermEntries: [
          { question: 'Context A' },
          { question: 'Context B' },
        ],
        shortTermEnabled: true,
        longTermEnabled: false,
        shortTermN: 10,
        longTermTopK: 2,
      })
    ).resolves.toBe(`Short-term context:
  Q1: Context A
  A1: 
  Q2: Context B
  A2: 

Current question:
  ${QUESTION}`);
  });

  it('rethrows provider_not_configured errors during long-term search', async () => {
    const assembler = new DefaultContextAssembler();
    const provider: MemoryProvider = {
      search: vi.fn(async () => {
        throw { code: 'provider_not_configured' };
      }),
    };

    await expect(
      assembler.assemble({
        question: QUESTION,
        shortTermEntries: [],
        memoryProvider: provider,
        shortTermEnabled: false,
        longTermEnabled: true,
        shortTermN: 0,
        longTermTopK: 1,
      })
    ).rejects.toEqual({ code: 'provider_not_configured' });
  });

  describe('assembleAsMessages', () => {
    it('returns only user message when both contexts are disabled', async () => {
      const assembler = new DefaultContextAssembler();

      const result = await assembler.assembleAsMessages({
        question: QUESTION,
        shortTermEntries: [{ question: 'A' }, { question: 'B' }],
        shortTermEnabled: false,
        longTermEnabled: false,
        shortTermN: 2,
        longTermTopK: 3,
      });

      expect(result.question).toBe(QUESTION);
      expect(result.messages).toHaveLength(1);
      expect(result.messages[0]).toEqual({
        role: 'user',
        content: QUESTION,
      });
    });

    it('converts short-term entries to user/assistant message pairs', async () => {
      const assembler = new DefaultContextAssembler();

      const result = await assembler.assembleAsMessages({
        question: QUESTION,
        shortTermEntries: [
          { question: 'Previous Q1', answer: 'Previous A1' },
          { question: 'Previous Q2', answer: 'Previous A2' },
        ],
        shortTermEnabled: true,
        longTermEnabled: false,
        shortTermN: 2,
        longTermTopK: 0,
      });

      expect(result.messages).toHaveLength(5); // 2 pairs (4) + current question (1)
      expect(result.messages[0]).toEqual({
        role: 'user',
        content: 'Previous Q1',
      });
      expect(result.messages[1]).toEqual({
        role: 'assistant',
        content: 'Previous A1',
      });
      expect(result.messages[2]).toEqual({
        role: 'user',
        content: 'Previous Q2',
      });
      expect(result.messages[3]).toEqual({
        role: 'assistant',
        content: 'Previous A2',
      });
      expect(result.messages[4]).toEqual({
        role: 'user',
        content: QUESTION,
      });
    });

    it('skips assistant message when answer is missing', async () => {
      const assembler = new DefaultContextAssembler();

      const result = await assembler.assembleAsMessages({
        question: QUESTION,
        shortTermEntries: [
          { question: 'Previous Q1' },
          { question: 'Previous Q2', answer: 'Previous A2' },
        ],
        shortTermEnabled: true,
        longTermEnabled: false,
        shortTermN: 2,
        longTermTopK: 0,
      });

      expect(result.messages).toHaveLength(4); // Q1 (1) + Q2/A2 (2) + current (1)
      expect(result.messages[0]).toEqual({
        role: 'user',
        content: 'Previous Q1',
      });
      expect(result.messages[1]).toEqual({
        role: 'user',
        content: 'Previous Q2',
      });
      expect(result.messages[2]).toEqual({
        role: 'assistant',
        content: 'Previous A2',
      });
    });

    it('respects shortTermN limit', async () => {
      const assembler = new DefaultContextAssembler();

      const result = await assembler.assembleAsMessages({
        question: QUESTION,
        shortTermEntries: [
          { question: 'Old Q', answer: 'Old A' },
          { question: 'Mid Q', answer: 'Mid A' },
          { question: 'New Q', answer: 'New A' },
        ],
        shortTermEnabled: true,
        longTermEnabled: false,
        shortTermN: 2,
        longTermTopK: 0,
      });

      // Should only include the last 2 entries
      expect(result.messages).toHaveLength(5); // 2 pairs (4) + current (1)
      expect(result.messages[0]).toEqual({
        role: 'user',
        content: 'Mid Q',
      });
      expect(result.messages[1]).toEqual({
        role: 'assistant',
        content: 'Mid A',
      });
      expect(result.messages[2]).toEqual({
        role: 'user',
        content: 'New Q',
      });
      expect(result.messages[3]).toEqual({
        role: 'assistant',
        content: 'New A',
      });
    });

    it('includes memory context as user message after history when enabled', async () => {
      const assembler = new DefaultContextAssembler();
      const provider = createMemoryProvider([
        { id: 'm1', content: 'Memory A' },
        { id: 'm2', content: 'Memory B' },
      ]);

      const result = await assembler.assembleAsMessages({
        question: QUESTION,
        shortTermEntries: [],
        memoryProvider: provider,
        shortTermEnabled: false,
        longTermEnabled: true,
        shortTermN: 0,
        longTermTopK: 2,
      });

      // Memory should be a user message, NOT system
      expect(result.messages).toHaveLength(2); // user(memory) + user(question)
      expect(result.messages[0]).toEqual({
        role: 'user',
        content: expect.stringContaining('Memory A'),
      });
      expect(result.messages[0].content).toContain('Memory B');
      // Memory must NOT be system role
      expect(result.messages[0].role).not.toBe('system');
      expect(result.messages[1]).toEqual({
        role: 'user',
        content: QUESTION,
      });
    });

    it('combines memory context with short-term in cache-friendly order', async () => {
      const assembler = new DefaultContextAssembler();
      const provider = createMemoryProvider([{ id: 'm1', content: 'Memory' }]);

      const result = await assembler.assembleAsMessages({
        question: QUESTION,
        shortTermEntries: [
          { question: 'Previous Q', answer: 'Previous A' },
        ],
        memoryProvider: provider,
        shortTermEnabled: true,
        longTermEnabled: true,
        shortTermN: 1,
        longTermTopK: 1,
      });

      // Cache-friendly order: history → memory → question (NO system message)
      expect(result.messages).toHaveLength(4);
      // [0] history user
      expect(result.messages[0]).toEqual({
        role: 'user',
        content: 'Previous Q',
      });
      // [1] history assistant
      expect(result.messages[1]).toEqual({
        role: 'assistant',
        content: 'Previous A',
      });
      // [2] memory as user (after history, before question)
      expect(result.messages[2].role).toBe('user');
      expect(result.messages[2].content).toContain('Memory');
      // [3] current question (last user message)
      expect(result.messages[3]).toEqual({
        role: 'user',
        content: QUESTION,
      });
      // No system message in assembleAsMessages output
      const hasSystemMessage = result.messages.some(m => m.role === 'system');
      expect(hasSystemMessage).toBe(false);
    });

    it('places memory after history for cache-friendly prompt ordering', async () => {
      const assembler = new DefaultContextAssembler();
      const provider = createMemoryProvider([
        { id: 'm1', content: 'RAG memory block 1' },
        { id: 'm2', content: 'RAG memory block 2' },
      ]);

      const result = await assembler.assembleAsMessages({
        question: QUESTION,
        shortTermEntries: [
          { question: 'History Q1', answer: 'History A1' },
          { question: 'History Q2', answer: 'History A2' },
        ],
        memoryProvider: provider,
        shortTermEnabled: true,
        longTermEnabled: true,
        shortTermN: 2,
        longTermTopK: 2,
      });

      // Verify cache-friendly order: stable parts first, variable parts last
      // Expected: [history pairs] → [memory user] → [question user]
      const roles = result.messages.map(m => m.role);
      expect(roles).toEqual([
        'user', 'assistant', // history pair 1
        'user', 'assistant', // history pair 2
        'user',              // memory context
        'user',              // current question
      ]);

      // Memory must appear AFTER all history
      const memoryIndex = result.messages.findIndex(
        m => m.content.includes('RAG memory block 1')
      );
      const questionIndex = result.messages.findIndex(
        m => m.content === QUESTION
      );
      expect(memoryIndex).toBeLessThan(questionIndex);

      // History must appear BEFORE memory
      const firstHistoryIndex = result.messages.findIndex(
        m => m.content === 'History Q1'
      );
      expect(firstHistoryIndex).toBeLessThan(memoryIndex);
    });

    it('returns only user message when shortTermN is zero', async () => {
      const assembler = new DefaultContextAssembler();

      const result = await assembler.assembleAsMessages({
        question: QUESTION,
        shortTermEntries: [
          { question: 'Context A', answer: 'Answer A' },
          { question: 'Context B', answer: 'Answer B' },
        ],
        shortTermEnabled: true,
        longTermEnabled: false,
        shortTermN: 0,
        longTermTopK: 2,
      });

      expect(result.messages).toHaveLength(1);
      expect(result.messages[0]).toEqual({
        role: 'user',
        content: QUESTION,
      });
    });

    it('degrades gracefully when memory search fails', async () => {
      const logger = {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      };
      const assembler = new DefaultContextAssembler({ logger });
      const provider: MemoryProvider = {
        search: vi.fn(async () => {
          throw new Error('search failed');
        }),
      };

      const result = await assembler.assembleAsMessages({
        question: QUESTION,
        shortTermEntries: [{ question: 'Context', answer: 'Answer' }],
        memoryProvider: provider,
        shortTermEnabled: true,
        longTermEnabled: true,
        shortTermN: 1,
        longTermTopK: 2,
      });

      // Should not include system message since memory failed
      expect(result.messages).toHaveLength(3); // user/assistant pair + current user
      expect(result.messages[0]).toEqual({
        role: 'user',
        content: 'Context',
      });
      expect(result.messages[1]).toEqual({
        role: 'assistant',
        content: 'Answer',
      });
      expect(result.messages[2]).toEqual({
        role: 'user',
        content: QUESTION,
      });
    });

    it('keeps assemble method backward compatible', async () => {
      const assembler = new DefaultContextAssembler();

      // assemble should still work as before
      const promptResult = await assembler.assemble({
        question: QUESTION,
        shortTermEntries: [{ question: 'Context Q', answer: 'Context A' }],
        shortTermEnabled: true,
        longTermEnabled: false,
        shortTermN: 1,
        longTermTopK: 0,
      });

      expect(promptResult).toContain('Short-term context:');
      expect(promptResult).toContain('Context Q');
      expect(promptResult).toContain('Context A');

      // assembleAsMessages should return structured messages
      const messagesResult = await assembler.assembleAsMessages({
        question: QUESTION,
        shortTermEntries: [{ question: 'Context Q', answer: 'Context A' }],
        shortTermEnabled: true,
        longTermEnabled: false,
        shortTermN: 1,
        longTermTopK: 0,
      });

      expect(messagesResult.messages).toHaveLength(3);
    });
  });
});


it('将检索结果的真实分数和来源传入上下文详情', async () => {
  const { mapDocumentsToChunks } = await import('../../providers/langchain/memoryDocumentMapping');
  const chunks = mapDocumentsToChunks([{ pageContent: '证据正文', score: 0.81234, metadata: { source: '资料.pdf', pageNumber: 7, sectionPath: ['原理', '示例'] } }]);
  const setLongTermDetails = vi.fn();
  const assembler = new DefaultContextAssembler();
  await assembler.assemble({ question: QUESTION, shortTermEntries: [], memoryProvider: createMemoryProvider(chunks), shortTermEnabled: false, longTermEnabled: true, shortTermN: 0, longTermTopK: 1, metadata: { requestId: 1, setLongTermDetails } });
  expect(setLongTermDetails).toHaveBeenCalledWith([{ source: '资料.pdf', score: 0.81234, pageNumber: 7, sectionPath: ['原理', '示例'] }]);
});


it('仅对需核查的命中补全原文，并保持来源和分数对应', async () => {
  const chunks: MemoryChunk[] = [{ id: 'hit', content: '章节：专题\n后者不属于本例。', score: 0.767, metadata: {source:'文档.md'} }, {id:'short', content:'RAII 管理资源。',score:0.7}];
  const restoreContext = vi.fn(async () => '章节：专题\n指针转换与改写 vptr 是不同操作。后者不属于本例。');
  const setLongTermChunks = vi.fn(); const setLongTermDetails = vi.fn();
  const assembler = new DefaultContextAssembler({ restoreContext });
  const result = await assembler.assembleAsMessages({ question: QUESTION, shortTermEntries:[], memoryProvider:createMemoryProvider(chunks), shortTermEnabled:false,longTermEnabled:true,shortTermN:0,longTermTopK:2,metadata:{requestId:1,setLongTermChunks,setLongTermDetails} });
  expect(restoreContext).toHaveBeenCalledTimes(1);
  expect(result.messages[0].content).toContain('指针转换与改写 vptr 是不同操作。后者不属于本例。');
  expect(setLongTermChunks.mock.calls[0][0][0]).toContain('指针转换');
  expect(setLongTermDetails.mock.calls[0][0][0]).toMatchObject({score:0.767,contextExpanded:true,source:'文档.md'});
});
