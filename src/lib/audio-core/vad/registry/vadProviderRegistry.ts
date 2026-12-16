import type { VadProvider } from '../contracts/vadProvider';
import type { VadEngineId } from '../contracts/vadConfig';

export type VadProviderRegistry = {
  get: (engineId: VadEngineId) => VadProvider | null;
};

export const createVadProviderRegistry = (providers: {
  energy?: VadProvider;
  silero?: VadProvider;
}): VadProviderRegistry => {
  const byEngine: Record<VadEngineId, VadProvider | null> = {
    energy: providers.energy ?? null,
    silero: providers.silero ?? null,
  };

  return {
    get: engineId => byEngine[engineId] ?? null,
  };
};
