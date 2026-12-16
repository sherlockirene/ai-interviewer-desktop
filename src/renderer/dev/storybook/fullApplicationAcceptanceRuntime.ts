import { getKnowledgeDocumentImportRuntime } from 'renderer/application/runtime/bootstrap/knowledgeDocumentImportRuntime';
import {
  DEMO_DATA_SEEDED_KEY,
  DEMO_DATA_SEED_SKIP_KEY,
  DEMO_DATA_VERSION,
} from 'renderer/features/demoData';
import {
  DEFAULT_SETTINGS,
  type SettingsSnapshot,
} from 'renderer/store/settings/settingsStoreDefaults';
import type { AiCapabilityAvailabilitySnapshot } from 'shared/ai/capabilityAvailability';
import {
  createAcceptanceAlipaySubscriptionBridge,
  createAcceptanceExternalBridge,
} from './acceptanceAlipaySubscriptionBridge';
import type { AcceptanceBridgeContract } from './acceptanceBridgeContract';
import { createMemoryByokSecrets } from './acceptanceCredentialBridge';
import {
  ACCEPTANCE_EXTERNAL_INPUTS,
  type AcceptanceEnvironment,
  installAcceptanceEnvironment,
} from './acceptanceEnvironment';
import { createAcceptanceLocalModelsBridge } from './acceptanceLocalModelsBridge';
// 中文：安装令牌统一管理验收数据桥与外部环境，业务数据适配器按职责拆分。
import {
  createMemoryReplayStore,
  createReplayBridge,
} from './acceptanceReplayBridge';
import { createAcceptanceReviewPlanBridge } from './acceptanceReviewPlanBridge';
import { createAcceptanceAudioRecordingBridge } from './acceptanceAudioRecordingBridge';
import {
  createAcceptanceAuthorizationBridge,
  createAcceptanceOcrBridge,
  createAcceptanceSttBridge,
  createMemorySearchDegradedAiBridge,
  createMockInterviewAiBridge,
  createUnavailableAiBridge,
} from './acceptanceServiceBridges';
import { createAcceptanceTtsBridge } from './acceptanceTtsBridge';
import { createAcceptanceKnowledgeImportStorage } from './fixtures/knowledgeImportMemoryStorage';
import { createShortcutPreviewApi } from './fixtures/shortcutPreviewApi';
import type { FullApplicationAcceptanceScenario } from './fullApplicationAcceptanceScenarios';
import { createFullApplicationAcceptanceScenarioSettingsPatch } from './fullApplicationAcceptanceSettings';

/** 中文：同一预览窗口切换场景时共享的基线与最新安装令牌，防止旧清理覆盖新桥接。 */
type AcceptanceRuntimeInstallationState = {
  /** 中文：最初外部环境的恢复句柄，由最新安装身份独占。 */
  environment: AcceptanceEnvironment;
  /** 中文：故事首次安装前的 App 描述符，仅由最后一个有效清理恢复。 */
  appDescriptor: PropertyDescriptor | undefined;
  /** 中文：故事首次安装前的演示种子标记。 */
  seedMarker: string | null;
  /** 中文：故事首次安装时的随机 UUID 兼容补丁恢复函数。 */
  restoreRandomUUID: () => void;
  /** 中文：当前有效的场景安装身份，旧异步安装和清理均不得覆盖它。 */
  activeInstallationId: symbol;
};

const acceptanceRuntimeInstallations = new WeakMap<
  Window,
  AcceptanceRuntimeInstallationState
>();
const acceptanceRuntimeBridgeDisposers = new WeakMap<Window, () => void>();

const createMemorySettingsStorage = () => {
  const values = new Map<string, string>();
  return {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: async (key: string) => {
      values.delete(key);
    },
  };
};

const anonymousSession = {
  status: 'anonymous' as const,
  userId: null,
  sessionId: null,
  deviceId: null,
  accessTokenExpiresAt: null,
  lastAuthAt: null,
};

