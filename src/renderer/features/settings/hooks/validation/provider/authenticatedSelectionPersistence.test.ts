import { describe, expect, it, vi } from 'vitest';

import { persistAuthenticatedAiSelection } from './authenticatedSelectionPersistence';

describe('persistAuthenticatedAiSelection', () => {
  it('stores selection for authenticated user only', async () => {
    const setAuthenticatedSelection = vi.fn();

    await persistAuthenticatedAiSelection({
      providerId: 'ollama',
      source: 'byok',
      getSessionSnapshot: async () => ({
        status: 'authenticated',
        userId: 'user_1',
      }),
      setAuthenticatedSelection,
    });

    expect(setAuthenticatedSelection).toHaveBeenCalledWith('user_1', {
      provider: 'ollama',
      source: 'byok',
    });
  });

  it('ignores anonymous session snapshot', async () => {
    const setAuthenticatedSelection = vi.fn();

    await persistAuthenticatedAiSelection({
      providerId: 'ollama',
      source: 'server',
      getSessionSnapshot: async () => ({
        status: 'anonymous',
        userId: null,
      }),
      setAuthenticatedSelection,
    });

    expect(setAuthenticatedSelection).not.toHaveBeenCalled();
  });
});
