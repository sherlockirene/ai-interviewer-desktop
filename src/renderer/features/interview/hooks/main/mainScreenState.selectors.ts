// Selectors for MainScreen state derivation and provider behavior.

export type QdrantHealthStatus = 'unknown' | 'ok' | 'error';
import type { MemoryDependencyHealth } from 'renderer/application/runtime/factories/longTermMemoryHealth';
export const getLongTermMemoryReason = (
  storage: QdrantHealthStatus,
  retrieval: QdrantHealthStatus,
  dependency: MemoryDependencyHealth
):
  | 'storageUnavailable'
  | 'retrievalFailed'
  | 'serviceUnavailable'
  | 'modelMissing'
  | 'notConfigured'
  | undefined => {
  if (storage === 'error') return 'storageUnavailable';
  if (dependency === 'service_unavailable') return 'serviceUnavailable';
  if (dependency === 'model_missing') return 'modelMissing';
  if (dependency === 'not_configured') return 'notConfigured';
  if (retrieval === 'error') return 'retrievalFailed';
  return undefined;
};

export const getLongTermMemoryState = (
  longTermMemoryEnabled: boolean,
  qdrantHealth: QdrantHealthStatus,
  retrievalHealth: QdrantHealthStatus = 'unknown',
  dependencyHealth: MemoryDependencyHealth = 'ok'
): 'off' | 'on' | 'checking' | 'error' => {
  if (!longTermMemoryEnabled) {
    return 'off';
  }
  if (
    qdrantHealth === 'error' ||
    retrievalHealth === 'error' ||
    dependencyHealth === 'service_unavailable' ||
    dependencyHealth === 'model_missing' ||
    dependencyHealth === 'not_configured'
  ) {
    return 'error';
  }
  if (
    qdrantHealth === 'ok' &&
    retrievalHealth === 'ok' &&
    dependencyHealth === 'ok'
  ) {
    return 'on';
  }
  return 'checking';
};
