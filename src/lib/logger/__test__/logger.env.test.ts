// Logger environment policy tests for dev/prod behavior.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createLogger, createPreloadLogger } from '../pinoLogger';

const pinoMock = vi.fn();
const pinoPrettyMock = vi.fn(() => ({}));
const appendFileSyncMock = vi.fn();

vi.mock('pino', () => ({
  default: (...args: unknown[]) => pinoMock(...args),
}));

vi.mock('pino-pretty', () => ({
  // @ts-ignore ignore missing types for test mock
  default: (...args: unknown[]) => pinoPrettyMock(...args),
}));

vi.mock('node:fs', () => ({
  appendFileSync: (...args: unknown[]) => appendFileSyncMock(...args),
}));

const createFakeLogger = () => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
});

const originalNodeEnv = process.env.NODE_ENV;
const originalAppLogLevel = process.env.APP_LOG_LEVEL;
const originalAiDevLogFile = process.env.AI_DEV_LOG_FILE;

describe('logger env policy', () => {
  beforeEach(() => {
    pinoMock.mockReset();
    pinoPrettyMock.mockReset();
    appendFileSyncMock.mockReset();
    process.env.APP_LOG_LEVEL = undefined;
    process.env.AI_DEV_LOG_FILE = undefined;
  });

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
    process.env.APP_LOG_LEVEL = originalAppLogLevel;
    process.env.AI_DEV_LOG_FILE = originalAiDevLogFile;
  });

  it('enables debug in development', () => {
    process.env.NODE_ENV = 'development';
    const baseLogger = createFakeLogger();
    pinoMock.mockReturnValue(baseLogger);

    const logger = createLogger();
    logger.debug('dev debug');

    expect(baseLogger.debug).toHaveBeenCalledTimes(1);
  });

  it('creates main logger without transport worker', () => {
    process.env.NODE_ENV = 'development';
    const baseLogger = createFakeLogger();
    pinoMock.mockReturnValue(baseLogger);

    createLogger();

    expect(pinoPrettyMock).toHaveBeenCalledTimes(1);
    expect(pinoMock).toHaveBeenCalledWith(
      expect.objectContaining({
        level: 'debug',
      }),
      expect.anything()
    );
  });

  it('disables debug and keeps info in production', () => {
    process.env.NODE_ENV = 'production';
    const baseLogger = createFakeLogger();
    pinoMock.mockReturnValue(baseLogger);

    const logger = createLogger();
    logger.debug('prod debug');
    logger.info('prod info');

    expect(baseLogger.debug).not.toHaveBeenCalled();
    expect(baseLogger.info).toHaveBeenCalledTimes(1);
  });

  it('disables debug for preload logger in production', () => {
    process.env.NODE_ENV = 'production';
    const baseLogger = createFakeLogger();
    pinoMock.mockReturnValue(baseLogger);

    const logger = createPreloadLogger();
    logger.debug('prod debug');

    expect(baseLogger.debug).not.toHaveBeenCalled();
  });

  it('appends sanitized development logs to AI_DEV_LOG_FILE', () => {
    process.env.NODE_ENV = 'development';
    process.env.AI_DEV_LOG_FILE = '/tmp/ai-interviewer-dev.log';
    const baseLogger = createFakeLogger();
    pinoMock.mockReturnValue(baseLogger);

    const logger = createPreloadLogger();
    logger.info('[ai] usage settle report', {
      usageIntentId: 'usage-1',
      accessToken: 'secret-token',
    });

    expect(appendFileSyncMock).toHaveBeenCalledWith(
      '/tmp/ai-interviewer-dev.log',
      expect.stringContaining('[ai] usage settle report'),
      'utf8',
    );
    expect(appendFileSyncMock.mock.calls[0]?.[1]).toContain(
      '"accessToken":"[REDACTED]"',
    );
    expect(appendFileSyncMock.mock.calls[0]?.[1]).not.toContain(
      'secret-token',
    );
  });
});
