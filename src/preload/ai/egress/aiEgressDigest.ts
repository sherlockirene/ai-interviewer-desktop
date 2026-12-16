// Stable digest builder for egress request binding between authorize/report.
import { createHash } from 'node:crypto';

type EgressDigestInput = {
  usageIntentId: string;
  providerType: string;
  providerId: string;
  operation: string;
  model: string;
  apiUrl: string;
  question: string;
};

const stableStringify = (value: unknown): string => {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(item => stableStringify(item)).join(',')}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, nested]) => nested !== undefined)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(
      ([key, nested]) =>
        `${JSON.stringify(key)}:${stableStringify(nested)}`
    );
  return `{${entries.join(',')}}`;
};

/**
 * Builds a deterministic digest that binds one authorize/report request pair.
 */
export const createEgressRequestDigest = (
  input: EgressDigestInput
): string =>
  createHash('sha256')
    .update(stableStringify(input))
    .digest('hex');
