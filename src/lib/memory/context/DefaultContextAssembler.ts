// Default implementation for assembling memory-aware prompts.

import type { AppError } from 'shared/appError';
import type { AiMessage } from '../../ai/types';
import type { Logger } from '../../logger/Logger';
import type { MemoryChunk } from '../types';
import type {
  AssembledContextMessages,
  AssembledContextPrompt,
  ContextAssembler,
  ContextAssemblerMetadata,
  ShortTermEntry,
} from '../contracts/ContextAssembler';
import { MemorySearchDegradedError } from '../contracts/MemoryProvider';
import type { MemoryProvider } from '../contracts/MemoryProvider';
import { boundedMemorySearch } from './boundedMemorySearch';
import {
  buildMemorySection,
  buildShortTermSectionFromEntries,
  formatSection,
  normalizeShortTermEntries,
} from './contextSectionFormatter';

export type DefaultContextAssemblerConfig = {
  logger?: Logger;
  restoreContext?: (chunk: MemoryChunk) => Promise<string | null>;
};

type AssembleParams = {
  question: string;
  shortTermEntries: ShortTermEntry[];
  memoryProvider?: MemoryProvider;
  shortTermEnabled: boolean;
  longTermEnabled: boolean;
  shortTermN: number;
  longTermTopK: number;
  knowledgeBaseIds?: string[];
  metadata?: ContextAssemblerMetadata;
};

type ConfigSnapshot = {
  shortTermEnabled: boolean;
  longTermEnabled: boolean;
  shortTermN: number;
  longTermTopK: number;
  knowledgeBaseIds: string[];
};

/**
 * MVP context assembler that safely degrades on memory failures.
 */
export class DefaultContextAssembler implements ContextAssembler {
  private readonly logger: Logger;
  private readonly restoreContext?: (chunk: MemoryChunk) => Promise<string | null>;

  constructor(config: DefaultContextAssemblerConfig = {}) {
    this.logger = config.logger ?? createFallbackLogger();
    this.restoreContext = config.restoreContext;
  }

  async assembleStructured(
    params: AssembleParams
  ): Promise<AssembledContextPrompt> {
    const {
      question,
      shortTermEntries,
      memoryProvider,
      shortTermEnabled,
      longTermEnabled,
      shortTermN,
      longTermTopK,
      knowledgeBaseIds,
      metadata,
    } = params;
    const resolvedKnowledgeBaseIds = knowledgeBaseIds ?? [];

    const resolvedShortTermEntries =
      normalizeShortTermEntries(shortTermEntries);
    const shortTermCount = resolvedShortTermEntries.length;

    const configSnapshot: ConfigSnapshot = {
      shortTermEnabled,
      longTermEnabled,
      shortTermN,
      longTermTopK,
      knowledgeBaseIds: resolvedKnowledgeBaseIds,
    };

    this.logger.debug('memory.assemble.config', {
      ...configSnapshot,
      shortTermCount,
    });

    const contextSections: string[] = [];

    if (longTermEnabled && memoryProvider) {
      const memorySection = await this.loadMemorySection(
        {
          memoryProvider,
          question,
          longTermTopK,
          knowledgeBaseIds,
        },
        configSnapshot,
        metadata,
        shortTermCount
      );

      if (memorySection.length > 0) {
        contextSections.push(formatSection('Memory context', memorySection));
      }
    }

    this.logger.debug('memory.assemble.short_term', {
      shortTermEnabled,
      shortTermN,
      shortTermCount,
    });

    if (shortTermEnabled) {
      const shortTermSection = buildShortTermSectionFromEntries(
        resolvedShortTermEntries,
        shortTermN
      );
      if (shortTermSection.length > 0) {
        contextSections.push(
          formatSection('Short-term context', shortTermSection)
        );
      }
    }

    const trimmedQuestion = question.trim();
    const context =
      contextSections.length > 0 ? contextSections.join('\n\n') : undefined;
    const questionSection = formatSection('Current question', trimmedQuestion);

    return {
      question: trimmedQuestion,
      context,
      prompt: context ? `${context}\n\n${questionSection}` : questionSection,
    };
  }

  async assemble(params: AssembleParams): Promise<string> {
    const structured = await this.assembleStructured(params);
    return structured.prompt;
  }

