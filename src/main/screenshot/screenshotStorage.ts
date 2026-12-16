import * as fs from 'node:fs';
import * as path from 'node:path';
import { app } from 'electron';

export class ScreenshotStorage {
  private readonly basePath: string;

  constructor(customBasePath?: string) {
    this.basePath = customBasePath ?? app.getPath('userData');
  }

  private getSessionDir(sessionId: string): string {
    return path.join(this.basePath, 'sessions', sessionId, 'screenshots');
  }

  async saveScreenshot(
    sessionId: string,
    imageData: Uint8Array,
    format: string
  ): Promise<{ filePath: string; filename: string }> {
    const sessionDir = this.getSessionDir(sessionId);
    await fs.promises.mkdir(sessionDir, { recursive: true });

    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 10);
    const extension = format.replace('image/', '');
    const filename = `screenshot-${timestamp}-${random}.${extension}`;
    const filePath = path.join(sessionDir, filename);

    await fs.promises.writeFile(filePath, imageData);

    return { filePath, filename };
  }

  async deleteScreenshot(sessionId: string, filename: string): Promise<void> {
    const filePath = path.join(this.getSessionDir(sessionId), filename);
    try {
      await fs.promises.unlink(filePath);
    } catch {
      // File may not exist, ignore
    }
  }

  async deleteSessionScreenshots(sessionId: string): Promise<void> {
    const sessionDir = this.getSessionDir(sessionId);
    try {
      await fs.promises.rm(sessionDir, { recursive: true, force: true });
    } catch {
      // Directory may not exist, ignore
    }
  }

  getScreenshotPath(sessionId: string, filename: string): string {
    return path.join(this.getSessionDir(sessionId), filename);
  }
}

// Lazy singleton - only created when first accessed
let _screenshotStorage: ScreenshotStorage | undefined;

export const getScreenshotStorage = (): ScreenshotStorage => {
  if (!_screenshotStorage) {
    _screenshotStorage = new ScreenshotStorage();
  }
  return _screenshotStorage;
};

// Export for backward compatibility - lazy initialization
export const screenshotStorage = new Proxy({} as ScreenshotStorage, {
  get(_target, prop) {
    const storage = getScreenshotStorage();
    const value = storage[prop as keyof ScreenshotStorage];
    return typeof value === 'function' ? value.bind(storage) : value;
  },
});
