// Preload AI API that bridges the renderer to real AI providers.
import { ipcRenderer } from 'electron';
import type { AuthSessionStore } from 'preload/auth/session/authSessionStore';
import type { ControlPlaneRequestExecutor } from 'preload/controlPlane/client/controlPlaneTypes';
import type { AiCapabilityUsageObserver } from 'shared/ai/capabilityUsage';
import { createAiRuntimeApi } from './aiRuntimeApi';
import { createAiValidationApi } from './aiValidationApi';
import type { AiProviderRegistry } from './core/providerRegistry';
import {
  getEgressReportStatusSnapshot,
  initializeEgressReportOutbox,
  subscribeEgressReportStatus,
} from './egress/aiEgressReportOutbox';
import type { AiEgressReportStore } from './egress/aiEgressReportStore';
import {
  createGenerateEmbeddingInternal,
  createGenerateEmbeddingsInternal,
} from './request/aiGenerateEmbedding';
import { createAiRequestManager } from './request/aiRequestManager';
import {
  type MutableAiRequestState,
  createGenerateAiTaskInternal,
} from './request/aiTaskExecution';
import { resolveAiTaskExecutionSelection } from './request/aiTaskExecutionSelection';
import { createAiTokenTelemetryStore } from './request/aiTokenTelemetryStore';
import type { EmbeddingProviderRegistry } from './request/embedding/embeddingProviderRegistry';
import {
  getUsageCancelStatusSnapshot,
  initializeUsageCancelOutbox,
  subscribeUsageCancelStatus,
} from './usage/aiUsageCancelOutbox';
import type { AiUsageCancelStore } from './usage/aiUsageCancelStore';
import {
  getUsageSettlementStatusSnapshot,
  initializeUsageSettlementOutbox,
  subscribeUsageSettlementStatus,
} from './usage/aiUsageSettlementOutbox';
import type { AiUsageSettlementStore } from './usage/aiUsageSettlementStore';

export type CreateAiAPIOptions = {
  /** 当前登录会话存储。 */
  authStore?: AuthSessionStore;
  /** usage cancel outbox 持久化存储。 */
  cancelStore?: AiUsageCancelStore;
  /** usage settlement outbox 持久化存储。 */
  settlementStore?: AiUsageSettlementStore;
  /** egress report outbox 持久化存储。 */
  egressReportStore?: AiEgressReportStore;
  /** 控制面请求的基础 URL。 */
  reserveApiBaseUrl?: string;
  /** usage reserve 的默认额度。 */
  reserveAmount?: number;
  /** usage reserve 的有效期秒数。 */
  reserveExpiresInSeconds?: number;
  /** 控制面请求执行器。 */
  controlPlaneClient?: ControlPlaneRequestExecutor;
  /** 中文：Preload 装配根注入的唯一 LLM Provider Registry。 */
  providerRegistry: AiProviderRegistry;
  /** 中文：Preload 装配根注入的唯一 Embedding Provider Registry。 */
  embeddingProviderRegistry: EmbeddingProviderRegistry;
  /** 中文：跨能力用量事件观察器；不参与请求执行和业务结果解析。 */
  onCapabilityUsageEvent?: AiCapabilityUsageObserver;
};

/**
 * File Size and Split Recommendation
 * This file is the thin preload AI API assembly entrypoint.
 * Runtime request flow and provider validation flow are composed from
 * dedicated facades so the public entry can stay stable.
 */

/**
 * Create the AI API surface exposed to the renderer.
 */
