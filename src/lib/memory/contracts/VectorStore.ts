// Vector store abstraction for long-term memory retrieval.

/**
 * Stored vector record with an attached payload.
 */
export type VectorRecord<TPayload> = {
  id: string;
  embedding: number[];
  payload: TPayload;
};

/**
 * Vector search result carrying a similarity score.
 */
export type VectorSearchResult<TPayload> = {
  id: string;
  score: number;
  payload: TPayload;
};

/**
 * Query options for vector similarity search.
 */
export type VectorQueryOptions = {
  limit: number;
  minScore?: number;
};

/**
 * Vector store interface for insertion and similarity search.
 */
export interface VectorStore<TPayload> {
  upsert(record: VectorRecord<TPayload>): Promise<void>;
  query(
    embedding: number[],
    options: VectorQueryOptions,
  ): Promise<VectorSearchResult<TPayload>[]>;
}
