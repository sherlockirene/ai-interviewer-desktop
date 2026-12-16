// 统一截图注册：Mac 保持系统框选，Windows 使用专属覆盖窗口。
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';
import {
  app,
  BrowserWindow,
  ipcMain,
  nativeImage,
  systemPreferences,
} from 'electron';
import type { Logger } from 'lib/logger/Logger';
import { createWindowsRegionCapture } from './captureWindowsRegion';
import {
  describeMacCaptureFailure,
  type MacCaptureStage,
} from './macCaptureDiagnostics';
import { classifyInteractiveCaptureError } from './interactiveCaptureError';

/** 不改变截图/OCR 上层合同；取消不能降级为另一种截图。 */
export const registerRegionCaptureIpc = (logger: Logger) => {
  const captureWindows =
    process.platform === 'win32' ? createWindowsRegionCapture() : undefined;
  ipcMain.handle('ocr:capture-region', async () => {
    if (
      process.env.E2E_TEST === 'true' ||
      (process.platform !== 'darwin' && process.platform !== 'win32')
    ) {
      const window =
        BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
      if (!window)
        throw new Error('No active window available for OCR capture');
      const image = await window.capturePage();
      return {
        buffer: image.toPNG(),
        ...image.getSize(),
        format: 'image/png' as const,
        source: 'window' as const,
      };
    }
    if (captureWindows) return captureWindows();
    const startedAt = Date.now();
    const tempDir = await mkdtemp(join(tmpdir(), 'ai-interviewer-shot-'));
    const outputPath = join(tempDir, 'capture.png');
    let failureStage: MacCaptureStage = 'command';
    try {
      await promisify(execFile)('screencapture', ['-i', '-x', outputPath]);
      failureStage = 'read';
      const buffer = await readFile(outputPath);
      failureStage = 'decode';
      const image = nativeImage.createFromBuffer(buffer);
      const size = image.getSize();
      if (!size.width || !size.height) throw new Error('capture_empty');
      logger.info('[ocr] macOS interactive capture completed', {
        ...size,
        byteLength: buffer.byteLength,
        elapsedMs: Date.now() - startedAt,
      });
      return {
        buffer: new Uint8Array(buffer),
        ...size,
        format: 'image/png' as const,
        source: 'region' as const,
      };
    } catch (error) {
      const errorCode = classifyInteractiveCaptureError(error);
      const detail = {
        errorCode,
        elapsedMs: Date.now() - startedAt,
      };
      if (errorCode === 'capture_cancelled') {
        logger.info('[ocr] macOS interactive capture cancelled', detail);
      } else {
        let screenPermission = 'unavailable';
        try {
          screenPermission = systemPreferences.getMediaAccessStatus('screen');
        } catch {
          /* 中文：诊断失败不能覆盖原截图异常。 */
        }
        logger.warn('[ocr] macOS interactive capture failed', {
          ...detail,
          ...describeMacCaptureFailure(error, failureStage),
          screenPermission,
          appName: app.getName(),
          isPackaged: app.isPackaged,
          executableName: basename(process.execPath),
        });
      }
      throw new Error(errorCode);
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });
};
