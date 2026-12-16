// Qdrant local service manager for auto-starting the embedded vector store.
import { spawn } from 'node:child_process';
import { access, mkdir } from 'node:fs/promises';

import type { Logger } from 'lib/logger/Logger';
import { ensureQdrantConfig } from './qdrantConfig';
import { checkQdrantHealth, waitForQdrantHealthy } from './qdrantHealth';
import { assertQdrantPortsAvailable } from './qdrantPorts';
import { buildQdrantEnv, isLocalUrl } from './qdrantProcess';
import type {
  QdrantServiceConfig,
  QdrantServiceDeps,
  QdrantServiceStatus,
} from './qdrantTypes';

type QdrantServiceManagerOptions = {
  logger: Logger;
  config?: Partial<QdrantServiceConfig>;
  deps?: Partial<QdrantServiceDeps>;
};

const isDev = () => process.env.NODE_ENV === 'development';

/**
 * Creates a main-process manager that auto-starts a local Qdrant service.
 */
export const createQdrantServiceManager = (
  options: QdrantServiceManagerOptions
) => {
  const deps = resolveDeps(options.deps);
  let status: QdrantServiceStatus = 'idle';
  let childProcess: ReturnType<typeof spawn> | null = null;
  let configPromise: Promise<QdrantServiceConfig> | null = null;

  const getStatus = () => status;

  const start = async (): Promise<QdrantServiceStatus> => {
    if (status === 'running' || status === 'starting') {
      return status;
    }

    try {
      const config = await ensureQdrantConfig(options, deps, configPromise);
      if (!configPromise) {
        configPromise = Promise.resolve(config);
      }

      if (!isLocalUrl(config.url)) {
        status = 'disabled';
        options.logger.info('[qdrant] auto-start skipped (remote url)');
        return status;
      }

      if (!deps.fetch) {
        status = 'failed';
        options.logger.warn('[qdrant] fetch unavailable; skipping startup');
        return status;
      }

      if (config.exclusive) {
        await deps.assertPortsAvailable([
          Number(new URL(config.url).port),
          config.grpcPort ?? 16334,
        ]);
      }
      const healthy =
        !config.exclusive && (await checkQdrantHealth(config.url, deps.fetch));
      if (healthy) {
        status = 'running';
        if (isDev()) {
          options.logger.debug('[qdrant] already running');
        }
        return status;
      }

      if (!config.binaryPath) {
        status = 'failed';
        options.logger.warn('[qdrant] binary not found; startup skipped');
        return status;
      }

      await deps.mkdir(config.dataDir, { recursive: true });
      status = 'starting';
      const env = buildQdrantEnv(config);
      childProcess = deps.spawn(config.binaryPath, [], {
        // 中文：Qdrant 会使用相对路径创建 snapshots 等目录，必须以数据目录为工作目录。
        cwd: config.dataDir,
        env,
        // 中文：保留 stderr 供启动失败诊断；不把正常 stdout 注入应用日志。
        stdio: ['ignore', 'ignore', 'pipe'],
      });

      childProcess.stderr?.on('data', (chunk: Buffer | string) => {
        const message = String(chunk).trim();
        if (message) {
          options.logger.warn('[qdrant] process stderr', { message });
        }
      });

      childProcess.on('error', error => {
        status = 'failed';
        options.logger.warn('[qdrant] process error', {
          reason: error instanceof Error ? error.message : 'unknown',
        });
      });

      childProcess.on('exit', () => {
        if (status === 'running' || status === 'starting') {
          status = 'failed';
          options.logger.warn('[qdrant] process exited unexpectedly');
        }
      });

      const ready = await waitForQdrantHealthy(
        config.url,
        deps,
        config.startupTimeoutMs,
        config.healthCheckIntervalMs
      );

      if (ready) {
        status = 'running';
        options.logger.info('[qdrant] local service started');
        return status;
      }

      status = 'failed';
      options.logger.warn('[qdrant] startup timed out');
      await stop();
      return status;
    } catch (error) {
      status = 'failed';
      options.logger.warn('[qdrant] startup failed', {
        reason: error instanceof Error ? error.message : 'unknown',
      });
      return status;
    }
  };

  const stop = async (): Promise<void> => {
    if (!childProcess) {
      status = 'idle';
      return;
    }
    if (isDev()) {
      options.logger.debug('[qdrant] stopping local service');
    }
    childProcess.removeAllListeners();
    if (options.config?.exclusive) {
      const owned = childProcess;
      childProcess = null;
      if (owned.exitCode !== null || owned.signalCode !== null) {
        status = 'idle';
        return;
      }
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error('qdrant_stop_timeout')),
          5000
        );
        owned.once('exit', () => {
          clearTimeout(timer);
          resolve();
        });
        owned.once('error', () => {
          clearTimeout(timer);
          reject(new Error('qdrant_stop_failed'));
        });
        owned.kill();
      });
      status = 'idle';
      return;
    }
    childProcess.kill();
    childProcess = null;
    status = 'idle';
  };

  return {
    start,
    stop,
    getStatus,
  };
};

const resolveDeps = (
  overrides?: Partial<QdrantServiceDeps>
): QdrantServiceDeps => ({
  assertPortsAvailable:
    overrides?.assertPortsAvailable ?? assertQdrantPortsAvailable,
  fetch: overrides?.fetch ?? globalThis.fetch?.bind(globalThis),
  spawn: overrides?.spawn ?? spawn,
  access: overrides?.access ?? access,
  mkdir: overrides?.mkdir ?? mkdir,
  now: overrides?.now ?? (() => Date.now()),
  setTimeout: overrides?.setTimeout ?? setTimeout,
});