  async assembleAsMessages(
    params: AssembleParams
  ): Promise<AssembledContextMessages> {
    const {
      question,
      shortTermEntries,
      memoryProvider,
      shortTermEnabled,
      longTermEnabled,
      shortTermN,
      longTermTopK,
      knowledgeBaseIds,
      metadata,
    } = params;

    const messages: AiMessage[] = [];

    // Convert short-term entries to user/assistant message pairs (history first)
    if (shortTermEnabled && shortTermN > 0) {
      const resolvedShortTermEntries =
        normalizeShortTermEntries(shortTermEntries);
      this.logger.debug('memory.assemble.messages.short_term', {
        shortTermEnabled,
        shortTermN,
        shortTermEntriesCount: shortTermEntries.length,
        resolvedEntriesCount: resolvedShortTermEntries.length,
      });
      const entriesToUse = resolvedShortTermEntries.slice(-shortTermN);

      for (const entry of entriesToUse) {
        messages.push({ role: 'user', content: entry.question });
        if (entry.answer) {
          messages.push({ role: 'assistant', content: entry.answer });
        }
      }
    } else {
      this.logger.debug('memory.assemble.messages.short_term_skipped', {
        shortTermEnabled,
        shortTermN,
        shortTermEntriesCount: shortTermEntries.length,
      });
    }

    // Load long-term memory if enabled, add as user message after history
    if (longTermEnabled && memoryProvider) {
      const memorySection = await this.loadMemorySection(
        {
          memoryProvider,
          question,
          longTermTopK,
          knowledgeBaseIds,
        },
        {
          shortTermEnabled,
          longTermEnabled,
          shortTermN,
          longTermTopK,
          knowledgeBaseIds: knowledgeBaseIds ?? [],
        },
        metadata,
        shortTermEntries.length
      );
      if (memorySection.length > 0) {
        messages.push({
          role: 'user',
          content: `Memory context:\n${memorySection}`,
        });
      }
    }

    // Add current question as final user message
    messages.push({ role: 'user', content: question.trim() });

    return {
      question: question.trim(),
      messages,
    };
  }

  private async loadMemorySection(
    input: {
      memoryProvider: MemoryProvider;
      question: string;
      longTermTopK: number;
      knowledgeBaseIds?: string[];
    },
    configSnapshot: ConfigSnapshot,
    metadata?: ContextAssemblerMetadata,
    shortTermCount = 0
  ): Promise<string> {
    const searchBase = {
      requestId: metadata?.requestId,
      cardId: metadata?.cardId,
      shortTermEnabled: configSnapshot.shortTermEnabled,
      longTermEnabled: configSnapshot.longTermEnabled,
      shortTermCount,
      longTermTopK: input.longTermTopK,
    };

    const searchStart = Date.now();
    this.logger.info('memory.search.start', {
      ...searchBase,
      status: 'start',
    });

    try {
      const results = await boundedMemorySearch(
        input.memoryProvider.search({
          question: input.question,
          topK: input.longTermTopK,
          knowledgeBaseIds: input.knowledgeBaseIds,
          onTiming: event => {
            this.logger.info('memory.search.stage', {
              ...searchBase,
              ...event,
            });
          },
        }),
        metadata?.longTermTimeoutMs
      );
      const durationMs = Date.now() - searchStart;
      const blockCount = Array.isArray(results) ? results.length : 0;
      metadata?.setLongTermBlockCount?.(blockCount);
      this.logger.info('memory.search.end', {
        ...searchBase,
        memoryResultCount: blockCount,
        durationMs,
        status: 'success',
      });

      if (!Array.isArray(results) || results.length === 0) {
        return '';
      }

      const restored = await Promise.all(results.map(async result => {
        const body = result.content.replace(/^章节：[^\n]*\n/, '').trim();
        if (!this.restoreContext || !(/^(?:后者|前者)/.test(body) || /[：:]$/.test(body))) return result;
        try {
          let timer: ReturnType<typeof setTimeout> | undefined;
          const content = await Promise.race([
            this.restoreContext(result),
            new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), 300); }),
          ]).finally(() => clearTimeout(timer));
          return content && content !== result.content ? { ...result, content, contextExpanded: true } : result;
        } catch { return result; }
      }));
      metadata?.setLongTermDetails?.(
        restored
          .filter(result => result.content.length > 0)
          .map(result => ({ source: result.metadata?.source, score: result.score, contextExpanded: result.contextExpanded, pageNumber: result.metadata?.pageNumber, sectionPath: result.metadata?.sectionPath }))
      );
      metadata?.setLongTermChunks?.(
        restored
          .map(result => result.content)
          .filter(content => content.length > 0)
      );
      return buildMemorySection(restored);
    } catch (error) {
      if (
        isAppError(error) &&
        error.code === 'provider_not_configured' &&
        !metadata?.allowLongTermConfigurationFallback
      ) {
        throw error;
      }
      const durationMs = Date.now() - searchStart;
      metadata?.setLongTermBlockCount?.(0);
      const degradedReason = resolveDegradedReason(error);
      metadata?.setLongTermDegradedReason?.(degradedReason);
      const logPayload = {
        ...searchBase,
        memoryResultCount: 0,
        durationMs,
        status: 'degraded' as const,
        reason: degradedReason,
        fallbackMode: 'without_long_term_memory' as const,
      };
      if (error instanceof MemorySearchDegradedError) {
        this.logger.warn('memory_search_degraded', logPayload);
      } else {
        this.logger.debug('memory_search_degraded', logPayload);
      }
      return '';
    }
  }
}

const isAppError = (error: unknown): error is AppError => {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as AppError).code === 'string'
  );
};

const resolveDegradedReason = (error: unknown): string => {
  if (error instanceof Error && error.message === 'memory_search_timeout')
    return 'timeout';
  if (error instanceof MemorySearchDegradedError) {
    return error.reason;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return 'unknown';
};

const createFallbackLogger = (): Logger => ({
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
});
