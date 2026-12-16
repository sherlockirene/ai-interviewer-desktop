// Shared types for Qdrant service management.

import type { spawn } from 'node:child_process';
import type { access, mkdir } from 'node:fs/promises';

export type QdrantServiceStatus =
  | 'idle'
  | 'starting'
  | 'running'
  | 'failed'
  | 'disabled';

export type QdrantServiceConfig = {
  /** 内嵌 Windows 包独占本机服务，拒绝复用其他进程并忽略外部 Qdrant 环境配置。 */
  exclusive?: boolean;
  grpcPort?: number;
  url: string;
  dataDir: string;
  binaryPath: string | null;
  startupTimeoutMs: number;
  healthCheckIntervalMs: number;
};

export type QdrantServiceDeps = {
  assertPortsAvailable: (ports: number[]) => Promise<void>;
  fetch: typeof fetch | undefined;
  spawn: typeof spawn;
  access: typeof access;
  mkdir: typeof mkdir;
  now: () => number;
  setTimeout: typeof setTimeout;
};
