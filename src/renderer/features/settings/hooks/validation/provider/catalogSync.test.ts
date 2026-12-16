import { describe, expect, it } from 'vitest';

import {
  isSameAiProviderSet,
  mergeAiProvidersForCatalog,
} from './catalogSync';

describe('provider catalog merge helpers', () => {
  it('adds only server-managed ai providers into available list', () => {
    expect(
      mergeAiProvidersForCatalog({
        currentProviders: ['openai'],
        serverManagedProviders: ['ollama', 'claude', 'aliyun'],
      })
    ).toEqual(['openai', 'ollama', 'aliyun']);
  });

  it('compares ai provider sets without order sensitivity', () => {
    expect(isSameAiProviderSet(['ollama', 'openai'], ['openai', 'ollama'])).toBe(
      true
    );
    expect(isSameAiProviderSet(['openai'], ['ollama'])).toBe(false);
  });
});
