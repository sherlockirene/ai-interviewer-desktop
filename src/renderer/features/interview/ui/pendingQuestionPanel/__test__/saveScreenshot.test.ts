import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { OcrImageInput } from 'shared/ocr/types';
import { saveScreenshot } from '../saveScreenshot';

const saveMock = vi.fn(
  async (_sessionId: string, _imageData: Uint8Array, _format: string) => ({
    filename: 'screenshot-1234567890-abc123.png',
  })
);

const appLoggerMock = {
  debug: vi.fn(),
  warn: vi.fn(),
  info: vi.fn(),
  error: vi.fn(),
};

beforeEach(() => {
  vi.clearAllMocks();

  // setting up test global
  (global as any).window = {
    App: {
      screenshot: {
        save: saveMock,
        delete: vi.fn(),
        deleteSession: vi.fn(),
        resolvePath: vi.fn(),
      },
      logger: appLoggerMock,
    },
  };
});

function createMockImageInput(): OcrImageInput {
  return {
    image: new Uint8Array([137, 80, 78, 71]), // PNG header bytes
    format: 'image/png',
    width: 800,
    height: 600,
    source: 'window',
  };
}

describe('saveScreenshot', () => {
  it('should save screenshot with provided sessionId', async () => {
    const result = await saveScreenshot('session-abc', createMockImageInput());

    expect(saveMock).toHaveBeenCalledWith(
      'session-abc',
      expect.any(Uint8Array),
      'image/png'
    );
    expect(result.savedUrl).toBe(
      'app://screenshots/session-abc/screenshot-1234567890-abc123.png'
    );
  });

  it('should skip save when sessionId is null', async () => {
    const imageInput = createMockImageInput();
    const result = await saveScreenshot(null, imageInput);

    expect(saveMock).not.toHaveBeenCalled();
    expect(result.savedUrl).toBeUndefined();
  });

  it('should return undefined savedUrl when save fails', async () => {
    saveMock.mockRejectedValueOnce(new Error('Disk write failed'));

    const result = await saveScreenshot('session-abc', createMockImageInput());

    expect(saveMock).toHaveBeenCalledTimes(1);
    expect(result.savedUrl).toBeUndefined();
  });
});
