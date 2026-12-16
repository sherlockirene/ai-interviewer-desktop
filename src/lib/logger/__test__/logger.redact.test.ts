// Logger redaction tests for sensitive metadata fields.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const pinoMock = vi.fn();

vi.mock('pino', () => ({
  default: (...args: unknown[]) => pinoMock(...args),
}));

vi.mock('pino-pretty', () => ({
  default: () => ({}),
}));

const createFakeLogger = () => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
});

const originalNodeEnv = process.env.NODE_ENV;

describe('logger redaction', () => {
  beforeEach(() => {
    pinoMock.mockReset();
  });

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
  });

  it('redacts sensitive meta fields', async () => {
    process.env.NODE_ENV = 'development';
    const baseLogger = createFakeLogger();
    pinoMock.mockReturnValue(baseLogger);

    const { createLogger } = await import('../pinoLogger');
    const logger = createLogger();
    logger.info('request', {
      token: 'secret-token',
      password: 'secret-password',
      normal: 'ok',
    });

    expect(baseLogger.info).toHaveBeenCalledTimes(1);
    const [meta] = baseLogger.info.mock.calls[0];
    expect(meta).toEqual({
      token: '[REDACTED]',
      password: '[REDACTED]',
      normal: 'ok',
    });
  });
});
