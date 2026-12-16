// Unit tests for MemoryWriteService explicit write behavior.
import { describe, expect, it, vi } from 'vitest';

import { MemoryWriteService } from '../MemoryWriteService';
import type { MemoryProvider } from 'lib/memory/contracts/MemoryProvider';
import type { InterviewCard } from 'shared/interview-replay/types';
import type { MemoryWriteRequest } from 'lib/memory/types';
import { knowledgeDocumentFixture } from 'shared/documents/__test__/knowledgeImportFixtures';

const createProvider = () => {
  const write = vi.fn<(input: MemoryWriteRequest) => Promise<void>>(
    async () => undefined
  );
  const provider: MemoryProvider = {
    search: vi.fn(async () => []),
    write,
  };
  return { provider, write };
};

const createCards = (): InterviewCard[] => [
  {
    cardId: 'card-1',
    interviewId: 'session-1',
    questionText: 'What is RAG?',
    summary: 'Retrieval-augmented generation.',
    keyPoints: ['Use vector search', 'Ground answers'],
    createdAt: 1,
  },
  {
    cardId: 'card-2',
    interviewId: 'session-1',
    questionText: 'What is LangChain?',
    summary: 'A framework for LLM apps.',
    keyPoints: ['Chains', 'Agents'],
    createdAt: 2,
  },
];

