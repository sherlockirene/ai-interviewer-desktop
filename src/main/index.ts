import './devProfileBootstrap';

declare const __DEV_API_INFO__: { badge: string; message: string } | null;
import { LOCAL_MODEL_CATALOG } from 'shared/localModels/catalog';
import { findLegacyModelFiles } from './localModels/findLegacyModelFiles';
import { createLocalModelManager } from './localModels/localModelManager';
import { registerLocalModelsIpc } from './localModels/registerLocalModelsIpc';
// 初始化副作用必须先于持久化和日志模块；单独的 side-effect import 保持此顺序。
import './windowsTestBootstrap';
import './windowsReleaseBootstrap';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  BrowserWindow,
  Menu,
  app,
  dialog,
  globalShortcut,
  ipcMain,
  session,
} from 'electron';
import { nativeImage } from 'electron';
import { windowsReleaseMetadata } from './windowsReleaseBootstrap';
import { restoreWindowsReleaseAppModelId } from './windowsReleaseRuntime';
import { windowsTestMetadata } from './windowsTestBootstrap';

import { makeAppWithSingleInstanceLock } from 'lib/electron-app/factories/app/instance';
import { makeAppSetup } from 'lib/electron-app/factories/app/setup';
import { createAppLogger } from 'lib/logger';
import { ENVIRONMENT } from 'shared/constants';
import { displayName } from '~/package.json';
import { registerAiEgressReportIpc } from './ai/registerAiEgressReportIpc';
import { registerAiUsageCancelIpc } from './ai/registerAiUsageCancelIpc';
import { registerAiUsageSettlementIpc } from './ai/registerAiUsageSettlementIpc';
import { registerDisplayMediaRequestHandler } from './audio/registerDisplayMediaRequestHandler';
import { registerAlipayCheckoutIpc } from './billing/registerAlipayCheckoutIpc';
import { registerAuthDeviceIdIpc } from './auth/registerAuthDeviceIdIpc';
import { registerAuthSecureSessionIpc } from './auth/registerAuthSecureSessionIpc';
import { registerReplayCpuTraceIpc } from './dev/registerReplayCpuTraceIpc';
import { configureDevHttpCache } from './devHttpCache';
import { registerKnowledgeImportIpc } from './documents/registerKnowledgeImportIpc';
import { registerExternalIpc } from './external/registerExternalIpc';
import { registerNotificationExportIpc } from './notificationExport';
import { registerInterviewReplayIpc } from './interviewReplay/registerInterviewReplayIpc';
import { registerAppCleanup } from './lifecycle/registerAppCleanup';
import { registerDevExitSignals } from './lifecycle/registerDevExitSignals';
import { registerPackagedLocalOcrIpc } from './ocr/registerPackagedLocalOcrIpc';
import { probeLocalModelRuntime } from './localModels/probeLocalModelRuntime';
import { registerAuthorizationCenterIpc } from './permissions/registerAuthorizationCenterIpc';
import { registerScreenshotProtocol } from './protocols/screenshotProtocol';
import { createQdrantServiceManager } from './qdrant/QdrantServiceManager';
import { registerWindowsTestMenu } from './registerWindowsTestMenu';
import { registerReviewPlanIpc } from './reviewPlan/registerReviewPlanIpc';
import { runPackagedWindowsSmoke } from './runPackagedWindowsSmoke';
import { registerScreenshotIpc } from './screenshot';
import { registerRegionCaptureIpc } from './screenshot/registerRegionCaptureIpc';
import { resolveScreenshotAppUrlToPath } from './screenshot/screenshotUrlResolver';
import { registerByokSecretsIpc } from './secrets/registerByokSecretsIpc';
import { registerPackagedLocalTtsIpc } from './tts/createPackagedLocalTtsIpc';
import { registerSettingsIpc } from './settings/registerSettingsIpc';
import { registerSoftwareTrialIpc } from './softwareTrial/registerSoftwareTrialIpc';
import { ShortcutManager } from './shortcut/ShortcutManager';
import { registerShortcutIpc } from './shortcut/registerShortcutIpc';
import { createBackgroundSherpaOnnxSttService } from './stt/createBackgroundSherpaOnnxSttService';
import { resolveSherpaOnnxResourcesRoot } from './stt/createSherpaOnnxSttService';
import { registerPlatformMacSpeech } from './stt/platformMacSpeech';
import { registerMacSpeechSttIpc } from './stt/registerMacSpeechSttIpc';
import { registerSherpaOnnxSttIpc } from './stt/registerSherpaOnnxSttIpc';
import { registerPlatformAutoUpdate } from './update/registerPlatformAutoUpdate';
import { MainWindow } from './windows/main';
import { resolveWindowsChannelQdrantConfig } from './windowsChannelQdrant';
import { requireWindowsTestQdrant } from './windowsTestRuntime';

