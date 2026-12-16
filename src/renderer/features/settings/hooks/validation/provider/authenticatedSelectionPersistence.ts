// Persist authenticated AI selection for per-user restore.
import type { AiProviderId } from 'shared/ai/types';
import type { ProviderSource } from 'renderer/store/settings/useSettingsStore';

type SessionSnapshot = {
  status: string;
  userId: string | null;
};

type PersistAuthenticatedAiSelectionInput = {
  providerId: AiProviderId;
  source: ProviderSource;
  getSessionSnapshot: () => Promise<SessionSnapshot | undefined>;
  setAuthenticatedSelection: (
    userId: string,
    selection: {
      provider: AiProviderId;
      source: ProviderSource;
    }
  ) => void;
};

type PersistAuthenticatedDomainSelectionInput<TProviderId extends string> = {
  providerId: TProviderId;
  source: ProviderSource;
  model?: string | null;
  getSessionSnapshot: () => Promise<SessionSnapshot | undefined>;
  setAuthenticatedSelection: (
    userId: string,
    selection: {
      provider: TProviderId;
      source: ProviderSource;
      model: string | null;
    }
  ) => void;
};

/**
 * 仅在认证态下记录用户最近选择，避免跨账号污染恢复策略。
 */
export const persistAuthenticatedAiSelection = async (
  input: PersistAuthenticatedAiSelectionInput
): Promise<void> => {
  await persistAuthenticatedDomainSelection({
    providerId: input.providerId,
    source: input.source,
    model: null,
    getSessionSnapshot: input.getSessionSnapshot,
    setAuthenticatedSelection: (userId, selection) => {
      input.setAuthenticatedSelection(userId, {
        provider: selection.provider,
        source: selection.source,
      });
    },
  });
};

/**
 * Persist authenticated selection for domain-specific provider/source/model.
 */
export const persistAuthenticatedDomainSelection = async <
  TProviderId extends string,
>(
  input: PersistAuthenticatedDomainSelectionInput<TProviderId>
): Promise<void> => {
  try {
    const snapshot = await input.getSessionSnapshot();
    if (!snapshot || snapshot.status !== 'authenticated' || !snapshot.userId) {
      return;
    }
    input.setAuthenticatedSelection(snapshot.userId, {
      provider: input.providerId,
      source: input.source,
      model:
        typeof input.model === 'string' && input.model.trim().length > 0
          ? input.model.trim()
          : null,
    });
  } catch {
    // ignore auth snapshot read failures
  }
};
