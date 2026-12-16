// 中文：在应用持久化与单实例锁初始化前，选择独立的开发数据目录。
import { join } from 'node:path';

interface ProfileApp {
  getPath: (name: 'appData') => string;
  setPath: (name: 'userData' | 'sessionData', path: string) => void;
}

/** 仅显式开发启动使用独立目录，不迁移或读取正式版用户数据。 */
export const initializeDevProfile = (
  app: ProfileApp,
  env: NodeJS.ProcessEnv,
  mkdir: (path: string, options: { recursive: true }) => unknown
): void => {
  if (env.INTERVIEWER_DEV_PROFILE !== '1') return;
  const directory = join(app.getPath('appData'), 'ai-interviewer-dev');
  const session = join(directory, 'session');
  mkdir(session, { recursive: true });
  app.setPath('userData', directory);
  app.setPath('sessionData', session);
};