describe('MemoryWriteService', () => {
  it('writes session entries in a single batch', async () => {
    const { provider, write } = createProvider();
    const service = new MemoryWriteService({
      memoryProvider: provider,
      now: () => 10,
    });

    await service.writeInterviewSession({
      sessionId: 'session-1',
      knowledgeBaseId: 'interview',
      cards: createCards(),
    });

    expect(write).toHaveBeenCalledTimes(1);
    const payload = write.mock.calls[0]?.[0] as MemoryWriteRequest | undefined;
    expect(payload?.entries).toHaveLength(2);
    expect(payload?.entries[0]?.metadata.knowledgeBaseId).toBe('interview');
  });

  it('propagates write failure to its caller', async () => {
    const provider: MemoryProvider = {
      search: vi.fn(async () => []),
      write: vi.fn<(input: MemoryWriteRequest) => Promise<void>>(async () => {
        throw new Error('boom');
      }),
    };
    const logger = {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };
    const service = new MemoryWriteService({
      memoryProvider: provider,
      logger,
      now: () => 10,
    });

    await expect(
      service.writeInterviewSession({
        sessionId: 'session-1',
        knowledgeBaseId: 'interview',
        cards: createCards(),
      })
    ).rejects.toThrow();

    expect(logger.warn).toHaveBeenCalledWith('memory_write_failed', {
      module: 'memory',
      operation: 'session_write',
      reason: 'provider_error',
    });
  });

  it('notifies when session write degrades on provider failure', async () => {
    const provider: MemoryProvider = {
      search: vi.fn(async () => []),
      write: vi.fn<(input: MemoryWriteRequest) => Promise<void>>(async () => {
        throw new Error('boom');
      }),
    };
    const notify = vi.fn();
    const service = new MemoryWriteService({
      memoryProvider: provider,
      notificationCenter: { notify },
      now: () => 10,
    });

    await expect(service.writeInterviewSession({
      sessionId: 'session-1',
      knowledgeBaseId: 'interview',
      cards: createCards(),
    })).rejects.toThrow();

    expect(notify).toHaveBeenCalledWith({
      level: 'warning',
      code: 'memory_write_failed',
      message: 'Long-term memory write failed. Content was not saved.',
      ttlMs: 4_000,
      reason: 'provider_error',
      dedupeKey: 'memory:failed:session_write:provider_error',
    });
  });

  it('imports a file with a single write call', async () => {
    const { provider, write } = createProvider();
    const service = new MemoryWriteService({
      memoryProvider: provider,
      now: () => 10,
    });
    const document = knowledgeDocumentFixture();

    await service.importFile({
      knowledgeBaseId: 'kb-1',
      document,
      displayName: 'notes.txt',
    });

    expect(write).toHaveBeenCalledTimes(1);
    const payload = write.mock.calls[0]?.[0] as MemoryWriteRequest | undefined;
    expect(payload?.entries).toHaveLength(2);
    expect(payload?.entries[0]?.metadata.knowledgeBaseId).toBe('kb-1');
  });

  it('notifies and propagates normalized document import failure', async () => {
    const provider: MemoryProvider = {
      search: vi.fn(async () => []),
      write: vi.fn<(input: MemoryWriteRequest) => Promise<void>>(async () => {
        throw new Error('boom');
      }),
    };
    const logger = {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };
    const service = new MemoryWriteService({
      memoryProvider: provider,
      logger,
      now: () => 10,
    });
    const document = knowledgeDocumentFixture();

    await expect(
      service.importFile({
        knowledgeBaseId: 'kb-1',
        document,
        displayName: 'notes.txt',
      })
    ).rejects.toThrow();

    expect(logger.warn).toHaveBeenCalledWith('memory_write_failed', {
      module: 'memory',
      operation: 'file_import',
      reason: 'provider_error',
    });
  });

  it('warns when the memory provider does not support writes', async () => {
    const provider: MemoryProvider = {
      search: vi.fn(async () => []),
    };
    const logger = {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };
    const service = new MemoryWriteService({
      memoryProvider: provider,
      logger,
      now: () => 10,
    });

    await expect(
      service.writeInterviewSession({
        sessionId: 'session-1',
        knowledgeBaseId: 'interview',
        cards: createCards(),
      })
    ).rejects.toThrow();

    expect(logger.warn).toHaveBeenCalledWith('memory_write_skipped', {
      module: 'memory',
      operation: 'session_write',
      reason: 'write_unsupported',
    });
  });

  it('notifies when memory provider does not support writes', async () => {
    const provider: MemoryProvider = {
      search: vi.fn(async () => []),
    };
    const notify = vi.fn();
    const service = new MemoryWriteService({
      memoryProvider: provider,
      notificationCenter: { notify },
      now: () => 10,
    });

    await expect(service.writeInterviewSession({
      sessionId: 'session-1',
      knowledgeBaseId: 'interview',
      cards: createCards(),
    })).rejects.toThrow();

    expect(notify).toHaveBeenCalledWith({
      level: 'warning',
      code: 'memory_write_skipped',
      message: 'Content was not written to long-term memory.',
      ttlMs: 4_000,
      reason: 'write_unsupported',
      dedupeKey: 'memory:skipped:session_write:write_unsupported',
    });
  });

  it('calls onWriteSuccess after successful session write', async () => {
    const { provider } = createProvider();
    const onWriteSuccess = vi.fn();
    const service = new MemoryWriteService({
      memoryProvider: provider,
      now: () => 10,
      onWriteSuccess,
    });

    await service.writeInterviewSession({
      sessionId: 'session-1',
      knowledgeBaseId: 'interview',
      cards: createCards(),
    });

    expect(onWriteSuccess).toHaveBeenCalledWith({
      knowledgeBaseId: 'interview',
      operation: 'session_write',
    });
  });

  it('calls onWriteSuccess after successful file import', async () => {
    const { provider } = createProvider();
    const onWriteSuccess = vi.fn();
    const service = new MemoryWriteService({
      memoryProvider: provider,
      now: () => 10,
      onWriteSuccess,
    });
    const document = knowledgeDocumentFixture();

    await service.importFile({
      knowledgeBaseId: 'kb-1',
      document,
      displayName: 'notes.txt',
    });

    expect(onWriteSuccess).toHaveBeenCalledWith({
      knowledgeBaseId: 'kb-1',
      operation: 'file_import',
    });
  });

  it('does not call onWriteSuccess when write fails', async () => {
    const provider: MemoryProvider = {
      search: vi.fn(async () => []),
      write: vi.fn(async () => { throw new Error('boom'); }),
    };
    const onWriteSuccess = vi.fn();
    const service = new MemoryWriteService({
      memoryProvider: provider,
      now: () => 10,
      onWriteSuccess,
    });

    await expect(service.writeInterviewSession({
      sessionId: 'session-1',
      knowledgeBaseId: 'interview',
      cards: createCards(),
    })).rejects.toThrow();

    expect(onWriteSuccess).not.toHaveBeenCalled();
  });

  it('rejects an empty normalized document without confirming or calling the provider', async () => {
    const { provider, write } = createProvider();
    const onWriteSuccess = vi.fn();
    const service = new MemoryWriteService({ memoryProvider: provider, onWriteSuccess });
    const document = knowledgeDocumentFixture();
    document.text = '';
    document.pages = [];

    await expect(service.importFile({ knowledgeBaseId: 'kb-1', document, displayName: 'empty.pdf' })).rejects.toThrow();
    expect(write).not.toHaveBeenCalled();
    expect(onWriteSuccess).not.toHaveBeenCalled();
  });

  it('rejects unsupported writes instead of claiming document success', async () => {
    const onWriteSuccess = vi.fn();
    const service = new MemoryWriteService({
      memoryProvider: { search: async () => [] }, onWriteSuccess,
    });
    await expect(service.importFile({
      knowledgeBaseId: 'kb-1', document: knowledgeDocumentFixture(), displayName: 'notes.pdf',
    })).rejects.toThrow();
    expect(onWriteSuccess).not.toHaveBeenCalled();
  });
});
