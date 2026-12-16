// Unit tests for preload API aggregation wiring.
import { afterEach, describe, expect, it, vi } from 'vitest';

const invokeMock = vi.fn();
const onMock = vi.fn();
const removeListenerMock = vi.fn();

const audioRecordingApi = { stop: vi.fn().mockResolvedValue(undefined) };
const sttApi = { stopListening: vi.fn().mockResolvedValue(undefined) };
const aiApi = {
  generateAnswerResult: vi.fn(),
  getEgressReportState: vi.fn(),
  getUsageSettlementState: vi.fn(),
  onEgressReportStateChange: vi.fn(),
  onUsageSettlementStateChange: vi.fn(),
};
const authApi = { loginPassword: vi.fn(), refreshSession: vi.fn() };
const billingApi = {
  listPlans: vi.fn(),
  createIntent: vi.fn(),
  getCurrentIntent: vi.fn(),
  openPaymentFormForOrder: vi.fn(),
  closePaymentWindow: vi.fn(),
};
const clientConfigApi = { fetch: vi.fn() };
const ocrApi = { capture: vi.fn() };
const externalApi = { openExternal: vi.fn() };
const settingsApi = { getItem: vi.fn() };
const byokSecretsApi = { listCredentialSummaries: vi.fn() };
const interviewReplayApi = { listSessions: vi.fn() };
const reviewPlanApi = { listPlans: vi.fn() };
const updateApi = { getState: vi.fn(), installUpdate: vi.fn(), onStateChange: vi.fn() };
const devApi = { ping: vi.fn() };
const audioDevicesApi = { listInputDevices: vi.fn() };
const preloadLogger = {
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
};

const createAudioRecordingAPIMock = vi.fn(() => audioRecordingApi);
const createSttAPIMock = vi.fn((_options?: unknown) => sttApi);
const createAiAPIMock = vi.fn((_options?: unknown) => aiApi);
const capabilityRuntime = {
  /** 中文：测试用的 LLM Provider Registry。 */
  llmProviderRegistry: { resolve: vi.fn() },
  /** 中文：测试用的 Embedding Provider Registry。 */
  embeddingProviderRegistry: { resolve: vi.fn() },
  /** 中文：测试用的 STT Provider Registry。 */
  sttProviderRegistry: {
    resolve: vi.fn((query: { providerId: string; serviceId: string }) => ({
      providerId: query.providerId,
      serviceId: query.serviceId,
    })),
  },
  /** 中文：测试用的 OCR Provider Registry。 */
  ocrProviderRegistry: { 'local-tesseract': {} },
};
const createAiCapabilityRuntimeMock = vi.fn(
  (_options?: unknown) => capabilityRuntime
);
const createAuthAPIMock = vi.fn((_options?: unknown) => authApi);
const createAlipayPurchaseAPIMock = vi.fn((_options?: unknown) => billingApi);
const createClientConfigAPIMock = vi.fn(
  (_options?: unknown) => clientConfigApi
);
const knowledgeImportApi = {
  create: vi.fn(),
  get: vi.fn(),
  list: vi.fn(),
  save: vi.fn(),
  remove: vi.fn(),
};
const createKnowledgeImportAPIMock = vi.fn(() => knowledgeImportApi);
const createOcrAPIMock = vi.fn((..._args: unknown[]) => ocrApi);
const createExternalAPIMock = vi.fn(() => externalApi);
const createSettingsAPIMock = vi.fn(() => settingsApi);
const createByokSecretsAPIMock = vi.fn(() => byokSecretsApi);
const createInterviewReplayAPIMock = vi.fn(() => interviewReplayApi);
const createReviewPlanAPIMock = vi.fn(() => reviewPlanApi);
const createUpdateAPIMock = vi.fn(() => updateApi);
const createDevAPIMock = vi.fn(() => devApi);
const createAudioDevicesAPIMock = vi.fn(() => audioDevicesApi);
const registerAppShutdownMock = vi.fn();
const aiOutboxRetryRuntime = {
  start: vi.fn(),
  stop: vi.fn(),
  /** 中文：认证恢复只唤醒公共补报，不等待后台网络任务。 */
  kick: vi.fn(),
};
const createAiOutboxRetryRuntimeMock = vi.fn(
  (_options: unknown) => aiOutboxRetryRuntime
);

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: (...args: unknown[]) => invokeMock(...args),
    on: (...args: unknown[]) => onMock(...args),
    removeListener: (...args: unknown[]) => removeListenerMock(...args),
  },
}));

