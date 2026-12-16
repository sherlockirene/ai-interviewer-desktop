// Unit tests for the embedded Qdrant process environment contract.
import { describe, expect, it } from 'vitest';

import { buildQdrantEnv } from '../qdrantProcess';
import type { QdrantServiceConfig } from '../qdrantTypes';

/** 中文：模拟嵌入式 Qdrant 启动所需的路径、端口和健康检查参数。 */
const config: QdrantServiceConfig = {
  url: 'http://localhost:6333',
  dataDir: '/tmp/ai-interviewer-qdrant',
  binaryPath: '/tmp/qdrant-bin',
  startupTimeoutMs: 5_000,
  healthCheckIntervalMs: 250,
};

describe('buildQdrantEnv', () => {
  it('uses the Qdrant 1.x storage_path environment key', () => {
    const env = buildQdrantEnv(config);

    expect(env.QDRANT__STORAGE__STORAGE_PATH).toBe(config.dataDir);
    expect(env.QDRANT__STORAGE__PATH).toBeUndefined();
  });
});
