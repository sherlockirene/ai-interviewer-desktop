// Preload-scoped Logger bridge exposed to the renderer with minimal surface.
import { createAppLogger } from 'lib/logger';
import type { Logger } from 'lib/logger/Logger';

let cachedLogger: Logger | null = null;

const getOrCreateLogger = () => {
  if (!cachedLogger) {
    cachedLogger = createAppLogger('preload');
  }
  return cachedLogger;
};

const createLoggerFacade = (): Logger => ({
  debug: (message, meta) => getOrCreateLogger().debug(message, meta),
  info: (message, meta) => getOrCreateLogger().info(message, meta),
  warn: (message, meta) => getOrCreateLogger().warn(message, meta),
  error: (message, meta) => getOrCreateLogger().error(message, meta),
});

export const preloadLogger: Logger = createLoggerFacade();
