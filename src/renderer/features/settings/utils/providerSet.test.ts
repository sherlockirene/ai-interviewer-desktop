import { describe, expect, it } from 'vitest';

import { isSameProviderSet } from './providerSet';

describe('providerSet', () => {
  it('比较 Provider 集合时不依赖顺序', () => {
    expect(isSameProviderSet(['openai', 'tencent-asr'], ['tencent-asr', 'openai'])).toBe(
      true
    );
    expect(isSameProviderSet(['openai'], ['macos'])).toBe(false);
  });
});