/** 中文：局域网 HTTP Story 缺少 randomUUID 时，若仍有 getRandomValues 则临时补齐。 */
const installStorybookRandomUUID = (targetWindow: Window): (() => void) => {
  const cryptoApi = targetWindow.crypto;
  if (!cryptoApi) return () => undefined;
  if (typeof cryptoApi.randomUUID === 'function') return () => undefined;

  const originalDescriptor = Object.getOwnPropertyDescriptor(
    cryptoApi,
    'randomUUID'
  );
  Object.defineProperty(cryptoApi, 'randomUUID', {
    configurable: true,
    enumerable: false,
    writable: true,
    value: () => {
      const bytes = cryptoApi.getRandomValues(new Uint8Array(16));
      bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
      bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
      const hex = [...bytes]
        .map(byte => byte.toString(16).padStart(2, '0'))
        .join('');
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    },
  });

  return () => {
    if (originalDescriptor) {
      Object.defineProperty(cryptoApi, 'randomUUID', originalDescriptor);
    } else {
      Reflect.deleteProperty(cryptoApi, 'randomUUID');
    }
  };
};

/** 中文：完整应用验收内存桥的可选场景输入，不包含任何生产服务配置。 */
export type FullApplicationAcceptanceRuntimeOptions = {
  /** 中文：宿主退出时立即回滚，迟到的准备结果不得继续安装。 */
  signal?: AbortSignal;
  /** 中文：外观条件以持久化数据进入正式 Store，不修改产品样式。 */
  initialSettings?: Partial<SettingsSnapshot>;
  /** 中文：当前故事需要展示的正常态或代表性异常态；缺省为正常态。 */
  scenario?: FullApplicationAcceptanceScenario;
  /** 中文：计划列表的外部读取状态，仅作用于当前内存桥。 */
  reviewPlanState?: 'normal' | 'empty' | 'load-failed';
};

/**
 * 中文：安装完整应用 Story 的确定性展示边界；所有写入仅保存在内存中。
 * @param targetWindow 中文：当前 Storybook 窗口；清理函数恢复此前的 App 与种子标记。
 * @param options 中文：本次验收场景；省略时保持既有正常态。
 */
