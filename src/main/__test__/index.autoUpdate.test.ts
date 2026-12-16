// Ensures main bootstrap wires auto-update registration.
import { describe, expect, it, vi } from 'vitest';

const {
  makeAppWithSingleInstanceLockMock,
  appWhenReadyMock,
  sessionHeadersHandler,
  registerAutoUpdateMock,
  registerReplayCpuTraceIpcMock,
  registerExternalIpcMock,
  registerAlipayCheckoutIpcMock,
  registerOcrIpcMock,
  makeAppSetupMock,
  qdrantStartMock,
  bootstrapOrder,
  createLocalModelManagerMock,
  registerLocalModelsIpcMock,
  registerKnowledgeImportIpcMock,
  registerCleanupMock,
  registerDevSignalsMock,
} = vi.hoisted(() => {
  let headersHandler:
    | ((details: { responseHeaders?: Record<string, string[]> }, callback: (input: { responseHeaders: Record<string, string[]> }) => void) => void)
    | null = null;
  return {
    makeAppWithSingleInstanceLockMock: vi.fn(),
    appWhenReadyMock: vi.fn().mockResolvedValue(undefined),
    sessionHeadersHandler: {
      get: () => headersHandler,
      set: (next: typeof headersHandler) => {
        headersHandler = next;
      },
    },
    registerKnowledgeImportIpcMock: vi.fn(),
    registerCleanupMock: vi.fn(),
    registerDevSignalsMock: vi.fn(),
    registerAutoUpdateMock: vi.fn(),
    registerReplayCpuTraceIpcMock: vi.fn(),
    registerExternalIpcMock: vi.fn(),
    registerAlipayCheckoutIpcMock: vi.fn(),
    registerOcrIpcMock: vi.fn(),
    makeAppSetupMock: vi.fn(),
    qdrantStartMock: vi.fn(),
    createLocalModelManagerMock: vi.fn().mockResolvedValue({
      modelRoot: vi.fn(
        (modelId: string) => `/mock/userData/local-models/${modelId}`
      ),
      shutdown: vi.fn(),
    }),
    registerLocalModelsIpcMock: vi.fn(() => ({ dispose: vi.fn() })),
    // 记录启动顺序，验证 Qdrant 健康检查不会早于服务启动。
    bootstrapOrder: [] as string[],
  };
});

vi.mock('../documents/registerKnowledgeImportIpc', () => ({ registerKnowledgeImportIpc: registerKnowledgeImportIpcMock }));

vi.mock('../localModels/localModelManager', () => ({
  createLocalModelManager: createLocalModelManagerMock,
}));

vi.mock('../localModels/registerLocalModelsIpc', () => ({
  registerLocalModelsIpc: registerLocalModelsIpcMock,
}));

vi.mock('electron', () => ({
  app: {
    whenReady: appWhenReadyMock,
    quit: vi.fn(),
    getPath: vi.fn(() => '/mock/userData'),
    getVersion: vi.fn(() => '0.2.17'),
    // 中文：主进程开发资源根目录的测试路径。
    getAppPath: vi.fn(() => '/mock/app'),
    on: vi.fn(),
  },
  dialog: { showErrorBox: vi.fn() },
  BrowserWindow: {
    getFocusedWindow: () => null,
    getAllWindows: () => [],
    capturePage: vi.fn(),
  },
  globalShortcut: {
    register: vi.fn(() => true),
    unregister: vi.fn(),
    unregisterAll: vi.fn(),
    isRegistered: vi.fn(() => false),
  },
  ipcMain: {
    handle: vi.fn(),
  },
  Menu: {
    setApplicationMenu: vi.fn(),
  },
  protocol: {
    registerFileProtocol: vi.fn(),
  },
  session: {
    defaultSession: {
      setDisplayMediaRequestHandler: vi.fn(),
      webRequest: {
        onHeadersReceived: vi.fn((handler) => {
          sessionHeadersHandler.set(handler);
        }),
      },
    },
  },
}));

vi.mock('lib/electron-app/factories/app/instance', () => ({
  makeAppWithSingleInstanceLock: makeAppWithSingleInstanceLockMock,
}));

vi.mock('lib/electron-app/factories/app/setup', () => ({
  makeAppSetup: makeAppSetupMock,
}));

vi.mock('lib/logger', () => ({
  createAppLogger: vi.fn(() => ({
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  })),
}));

vi.mock('../windows/main', () => ({
  MainWindow: vi.fn(),
}));

vi.mock('../stt/registerMacSpeechSttIpc', () => ({
  registerMacSpeechSttIpc: vi.fn(() => ({
    shutdown: vi.fn(),
    getAuthorizationStatus: vi.fn(),
    requestAuthorization: vi.fn(),
  })),
}));

vi.mock('../external/registerExternalIpc', () => ({
  registerExternalIpc: registerExternalIpcMock,
}));

vi.mock('../billing/registerAlipayCheckoutIpc', () => ({
  registerAlipayCheckoutIpc: registerAlipayCheckoutIpcMock,
}));

vi.mock('../permissions/registerAuthorizationCenterIpc', () => ({
  registerAuthorizationCenterIpc: vi.fn(),
}));

