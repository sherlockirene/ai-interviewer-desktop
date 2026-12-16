// Context assembler interface for memory-aware prompt building.

import type { AiMessage } from '../../ai/types';
import type { MemoryProvider } from './MemoryProvider';

export type ContextAssemblerMetadata = {
  /** 中文：可选检索的最长等待时间；缺省不限制。 */
  longTermTimeoutMs?: number;
  /** 中文：面试实时请求允许长期检索配置错误降级，保留当前问题与短期历史。 */
  allowLongTermConfigurationFallback?: boolean;
  requestId: number;
  cardId?: string;
  setLongTermBlockCount?: (count: number) => void;
  setLongTermDegradedReason?: (reason: string) => void;
  /** 中文：返回按相关性排序的完整检索正文，供任务级预算选择。 */
  setLongTermChunks?: (chunks: string[]) => void;
  /** 中文：与检索正文对应的来源信息。 */
  setLongTermDetails?: (
    details: Array<{ source?: string; score?: number; contextExpanded?: boolean; pageNumber?: number; sectionPath?: string[] }>
  ) => void;
};

export type ShortTermEntry = {
  question: string;
  answer?: string;
};

export type AssembledContextPrompt = {
  question: string;
  context?: string;
  prompt: string;
};

export type AssembledContextMessages = {
  question: string;
  messages: AiMessage[];
};

/**
 * Context assembler contract for AI prompt construction.
 *
 * Read-only boundary: implementations must not trigger memory writes,
 * side effects, or settings mutations.
 */
export interface ContextAssembler {
  assembleStructured?(params: {
    question: string;
    shortTermEntries: ShortTermEntry[];
    memoryProvider?: MemoryProvider;
    shortTermEnabled: boolean;
    longTermEnabled: boolean;
    shortTermN: number;
    longTermTopK: number;
    knowledgeBaseIds?: string[];
    metadata?: ContextAssemblerMetadata;
  }): Promise<AssembledContextPrompt>;
  /**
   * Assembles context as a string prompt (backward compatible).
   */
  assemble(params: {
    question: string;
    shortTermEntries: ShortTermEntry[];
    memoryProvider?: MemoryProvider;
    shortTermEnabled: boolean;
    longTermEnabled: boolean;
    shortTermN: number;
    longTermTopK: number;
    knowledgeBaseIds?: string[];
    metadata?: ContextAssemblerMetadata;
  }): Promise<string>;
  /**
   * Assembles context as structured messages for cache-friendly AI requests.
   * Short-term entries are converted to user/assistant message pairs.
   */
  assembleAsMessages?(params: {
    question: string;
    shortTermEntries: ShortTermEntry[];
    memoryProvider?: MemoryProvider;
    shortTermEnabled: boolean;
    longTermEnabled: boolean;
    shortTermN: number;
    longTermTopK: number;
    knowledgeBaseIds?: string[];
    metadata?: ContextAssemblerMetadata;
  }): Promise<AssembledContextMessages>;
}