// Centralized main-process logger initialization.
const logger = createAppLogger('main');

// Vite can replace optimized chunks while keeping the same browser cache key.
configureDevHttpCache(ENVIRONMENT.IS_DEV, name =>
  app.commandLine.appendSwitch(name)
);

makeAppWithSingleInstanceLock(async () => {
  // Override app name before ready so the macOS dock shows the product name
  // instead of "Electron" (the Electron binary's embedded Info.plist default).
  if (ENVIRONMENT.IS_DEV) {
    app.setName(displayName);
  }

  await app.whenReady();
  restoreWindowsReleaseAppModelId(
    app,
    windowsReleaseMetadata,
    process.platform,
    process.argv.includes('--windows-native-smoke')
  );
  if (
    await runPackagedWindowsSmoke({
      logger,
      hasTestIdentity: windowsTestMetadata !== null,
      hasReleaseIdentity: windowsReleaseMetadata !== null,
    })
  )
    return;

  const localRuntimeBase = app.isPackaged
    ? process.resourcesPath
    : join(app.getAppPath(), 'resources');
  const localModels = await createLocalModelManager({
    root: join(app.getPath('userData'), 'local-models'),
    runtimeReady: model =>
      probeLocalModelRuntime(model, {
        appRoot: app.getAppPath(),
        runtimeBase: localRuntimeBase,
        target: `${process.platform === 'win32' ? 'win' : process.platform}-${process.arch}`,
        isDevelopment: !app.isPackaged,
      }),
    legacyFiles: {
      'local-tesseract': await findLegacyModelFiles(
        LOCAL_MODEL_CATALOG.find(model => model.id === 'local-tesseract')!,
        [process.cwd(), app.getAppPath(), app.getPath('userData')]
      ),
    },
    legacyRoots: {
      'local-kokoro': join(localRuntimeBase, 'local-tts'),
      'local-sherpa-onnx': join(localRuntimeBase, 'local-stt'),
    },
  });
  const localModelsIpc = registerLocalModelsIpc(localModels);

  // Replace Electron's default dock icon with the project icon in dev mode.
  // This ensures dock animations (show/hide) always display the custom icon
  // rather than flashing the default Electron icon.
  if (ENVIRONMENT.IS_DEV && process.platform === 'darwin') {
    try {
      const iconPath = join(
        __dirname,
        '../../../src/resources/build/icons/icon.png'
      );
      const icon = nativeImage.createFromPath(iconPath);
      if (!icon.isEmpty()) {
        app.dock?.setIcon(icon);
      }

      // Overwrite Electron's default electron.icns in the bundle Resources dir
      // so dock animations (setActivationPolicy) always show the custom icon.
      const { copyFileSync } = await import('node:fs');
      const { dirname } = await import('node:path');
      const exePath = app.getPath('exe');
      const resourcesDir = join(dirname(exePath), '..', 'Resources');
      const icnsSrc = join(
        __dirname,
        '../../../src/resources/build/icons/icon.icns'
      );
      copyFileSync(icnsSrc, join(resourcesDir, 'electron.icns'));
      logger.info('dock icon replaced in Electron bundle', {
        targetPath: join(resourcesDir, 'electron.icns'),
      });
    } catch {
      // Icon files not generated yet — use Electron default.
    }
  }

  // Disable default Electron menu to prevent Cmd+R from being intercepted
  // at the macOS NSWindow level before before-input-event fires.
  Menu.setApplicationMenu(null);

  // Register custom protocol for screenshot loading
  registerScreenshotProtocol(app.getPath('userData'));
  registerScreenshotIpc();
  registerDisplayMediaRequestHandler();
  registerExternalIpc();
  registerNotificationExportIpc();
  registerAlipayCheckoutIpc();

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const headers = {
      ...details.responseHeaders,
      'Cross-Origin-Opener-Policy': ['same-origin'],
      'Cross-Origin-Embedder-Policy': ['require-corp'],
    };
    callback({ responseHeaders: headers });
  });

  registerInterviewReplayIpc(logger);
  registerKnowledgeImportIpc();
  registerReviewPlanIpc(logger);
  registerReplayCpuTraceIpc(logger);
  const qdrantService = createQdrantServiceManager({
    logger,
    config:
      process.env.INTERVIEWER_DEV_LOCAL_QDRANT === '1'
        ? { exclusive: true, grpcPort: 16344 }
        : resolveWindowsChannelQdrantConfig(
            windowsTestMetadata
              ? 'windows-test'
              : windowsReleaseMetadata
                ? 'windows-release'
                : null,
            process.resourcesPath
          ),
  });
  // 中文：Qdrant 启动前就注册清理，避免启动期间收到终止信号时遗留进程。
  let cleanupServices = async () => {
    localModelsIpc.dispose();
    await localModels.shutdown();
  };
  const prepareShutdown = registerAppCleanup({
    logger,
    sttCleanup: () => cleanupServices(),
    qdrantCleanup: () => qdrantService.stop(),
  });
  if (process.env.INTERVIEWER_DEV_PROFILE === '1') {
    registerDevExitSignals(process, () => app.quit());
  }
  const isolatedDevQdrant = process.env.INTERVIEWER_DEV_LOCAL_QDRANT === '1';
  if (windowsTestMetadata || isolatedDevQdrant) {
    try {
      await requireWindowsTestQdrant(qdrantService);
    } catch {
      dialog.showErrorBox(
        isolatedDevQdrant ? '开发版启动失败' : '测试版启动失败',
        isolatedDevQdrant
          ? '独立向量服务无法启动，请检查开发端口 16343/16344 是否被占用。'
          : '本地向量服务无法启动，请检查测试端口 16333/16334 是否被占用。'
      );
      app.quit();
      return;
    }
  } else {
    await qdrantService.start();
  }
  const mainWindow = await makeAppSetup(MainWindow);
  if (typeof __DEV_API_INFO__ !== 'undefined' && __DEV_API_INFO__) {
    const info = __DEV_API_INFO__;
    app.dock?.setBadge(info.badge);
    mainWindow.on('page-title-updated', event => event.preventDefault());
    mainWindow.setTitle(`面试舱 · ${info.message}`);
  }
  if (windowsTestMetadata) {
    registerWindowsTestMenu({
      metadata: windowsTestMetadata,
      window: mainWindow,
      qdrantStatus: qdrantService.getStatus,
    });
  }

  // Initialize shortcut management
  const shortcutManager = new ShortcutManager(
    { globalShortcut, app },
    (channel, ...args) => {
      try {
        if (
          mainWindow &&
          !mainWindow.isDestroyed() &&
          mainWindow.webContents &&
          !mainWindow.webContents.isDestroyed()
        ) {
          mainWindow.webContents.send(channel, ...args);
        }
      } catch (err) {
        logger.warn('shortcut ipcSend failed', { error: String(err) });
      }
    },
    () => mainWindow ?? null
  );
  await shortcutManager.init();
  shortcutManager.attachLocal(mainWindow?.webContents);
  registerShortcutIpc(shortcutManager);

  app.on('will-quit', () => {
    shortcutManager.destroy();
  });

  const sttIpc = registerPlatformMacSpeech(process.platform, () =>
    registerMacSpeechSttIpc(logger)
  );
  const sherpaOnnxSttIpc = registerSherpaOnnxSttIpc({
    /** 中文：本地模型资源根目录随开发目录或安装包 resources 变化。 */
    service: createBackgroundSherpaOnnxSttService({
      resourcesRoot: localModels.modelRoot('local-sherpa-onnx'),
      runtimeRoot: resolveSherpaOnnxResourcesRoot({
        /** 中文：开发模式读取项目资源，生产模式读取安装包资源。 */
        isPackaged: app.isPackaged,
        /** 中文：Electron 安装包的 resources 绝对路径。 */
        resourcesPath: process.resourcesPath,
        /** 中文：开发环境使用当前应用项目根目录。 */
        developmentRoot: app.getAppPath(),
      }),
    }),
  });
  const disposeOcr = registerPackagedLocalOcrIpc({
    modelRoot: localModels.modelRoot,
    getState: localModels.getState,
    logger,
  });
  const ttsIpc = registerPackagedLocalTtsIpc({
    modelRoot: localModels.modelRoot('local-kokoro'),
    isPackaged: app.isPackaged,
    resourcesPath: process.resourcesPath,
    developmentRoot: app.getAppPath(),
  });
  cleanupServices = async () => {
    await sttIpc?.shutdown();
    await sherpaOnnxSttIpc.shutdown();
    ttsIpc.shutdown();
    disposeOcr();
    localModelsIpc.dispose();
    await localModels.shutdown();
  };
  registerAuthorizationCenterIpc({
    logger,
    speechDelegate: sttIpc
      ? {
          getAuthorizationStatus: () => sttIpc.getAuthorizationStatus(),
          requestAuthorization: () => sttIpc.requestAuthorization(),
        }
      : null,
  });
  registerSettingsIpc();
  registerAiUsageCancelIpc();
  registerAiUsageSettlementIpc();
  registerAiEgressReportIpc();
  registerAuthDeviceIdIpc();
  registerSoftwareTrialIpc();
  registerAuthSecureSessionIpc();
  registerByokSecretsIpc(logger);
  if (!windowsTestMetadata) {
    registerPlatformAutoUpdate({
      logger,
      beforeWindowsInstall: prepareShutdown,
    });
  }
  registerRegionCaptureIpc(logger);
  ipcMain.handle('window:set-opacity', (_event, value: number) => {
    const window =
      BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
    if (!window) {
      logger.warn('window.opacity.set.failed', {
        module: 'window',
        operation: 'setOpacity',
      });
      return;
    }
    const nextOpacity = Math.min(100, Math.max(20, value)) / 100;
    window.setOpacity(nextOpacity);
  });
  ipcMain.handle('window:get-opacity', () => {
    const window =
      BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
    if (!window) {
      logger.warn('window.opacity.get.failed', {
        module: 'window',
        operation: 'getOpacity',
      });
      return null;
    }
    return Math.round(window.getOpacity() * 100);
  });
  ipcMain.handle('window:set-always-on-top', (_event, value: boolean) => {
    const window =
      BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
    if (!window) {
      logger.warn('window.always_on_top.set.failed', {
        module: 'window',
        operation: 'setAlwaysOnTop',
      });
      return;
    }
    window.setAlwaysOnTop(value);
  });
  ipcMain.handle('window:get-bounds', () => {
    const window =
      BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
    if (!window) {
      logger.warn('window.bounds.get.failed', {
        module: 'window',
        operation: 'getBounds',
      });
      return null;
    }
    return window.getBounds();
  });
  ipcMain.handle(
    'window:set-bounds',
    (
      _event,
      bounds: { width: number; height: number; x?: number; y?: number }
    ) => {
      const window =
        BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
      if (!window) {
        logger.warn('window.bounds.set.failed', {
          module: 'window',
          operation: 'setBounds',
        });
        return;
      }
      window.setBounds({
        ...bounds,
        width: Math.max(320, Math.round(bounds.width)),
        height: Math.max(360, Math.round(bounds.height)),
      });
    }
  );
  ipcMain.handle('file:read', async (_event, filePath: string) => {
    try {
      const resolvedPath =
        resolveScreenshotAppUrlToPath(filePath, app.getPath('userData')) ??
        filePath;
      const buffer = await readFile(resolvedPath);
      return new Uint8Array(buffer);
    } catch (error) {
      logger.error('file.read.failed', {
        module: 'file',
        operation: 'read',
        path: filePath,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  });
  ipcMain.handle(
    'ai:writeDebugFile',
    async (_event, filename: string, data: unknown) => {
      try {
        const debugDir = join(app.getPath('userData'), 'debug', 'extraction');
        // Create directory recursively if it doesn't exist
        await mkdir(debugDir, { recursive: true });
        const filePath = join(debugDir, filename);
        const content = JSON.stringify(data, null, 2);
        await writeFile(filePath, content, 'utf-8');
        logger.info('ai.debug.file.written', {
          module: 'ai',
          operation: 'writeDebugFile',
          path: filePath,
        });
      } catch (error) {
        logger.error('ai.debug.file.write.failed', {
          module: 'ai',
          operation: 'writeDebugFile',
          error: error instanceof Error ? error.message : String(error),
        });
        throw error;
      }
    }
  );
  ipcMain.handle('file:cleanupTemp', async (_event, filePath: string) => {
    try {
      await rm(filePath, { force: true });
      logger.debug('file.cleanup.succeeded', {
        module: 'file',
        operation: 'cleanupTemp',
        path: filePath,
      });
    } catch (error) {
      logger.warn('file.cleanup.failed', {
        module: 'file',
        operation: 'cleanupTemp',
        path: filePath,
        error: error instanceof Error ? error.message : String(error),
      });
      // Silently ignore cleanup errors (file may not exist or be already deleted)
    }
  });

  if (process.env.NODE_ENV === 'development') {
    // Dev-only fallback to capture the current window when screen APIs are unavailable.
    ipcMain.handle('dev:ocr:capture-window', async () => {
      const window =
        BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];

      if (!window) {
        throw new Error('No active window available for OCR capture');
      }

      const image = await window.capturePage();
      const size = image.getSize();

      return {
        buffer: image.toPNG(),
        width: size.width,
        height: size.height,
        format: 'image/png' as const,
      };
    });
  }
});
