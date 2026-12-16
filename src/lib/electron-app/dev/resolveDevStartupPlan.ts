// Resolves platform-aware environment for local dev startup.
import { join } from 'node:path';

type DevStartupPlanInput = {
  /** 当前开发检出的项目根目录。 */
  projectRoot: string;
  /** 当前运行平台，用于解析本地二进制名称。 */
  platform: NodeJS.Platform;
  /** 启动前继承的环境变量。 */
  env: NodeJS.ProcessEnv;
};

/** 启动 Electron 前串行执行的开发准备命令。 */
type DevSetupCommand = {
  /** 可执行命令。 */
  command: string;
  /** 传给命令的参数。 */
  args: string[];
};

type DevStartupPlan = {
  /** 合并到 Electron 子进程的环境变量。 */
  launchEnv: NodeJS.ProcessEnv;
  /** Electron 启动前必须串行完成的准备命令。 */
  setupCommands: DevSetupCommand[];
};

const isRemoteQdrantUrl = (value: string | undefined): boolean => {
  if (!value?.trim()) {
    return false;
  }
  try {
    const hostname = new URL(value).hostname.toLowerCase();
    return !['localhost', '127.0.0.1', '::1'].includes(hostname);
  } catch {
    return false;
  }
};

export const resolveDevStartupPlan = ({
  projectRoot,
  platform,
  env,
}: DevStartupPlanInput): DevStartupPlan => {
  const explicitProvider = env.STT_PROVIDER?.trim();
  const isDarwin = platform === 'darwin';
  const shouldUseMacosStt =
    isDarwin && (explicitProvider ? explicitProvider === 'macos' : true);
  const configuredQdrantUrl = env.QDRANT_URL ?? env.VITE_QDRANT_URL;
  const usesRemoteQdrant = isRemoteQdrantUrl(configuredQdrantUrl);
  const qdrantUrl = usesRemoteQdrant ? configuredQdrantUrl : 'http://127.0.0.1:16343';
  const explicitQdrantBinary = (
    env.QDRANT_BINARY_PATH ?? env.VITE_QDRANT_BINARY_PATH
  )?.trim();
  const qdrantBinaryName = platform === 'win32' ? 'qdrant.exe' : 'qdrant';
  const localQdrantBinary =
    explicitQdrantBinary ||
    join(projectRoot, 'resources', 'qdrant', qdrantBinaryName);

  return {
    launchEnv: {
      NODE_ENV: 'development',
      INTERVIEWER_DEV_PROFILE: '1',
      QDRANT_URL: qdrantUrl,
      VITE_QDRANT_URL: qdrantUrl,
      INTERVIEWER_DEV_LOCAL_QDRANT: usesRemoteQdrant ? '0' : '1',
      ...(explicitProvider ? { STT_PROVIDER: explicitProvider } : {}),
      ...(shouldUseMacosStt && !explicitProvider
        ? { STT_PROVIDER: 'macos' }
        : {}),
      ...(!usesRemoteQdrant ? { QDRANT_BINARY_PATH: localQdrantBinary } : {}),
    },
    setupCommands:
      !usesRemoteQdrant && !explicitQdrantBinary
        ? [{ command: 'pnpm', args: ['run', 'download:qdrant'] }]
        : [],
  };
};

export type { DevSetupCommand, DevStartupPlan, DevStartupPlanInput };
