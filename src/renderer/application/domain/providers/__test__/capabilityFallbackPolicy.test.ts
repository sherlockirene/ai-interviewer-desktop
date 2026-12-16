import { describe, expect, it } from 'vitest';
import { resolveCapabilityFallback } from '../capabilityFallbackPolicy';

const preferred = { id: 'a', provider: 'ollama', status: 'unavailable' as const, location: 'local' as const };
const local = { id: 'b', provider: 'local', status: 'healthy' as const, location: 'local' as const };
const cloud = { id: 'c', provider: 'cloud', status: 'healthy' as const, location: 'remote' as const };

describe('capability fallback policy', () => {
  it('retains the preferred route when automatic switching is disabled', () => {
    expect(resolveCapabilityFallback({ domain: 'ai', preferred, candidates: [local], automatic: false, cloudAllowed: false })).toEqual({ status: 'unavailable', reason: 'automatic_disabled' });
  });
  it('selects first healthy permitted candidate in configured order', () => {
    expect(resolveCapabilityFallback({ domain: 'ai', preferred, candidates: [cloud, local], automatic: true, cloudAllowed: false })).toEqual({ status: 'available', id: 'b', fallback: true });
  });
  it('reports consent when only cloud candidates remain', () => {
    expect(resolveCapabilityFallback({ domain: 'ai', preferred, candidates: [cloud], automatic: true, cloudAllowed: false })).toEqual({ status: 'consent_required' });
  });
  it('never mixes embedding vectors without explicitly compatible index', () => {
    expect(resolveCapabilityFallback({ domain: 'embedding', preferred, candidates: [local], automatic: true, cloudAllowed: true })).toEqual({ status: 'unavailable', reason: 'no_compatible_candidate' });
  });
  it('keeps the preferred route when health is unknown', () => {
    expect(resolveCapabilityFallback({ domain: 'ai', preferred: { ...preferred, status: 'unknown' }, candidates: [local], automatic: true, cloudAllowed: false })).toEqual({ status: 'available', id: 'a', fallback: false });
  });
});
