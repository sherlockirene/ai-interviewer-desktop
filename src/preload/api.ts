import { createLocalModelsAPI } from './localModels/localModelsAPI';
import { createTtsAPI } from './tts/ttsAPI';
// Preload API aggregation for the renderer-facing App bridge.

import { ipcRenderer } from 'electron';
import { ALIPAY_CHECKOUT_IPC_CHANNELS } from 'shared/billing/alipayCheckoutIpc';
import { SOFTWARE_TRIAL_IPC_CHANNELS } from 'shared/softwareTrial';
import type { SoftwareTrialStatus } from 'shared/softwareTrial';
import { DEV_STT_MOCK_ENABLED } from 'shared/stt/providerCapabilities';

import { createAiAPI } from './ai/aiAPI';
import { createAiCapabilityAvailabilityAPI } from './ai/aiCapabilityAvailability';
import { createAiCapabilityRuntime } from './ai/aiCapabilityRuntime';
import { createAiOutboxRetryRuntime } from './ai/aiOutboxRetryRuntime';
import { flushPendingEgressReports } from './ai/egress/aiEgressReportScheduler';
import { createAiEgressReportStore } from './ai/egress/aiEgressReportStore';
import {
  createDevMockSttRuntimeRegistration,
  createDevMockSttStreamingAdapter,
} from './ai/request/stt/devMockSttAdapter';
import { createDevMockSttServerSessionFactory } from './ai/request/stt/devMockSttServerSession';
import { flushPendingCancelReports } from './ai/usage/aiUsageCancel';
import { createAiUsageCancelStore } from './ai/usage/aiUsageCancelStore';
import { flushPendingSettleReports } from './ai/usage/aiUsageSettle';
import { createAiUsageSettlementStore } from './ai/usage/aiUsageSettlementStore';
import { createAudioDevicesAPI } from './audio/audioDevicesAPI';
import { createAudioRecordingAPI } from './audio/audioRecordingAPI';
import { createAuthAPI } from './auth/authAPI';
import { AUTH_TIMEOUT_MS, resolveAuthApiBaseUrl } from './auth/authConfig';
import { createAuthSecureSessionStore } from './auth/session/authSecureSessionStore';
import { createNoopSecureStore } from './auth/session/authSessionPersistence';
import { createAuthSessionStore } from './auth/session/authSessionStore';
import { createAuthDeviceIdProvider } from './auth/store/authDeviceIdProvider';
import { createAlipayPurchaseAPI } from './billing/alipayPurchaseAPI';
import { createAlipaySubscriptionAPI } from './billing/alipaySubscriptionAPI';
import {
  createAlipaySubscriptionTestAPI,
  isAlipaySubscriptionTestEnabled,
} from './billing/alipaySubscriptionTestAPI';
import { createClientConfigAPI } from './clientConfig/clientConfigAPI';
import { createControlPlaneClient } from './controlPlane/client/controlPlaneClient';
import { createDevAPI } from './dev/devAPI';
import { createKnowledgeImportAPI } from './documents/knowledgeImportAPI';
import { createExternalAPI } from './external/externalAPI';
import { createInterviewReplayAPI } from './interviewReplay/interviewReplayAPI';
import { registerAppShutdown } from './lifecycle/registerAppShutdown';
import { preloadLogger } from './logger';
import { createOcrAPI } from './ocr/ocrAPI';
import { createAuthorizationAPI } from './permissions/authorizationAPI';
import { createReviewPlanAPI } from './reviewPlan/reviewPlanAPI';
import { createByokSecretsAPI } from './secrets/byokSecretsAPI';
import { createSettingsAPI } from './settings/settingsAPI';
import { createShortcutAPI } from './shortcut/shortcutApi';
import { createSttAPI } from './stt/api/sttApi';
import { createUpdateAPI } from './update/updateAPI';

const isDev = process.env.NODE_ENV === 'development';

/**
 * Create the full preload API surface exposed to the renderer.
 */
