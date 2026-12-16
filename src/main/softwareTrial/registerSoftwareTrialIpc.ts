import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { app, ipcMain } from 'electron';
import { SOFTWARE_TRIAL_IPC_CHANNELS } from 'shared/softwareTrial';
import { createSoftwareTrialStore } from './softwareTrialStore';

/** 中文：把单版本试用状态保存在 Electron userData，不依赖硬件指纹或网络服务。 */
export const registerSoftwareTrialIpc = (): void => {
  const filePath = join(app.getPath('userData'), 'software-trial.json');
  const store = createSoftwareTrialStore({
    version: app.getVersion(),
    storage: {
      read: async () => {
        try {
          return await readFile(filePath, 'utf8');
        } catch {
          return null;
        }
      },
      write: async content => {
        await mkdir(dirname(filePath), { recursive: true });
        const temporaryPath = `${filePath}.tmp`;
        await writeFile(temporaryPath, content, 'utf8');
        await rename(temporaryPath, filePath);
      },
    },
  });

  ipcMain.handle(SOFTWARE_TRIAL_IPC_CHANNELS.getStatus, () =>
    store.getStatus()
  );
};
