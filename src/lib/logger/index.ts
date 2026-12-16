// Logger entry point that centralizes creation policy per app scope.
import type { Logger } from './Logger';
import { createLogger, createPreloadLogger } from './pinoLogger';

export type LoggerScope = 'main' | 'preload';

export const createAppLogger = (_scope: LoggerScope): Logger => {
  return _scope === 'preload' ? createPreloadLogger() : createLogger();
};