vi.mock('../settings/registerSettingsIpc', () => ({
  registerSettingsIpc: vi.fn(),
}));

vi.mock('../auth/registerAuthDeviceIdIpc', () => ({
  registerAuthDeviceIdIpc: vi.fn(),
}));

vi.mock('../auth/registerAuthSecureSessionIpc', () => ({
  registerAuthSecureSessionIpc: vi.fn(),
}));

vi.mock('../secrets/registerByokSecretsIpc', () => ({
  registerByokSecretsIpc: vi.fn(),
}));

vi.mock('../lifecycle/registerAppCleanup', () => ({
  registerAppCleanup: registerCleanupMock,
}));
vi.mock('../lifecycle/registerDevExitSignals', () => ({
  registerDevExitSignals: registerDevSignalsMock,
}));

vi.mock('../qdrant/QdrantServiceManager', () => ({
  createQdrantServiceManager: vi.fn(() => ({
    start: qdrantStartMock,
    stop: vi.fn(),
  })),
}));

vi.mock('../interviewReplay/registerInterviewReplayIpc', () => ({
  registerInterviewReplayIpc: vi.fn(),
}));

vi.mock('../reviewPlan/registerReviewPlanIpc', () => ({
  registerReviewPlanIpc: vi.fn(),
}));

vi.mock('../ocr/registerOcrIpc', () => ({
  registerOcrIpc: registerOcrIpcMock,
}));

vi.mock('../ai/registerAiUsageSettlementIpc', () => ({
  registerAiUsageSettlementIpc: vi.fn(),
}));

vi.mock('../ai/registerAiEgressReportIpc', () => ({
  registerAiEgressReportIpc: vi.fn(),
}));

vi.mock('../update/registerAutoUpdate', () => ({
  registerAutoUpdate: registerAutoUpdateMock,
}));

vi.mock('../dev/registerReplayCpuTraceIpc', () => ({
  registerReplayCpuTraceIpc: registerReplayCpuTraceIpcMock,
}));

vi.mock('../shortcut/ShortcutManager', () => {
  const MockShortcutManager = vi.fn();
  MockShortcutManager.prototype.init = vi.fn().mockResolvedValue(undefined);
  MockShortcutManager.prototype.attachLocal = vi.fn();
  MockShortcutManager.prototype.destroy = vi.fn();
  return { ShortcutManager: MockShortcutManager };
});

vi.mock('../shortcut/registerShortcutIpc', () => ({
  registerShortcutIpc: vi.fn(),
}));

describe('main/index auto update integration', () => {
  it('registers auto update during app bootstrap', async () => {
    makeAppSetupMock.mockImplementation(async () => {
      bootstrapOrder.push('window');
      return undefined;
    });
    qdrantStartMock.mockImplementation(async () => {
      bootstrapOrder.push('qdrant');
      return 'running';
    });

    await import('../index');
    const bootstrap = makeAppWithSingleInstanceLockMock.mock.calls[0]?.[0] as
      | (() => Promise<void>)
      | undefined;
    expect(bootstrap).toBeTypeOf('function');
    if (!bootstrap) {
      throw new Error('single instance bootstrap callback not captured');
    }

    await bootstrap();

    expect(registerKnowledgeImportIpcMock).toHaveBeenCalledTimes(1);
    expect(registerAutoUpdateMock).toHaveBeenCalledTimes(1);
    expect(registerReplayCpuTraceIpcMock).toHaveBeenCalledTimes(1);
    expect(registerExternalIpcMock).toHaveBeenCalledTimes(1);
    expect(registerAlipayCheckoutIpcMock).toHaveBeenCalledTimes(1);
    expect(registerOcrIpcMock).toHaveBeenCalledTimes(1);
    expect(bootstrapOrder).toEqual(['qdrant', 'window']);
  });
  it('does not create a renderer when the isolated development Qdrant fails', async () => {
    vi.stubEnv('INTERVIEWER_DEV_LOCAL_QDRANT', '1');
    qdrantStartMock.mockResolvedValue('failed');
    makeAppSetupMock.mockClear();
    const bootstrap = makeAppWithSingleInstanceLockMock.mock.calls[0]?.[0] as () => Promise<void>;
    await bootstrap();
    expect(makeAppSetupMock).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });

  it('registers development cleanup and signals before starting Qdrant', async () => {
    const order: string[] = [];
    vi.stubEnv('INTERVIEWER_DEV_PROFILE', '1');
    vi.stubEnv('INTERVIEWER_DEV_LOCAL_QDRANT', '1');
    registerCleanupMock.mockImplementation(() => { order.push('cleanup'); });
    registerDevSignalsMock.mockImplementation(() => { order.push('signals'); });
    qdrantStartMock.mockImplementation(async () => { order.push('qdrant'); return 'failed'; });
    const bootstrap = makeAppWithSingleInstanceLockMock.mock.calls[0]?.[0] as () => Promise<void>;
    try {
      await bootstrap();
      expect(order).toEqual(['cleanup', 'signals', 'qdrant']);
    } finally {
      vi.unstubAllEnvs();
    }
  });

});