export const createAiAPI = (options: CreateAiAPIOptions) => {
  const { providerRegistry, embeddingProviderRegistry } = options;
  const requestState: MutableAiRequestState = {
    requestsByScope: {},
    latestScopeKey: null,
  };
  const requestManager = createAiRequestManager(requestState);
  let telemetryRequestCounter = 0;
  const tokenTelemetryStore = createAiTokenTelemetryStore();
  /** 中文：公共用量事件的唯一根观察器；LLM 兼容 Token 查询只是其领域投影。 */
  const onCapabilityUsageEvent: AiCapabilityUsageObserver = event => {
    tokenTelemetryStore.publishCapabilityUsageEvent(event);
    options.onCapabilityUsageEvent?.(event);
  };
  const nextTelemetryRequestKey = () => {
    telemetryRequestCounter += 1;
    return `ai-request-${telemetryRequestCounter}`;
  };
  if (options.settlementStore) {
    void initializeUsageSettlementOutbox(options.settlementStore);
  }
  if (options.cancelStore) {
    void initializeUsageCancelOutbox(options.cancelStore);
  }
  if (options.egressReportStore) {
    void initializeEgressReportOutbox(options.egressReportStore);
  }
  const generateAiTaskInternal = createGenerateAiTaskInternal({
    authStore: options.authStore,
    reserveApiBaseUrl: options.reserveApiBaseUrl,
    reserveAmount: options.reserveAmount,
    reserveExpiresInSeconds: options.reserveExpiresInSeconds,
    requestState: requestManager.getMutableState(),
    nextTelemetryRequestKey,
    onCapabilityUsageEvent,
    controlPlaneClient: options.controlPlaneClient,
  });
  const generateEmbeddingInternal = createGenerateEmbeddingInternal({
    authStore: options.authStore,
    reserveApiBaseUrl: options.reserveApiBaseUrl,
    controlPlaneClient: options.controlPlaneClient,
    embeddingProviderRegistry,
    onCapabilityUsageEvent,
  });
  const generateEmbeddingsInternal = createGenerateEmbeddingsInternal({
    authStore: options.authStore,
    reserveApiBaseUrl: options.reserveApiBaseUrl,
    controlPlaneClient: options.controlPlaneClient,
    embeddingProviderRegistry,
    onCapabilityUsageEvent,
  });
  const runtimeApi = createAiRuntimeApi({
    generateAiTaskInternal,
    generateEmbeddingInternal,
    generateEmbeddingsInternal,
    requestState: requestManager.getMutableState(),
    getUsageSettlementState: () =>
      getUsageSettlementStatusSnapshot({
        authStore: options.authStore,
      }),
    getUsageCancelState: () =>
      getUsageCancelStatusSnapshot({
        authStore: options.authStore,
      }),
    getEgressReportState: () =>
      getEgressReportStatusSnapshot({
        authStore: options.authStore,
      }),
    onUsageSettlementStateChange: listener =>
      subscribeUsageSettlementStatus(() =>
        listener(
          getUsageSettlementStatusSnapshot({
            authStore: options.authStore,
          })
        )
      ),
    onUsageCancelStateChange: listener =>
      subscribeUsageCancelStatus(() =>
        listener(
          getUsageCancelStatusSnapshot({
            authStore: options.authStore,
          })
        )
      ),
    onEgressReportStateChange: listener =>
      subscribeEgressReportStatus(() =>
        listener(
          getEgressReportStatusSnapshot({
            authStore: options.authStore,
          })
        )
      ),
    getTokenTelemetryState: filter => tokenTelemetryStore.getSnapshot(filter),
    onTokenTelemetryStateChange: (listener, filter) =>
      tokenTelemetryStore.subscribe(listener, filter),
    resolveTaskSelection: input =>
      resolveAiTaskExecutionSelection({
        ...input,
        providerRegistry,
      }),
  });
  const validationApi = createAiValidationApi(providerRegistry);
  return {
    ...runtimeApi,
    ...validationApi,
    __dangerousRequestState: requestManager.getMutableState(),
    /** 写入统一 AI 任务 Debug 记录。 */
    writeAiTaskDebugFile: async (data: unknown): Promise<void> => {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `ai-task-debug-${timestamp}.json`;
      await ipcRenderer.invoke('ai:writeDebugFile', filename, data);
    },
  };
};
