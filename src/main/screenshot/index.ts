import { ipcMain, app } from 'electron';
import * as fs from 'node:fs';
import { screenshotStorage } from './screenshotStorage';
import { resolveScreenshotAppUrlToPath } from '../../shared/screenshot/resolveScreenshotAppUrl';

export const registerScreenshotIpc = (): void => {
  ipcMain.handle('screenshot:save', async (_event, sessionId: string, imageData: Uint8Array, format: string) => {
    return screenshotStorage.saveScreenshot(sessionId, imageData, format);
  });

  ipcMain.handle('screenshot:delete', async (_event, sessionId: string, filename: string) => {
    await screenshotStorage.deleteScreenshot(sessionId, filename);
  });

  ipcMain.handle('screenshot:deleteSession', async (_event, sessionId: string) => {
    await screenshotStorage.deleteSessionScreenshots(sessionId);
  });

  ipcMain.handle('screenshot:resolvePath', async (_event, appUrl: string) => {
    return resolveScreenshotAppUrlToPath(appUrl, app.getPath('userData'));
  });

  ipcMain.handle('screenshot:readAsBase64', async (_event, appUrl: string): Promise<string | null> => {
    const diskPath = resolveScreenshotAppUrlToPath(appUrl, app.getPath('userData'));
    if (!diskPath) return null;
    try {
      const buffer = await fs.promises.readFile(diskPath);
      return buffer.toString('base64');
    } catch {
      return null;
    }
  });
};

export { screenshotStorage, getScreenshotStorage } from './screenshotStorage';
