// Unit tests for the default memory provider behavior.

import { describe, expect, it, vi } from 'vitest';

import { DefaultMemoryProvider } from '../DefaultMemoryProvider';
import type { MemoryProvider } from '../../contracts/MemoryProvider';
import type { MemoryEntry, MemoryWriteRequest } from '../../types';

const MEMORY_ENTRY: MemoryEntry = {
  id: 'entry-1',
  kind: 'note',
  content: 'Sample memory.',
  metadata: {
    createdAt: '2024-01-01T00:00:00.000Z',
  },
};

const MEMORY_REQUEST: MemoryWriteRequest = {
  entries: [MEMORY_ENTRY],
};

describe('DefaultMemoryProvider', () => {
  it('search resolves to an empty array by default', async () => {
    const provider = new DefaultMemoryProvider();

    await expect(
      provider.search({ question: 'Test question', topK: 3 })
    ).resolves.toEqual([]);
  });

  it('search degrades to empty results when an error occurs', async () => {
    const provider = new DefaultMemoryProvider({
      searchHandler: async () => {
        throw new Error('boom');
      },
    });

    await expect(
      provider.search({ question: 'Test question', topK: 2 })
    ).resolves.toEqual([]);
  });

  it('write rejects when no write handler is configured', async () => {
    const provider = new DefaultMemoryProvider();

    await expect(provider.write(MEMORY_REQUEST)).rejects.toThrow();
  });

  it('write propagates the original handler failure', async () => {
    const failure = new Error('write unavailable');
    const provider = new DefaultMemoryProvider({
      writeHandler: async () => { throw failure; },
    });

    await expect(provider.write(MEMORY_REQUEST)).rejects.toBe(failure);
  });

  it('write rejects an empty batch before calling the handler', async () => {
    const writeHandler = vi.fn(async () => undefined);
    const provider = new DefaultMemoryProvider({ writeHandler });

    await expect(provider.write({ entries: [] })).rejects.toThrow();
    expect(writeHandler).not.toHaveBeenCalled();
  });

  it('caller does not crash when write is undefined', () => {
    const provider: MemoryProvider = {
      search: async () => [],
    };

    expect(() => provider.write?.(MEMORY_REQUEST)).not.toThrow();
  });
});
