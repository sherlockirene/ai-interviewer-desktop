// Test-only Logger mock factory for deterministic assertions without output.
import { vi } from 'vitest';

import type { Logger } from '../Logger';

type LoggerMockFn = ReturnType<typeof vi.fn>;
export type MockLogger = Logger & {
  debug: LoggerMockFn;
  info: LoggerMockFn;
  warn: LoggerMockFn;
  error: LoggerMockFn;
};

/**
 * Create a fresh Logger mock with spyable methods for tests.
 */
export const createMockLogger = (): MockLogger => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
});
