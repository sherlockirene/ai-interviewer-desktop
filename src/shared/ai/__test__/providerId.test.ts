import { describe, expect, it } from 'vitest';

import {
  isBuiltinAiProviderId,
  normalizeAiProviderId,
  normalizeBuiltinAiProviderList,
} from '../providerId';

describe('providerId', () => {
  it('normalizes legacy custom id to ollama', () => {
    expect(normalizeAiProviderId('custom')).toBe('ollama');
  });

  it('keeps unknown provider ids for upper-layer decisions', () => {
    expect(normalizeAiProviderId('fooai')).toBe('fooai');
  });

  it('filters catalog ids by builtin provider set', () => {
    expect(
      normalizeBuiltinAiProviderList([
        'openai',
        'custom',
        'fooai',
        'ollama',
        'volcengine',
      ])
    ).toEqual(['openai', 'ollama', 'volcengine']);
    expect(isBuiltinAiProviderId('claude')).toBe(true);
    expect(isBuiltinAiProviderId('volcengine')).toBe(true);
    expect(isBuiltinAiProviderId('fooai')).toBe(false);
  });
});
