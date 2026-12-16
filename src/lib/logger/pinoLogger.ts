// Pino-backed Logger implementation with environment-specific policy.
import { appendFileSync } from 'node:fs';

import pino from 'pino';
import pinoPretty from 'pino-pretty';

import type { Logger } from './Logger';

type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';

const REDACTED_VALUE = '[REDACTED]';
const SENSITIVE_KEY_PARTS = [
  'token',
  'secret',
  'password',
  'authorization',
  'cookie',
  'session',
  'api_key',
  'apikey',
];

const sanitizeMeta = (
  meta?: Record<string, unknown>,
): Record<string, unknown> | undefined => {
  if (!meta) {
    return undefined;
  }
  try {
    return Object.fromEntries(
      Object.entries(meta).map(([key, value]) => {
        const lowered = key.toLowerCase();
        const isSensitive = SENSITIVE_KEY_PARTS.some((part) =>
          lowered.includes(part),
        );
        return [key, isSensitive ? REDACTED_VALUE : value];
      }),
    );
  } catch {
    return {};
  }
};

const createPinoInstance = (config: {
  level: LogLevel;
  pretty: boolean;
  disableTransportWorker?: boolean;
}) => {
  const { level, pretty, disableTransportWorker } = config;

  if (pretty && disableTransportWorker) {
    return pino(
      {
        level,
      },
      pinoPretty({
        colorize: true,
      }),
    );
  }

  return pino({
    level,
    ...(pretty
      ? {
          transport: {
            target: 'pino-pretty',
            options: {
              colorize: true,
            },
          },
        }
      : {}),
  });
};

const LOG_LEVEL_SET = new Set<LogLevel>([
  'debug',
  'info',
  'warn',
  'error',
  'silent',
]);

const resolveLogLevel = (fallback: LogLevel): LogLevel => {
  const raw = process.env.APP_LOG_LEVEL?.toLowerCase();
  if (raw && LOG_LEVEL_SET.has(raw as LogLevel)) {
    return raw as LogLevel;
  }
  return fallback;
};

const appendDevLogFile = (
  message: string,
  level: LogLevel,
  meta?: Record<string, unknown>,
) => {
  if (process.env.NODE_ENV !== 'development') {
    return;
  }
  const filePath = process.env.AI_DEV_LOG_FILE?.trim();
  if (!filePath) {
    return;
  }
  try {
    appendFileSync(
      filePath,
      `${JSON.stringify({
        time: new Date().toISOString(),
        level,
        message,
        meta: meta ?? null,
      })}\n`,
      'utf8',
    );
  } catch {
    // Dev log file export must never interrupt the runtime logging path.
  }
};

// Creates a Logger that only exposes the project logging abstraction.
const createBaseLogger = (config: {
  level: LogLevel;
  pretty: boolean;
  disableTransportWorker?: boolean;
}): Logger => {
  const baseLogger = createPinoInstance(config);
  const isDebugEnabled = config.level === 'debug';

  const write = (
    level: LogLevel,
    message: string,
    meta?: Record<string, unknown>,
  ) => {
    const safeMeta = sanitizeMeta(meta);
    appendDevLogFile(message, level, safeMeta);
    if (safeMeta) {
      baseLogger[level](safeMeta, message);
      return;
    }

    baseLogger[level](message);
  };

  return {
    debug: isDebugEnabled
      ? (message, meta) => write('debug', message, meta)
      : () => undefined,
    info: (message, meta) => write('info', message, meta),
    warn: (message, meta) => write('warn', message, meta),
    error: (message, meta) => write('error', message, meta),
  };
};

// Creates a Logger that only exposes the project logging abstraction.
export const createLogger = (): Logger =>
  createBaseLogger({
    level: resolveLogLevel(
      process.env.NODE_ENV === 'development' ? 'debug' : 'info',
    ),
    pretty: true,
    disableTransportWorker: true,
  });

// Creates a preload/renderer-safe Logger with env-aware pretty output.
export const createPreloadLogger = (): Logger => {
  const isDevelopment = process.env.NODE_ENV === 'development';
  return createBaseLogger({
    level: resolveLogLevel(isDevelopment ? 'debug' : 'info'),
    pretty: isDevelopment,
    disableTransportWorker: true,
  });
};
