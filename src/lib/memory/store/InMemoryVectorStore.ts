// In-memory vector store for deterministic long-term memory retrieval.
import type {
  VectorQueryOptions,
  VectorRecord,
  VectorSearchResult,
  VectorStore,
} from '../contracts/VectorStore';

/**
 * Simple in-memory vector store suitable for unit tests and local usage.
 */
export class InMemoryVectorStore<TPayload>
  implements VectorStore<TPayload>
{
  private readonly records: VectorRecord<TPayload>[] = [];

  async upsert(record: VectorRecord<TPayload>): Promise<void> {
    const existingIndex = this.records.findIndex(
      (stored) => stored.id === record.id,
    );
    if (existingIndex >= 0) {
      this.records[existingIndex] = record;
      return;
    }
    this.records.push(record);
  }

  async query(
    embedding: number[],
    options: VectorQueryOptions,
  ): Promise<VectorSearchResult<TPayload>[]> {
    const results = this.records
      .map((record) => ({
        id: record.id,
        score: cosineSimilarity(embedding, record.embedding),
        payload: record.payload,
      }))
      .filter((result) =>
        typeof options.minScore === 'number'
          ? result.score >= options.minScore
          : true,
      )
      .sort((a, b) => b.score - a.score)
      .slice(0, options.limit);

    return results;
  }
}

// Cosine similarity keeps vector magnitude from dominating relevance scores.
const cosineSimilarity = (left: number[], right: number[]): number => {
  let dot = 0;
  let leftMagnitude = 0;
  let rightMagnitude = 0;

  const length = Math.max(left.length, right.length);

  for (let index = 0; index < length; index += 1) {
    const leftValue = left[index] ?? 0;
    const rightValue = right[index] ?? 0;
    dot += leftValue * rightValue;
    leftMagnitude += leftValue * leftValue;
    rightMagnitude += rightValue * rightValue;
  }

  if (leftMagnitude === 0 || rightMagnitude === 0) {
    return 0;
  }

  return dot / (Math.sqrt(leftMagnitude) * Math.sqrt(rightMagnitude));
};
