// Helpers for merging and reading card metadata fields.

import { parseJsonObject } from './replayNormalize';

// Merges metadata updates with explicit keyPoints/explanation overrides.
export const mergeCardMetadata = (
  current: Record<string, unknown> | undefined,
  patch: Record<string, unknown> | undefined,
  keyPoints: string[] | undefined,
  explanation: string | undefined,
  reasoning?: string
) => {
  const merged: Record<string, unknown> = {
    ...(current ?? {}),
    ...(patch ?? {}),
  };

  if (keyPoints !== undefined) {
    merged.keyPoints = keyPoints;
  }
  if (explanation !== undefined) {
    merged.explanation = explanation;
  }
  if (reasoning !== undefined) {
    merged.reasoning = reasoning;
  }

  const keys = Object.keys(merged);
  return keys.length > 0 ? merged : null;
};

// Reads key points list from metadata payload.
export const readMetadataKeyPoints = (value: unknown): string[] | undefined => {
  const metadata = parseJsonObject(value, {});
  const raw = metadata.keyPoints;
  if (!Array.isArray(raw)) {
    return undefined;
  }
  const items: string[] = [];
  for (const item of raw) {
    if (typeof item === 'string') {
      items.push(item);
    }
  }
  return items.length > 0 ? items : undefined;
};

// Reads explanation text from metadata payload.
export const readMetadataExplanation = (
  value: unknown
): string | undefined => {
  const metadata = parseJsonObject(value, {});
  const raw = metadata.explanation;
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return raw;
  }
  return undefined;
};

// Reads reasoning text from metadata payload.
export const readMetadataReasoning = (
  value: unknown
): string | undefined => {
  const metadata = parseJsonObject(value, {});
  const raw = metadata.reasoning;
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return raw;
  }
  return undefined;
};
