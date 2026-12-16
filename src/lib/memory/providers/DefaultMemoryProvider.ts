// Default no-op memory provider with safe degradation.

import type { Logger } from '../../logger/Logger';
import type { MemoryProvider } from '../contracts/MemoryProvider';
import type { MemoryChunk, MemoryWriteRequest } from '../types';

export type DefaultMemoryProviderConfig = {
  logger?: Logger;
  searchHandler?: (input: {
    question: string;
    topK: number;
    knowledgeBaseIds?: string[];
  }) => Promise<MemoryChunk[]>;
  writeHandler?: (input: MemoryWriteRequest) => Promise<void>;
};

/**
 * MVP memory provider that degrades to empty results safely.
 */
export class DefaultMemoryProvider implements MemoryProvider {
  private readonly logger: Logger;
  private readonly searchHandler?: (input: {
    question: string;
    topK: number;
    knowledgeBaseIds?: string[];
  }) => Promise<MemoryChunk[]>;
  private readonly writeHandler?: (input: MemoryWriteRequest) => Promise<void>;

  constructor(config: DefaultMemoryProviderConfig = {}) {
    this.logger = config.logger ?? createFallbackLogger();
    this.searchHandler = config.searchHandler;
    this.writeHandler = config.writeHandler;
  }

  async search(input: {
    question: string;
    topK: number;
    knowledgeBaseIds?: string[];
  }): Promise<MemoryChunk[]> {
    try {
      if (!this.searchHandler) {
        return [];
      }

      const results = await this.searchHandler(input);
      return Array.isArray(results) ? results : [];
    } catch (_error) {
      this.logger.debug('memory_search_degraded', {
        module: 'memory',
        operation: 'search',
        degraded: true,
      });
      return [];
    }
  }

  async write(input: MemoryWriteRequest): Promise<void> {
    try {
      if (!this.writeHandler) {
        throw new Error('memory_write_unavailable');
      }
      if (input.entries.length === 0) {
        throw new Error('memory_write_empty');
      }
      await this.writeHandler(input);
    } catch (error) {
      this.logger.warn('memory_write_failed', {
        module: 'memory',
        operation: 'write',
        reason: 'provider_error',
      });
      throw error;
    }
  }
}

const createFallbackLogger = (): Logger => ({
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
});
