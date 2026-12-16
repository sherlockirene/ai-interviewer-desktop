// Utility functions for extracting reasoning/thinking content from AI provider responses.
// Supports multiple field names for compatibility across different providers.

type DeltaOrMessage = {
  reasoning_content?: string | null;
  reasoning?: string | null;
  thought?: string | null;
  thinking?: string | null;
  [key: string]: unknown;
};

/**
 * Extracts reasoning content from a delta or message object.
 * Checks multiple field names for cross-provider compatibility.
 * 
 * @param obj - The delta or message object to extract reasoning from
 * @returns The reasoning content if found, undefined otherwise
 */
export function extractReasoning(obj: DeltaOrMessage): string | undefined {
  if (!obj || typeof obj !== 'object') {
    return undefined;
  }

  // Check supported field names in priority order
  const fields = ['reasoning_content', 'reasoning', 'thought', 'thinking'] as const;
  
  for (const field of fields) {
    const value = obj[field];
    if (typeof value === 'string' && value.trim().length > 0) {
      return value;
    }
  }

  return undefined;
}

/**
 * Checks if an object contains any reasoning content field.
 * 
 * @param obj - The delta or message object to check
 * @returns true if reasoning content exists, false otherwise
 */
export function hasReasoning(obj: DeltaOrMessage): boolean {
  return extractReasoning(obj) !== undefined;
}