export const installFullApplicationAcceptanceRuntime = async (
  targetWindow: Window,
  options: FullApplicationAcceptanceRuntimeOptions = {}
): Promise<() => void> => {
  if (options.signal?.aborted) return () => undefined;
  const scenario = options.scenario ?? 'normal';
  const isTrialAccount =
    scenario === 'account-trial' || scenario === 'account-trial-expired';
  const isSubscriptionAccount =
    scenario === 'account-subscription' ||
    scenario === 'account-subscription-sandbox-pending';
  const isSandboxPendingSubscription =
    scenario === 'account-subscription-sandbox-pending';
  const isAuthenticatedAccount = isTrialAccount || isSubscriptionAccount;
  const softwareTrialExpired = scenario === 'software-trial-expired';
  const trialExpired = scenario === 'account-trial-expired';
  const trialSession = {
    ...anonymousSession,
    status: 'authenticated' as const,
    userId: 'story-trial-user',
    sessionId: 'story-trial-session',
    accessTokenExpiresAt: Date.now() + 3600000,
    lastAuthAt: Date.now(),
  };
  const trialProfile = {
    userId: 'story-trial-user',
    email: 'trial@example.invalid',
    planId: 'free',
    isBanned: false,
    bannedAt: null,
    banReason: null,
    balance: trialExpired ? 100 : 1300,
    recentLedger: [],
    trialAllowance: {
      issuedAt: new Date(
        Date.now() - (trialExpired ? 49 : 18) * 3600000
      ).toISOString(),
      expiresAt: new Date(
        Date.now() + (trialExpired ? -1 : 30) * 3600000
      ).toISOString(),
      remainingPoints: trialExpired ? 0 : 1200,
      status: trialExpired ? ('expired' as const) : ('active' as const),
    },
  };
  const subscriptionSession = {
    ...trialSession,
    userId: 'story-subscription-user',
    sessionId: 'story-subscription-session',
  };
  const subscriptionProfile = {
    userId: 'story-subscription-user',
    email: 'member@example.invalid',
    planId: 'pro',
    isBanned: false,
    bannedAt: null,
    banReason: null,
    balance: 22400,
    recentLedger: [],
  };
  const installationId = Symbol(`full-application-${scenario}`);
  const existingInstallation = acceptanceRuntimeInstallations.get(targetWindow);
  acceptanceRuntimeBridgeDisposers.get(targetWindow)?.();
  acceptanceRuntimeBridgeDisposers.delete(targetWindow);
  const installationState: AcceptanceRuntimeInstallationState =
    existingInstallation ?? {
      appDescriptor: Object.getOwnPropertyDescriptor(targetWindow, 'App'),
      seedMarker: targetWindow.localStorage.getItem(DEMO_DATA_SEEDED_KEY),
      restoreRandomUUID: installStorybookRandomUUID(targetWindow),
      activeInstallationId: installationId,
      environment: installAcceptanceEnvironment(targetWindow),
    };
  installationState.activeInstallationId = installationId;
  acceptanceRuntimeInstallations.set(targetWindow, installationState);
  installationState.environment.prepare();
  targetWindow.sessionStorage.setItem(
    DEMO_DATA_SEED_SKIP_KEY,
    'storybook-acceptance'
  );
  // 中文：验收场景的向量写入和删除仅模拟成功，禁止访问用户 Qdrant 或云服务。
  getKnowledgeDocumentImportRuntime({
    writerFactory: () => ({ writeChunks: async () => undefined }),
    deleteVectors: async () => undefined,
    deleteResidualVectors: async () => undefined,
  });

  let isCleaned = false;
  const cleanup = () => {
    if (isCleaned) return;
    isCleaned = true;
    options.signal?.removeEventListener('abort', cleanup);
    if (
      acceptanceRuntimeInstallations.get(targetWindow) !== installationState ||
      installationState.activeInstallationId !== installationId
    ) {
      return;
    }
    acceptanceRuntimeBridgeDisposers.get(targetWindow)?.();
    acceptanceRuntimeBridgeDisposers.delete(targetWindow);
    acceptanceRuntimeInstallations.delete(targetWindow);
    if (installationState.appDescriptor) {
      Object.defineProperty(
        targetWindow,
        'App',
        installationState.appDescriptor
      );
    } else {
      Reflect.deleteProperty(targetWindow, 'App');
    }
    installationState.restoreRandomUUID();
    installationState.environment.restore();
    if (installationState.seedMarker === null) {
      targetWindow.localStorage.removeItem(DEMO_DATA_SEEDED_KEY);
    } else {
      targetWindow.localStorage.setItem(
        DEMO_DATA_SEEDED_KEY,
        installationState.seedMarker
      );
    }
  };
  options.signal?.addEventListener('abort', cleanup, { once: true });

  let store: Awaited<ReturnType<typeof createMemoryReplayStore>>;
  const storyLanguage =
    options.initialSettings?.language === 'en' ? 'en' : 'zh-CN';
  try {
    store = await createMemoryReplayStore(scenario, storyLanguage);
  } catch (error) {
    cleanup();
    throw error;
  }

  if (
    acceptanceRuntimeInstallations.get(targetWindow) !== installationState ||
    installationState.activeInstallationId !== installationId ||
    options.signal?.aborted
  ) {
    return () => undefined;
  }

  const memorySettings = createMemorySettingsStorage();
  const sttBridge = createAcceptanceSttBridge(scenario, storyLanguage);
  const ttsBridge = createAcceptanceTtsBridge();
  acceptanceRuntimeBridgeDisposers.set(targetWindow, () => {
    sttBridge.dispose();
    ttsBridge.dispose();
  });
  const capabilitySnapshot: AiCapabilityAvailabilitySnapshot = {
    /** 中文：验收设置中的 DashScope 路由对应内存 AI/Embedding 能力。 */
    providersByDomain: {
      ai: ['aliyun'],
      embedding: ['aliyun'],
      /** 中文：OCR 识别场景通过正式路由检查的本地 Provider。 */
      ocr: ['local-tesseract', 'local-ppocr'],
    },
    /** 中文：完整应用的默认本地 STT 路由仍可在验收画布中使用。 */
    ttsServiceKeys: ['aliyun:qwen-tts', 'local-kokoro:kokoro-v1_1'],
    sttServiceKeys:
      scenario === 'stt-sentence-capture'
        ? ['tencent-asr:tencent-sentence']
        : ['macos:macos-native'],
  };

  const safeBridge = {
    /** 中文：无 Electron 菜单事件时提供空导航订阅，不连接宿主进程。 */
    onNavigate: () => undefined,
    /** 中文：以 StoryBook 内存存储替代正式持久化，不读取用户设备设置。 */
    settings: memorySettings,
    /** 中文：返回固定的内存能力目录，确保设置选择与执行 Registry 快照一致。 */
    capabilities: { getSnapshot: () => capabilitySnapshot },
    audioRecording: createAcceptanceAudioRecordingBridge(),
    tts: ttsBridge,
    localModels: createAcceptanceLocalModelsBridge({
      firstRun: scenario === 'local-models-first-run',
    }),
    /** 中文：面试回放与卡片 API 全部读写当前 Story 的内存夹具。 */
    interviewReplay: createReplayBridge(store, scenario),
    /** 中文：匿名静态账户，所有认证动作均拒绝或返回空，不请求网络。 */
    auth: {
      getSessionSnapshot: async () =>
        isTrialAccount
          ? trialSession
          : isSubscriptionAccount
            ? subscriptionSession
            : anonymousSession,
      getSavedCredentials: async () => null,
      getRecentCredentials: async () => [],
      getProfile: async () => {
        if (isTrialAccount) return trialProfile;
        if (isSubscriptionAccount) return subscriptionProfile;
        throw new Error(
          'Storybook fixture does not provide an account profile.'
        );
      },
      getProviderCatalog: async () =>
        isAuthenticatedAccount
          ? {
              sttProviders: [],
              aiProviders: ['aliyun'],
              aiProviderConfigs: {
                aliyun: {
                  allowedModels: ['qwen-plus'],
                  defaultModel: 'qwen-plus',
                },
              },
              providersByDomain: {
                ai: {
                  providers: ['aliyun'],
                  serverManagedProviders: ['aliyun'],
                  providerConfigs: {
                    aliyun: {
                      serviceIds: ['llm'],
                      allowedModels: ['qwen-plus'],
                      defaultModel: 'qwen-plus',
                    },
                  },
                },
                embedding: {
                  providers: ['aliyun'],
                  serverManagedProviders: ['aliyun'],
                  providerConfigs: {
                    aliyun: {
                      serviceIds: ['embedding'],
                      allowedModels: ['text-embedding-v3'],
                      defaultModel: 'text-embedding-v3',
                    },
                  },
                },
                stt: {
                  providers: [],
                  serverManagedProviders: [],
                  providerConfigs: {},
                },
                ocr: {
                  providers: [],
                  serverManagedProviders: [],
                  providerConfigs: {},
                },
              },
            }
          : { sttProviders: [], aiProviders: [] },
      loginPassword: async () => {
        throw new Error('登录在完整应用验收 Story 中已隔离。');
      },
      refreshSession: async () =>
        isTrialAccount
          ? trialSession
          : isSubscriptionAccount
            ? subscriptionSession
            : anonymousSession,
      logout: async () => ({ ok: true as const }),
      clearSession: async () => undefined,
    },
    softwareTrial: {
      getStatus: async () => {
        const now = Date.now();
        const expiresAt = softwareTrialExpired ? now - 1 : now + 90 * 86400000;
        return {
          appVersion: '0.2.15',
          startedAt: expiresAt - 90 * 86400000,
          expiresAt,
          remainingMs: Math.max(0, expiresAt - now),
          isExpired: softwareTrialExpired,
        };
      },
    },
    /** 中文：订阅目录、个人状态、签约与取消完全由验收内存桥模拟。 */
    /** 中文：自动续费页面仅使用内存验收桥；商用资质取得前暂不投入正式业务。 */
    alipaySubscription: createAcceptanceAlipaySubscriptionBridge(
      scenario === 'account-subscription',
      isSandboxPendingSubscription
    ),
    /** 中文：验收中的签约 URL 仅传给无副作用桥，不会打开系统浏览器。 */
    external: createAcceptanceExternalBridge,
    /** 中文：设置页所见的 BYOK 状态是脱敏内存样例，不含或回读真实密钥。 */
    byokSecrets: createMemoryByokSecrets(),
    /** 中文：真实计划/复盘页面读取完整内存快照，不触达数据库或网络。 */
    reviewPlan: createAcceptanceReviewPlanBridge(
      options.reviewPlanState,
      scenario === 'tts-review' ? 'scheduled' : scenario === 'tts-exam',
      storyLanguage,
      cardId => {
        for (const cards of store.cards.values()) {
          const card = cards.get(cardId);
          if (card)
            return {
              cardId,
              questionText: card.questionText,
              metadata: card.metadata ?? {},
              contentVersion: 1,
            };
        }
        return null;
      }
    ),
    /** 中文：每个故事使用独立内存存档，不继承正式 Preload 存储。 */
    knowledgeImports: createAcceptanceKnowledgeImportStorage(scenario),
    /** 中文：连续转写场景提供内存设备，其余场景不枚举宿主设备。 */
    audioDevices: {
      listInputDevices: async () =>
        scenario === 'stt-long-running'
          ? [
              {
                deviceId: 'storybook-mic',
                label: '模拟麦克风',
                kind: 'audioinput',
              },
            ]
          : [],
    },
    /** 中文：仅长期记忆故障场景注入 Embedding 错误并完成 QA，其余仍模拟 AI 不可用。 */
    ai:
      scenario === 'mock-interview'
        ? createMockInterviewAiBridge()
        : scenario === 'memory-search-degraded'
          ? createMemorySearchDegradedAiBridge()
          : createUnavailableAiBridge(),
    /** 中文：正常场景可进入内存监听态，异常场景显示真实权限错误反馈。 */
    stt: sttBridge.api,
    /** 中文：权限结果全由 Story 桥返回，不连接操作系统授权服务。 */
    authorization: createAcceptanceAuthorizationBridge(scenario),
    /** 中文：OCR 失败、空结果和文档导入场景使用确定性内存结果。 */
    ocr:
      scenario === 'ocr-failure' ||
      scenario === 'ocr-empty-result' ||
      scenario === 'context-document-import' ||
      scenario === 'knowledge-import-awaiting-confirmation'
        ? createAcceptanceOcrBridge(scenario)
        : undefined,
    update: undefined,
    runtime: {
      platform: ACCEPTANCE_EXTERNAL_INPUTS.platform,
      arch: ACCEPTANCE_EXTERNAL_INPUTS.arch,
    },
    shortcut: createShortcutPreviewApi('normal'),
  } satisfies AcceptanceBridgeContract;

  Object.defineProperty(targetWindow, 'App', {
    configurable: true,
    enumerable: true,
    writable: true,
    value: safeBridge,
  });
  targetWindow.localStorage.setItem(
    DEMO_DATA_SEEDED_KEY,
    String(DEMO_DATA_VERSION)
  );
  try {
    await installationState.environment.bindSettings(memorySettings, {
      ...createFullApplicationAcceptanceScenarioSettingsPatch(
        DEFAULT_SETTINGS,
        scenario
      ),
      ...options.initialSettings,
    });
  } catch (error) {
    cleanup();
    throw error;
  }

  return cleanup;
};
