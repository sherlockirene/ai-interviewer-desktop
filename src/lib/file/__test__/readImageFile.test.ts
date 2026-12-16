import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { readImageFileAsBase64, readImageFileAsDataUrl, inferMimeType } from '../readImageFile';

describe('inferMimeType', () => {
  it('infers PNG from .png extension', () => {
    expect(inferMimeType('/path/to/image.png')).toBe('image/png');
  });

  it('infers JPEG from .jpg extension', () => {
    expect(inferMimeType('/path/to/image.jpg')).toBe('image/jpeg');
  });

  it('infers JPEG from .jpeg extension', () => {
    expect(inferMimeType('/path/to/image.jpeg')).toBe('image/jpeg');
  });

  it('infers WEBP from .webp extension', () => {
    expect(inferMimeType('/path/to/image.webp')).toBe('image/webp');
  });

  it('defaults to PNG for unknown extensions', () => {
    expect(inferMimeType('/path/to/image.unknown')).toBe('image/png');
  });

  it('handles uppercase extensions', () => {
    expect(inferMimeType('/path/to/image.PNG')).toBe('image/png');
    expect(inferMimeType('/path/to/image.JPG')).toBe('image/jpeg');
  });
});

describe('readImageFileAsBase64', () => {
  const mockBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

  beforeEach(() => {
    (global as any).window = {
      App: {
        readFile: vi.fn().mockResolvedValue(Buffer.from(mockBase64, 'base64')),
      },
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reads file and returns base64 string', async () => {
    const result = await readImageFileAsBase64('/tmp/test.png');
    expect(result).toBe(mockBase64);
    expect(window.App.readFile).toHaveBeenCalledWith('/tmp/test.png');
  });

  it('throws error when file read fails', async () => {
    window.App.readFile = vi.fn().mockRejectedValue(new Error('ENOENT'));
    await expect(readImageFileAsBase64('/tmp/missing.png')).rejects.toThrow('ENOENT');
  });
});

describe('readImageFileAsDataUrl', () => {
  // Use a proper base64 string - this is "hello" in base64
  const mockBase64 = 'aGVsbG8=';

  beforeEach(() => {
    (global as any).window = {
      App: {
        readFile: vi.fn().mockResolvedValue(Buffer.from(mockBase64, 'base64')),
      },
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns data URL with correct mime type', async () => {
    const result = await readImageFileAsDataUrl('/tmp/test.png');
    expect(result).toBe('data:image/png;base64,aGVsbG8=');
  });

  it('returns data URL with JPEG mime type for .jpg', async () => {
    const result = await readImageFileAsDataUrl('/tmp/test.jpg');
    expect(result).toBe('data:image/jpeg;base64,aGVsbG8=');
  });
});
