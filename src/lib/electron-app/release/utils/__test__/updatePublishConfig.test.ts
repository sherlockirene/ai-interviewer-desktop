// Unit tests for auto-update publish config resolver.
import { describe, expect, it } from 'vitest';

import { resolveUpdatePublishConfig } from '../updatePublishConfig';

describe('resolveUpdatePublishConfig', () => {
  it('returns undefined when update url is absent', () => {
    const result = resolveUpdatePublishConfig({});
    expect(result).toBeUndefined();
  });

  it('returns generic publish config when update url exists', () => {
    const result = resolveUpdatePublishConfig({
      ELECTRON_UPDATE_BASE_URL: 'http://127.0.0.1:5500',
    });
    expect(result).toEqual([
      {
        provider: 'generic',
        url: 'http://127.0.0.1:5500',
      },
    ]);
  });

  it('trims update url and treats empty string as undefined', () => {
    const blank = resolveUpdatePublishConfig({
      ELECTRON_UPDATE_BASE_URL: '   ',
    });
    const trimmed = resolveUpdatePublishConfig({
      ELECTRON_UPDATE_BASE_URL: ' https://updates.example.com/app ',
    });
    expect(blank).toBeUndefined();
    expect(trimmed).toEqual([
      {
        provider: 'generic',
        url: 'https://updates.example.com/app',
      },
    ]);
  });
});
