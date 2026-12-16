// Test fixtures for useByokKeysSummary hook tests.
import { act, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { vi } from 'vitest';

import {
  useByokKeysSummary,
  type UseByokKeysSummaryOutput,
} from '../useByokKeysSummary';

/**
 * Creates a deferred promise for async test synchronization.
 */
export const createDeferred = <T,>() => {
  let resolve!: (value: T | PromiseLike<T>) => void;
  const promise = new Promise<T>(innerResolve => {
    resolve = innerResolve;
  });
  return { promise, resolve };
};

/**
 * Flushes microtasks for async test synchronization.
 */
export const flushMicrotasks = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

/**
 * Creates a test mount helper that tracks hook results.
 */
export const createMountHelper = () => {
  const mountedRoots: ReturnType<typeof createRoot>[] = [];

  const mountHook = (
    renderHook: () => React.ReactNode,
    observed?: UseByokKeysSummaryOutput[]
  ) => {
    const HookHost = () => {
      const result = useByokKeysSummary({
        activeProfileId: 'default',
      });
      useEffect(() => {
        observed?.push(result);
      }, [result]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<HookHost />);
    });

    return { root, container };
  };

  const cleanup = () => {
    for (const root of mountedRoots.splice(0)) {
      act(() => {
        root.unmount();
      });
    }
  };

  return { mountHook, cleanup, mountedRoots };
};

/**
 * Creates a mock BYOK secrets API with default implementations.
 */
export const createMockByokApi = (overrides?: Partial<{
  listProfileProviderSnapshots: ReturnType<typeof vi.fn>;
  setLastUsedCredentialId: ReturnType<typeof vi.fn>;
  readDefaultCredentialValue: ReturnType<typeof vi.fn>;
  removeCredential: ReturnType<typeof vi.fn>;
}>) => ({
  listProfileProviderSnapshots: vi.fn().mockResolvedValue([]),
  setLastUsedCredentialId: vi.fn().mockResolvedValue(undefined),
  readDefaultCredentialValue: vi.fn(),
  removeCredential: vi.fn(),
  ...overrides,
});

/**
 * Sets up the global window and navigator mocks for testing.
 */
export const setupGlobalMocks = (options?: {
  api?: ReturnType<typeof createMockByokApi>;
  clipboardWriteText?: ReturnType<typeof vi.fn>;
}) => {
  const api = options?.api ?? createMockByokApi();
  const writeText = options?.clipboardWriteText ?? vi.fn().mockResolvedValue(undefined);

  vi.stubGlobal('window', { App: { byokSecrets: api } });
  vi.stubGlobal('navigator', { clipboard: { writeText } });

  return { api, writeText };
};
