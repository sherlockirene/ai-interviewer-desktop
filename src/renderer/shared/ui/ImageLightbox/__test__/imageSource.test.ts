import { describe, expect, it } from 'vitest';

import { normalizeImageSource } from '../imageSource';

describe('normalizeImageSource', () => {
  it.each([
    'data:image/png;base64,abc',
    'app://screenshots/session/a.png',
    'blob:http://localhost/image-id',
    'file:///tmp/already-normalized.png',
  ])('keeps protocol image sources unchanged: %s', source => {
    expect(normalizeImageSource(source)).toBe(source);
  });

  it('converts a local path into an encoded file URL', () => {
    expect(normalizeImageSource('/tmp/a b.png')).toBe(
      'file:///tmp/a%20b.png'
    );
  });
});
