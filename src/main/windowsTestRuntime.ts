// 在应用持久化和单实例锁之前隔离 Windows 测试身份。
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  WINDOWS_TEST_APP_ID,
  WINDOWS_TEST_APP_NAME,
  parseWindowsTestMetadata,
} from '../shared/windowsTestChannel';

interface TestChannelApp {
  getPath: (name: 'appData') => string;
  setPath: (name: 'userData' | 'sessionData', path: string) => void;
  setName: (name: string) => void;
  setAppUserModelId: (id: string) => void;
}

/** 普通构建不做任何修改；测试资源不允许运行在错误的平台/架构。 */
export const initializeWindowsTestRuntime = (
  app: TestChannelApp,
  metadata: unknown,
  platform: string,
  arch: string
) => {
  if (metadata === null) return null;
  if (platform !== 'win32' || arch !== 'x64')
    throw new Error('test_platform_invalid');
  const validated = parseWindowsTestMetadata(metadata);
  const directory = join(app.getPath('appData'), WINDOWS_TEST_APP_NAME);
  mkdirSync(join(directory, 'session'), { recursive: true });
  app.setName(WINDOWS_TEST_APP_NAME);
  app.setPath('userData', directory);
  app.setPath('sessionData', join(directory, 'session'));
  app.setAppUserModelId(WINDOWS_TEST_APP_ID);
  return validated;
};

/** 独占服务失败时阻止创建 renderer，避免其误连端口上的未知进程。 */
export const requireWindowsTestQdrant = async (service: {
  start: () => Promise<string>;
  stop: () => Promise<void>;
}): Promise<void> => {
  if ((await service.start()) === 'running') return;
  try {
    await service.stop();
  } catch {
    /* 启动已失败，清理异常不能放行 renderer。 */
  }
  throw new Error('test_qdrant_unavailable');
};
