// 正式 Windows 身份在持久化模块初始化前生效；原生冒烟使用独立临时数据目录。
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  WINDOWS_RELEASE_APP_ID,
  WINDOWS_RELEASE_APP_NAME,
  parseWindowsReleaseMetadata,
} from '../shared/windowsReleaseChannel';

interface ReleaseIdentityApp {
  getPath: (name: 'appData') => string;
  setPath: (name: 'userData' | 'sessionData', value: string) => void;
  setName: (name: string) => void;
  setAppUserModelId: (id: string) => void;
}

/** 通用工厂在模块加载时写入模板 ID；创建窗口前恢复正式身份，不重设数据目录。 */
export const restoreWindowsReleaseAppModelId = (
  app: Pick<ReleaseIdentityApp, 'setAppUserModelId'>,
  metadata: unknown,
  platform: string,
  isNativeSmoke: boolean
) => {
  if (metadata === null || platform !== 'win32') return;
  parseWindowsReleaseMetadata(metadata);
  app.setAppUserModelId(
    isNativeSmoke ? `${WINDOWS_RELEASE_APP_ID}.smoke` : WINDOWS_RELEASE_APP_ID
  );
};

/** 校验构建身份后再设置存储路径；空元数据不改变其他平台或测试版。 */
export const initializeWindowsReleaseRuntime = (
  app: ReleaseIdentityApp,
  metadata: unknown,
  platform: string,
  arch: string,
  smokeDirectory?: string
) => {
  if (metadata === null) return null;
  if (platform !== 'win32' || arch !== 'x64')
    throw new Error('windows_release_platform_invalid');
  const validated = parseWindowsReleaseMetadata(metadata);
  const directory =
    smokeDirectory ?? join(app.getPath('appData'), WINDOWS_RELEASE_APP_NAME);
  mkdirSync(join(directory, 'session'), { recursive: true });
  app.setName(
    smokeDirectory
      ? 'ai-interviewer-windows-native-smoke'
      : WINDOWS_RELEASE_APP_NAME
  );
  app.setPath('userData', directory);
  app.setPath('sessionData', join(directory, 'session'));
  app.setAppUserModelId(
    smokeDirectory ? `${WINDOWS_RELEASE_APP_ID}.smoke` : WINDOWS_RELEASE_APP_ID
  );
  return validated;
};
