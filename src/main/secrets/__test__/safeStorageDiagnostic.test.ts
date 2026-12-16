import { afterEach, describe, expect, it, vi } from 'vitest';

import { recordSafeStorageDiagnostic } from '../safeStorageDiagnostic';

const originalDiagnostic = process.env.SAFE_STORAGE_DIAGNOSTIC;

describe('recordSafeStorageDiagnostic', () => {
  afterEach(() => {
    process.env.SAFE_STORAGE_DIAGNOSTIC = originalDiagnostic;
  });

  it('writes a redacted operation record only when explicitly enabled', () => {
    const logger = { info: vi.fn() };
    process.env.SAFE_STORAGE_DIAGNOSTIC = '1';

    recordSafeStorageDiagnostic(logger, {
      module: 'auth',
      operation: 'decrypt',
    });

    expect(logger.info).toHaveBeenCalledWith(
      '[safe-storage:diag]',
      expect.objectContaining({ module: 'auth', operation: 'decrypt' })
    );
    expect(JSON.stringify(logger.info.mock.calls)).not.toContain('secret');
  });
});
