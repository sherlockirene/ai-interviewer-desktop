// Resolves a candidate without changing the saved user preference.
import type { CapabilityDomain } from 'shared/capabilities/capabilitySelection';

type Candidate = {
  id: string;
  provider: string;
  status: 'healthy' | 'unknown' | 'unavailable';
  location: 'local' | 'remote';
  embeddingIndexCompatible?: boolean;
};
type Decision =
  | { status: 'available'; id: string; fallback: boolean }
  | { status: 'consent_required' }
  | {
      status: 'unavailable';
      reason: 'automatic_disabled' | 'no_compatible_candidate';
    };

/** Choose the first healthy eligible backup while preserving the preferred identity. */
export function resolveCapabilityFallback(input: {
  domain: CapabilityDomain;
  preferred: Candidate;
  candidates: readonly Candidate[];
  automatic: boolean;
  cloudAllowed: boolean;
}): Decision {
  if (input.preferred.status !== 'unavailable') {
    return { status: 'available', id: input.preferred.id, fallback: false };
  }
  if (!input.automatic)
    return { status: 'unavailable', reason: 'automatic_disabled' };
  let consentRequired = false;
  for (const candidate of input.candidates) {
    if (candidate.id === input.preferred.id || candidate.status !== 'healthy')
      continue;
    if (
      input.domain === 'embedding' &&
      candidate.embeddingIndexCompatible !== true
    )
      continue;
    if (
      input.preferred.location === 'local' &&
      candidate.location === 'remote' &&
      !input.cloudAllowed
    ) {
      consentRequired = true;
      continue;
    }
    return { status: 'available', id: candidate.id, fallback: true };
  }
  return consentRequired
    ? { status: 'consent_required' }
    : { status: 'unavailable', reason: 'no_compatible_candidate' };
}
