// Formatter for exposing long-term memory retrieval context.
import type { MemorySearchResult } from './types';

/**
 * Formats retrieval results into a deterministic context block.
 */
export const formatMemoryResults = (
  results: MemorySearchResult[],
): string => {
  return results
    .map((result) => {
      const details = formatMetadata(result);
      return details
        ? `- ${result.entry.content} (${details})`
        : `- ${result.entry.content}`;
    })
    .join('\n');
};

const formatMetadata = (result: MemorySearchResult): string => {
  const parts: string[] = [`score=${result.score.toFixed(2)}`];
  if (result.entry.metadata.source) {
    parts.push(`source=${result.entry.metadata.source}`);
  }
  if (result.entry.metadata.tags && result.entry.metadata.tags.length > 0) {
    parts.push(`tags=${result.entry.metadata.tags.join(',')}`);
  }
  return parts.join(' ');
};
