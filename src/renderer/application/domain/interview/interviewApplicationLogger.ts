// Logger resolver helpers for InterviewApplicationService runtime wiring.
import type { Logger } from 'lib/logger/Logger';

export const resolveInterviewApplicationLogger = (
  explicitLogger?: Logger
): Logger => {
  return explicitLogger ?? getWindowLogger() ?? createFallbackLogger();
};

const getWindowLogger = (): Logger | undefined => {
  if (typeof window === 'undefined') {
    return undefined;
  }
  return window.App?.logger;
};

const createFallbackLogger = (): Logger => ({
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
});
