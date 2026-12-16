// Memory provider interface for long-term search and persistence.

import type { MemoryChunk, MemoryWriteRequest } from '../types';

/** 中文：长期记忆检索的阶段名称，不包含问题正文或用户凭据。 */
export type MemorySearchTimingStage =
  | 'query_embedding'
  | 'vector_store_request'
  | 'collection_initialization'
  | 'payload_index_initialization'
  | 'qdrant_search'
  | 'retriever_search'
  | 'result_mapping';

/** 中文：一次长期记忆检索阶段的耗时。 */
export interface MemorySearchTimingEvent {
  /** 中文：本次检索链路的阶段名称。 */
  stage: MemorySearchTimingStage;
  /** 中文：阶段墙钟耗时，单位为毫秒。 */
  durationMs: number;
}

/** 中文：由上下文装配层提供的请求级阶段计时出口。 */
export type MemorySearchTimingReporter = (
  /** 中文：当前阶段和耗时，不携带原始查询内容。 */
  event: MemorySearchTimingEvent
) => void;

/**
 * Signals that long-term memory search should degrade gracefully without
 * blocking the main AI request.
 */
export class MemorySearchDegradedError extends Error {
  readonly reason: string;

  constructor(reason: string) {
    super(`memory_search_degraded:${reason}`);
    this.name = 'MemorySearchDegradedError';
    this.reason = reason;
  }
}

/** 中文：只有长期检索降级才附到回答上的安全状态，不保留异常原文。 */
export type MemorySearchStatus = 'degraded';

/**
 * Contract for long-term memory providers.
 */
export interface MemoryProvider {
  search(input: {
    question: string;
    topK: number;
    knowledgeBaseIds?: string[];
    /** 中文：可选的请求级计时出口，用于关联日志且不改变检索结果。 */
    onTiming?: MemorySearchTimingReporter;
  }): Promise<MemoryChunk[]>;
  write?(input: MemoryWriteRequest): Promise<void>;
}
