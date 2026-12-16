// Qdrant config and path resolution helpers.

import { constants } from 'node:fs';
import { join } from 'node:path';
import { app } from 'electron';

import type { QdrantServiceConfig, QdrantServiceDeps } from './qdrantTypes';

const DEFAULT_QDRANT_URL = 'http://localhost:6333';
const DEFAULT_STARTUP_TIMEOUT_MS = 5000;
const DEFAULT_HEALTH_CHECK_INTERVAL_MS = 250;

/**
 * Resolves the Qdrant configuration with defaults and overrides.
 */
export const ensureQdrantConfig = async (
  options: {
    config?: Partial<QdrantServiceConfig>;
  },
  deps: QdrantServiceDeps,
  existing: Promise<QdrantServiceConfig> | null
): Promise<QdrantServiceConfig> => {
  if (existing) {
    return existing;
  }
  const url =
    options.config?.url ??
    readEnv('QDRANT_URL', 'VITE_QDRANT_URL') ??
    DEFAULT_QDRANT_URL;
  const dataDir =
    options.config?.dataDir ?? join(app.getPath('userData'), 'qdrant');
  const binaryPath = await resolveBinaryPath(options.config?.binaryPath, deps);

  return {
    ...(options.config?.exclusive
      ? { exclusive: true, grpcPort: options.config.grpcPort ?? 16334 }
      : {}),
    url,
    dataDir,
    binaryPath,
    startupTimeoutMs:
      options.config?.startupTimeoutMs ?? DEFAULT_STARTUP_TIMEOUT_MS,
    healthCheckIntervalMs:
      options.config?.healthCheckIntervalMs ?? DEFAULT_HEALTH_CHECK_INTERVAL_MS,
  };
};

const resolveBinaryPath = async (
  override: string | null | undefined,
  deps: QdrantServiceDeps
): Promise<string | null> => {
  const candidates: string[] = [];
  if (override) {
    candidates.push(override);
  } else {
    const envPath = readEnv('QDRANT_BINARY_PATH', 'VITE_QDRANT_BINARY_PATH');
    if (envPath) {
      candidates.push(envPath);
    }
    const bundled = resolveBundledBinaryPath();
    if (bundled) {
      candidates.push(bundled);
    }
    // Dev mode fallback: process.cwd() points to the project root
    const binaryName = process.platform === 'win32' ? 'qdrant.exe' : 'qdrant';
    candidates.push(join(process.cwd(), 'resources', 'qdrant', binaryName));
  }

  for (const candidate of candidates) {
    try {
      await deps.access(candidate, constants.F_OK);
      return candidate;
    } catch {
      // Skip missing candidate and continue search.
    }
  }

  return null;
};

const resolveBundledBinaryPath = (): string | null => {
  const binaryName = process.platform === 'win32' ? 'qdrant.exe' : 'qdrant';
  const candidates: string[] = [];
  if (process.resourcesPath) {
    candidates.push(join(process.resourcesPath, 'qdrant', binaryName));
  }
  candidates.push(join(app.getAppPath(), 'resources', 'qdrant', binaryName));

  return candidates.length > 0 ? candidates[0] : null;
};

const readEnv = (primary: string, fallback: string): string | null => {
  const value = process.env[primary] ?? process.env[fallback];
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};