export const createPreloadAPI = () => {
  const authStore = createAuthSessionStore();
  // 中文：本机连续性实测只需匿名本地能力，跳过钥匙串适配器以避免同步系统调用卡住主进程。
  const skipAuthSessionRestore =
    process.env.INTERVIEW_REAL_SKIP_AUTH_SESSION_RESTORE === '1';
  const authSecureStore = skipAuthSessionRestore
    ? createNoopSecureStore()
    : createAuthSecureSessionStore();
  const cancelStore = createAiUsageCancelStore();
  const settlementStore = createAiUsageSettlementStore();
  const egressReportStore = createAiEgressReportStore();
  const audioRecording = createAudioRecordingAPI();
  const auth = createAuthAPI({
    store: authStore,
    secureStore: authSecureStore,
    deviceIdProvider: createAuthDeviceIdProvider(),
    onAuthenticated: async () => {
      // 中文：登录/刷新仅唤醒唯一后台调度器，避免等待补报或递归等待刷新。
      void aiOutboxRetryRuntime.kick().catch(() => {
        preloadLogger.warn('[ai] outbox wake failed');
      });
    },
    // 中文：本机连续性实测跳过启动期钥匙串读取，避免 macOS 同步安全存储阻塞主窗口；认证功能本身保持启用。
    restoreOnStartup: !skipAuthSessionRestore,
  });
  const controlPlaneClient = createControlPlaneClient({
    authStore,
    refreshSessionOnce: auth.refreshSession,
  });
  const authApiBaseUrl = resolveAuthApiBaseUrl();
  /** 中文：生产购买统一使用一次性付款；套餐价格、应付金额与入账均以服务端为准。 */
  const billing = createAlipayPurchaseAPI({
    baseUrl: authApiBaseUrl,
    controlPlane: controlPlaneClient,
    openPaymentForm: html =>
      ipcRenderer.invoke(
        ALIPAY_CHECKOUT_IPC_CHANNELS.openPaymentForm,
        html
      ) as Promise<void>,
    closePaymentWindow: () =>
      ipcRenderer.invoke(
        ALIPAY_CHECKOUT_IPC_CHANNELS.closePaymentWindow
      ) as Promise<void>,
  });
  /** 中文：自动续费资质取得前仅供沙箱验收；所有构建均通过认证控制面，不表示已启用正式售卖。 */
  const alipaySubscription = createAlipaySubscriptionAPI({
    baseUrl: authApiBaseUrl,
    controlPlane: controlPlaneClient,
  });
  const alipaySubscriptionTest = isAlipaySubscriptionTestEnabled({
    isDevelopment: isDev,
    devOnlyTestEnabled: process.env.DEV_ONLY_TEST === 'true',
    apiBaseUrl: authApiBaseUrl,
  })
    ? createAlipaySubscriptionTestAPI({
        baseUrl: authApiBaseUrl,
        controlPlane: controlPlaneClient,
      })
    : undefined;
  const devMockSttStreamingAdapter = DEV_STT_MOCK_ENABLED
    ? createDevMockSttStreamingAdapter()
    : undefined;
  const devMockSttServerSessionFactory = DEV_STT_MOCK_ENABLED
    ? createDevMockSttServerSessionFactory({
        /** 中文：开发 mock 复用现有 Server 控制面地址。 */
        reserveApiBaseUrl: resolveAuthApiBaseUrl(),
        /** 中文：mock 会话的测试预留点数。 */
        reserveAmount: 60,
        /** 中文：mock 会话的预留有效期，单位为秒。 */
        reserveExpiresInSeconds: 300,
        /** 中文：mock Server 计费绑定当前登录会话。 */
        authStore,
        /** 中文：mock Server 复用统一 token 刷新控制面。 */
        controlPlaneClient,
      })
    : undefined;
  const additionalProviderPackages =
    devMockSttStreamingAdapter && devMockSttServerSessionFactory
      ? [
          createDevMockSttRuntimeRegistration({
            /** 中文：开发 Mock 的流式协议适配器。 */
            streamingAdapter: devMockSttStreamingAdapter,
            /** 中文：开发 Mock 的 Server 会话计费工厂。 */
            serverSessionFactory: devMockSttServerSessionFactory,
          }),
        ].map(registration => ({
          /** 中文：开发 Mock 的统一 Provider 身份。 */
          providerId: registration.providerId,
          /** 中文：开发 Mock 只声明 STT Service 适配器。 */
          stt: registration.entry,
        }))
      : undefined;
  /** 中文：preload 根创建本次应用唯一的 AI 能力运行时和各领域 Registry。 */
  const aiCapabilityRuntime = createAiCapabilityRuntime({
    additionalProviderPackages,
    /** 中文：内置 Tencent 实时 Service 复用同一份 Server 计费控制面。 */
    sttServerExecutionOptions: {
      authStore,
      controlPlaneClient,
      reserveApiBaseUrl: resolveAuthApiBaseUrl(),
      reserveAmount: 60,
      reserveExpiresInSeconds: 300,
    },
  });
  /** 中文：预加载装配根创建唯一授权入口，STT 与 OCR 共享其状态和探针。 */
  const authorization = createAuthorizationAPI();
  const stt = createSttAPI({
    authStore,
    controlPlaneClient,
    /** 中文：STT 启动权限检查复用全局授权模块，不直接读取 Electron 权限。 */
    authorizationAPI: authorization,
    /** 中文：所有 STT 业务入口共享根创建的唯一 Provider Registry。 */
    providerRegistry: aiCapabilityRuntime.sttProviderRegistry,
  });
  const ai = createAiAPI({
    authStore,
    cancelStore,
    settlementStore,
    egressReportStore,
    controlPlaneClient,
    /** 中文：所有 LLM 选择、校验和执行共享根创建的唯一 Registry。 */
    providerRegistry: aiCapabilityRuntime.llmProviderRegistry,
    /** 中文：所有 Embedding 请求共享根创建的唯一 Registry。 */
    embeddingProviderRegistry: aiCapabilityRuntime.embeddingProviderRegistry,
  });
  const tts = createTtsAPI({
    registry: aiCapabilityRuntime.ttsProviderRegistry,
    authStore,
    controlPlaneClient,
  });
  const aiOutboxRetryRuntime = createAiOutboxRetryRuntime({
    getEgressReportState: ai.getEgressReportState,
    getUsageCancelState: ai.getUsageCancelState,
    getUsageSettlementState: ai.getUsageSettlementState,
    flushPendingEgressReports: () =>
      flushPendingEgressReports({
        authStore,
        controlPlaneClient,
        timeoutMs: AUTH_TIMEOUT_MS.profile,
      }),
    flushPendingCancelReports: () =>
      flushPendingCancelReports({
        authStore,
        controlPlaneClient,
        timeoutMs: AUTH_TIMEOUT_MS.profile,
      }),
    flushPendingSettleReports: () =>
      flushPendingSettleReports({
        authStore,
        controlPlaneClient,
        timeoutMs: AUTH_TIMEOUT_MS.profile,
      }),
    onEgressReportStateChange: ai.onEgressReportStateChange,
    onUsageCancelStateChange: ai.onUsageCancelStateChange,
    onUsageSettlementStateChange: ai.onUsageSettlementStateChange,
  });
  aiOutboxRetryRuntime.start();
  registerAppShutdown({
    logger: preloadLogger,
    audioRecording,
    stt,
    aiOutboxRetryRuntime,
  });
  return {
    sayHelloFromBridge: () =>
      preloadLogger.info('\nHello from bridgeAPI! 👋\n\n'),
    onNavigate: (callback: (route: string) => void) => {
      ipcRenderer.on('navigate', (_event, route) => {
        callback(route);
      });
    },
    username: process.env.USER,
    logger: preloadLogger,
    audioRecording,
    audioDevices: createAudioDevicesAPI(),
    stt,
    tts,
    localModels: createLocalModelsAPI(),
    ai,
    /** 中文：只向 Renderer 暴露可序列化的运行时能力目录，不暴露 Registry 实例。 */
    capabilities: createAiCapabilityAvailabilityAPI(aiCapabilityRuntime),
    /** 中文：读取当前桌面版本的本机试用状态，不暴露文件路径或写入能力。 */
    softwareTrial: {
      getStatus: async () =>
        ipcRenderer.invoke(
          SOFTWARE_TRIAL_IPC_CHANNELS.getStatus
        ) as Promise<SoftwareTrialStatus>,
    },
    auth,
    /** 中文：面向账户页的单次套餐购买与升档 API，付款状态只从服务端读取。 */
    billing,
    /** 中文：正式账户设置中的订阅查询、签约和周期末取消能力。 */
    // 中文：自动续费桥接保留用于沙箱验收；资质取得前暂不投入正式业务。
    alipaySubscription,
    /** 中文：订阅测试 API 仅在显式开发验收模式且目标为本地后端时暴露。 */
    alipaySubscriptionTest,
    clientConfig: createClientConfigAPI(),
    ocr: createOcrAPI(authorization, {
      authStore,
      controlPlaneClient,
      registry: aiCapabilityRuntime.ocrProviderRegistry,
    }),
    authorization,
    external: createExternalAPI(),
    /** 中文：仅允许用户选择位置后导出通知安全历史。 */
    notificationExport: {
      save: (input: { format: 'text' | 'json'; contents: string }): Promise<
        'saved' | 'cancelled' | 'failed'
      > => ipcRenderer.invoke('notification:export', input),
    },
    settings: createSettingsAPI(),
    byokSecrets: createByokSecretsAPI(),
    interviewReplay: createInterviewReplayAPI(),
    reviewPlan: createReviewPlanAPI(),
    /** 中文：只暴露正文与清单的本机存档 IO，不承载导入业务状态。 */
    knowledgeImports: createKnowledgeImportAPI(),
    update: createUpdateAPI(),
    runtime: {
      platform: process.platform,
      arch: process.arch,
    },
    shortcut: createShortcutAPI(),
    window: {
      getOpacity: async () =>
        ipcRenderer.invoke('window:get-opacity') as Promise<number | null>,
      setOpacity: async (value: number) => {
        await ipcRenderer.invoke('window:set-opacity', value);
      },
      setAlwaysOnTop: async (value: boolean) => {
        await ipcRenderer.invoke('window:set-always-on-top', value);
      },
      getBounds: async () =>
        ipcRenderer.invoke('window:get-bounds') as Promise<{
          width: number;
          height: number;
          x?: number;
          y?: number;
        } | null>,
      setBounds: async (bounds: {
        width: number;
        height: number;
        x?: number;
        y?: number;
      }) => {
        await ipcRenderer.invoke('window:set-bounds', bounds);
      },
      minimize: async () => {
        await ipcRenderer.invoke('window:minimize');
      },
      toggleMaximize: async () =>
        ipcRenderer.invoke('window:toggle-maximize') as Promise<boolean>,
      isMaximized: async () =>
        ipcRenderer.invoke('window:is-maximized') as Promise<boolean>,
      close: async () => {
        await ipcRenderer.invoke('window:close');
      },
      onMaximizedChange: (callback: (maximized: boolean) => void) => {
        const listener = (
          _event: Electron.IpcRendererEvent,
          maximized: boolean
        ) => callback(maximized);
        ipcRenderer.on('window:maximized-change', listener);
        return () => {
          ipcRenderer.removeListener('window:maximized-change', listener);
        };
      },
    },
    screenshot: {
      save: async (sessionId: string, imageData: Uint8Array, format: string) =>
        ipcRenderer.invoke('screenshot:save', sessionId, imageData, format),
      delete: async (sessionId: string, filename: string) =>
        ipcRenderer.invoke('screenshot:delete', sessionId, filename),
      deleteSession: async (sessionId: string) =>
        ipcRenderer.invoke('screenshot:deleteSession', sessionId),
      resolvePath: async (appUrl: string) =>
        ipcRenderer.invoke('screenshot:resolvePath', appUrl),
    },
    dev: isDev ? createDevAPI() : undefined,
    readFile: async (path: string) => {
      return await ipcRenderer.invoke('file:read', path);
    },
    cleanupTemp: async (path: string) => {
      return await ipcRenderer.invoke('file:cleanupTemp', path);
    },
  };
};

export type PreloadAPI = ReturnType<typeof createPreloadAPI>;
