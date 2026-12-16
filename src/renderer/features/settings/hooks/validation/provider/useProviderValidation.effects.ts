// Hook effects for AI provider validation synchronization.
import { useEffect, useRef } from 'react';

import type { AiProviderId } from 'shared/ai/types';

type UseProviderValidationEffectsInput = {
  setAiLastValidatedAt: (
    value: Partial<Record<AiProviderId, number | null>>
  ) => void;
  providerLastValidatedAt: Partial<Record<AiProviderId, number | null>>;
};

export const areAiLastValidatedAtEqual = (
  left: Partial<Record<AiProviderId, number | null>> | null | undefined,
  right: Partial<Record<AiProviderId, number | null>> | null | undefined
) => {
  if (left === right) {
    return true;
  }
  const keys = new Set([
    ...Object.keys(left ?? {}),
    ...Object.keys(right ?? {}),
  ]);
  for (const key of keys) {
    const providerId = key as AiProviderId;
    if ((left?.[providerId] ?? null) !== (right?.[providerId] ?? null)) {
      return false;
    }
  }
  return true;
};

export const useProviderValidationEffects = (
  input: UseProviderValidationEffectsInput
) => {
  const {
    setAiLastValidatedAt,
    providerLastValidatedAt,
  } = input;
  const lastSyncedRef = useRef<
    Partial<Record<AiProviderId, number | null>> | undefined
  >(undefined);

  useEffect(() => {
    if (areAiLastValidatedAtEqual(lastSyncedRef.current, providerLastValidatedAt)) {
      return;
    }
    lastSyncedRef.current = providerLastValidatedAt;
    setAiLastValidatedAt(providerLastValidatedAt);
  }, [providerLastValidatedAt, setAiLastValidatedAt]);
};
