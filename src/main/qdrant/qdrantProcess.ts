// Qdrant process helpers for startup environment and URL checks.

import type { QdrantServiceConfig } from './qdrantTypes';

/**
 * Builds env vars for a local Qdrant process.
 */
export const buildQdrantEnv = (
  /** 中文：嵌入式 Qdrant 本次启动使用的地址和持久化目录配置。 */
  config: QdrantServiceConfig
): NodeJS.ProcessEnv => {
  const port = extractPort(config.url);
  const inheritedEnv = { ...process.env };
  if (config.exclusive) {
    for (const key of Object.keys(inheritedEnv)) {
      if (key.toUpperCase().startsWith('QDRANT__')) delete inheritedEnv[key];
    }
    return {
      ...inheritedEnv,
      QDRANT__STORAGE__STORAGE_PATH: config.dataDir,
      QDRANT__SERVICE__HOST: '127.0.0.1',
      QDRANT__SERVICE__HTTP_PORT: `${port}`,
      QDRANT__SERVICE__GRPC_PORT: `${config.grpcPort ?? 16334}`,
      QDRANT__CLUSTER__ENABLED: 'false',
    };
  }
  // 中文：Qdrant 1.x 使用 STORAGE_PATH；清空旧键，避免外部环境覆盖正确配置。
  inheritedEnv.QDRANT__STORAGE__PATH = undefined;

  return {
    ...inheritedEnv,
    QDRANT__STORAGE__STORAGE_PATH:
      process.env.QDRANT__STORAGE__STORAGE_PATH ?? config.dataDir,
    QDRANT__SERVICE__HTTP_PORT:
      process.env.QDRANT__SERVICE__HTTP_PORT ?? `${port}`,
  };
};

/**
 * Checks whether a URL is localhost-bound.
 */
export const isLocalUrl = (url: string): boolean => {
  try {
    const parsed = new URL(url);
    return (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '::1'
    );
  } catch {
    return false;
  }
};

const extractPort = (url: string): number => {
  try {
    const parsed = new URL(url);
    if (parsed.port) {
      const port = Number(parsed.port);
      return Number.isNaN(port) ? 6333 : port;
    }
  } catch {
    return 6333;
  }
  return 6333;
};
