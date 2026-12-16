import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { ScreenshotStorage } from '../screenshotStorage';

describe('ScreenshotStorage', () => {
  const testBasePath = path.join(__dirname, 'test-screenshots');
  let storage: ScreenshotStorage;

  beforeEach(() => {
    storage = new ScreenshotStorage(testBasePath);
  });

  afterEach(async () => {
    await fs.promises.rm(testBasePath, { recursive: true, force: true });
  });

  it('should save screenshot to session directory', async () => {
    const imageData = Buffer.from('fake-image-data');
    const result = await storage.saveScreenshot('session-1', imageData, 'image/png');

    expect(result.filename).toMatch(/screenshot-\d+-\w+\.png/);
    expect(fs.existsSync(result.filePath)).toBe(true);
  });

  it('should delete session screenshots', async () => {
    const imageData = Buffer.from('fake-image-data');
    await storage.saveScreenshot('session-1', imageData, 'image/png');

    await storage.deleteSessionScreenshots('session-1');

    const sessionDir = path.join(testBasePath, 'sessions', 'session-1', 'screenshots');
    expect(fs.existsSync(sessionDir)).toBe(false);
  });

  it('should delete individual screenshot', async () => {
    const imageData = Buffer.from('fake-image-data');
    const { filename } = await storage.saveScreenshot('session-1', imageData, 'image/png');

    await storage.deleteScreenshot('session-1', filename);

    const filePath = storage.getScreenshotPath('session-1', filename);
    expect(fs.existsSync(filePath)).toBe(false);
  });

  it('should return correct screenshot path', async () => {
    const imageData = Buffer.from('fake-image-data');
    const { filename } = await storage.saveScreenshot('session-1', imageData, 'image/png');

    const screenshotPath = storage.getScreenshotPath('session-1', filename);
    expect(screenshotPath).toBe(path.join(testBasePath, 'sessions', 'session-1', 'screenshots', filename));
  });

  it('should handle multiple screenshots in same session', async () => {
    const imageData1 = Buffer.from('fake-image-data-1');
    const imageData2 = Buffer.from('fake-image-data-2');

    const result1 = await storage.saveScreenshot('session-1', imageData1, 'image/png');
    const result2 = await storage.saveScreenshot('session-1', imageData2, 'image/png');

    expect(result1.filename).not.toBe(result2.filename);
    expect(fs.existsSync(result1.filePath)).toBe(true);
    expect(fs.existsSync(result2.filePath)).toBe(true);
  });

  it('should handle different image formats', async () => {
    const imageData = Buffer.from('fake-image-data');

    const pngResult = await storage.saveScreenshot('session-1', imageData, 'image/png');
    const jpegResult = await storage.saveScreenshot('session-1', imageData, 'image/jpeg');

    expect(pngResult.filename).toMatch(/\.png$/);
    expect(jpegResult.filename).toMatch(/\.jpeg$/);
  });
});