vi.mock('../audio/audioRecordingAPI', () => ({
  createAudioRecordingAPI: () => createAudioRecordingAPIMock(),
}));

vi.mock('../stt/api/sttApi', () => ({
  createSttAPI: (options: unknown) => createSttAPIMock(options),
}));

vi.mock('../ai/aiAPI', () => ({
  createAiAPI: (options: unknown) => createAiAPIMock(options),
}));

vi.mock('../ai/aiCapabilityRuntime', () => ({
  createAiCapabilityRuntime: (options: unknown) =>
    createAiCapabilityRuntimeMock(options),
}));

vi.mock('../ai/aiOutboxRetryRuntime', () => ({
  createAiOutboxRetryRuntime: (options: unknown) =>
    createAiOutboxRetryRuntimeMock(options),
}));

vi.mock('../auth/authAPI', () => ({
  createAuthAPI: (options: unknown) => createAuthAPIMock(options),
}));

vi.mock('../billing/alipayPurchaseAPI', () => ({
  createAlipayPurchaseAPI: (options: unknown) =>
    createAlipayPurchaseAPIMock(options),
}));

vi.mock('../clientConfig/clientConfigAPI', () => ({
  createClientConfigAPI: (options: unknown) =>
    createClientConfigAPIMock(options),
}));

vi.mock('../documents/knowledgeImportAPI', () => ({
  createKnowledgeImportAPI: () => createKnowledgeImportAPIMock(),
}));

vi.mock('../ocr/ocrAPI', () => ({
  createOcrAPI: (...args: unknown[]) => createOcrAPIMock(...args),
}));

vi.mock('../external/externalAPI', () => ({
  createExternalAPI: () => createExternalAPIMock(),
}));

vi.mock('../settings/settingsAPI', () => ({
  createSettingsAPI: () => createSettingsAPIMock(),
}));

vi.mock('../secrets/byokSecretsAPI', () => ({
  createByokSecretsAPI: () => createByokSecretsAPIMock(),
}));

vi.mock('../interviewReplay/interviewReplayAPI', () => ({
  createInterviewReplayAPI: () => createInterviewReplayAPIMock(),
}));

vi.mock('../reviewPlan/reviewPlanAPI', () => ({
  createReviewPlanAPI: () => createReviewPlanAPIMock(),
}));

vi.mock('../update/updateAPI', () => ({
  createUpdateAPI: () => createUpdateAPIMock(),
}));

vi.mock('../dev/devAPI', () => ({
  createDevAPI: () => createDevAPIMock(),
}));

vi.mock('../audio/audioDevicesAPI', () => ({
  createAudioDevicesAPI: () => createAudioDevicesAPIMock(),
}));

vi.mock('../lifecycle/registerAppShutdown', () => ({
  registerAppShutdown: (...args: unknown[]) => registerAppShutdownMock(...args),
}));

vi.mock('../logger', () => ({
  preloadLogger,
}));

const loadApiFactory = async (
  nodeEnv: 'development' | 'test' | 'production'
) => {
  vi.resetModules();
  vi.stubEnv('NODE_ENV', nodeEnv);
  vi.stubEnv('MODE', nodeEnv);
  vi.stubEnv('ENABLE_DEV_STT_MOCK', '0');
  vi.stubEnv('DEV_ONLY_TEST', 'false');
  vi.stubEnv('API_BASE_URL', 'http://localhost:8787');
  const module = await import('../api');
  return module.createPreloadAPI;
};

