// Windows 内嵌 Qdrant 始终独占本机端口；其他平台保留既有配置入口。
import { join } from 'node:path';
import { WINDOWS_TEST_QDRANT_URL } from '../shared/windowsTestChannel';

/** 不覆盖 profile 的 dataDir，也不允许宿主环境将内嵌数据库暴露给局域网。 */
export const resolveWindowsChannelQdrantConfig = (
  channel: 'windows-test' | 'windows-release' | null,
  resourcesPath: string
) => {
  if (channel === null) return undefined;
  const isTest = channel === 'windows-test';
  return {
    url: isTest ? WINDOWS_TEST_QDRANT_URL : 'http://127.0.0.1:6333',
    exclusive: true,
    grpcPort: isTest ? 16334 : 6334,
    binaryPath: join(resourcesPath, 'qdrant', 'qdrant.exe'),
  };
};
