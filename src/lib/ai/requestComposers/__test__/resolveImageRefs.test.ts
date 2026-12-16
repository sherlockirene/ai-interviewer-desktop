import { beforeEach, describe, expect, it, vi } from 'vitest';

const { appLoggerMock, readImageFileAsDataUrlMock, ipcRendererInvokeMock } = vi.hoisted(() => ({
  appLoggerMock: {
    debug: vi.fn(),
    warn: vi.fn(),
    info: vi.fn(),
    error: vi.fn(),
  },
  readImageFileAsDataUrlMock: vi.fn(async (p: string) => `data:image/png;base64,${p}_mocked`),
  ipcRendererInvokeMock: vi.fn(async (channel: string, appUrl: string) => {
    if (channel === 'screenshot:resolvePath') {
      try {
        const url = new URL(appUrl);
        if (url.protocol === 'app:' && url.host === 'screenshots') {
          const pathParts = url.pathname.split('/').filter(Boolean);
          if (pathParts.length >= 2) {
            const [sessionId, ...filenameParts] = pathParts;
            return `/tmp/test-userData/sessions/${sessionId}/screenshots/${filenameParts.join('/')}`;
          }
        }
      } catch {
        // fall through
      }
      return null;
    }
    if (channel === 'screenshot:readAsBase64') {
      try {
        const url = new URL(appUrl);
        if (url.protocol === 'app:' && url.host === 'screenshots') {
          const pathParts = url.pathname.split('/').filter(Boolean);
          if (pathParts.length >= 2) {
            const [sessionId, ...filenameParts] = pathParts;
            return `mocked_base64_${filenameParts.join('_')}`;
          }
        }
      } catch {
        // fall through
      }
      return null;
    }
    return null;
  }),
}));

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: ipcRendererInvokeMock,
  },
}));

vi.mock('../../../logger', () => ({
  createAppLogger: () => appLoggerMock,
}));

vi.mock('../../../../file/readImageFile', () => ({
  readImageFileAsDataUrl: readImageFileAsDataUrlMock,
}));

// Import after mocks
const { resolveImageRefs } = await import('../resolveImageRefs');

beforeEach(() => {
  vi.clearAllMocks();
});

describe('resolveImageRefs with path strategy', () => {
  describe('app:// URLs', () => {
    it('should resolve app:// URLs to base64 for Ollama (path strategy)', async () => {
      const refs = ['app://screenshots/session-abc/shot-1.png'];

      const result = await resolveImageRefs(refs, { strategy: 'path' });

      expect(result).toEqual(['mocked_base64_shot-1.png']);
      expect(ipcRendererInvokeMock).toHaveBeenCalledWith(
        'screenshot:readAsBase64',
        'app://screenshots/session-abc/shot-1.png'
      );
    });

    it('should skip app:// URLs when read fails', async () => {
      const refs = ['app://invalid/bad-url'];

      const result = await resolveImageRefs(refs, { strategy: 'path' });

      expect(result).toEqual([]);
      expect(appLoggerMock.warn).toHaveBeenCalledWith(
        'ai.image.resolve',
        expect.objectContaining({
          strategy: 'path',
          reason: 'failed_to_read_image',
        })
      );
    });
  });

  describe('data URL handling', () => {
    it('should extract base64 from data URLs', async () => {
      const refs = ['data:image/png;base64,abc123xyz'];

      const result = await resolveImageRefs(refs, { strategy: 'path' });

      expect(result).toEqual(['abc123xyz']);
    });

    it('should skip malformed data URLs and warn', async () => {
      const refs = ['data:image/png,not-base64-encoded'];

      const result = await resolveImageRefs(refs, { strategy: 'path' });

      expect(result).toEqual([]);
      expect(appLoggerMock.warn).toHaveBeenCalledWith(
        'ai.image.resolve',
        expect.objectContaining({
          strategy: 'path',
          reason: 'invalid_data_url_format',
        })
      );
    });
  });

  describe('remote URLs', () => {
    it('should pass through http(s) URLs as-is', async () => {
      const refs = ['https://example.com/image.png'];

      const result = await resolveImageRefs(refs, { strategy: 'path' });

      expect(result).toEqual(['https://example.com/image.png']);
    });
  });
});

describe('resolveImageRefs with base64 strategy', () => {
  it('should pass through data URLs as-is', async () => {
    const refs = ['data:image/png;base64,abc123xyz'];

    const result = await resolveImageRefs(refs, { strategy: 'base64' });

    expect(result).toEqual(['data:image/png;base64,abc123xyz']);
  });

  it('should pass through http(s) URLs as-is', async () => {
    const refs = ['https://example.com/image.png'];

    const result = await resolveImageRefs(refs, { strategy: 'base64' });

    expect(result).toEqual(['https://example.com/image.png']);
  });
});