describe('createPreloadAPI', () => {
  it('登录成功只唤醒后台 Outbox，不等待历史补报', async () => {
    const createPreloadAPI = await loadApiFactory('production');
    createPreloadAPI();
    const authOptions = createAuthAPIMock.mock.calls[0]?.[0] as {
      /** 中文：真实认证模块在登录或刷新成功后触发的装配回调。 */
      onAuthenticated: () => Promise<void>;
    };
    let release = () => {};
    aiOutboxRetryRuntime.kick.mockReturnValue(new Promise<void>(resolve => { release = resolve; }));
    try {
      await expect(authOptions.onAuthenticated()).resolves.toBeUndefined();
      expect(aiOutboxRetryRuntime.kick).toHaveBeenCalledOnce();
    } finally {
      release();
    }
  });
  it('面试连续性实机测试跳过启动时的钥匙串会话恢复', async () => {
    vi.stubEnv('INTERVIEW_REAL_SKIP_AUTH_SESSION_RESTORE', '1');
    const createPreloadAPI = await loadApiFactory('development');

    createPreloadAPI();

    expect(createAuthAPIMock).toHaveBeenCalledWith(
      expect.objectContaining({ restoreOnStartup: false })
    );
    const authOptions = createAuthAPIMock.mock.calls[0]?.[0] as {
      /** 中文：实机测试通过无钥匙串适配器保持本机资料与模型验收路径。 */
      secureStore: { get: () => Promise<unknown> };
    };
    invokeMock.mockClear();
    await expect(authOptions.secureStore.get()).resolves.toBeNull();
    expect(invokeMock).not.toHaveBeenCalled();
  });
  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it('aggregates APIs and registers shutdown hooks', async () => {
    const createPreloadAPI = await loadApiFactory('development');

    const api = createPreloadAPI();

    expect(api).not.toHaveProperty('audioCapture');
    expect(api.audioRecording).toBe(audioRecordingApi);
    expect(api.audioDevices).toBe(audioDevicesApi);
    expect(api.stt).toBe(sttApi);
    expect(api.ai).toBe(aiApi);
    expect(api.auth).toBe(authApi);
    expect(api.billing).toBe(billingApi);
    expect(api.clientConfig).toBe(clientConfigApi);
    expect(Reflect.get(api, 'knowledgeImports')).toBe(knowledgeImportApi);
    expect(api.ocr).toBe(ocrApi);
    expect(api.external).toBe(externalApi);
    expect(api.settings).toBe(settingsApi);
    expect(api.byokSecrets).toBe(byokSecretsApi);
    expect(api.interviewReplay).toBe(interviewReplayApi);
    expect(api.reviewPlan).toBe(reviewPlanApi);
    expect(api.update).toBe(updateApi);
    expect(api.dev).toBe(devApi);
    expect(api.runtime.platform).toBe(process.platform);
    expect(api.runtime.arch).toBe(process.arch);
    expect(registerAppShutdownMock).toHaveBeenCalledWith({
      logger: preloadLogger,
      audioRecording: audioRecordingApi,
      stt: sttApi,
      aiOutboxRetryRuntime,
    });
    expect(aiOutboxRetryRuntime.start).toHaveBeenCalledTimes(1);
    const authOptions = createAuthAPIMock.mock.calls[0]?.[0] as
      | { store?: unknown }
      | undefined;
    const sttOptions = createSttAPIMock.mock.calls[0]?.[0] as
      | {
          authStore?: unknown;
          controlPlaneClient?: { request?: unknown };
          /** 中文：Preload 根创建并注入的唯一 STT Provider Registry。 */
          providerRegistry?: { resolve?: unknown };
        }
      | undefined;
    const ocrOptions = createOcrAPIMock.mock.calls[0]?.[1] as
      | {
          authStore?: unknown;
          controlPlaneClient?: unknown;
          /** 中文：Preload 根创建并注入的唯一 OCR Provider Registry。 */
          registry?: unknown;
        }
      | undefined;
    const aiOptions = createAiAPIMock.mock.calls[0]?.[0] as
      | {
          authStore?: unknown;
          controlPlaneClient?: { request?: unknown };
          /** 中文：Preload 根注入的唯一 LLM Provider Registry。 */
          providerRegistry?: unknown;
          /** 中文：Preload 根注入的唯一 Embedding Provider Registry。 */
          embeddingProviderRegistry?: unknown;
        }
      | undefined;
    expect(createAiCapabilityRuntimeMock).toHaveBeenCalledTimes(1);
    expect(authOptions?.store).toBeDefined();
    expect(sttOptions?.authStore).toBe(authOptions?.store);
    expect(ocrOptions?.authStore).toBe(authOptions?.store);
    expect(ocrOptions?.controlPlaneClient).toBe(sttOptions?.controlPlaneClient);
    expect(sttOptions?.controlPlaneClient?.request).toEqual(
      expect.any(Function)
    );
    expect(sttOptions?.providerRegistry).toBeDefined();
    expect(ocrOptions?.registry).toBeDefined();
    expect(sttOptions?.providerRegistry).toBe(
      capabilityRuntime.sttProviderRegistry
    );
    expect(ocrOptions?.registry).toBe(capabilityRuntime.ocrProviderRegistry);
    expect(aiOptions?.authStore).toBe(authOptions?.store);
    expect(aiOptions?.providerRegistry).toBe(
      capabilityRuntime.llmProviderRegistry
    );
    expect(aiOptions?.embeddingProviderRegistry).toBe(
      capabilityRuntime.embeddingProviderRegistry
    );
    expect(aiOptions?.controlPlaneClient).toBe(sttOptions?.controlPlaneClient);
    expect(aiOptions?.controlPlaneClient?.request).toEqual(
      expect.any(Function)
    );
  });

  it('把购买 API 的付款表单请求限制为主进程专用 IPC', async () => {
    invokeMock.mockResolvedValue(undefined);
    const createPreloadAPI = await loadApiFactory('production');
    const api = createPreloadAPI();
    const billingOptions = createAlipayPurchaseAPIMock.mock.calls[0]?.[0] as {
      /** 中文：购买 API 复用当前认证态控制面。 */
      controlPlane?: { request?: unknown };
      /** 中文：付款表单只能交给主进程的隔离收银台窗口。 */
      openPaymentForm?: (html: string) => Promise<void>;
      /** 中文：仅由主进程控制关闭付款收银台窗口。 */
      closePaymentWindow?: () => Promise<void>;
    };
    const html = '<form method="POST"></form>';

    expect(api.billing).toBe(billingApi);
    expect(billingOptions.controlPlane?.request).toEqual(expect.any(Function));
    await billingOptions.openPaymentForm?.(html);
    await billingOptions.closePaymentWindow?.();

    expect(invokeMock).toHaveBeenCalledWith(
      'billing:alipay-open-payment-form',
      html,
    );
    expect(invokeMock).toHaveBeenCalledWith(
      'billing:alipay-close-payment-window'
    );
  });

  it('omits dev API in production mode', async () => {
    const createPreloadAPI = await loadApiFactory('production');

    const api = createPreloadAPI();

    expect(api.dev).toBeUndefined();
    expect(createDevAPIMock).not.toHaveBeenCalled();
  });

  it('exposes subscription test API only for dev-only test mode on loopback', async () => {
    const createPreloadAPI = await loadApiFactory('development');
    vi.stubEnv('DEV_ONLY_TEST', 'true');
    const api = createPreloadAPI();
    expect(api.alipaySubscriptionTest).toBeDefined();

    const createProductionAPI = await loadApiFactory('production');
    const productionApi = createProductionAPI();
    expect(productionApi.alipaySubscriptionTest).toBeUndefined();
  });

  it('does not expose subscription test API when dev uses a remote backend', async () => {
    const createPreloadAPI = await loadApiFactory('development');
    vi.stubEnv('DEV_ONLY_TEST', 'true');
    vi.stubEnv('API_BASE_URL', 'https://api.simpleloop.cn');
    const api = createPreloadAPI();
    expect(api.alipaySubscriptionTest).toBeUndefined();
  });

  // 中文：只验证桥接对象结构；商用资质取得前，该接口仍暂不投入正式业务。
  it('在生产构建中仍暴露正式订阅 API，开发验收 API 保持隔离', async () => {
    const createPreloadAPI = await loadApiFactory('production');
    vi.stubEnv('API_BASE_URL', 'https://api.simpleloop.cn');

    const api = createPreloadAPI();

    expect(api.alipaySubscription).toMatchObject({
      listPlans: expect.any(Function),
      getMine: expect.any(Function),
      createCheckout: expect.any(Function),
      cancelAtPeriodEnd: expect.any(Function),
    });
    expect(api.alipaySubscriptionTest).toBeUndefined();
  });

  it('在测试模式注入开发 Mock STT 的执行绑定', async () => {
    const createPreloadAPI = await loadApiFactory('test');

    createPreloadAPI();
    expect(createAiCapabilityRuntimeMock).toHaveBeenCalledWith(
      expect.objectContaining({ additionalProviderPackages: expect.arrayContaining([expect.objectContaining({ providerId: 'aliyun-stt-mock' })]) })
    );

    const sttOptions = createSttAPIMock.mock.calls[0]?.[0] as
      | {
          /** 中文：测试模式应注入根创建的完整 STT Registry。 */
          providerRegistry?: {
            resolve?: (query: {
              providerId: string;
              serviceId: string;
            }) => { providerId: string; serviceId: string };
          };
        }
      | undefined;
    expect(sttOptions?.providerRegistry).toBeDefined();
    expect(
      sttOptions?.providerRegistry?.resolve?.({
        providerId: 'aliyun-stt-mock',
        serviceId: 'aliyun-streaming-mock',
      })
    ).toMatchObject({
      providerId: 'aliyun-stt-mock',
      serviceId: 'aliyun-streaming-mock',
    });
    expect(sttOptions).not.toHaveProperty('additionalProviderRegistrations');
  });

  it('生产模式不注入开发 Mock STT 的执行绑定', async () => {
    const createPreloadAPI = await loadApiFactory('production');

    createPreloadAPI();
    expect(createAiCapabilityRuntimeMock).toHaveBeenCalledWith(
      expect.objectContaining({ additionalProviderPackages: undefined })
    );

    const sttOptions = createSttAPIMock.mock.calls[0]?.[0] as
      | {
          /** 中文：生产环境不得生成开发 Mock 的 Service 注册描述。 */
          additionalProviderRegistrations?: unknown;
        }
      | undefined;
    expect(sttOptions?.additionalProviderRegistrations).toBeUndefined();
  });

  it('签名开发包的生产构建模式仍将 Mock 绑定注入运行时', async () => {
    vi.resetModules();
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('MODE', 'production');
    vi.stubEnv('ENABLE_DEV_STT_MOCK', '1');
    const { createPreloadAPI } = await import('../api');
    createPreloadAPI();
    expect(createAiCapabilityRuntimeMock).toHaveBeenCalledWith(
      expect.objectContaining({ additionalProviderPackages: expect.arrayContaining([expect.objectContaining({ providerId: 'aliyun-stt-mock' })]) })
    );
  });

  it('forwards navigation and window commands through IPC', async () => {
    invokeMock.mockResolvedValue(undefined);
    const createPreloadAPI = await loadApiFactory('development');
    const api = createPreloadAPI();
    const onNavigate = vi.fn();

    api.onNavigate(onNavigate);
    const navigateHandler = onMock.mock.calls[0]?.[1] as
      | ((event: unknown, route: string) => void)
      | undefined;
    navigateHandler?.({}, '/settings');

    await api.window.setOpacity(0.8);
    await api.window.setAlwaysOnTop(true);
    invokeMock.mockResolvedValueOnce(72);
    await expect(api.window.getOpacity()).resolves.toBe(72);
    invokeMock.mockResolvedValueOnce({ width: 420, height: 720 });
    await expect(api.window.getBounds()).resolves.toEqual({
      width: 420,
      height: 720,
    });
    await api.window.setBounds({ width: 500, height: 640 });
    await api.window.minimize();
    invokeMock.mockResolvedValueOnce(true);
    await expect(api.window.toggleMaximize()).resolves.toBe(true);
    invokeMock.mockResolvedValueOnce(false);
    await expect(api.window.isMaximized()).resolves.toBe(false);
    await api.window.close();
    const onMaximizedChange = vi.fn();
    const unsubscribe = api.window.onMaximizedChange(onMaximizedChange);
    const maximizedChangeHandler = onMock.mock.calls.find(
      ([channel]) => channel === 'window:maximized-change'
    )?.[1] as ((event: unknown, maximized: boolean) => void) | undefined;
    maximizedChangeHandler?.({}, true);
    unsubscribe();

    expect(onNavigate).toHaveBeenCalledWith('/settings');
    expect(invokeMock).toHaveBeenCalledWith('window:set-opacity', 0.8);
    expect(invokeMock).toHaveBeenCalledWith('window:set-always-on-top', true);
    expect(invokeMock).toHaveBeenCalledWith('window:get-opacity');
    expect(invokeMock).toHaveBeenCalledWith('window:get-bounds');
    expect(invokeMock).toHaveBeenCalledWith('window:set-bounds', {
      width: 500,
      height: 640,
    });
    expect(invokeMock).toHaveBeenCalledWith('window:minimize');
    expect(invokeMock).toHaveBeenCalledWith('window:toggle-maximize');
    expect(invokeMock).toHaveBeenCalledWith('window:is-maximized');
    expect(invokeMock).toHaveBeenCalledWith('window:close');
    expect(onMaximizedChange).toHaveBeenCalledWith(true);
    expect(removeListenerMock).toHaveBeenCalledWith(
      'window:maximized-change',
      maximizedChangeHandler
    );
  });
});
