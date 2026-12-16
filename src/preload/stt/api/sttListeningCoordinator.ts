// STT listening coordinator; the public API facade delegates to this module.
import { readFile } from 'node:fs/promises';
import { getRecordingsDirectory } from '../../audio/recordingsDirectory';

import { AudioCaptureSession } from 'lib/audio/capture/AudioCaptureSession';
import { createClientTraceId } from 'preload/ai/request/aiRequestHelpers';
import { resolveSttExecutionService } from 'preload/ai/request/stt/sttExecutionServiceResolver';
import type { SttServerExecutionOptions } from 'preload/ai/request/stt/sttExecutionTypes';
import type { SttServiceResolver } from 'preload/ai/request/stt/sttProviderRegistry';
import { resolveAuthApiBaseUrl } from 'preload/auth/authConfig';
import type { AuthSessionStore } from 'preload/auth/session/authSessionStore';
import type { ControlPlaneRequestExecutor } from 'preload/controlPlane/client/controlPlaneTypes';
import { preloadLogger } from 'preload/logger';
import type { AiCapabilityUsageObserver } from 'shared/ai/capabilityUsage';
import type { AppError } from 'shared/appError';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import type { SttFileTranscriptionRequest } from 'shared/stt/fileTranscription';
import type {
  SttCredentialValidationRequest,
  SttCredentialValidationResult,
  SttInputDevice,
  SttListenConfig,
  SttSessionEventContext,
  SttTranscriptBoundary,
} from 'shared/stt/types';
import { createLiveAudioActivity } from './liveAudioActivity';

import type { AudioEvidenceCapture } from 'lib/audio-core/pipeline/AudioEvidenceCapture';
import {
  type AudioEvidenceFailureStage,
  createAudioEvidenceFailure,
} from 'shared/audio/audioEvidenceError';
import {
  createSttAudioSourceInput,
  createSttAudioSourceRegistry,
} from '../../audio/sttAudioSourceRegistry';
import type { SttAudioSourceRegistry } from '../../audio/sttAudioSourceRegistry';
import { resolveCaptureConfig } from '../config/resolver';
import { isAbortError, mapCaptureError } from '../errors/errorMapper';
import { createSttBatchController } from '../orchestration/batch/controller/batchController';
import { createSttBatchClient } from '../orchestration/batch/infra/client';
import { createNodeAudioEvidenceCapture } from '../runtime/replay/audioEvidenceCapture';
import type { BoundAudioFileTranscriptionRuntime } from '../runtime/replay/boundAudioFileTranscription';
import {
  type AudioEvidenceErrorListener,
  type ErrorListener,
  type SttLevelPayload,
  type TextListener,
  createSttEventHandlers,
} from './sttEventHandlers';
import { createSttFileTranscriptionCoordinator } from './sttFileTranscriptionCoordinator';
import { type SttAuthorizationAccess, ensureAudioAccess } from './sttIpcBridge';
import { createSttLiveSessionController } from './sttLiveSessionController';
import { createSttSessionEventDelivery } from './sttSessionEventDelivery';
import {
  type SttStartAttempt,
  cancelSttStartAttemptPreparation,
  createSttStartAttempt,
  prepareSttAudioCapture,
  waitForSttStartAttempt,
} from './sttStartAttempt';
import { createSttStateSync } from './sttStateSync';

export type CreateSttAPIOptions = {
  /** 中文：运行时装配根注入的唯一 Provider Service 注册表。 */
  providerRegistry: SttServiceResolver;
  /** 中文：测试或宿主注入的统一音频采集会话。 */
  audioCaptureSession?: AudioCaptureSession;
  /** 中文：运行时装配根注入的音频来源注册表；未注入时使用内置来源。 */
  audioSourceRegistry?: SttAudioSourceRegistry;
  /** 中文：当前登录会话，用于云端 STT 的鉴权和计费请求。 */
  authStore?: AuthSessionStore;
  /** 中文：云端控制面请求执行器，用于预扣、上报和结算。 */
  controlPlaneClient?: ControlPlaneRequestExecutor;
  /** 中文：云端 STT 预扣接口的基础地址。 */
  reserveApiBaseUrl?: string;
  /** 中文：一次云端 STT 请求预扣的额度。 */
  reserveAmount?: number;
  /** 中文：云端 STT 预扣记录的有效期，单位为秒。 */
  reserveExpiresInSeconds?: number;
  /** 中文：所有实时 STT 路由共享的公共音频证据捕获端口；测试可注入替身。 */
  audioEvidenceCapture?: AudioEvidenceCapture;
  /** 绑定音频文件转写运行时；测试可注入替身。 */
  fileTranscriptionRuntime?: BoundAudioFileTranscriptionRuntime;
  /** 中文：全局授权 API；STT 只消费权限结果，不复制授权和来源探针。 */
  authorizationAPI?: SttAuthorizationAccess;
  /** 中文：跨能力用量事件观察器；不参与 STT 文本和设备状态。 */
  onUsageEvent?: AiCapabilityUsageObserver;
};

const DEFAULT_RESERVE_AMOUNT = 60;
const DEFAULT_RESERVE_TTL_SECONDS = 300;
/** 中文：所有实时 STT 证据捕获统一使用的 PCM 格式。 */
const STT_AUDIO_EVIDENCE_PCM_FORMAT = {
  sampleRate: 16_000,
  channels: 1,
  bitDepth: 16,
} as const;

/** 中文：等待用户手势触发的采集准备，并把原始设备异常统一交付给公共错误链。 */
const waitForAudioPreparation = async (
  /** 中文：本次启动尝试，用于把取消与采集失败区分开。 */
  attempt: SttStartAttempt,
  /** 中文：已经由公共 Source 端口发起的音频准备。 */
  preparation: Promise<void>
): Promise<void> => {
  try {
    await waitForSttStartAttempt(attempt, preparation);
  } catch (error) {
    // 中文：用户取消必须保留 AbortError；其余异常才属于音频采集错误。
    if (isAbortError(error)) {
      throw error;
    }
    throw mapCaptureError(error);
  }
};

/**
 * Create the STT API surface exposed to the renderer.
 */
export const createSttListeningCoordinator = (options: CreateSttAPIOptions) => {
  if (!options.providerRegistry) {
    throw new Error('stt_provider_registry_required');
  }
  const reserveApiBaseUrl =
    options.reserveApiBaseUrl ?? resolveAuthApiBaseUrl();
  /** 中文：所有 STT Server unary、长会话和保存音频入口共享的控制面参数。 */
  const serverExecutionOptions: SttServerExecutionOptions = {
    authStore: options.authStore,
    controlPlaneClient: options.controlPlaneClient,
    reserveApiBaseUrl,
    reserveAmount: options.reserveAmount ?? DEFAULT_RESERVE_AMOUNT,
    reserveExpiresInSeconds:
      options.reserveExpiresInSeconds ?? DEFAULT_RESERVE_TTL_SECONDS,
  };
  /** 中文：当前日志所属的 Provider；未接收 Route 时保持未选择。 */
  let providerName: string | null = null;
  let isListening = false;
  /** 中文：Preload STT 物理采集生命周期；与保存音频请求并行。 */
  let lifecycleStatus: 'idle' | 'starting' | 'listening' | 'stopping' = 'idle';
  /** 中文：当前唯一未完成的启动尝试；停止动作通过它取消权限/采集/Provider 等待。 */
  let activeStartAttempt: SttStartAttempt | null = null;
  /** 中文：设置层已经解析并交给下一次 STT 请求的完整路由。 */
  let executionRoute: SttCapabilityRoute<string> | null = null;
  /** 中文：当前 STT 会话跨 Renderer、Preload 和 Main 传递的完整身份。 */
  let executionSessionContext: SttSessionEventContext | undefined;
  /** 中文：兼容没有传入代际的旧桥接调用，保证本 Preload 实例内代际单调递增。 */
  let nextSessionGeneration = 0;
  const audioEvidenceCapture =
    options.audioEvidenceCapture ??
    createNodeAudioEvidenceCapture({
      recordingsDirectory: getRecordingsDirectory(),
    });
  /** 中文：当前公共证据捕获是否已经成功启动；用于异常/终态幂等收口。 */
  let audioEvidenceCaptureActive = false;
  const startAudioEvidenceCapture = (
    /** 中文：本次冻结来源、音频角色和安全配置摘要。 */
    input: Parameters<AudioEvidenceCapture['start']>[0]
  ): void => {
    audioEvidenceCapture.start(input);
    audioEvidenceCaptureActive = true;
  };
  const stopAudioEvidenceCapture = async (): Promise<
    Awaited<ReturnType<AudioEvidenceCapture['stop']>>
  > => {
    if (!audioEvidenceCaptureActive) {
      return null;
    }
    audioEvidenceCaptureActive = false;
    try {
      return await audioEvidenceCapture.stop();
    } catch (error) {
      reportAudioEvidenceFailure('stop', error);
      return null;
    }
  };

  /** 中文：所有实时和保存音频来源都从同一注册表创建，不选择 Provider。 */
  const audioSourceRegistry =
    options.audioSourceRegistry ?? createSttAudioSourceRegistry();
  /** 中文：句窗和按次 STT 也通过注册表按启动配置选择音频来源。 */
  const session =
    options.audioCaptureSession ??
    new AudioCaptureSession(createSttAudioSourceInput(audioSourceRegistry));
  const eventHandlers = createSttEventHandlers();
  /** 中文：长会话和句窗使用相同输入能量规则，活动状态不由 Provider 推断。 */
  const liveAudioActivity = createLiveAudioActivity(eventHandlers.emitLevel);
  /** 中文：每个活动 STT 会话的证据错误按生命周期阶段去重，避免追加失败刷屏。 */
  const reportedAudioEvidenceFailures = new Set<AudioEvidenceFailureStage>();
  const reportAudioEvidenceFailure = (
    /** 中文：公共音频证据失败发生的生命周期阶段。 */
    stage: AudioEvidenceFailureStage,
    /** 中文：底层捕获、处理或保存异常。 */
    error: unknown
  ): void => {
    if (reportedAudioEvidenceFailures.has(stage)) {
      return;
    }
    reportedAudioEvidenceFailures.add(stage);
    const normalizedError = createAudioEvidenceFailure(stage, error);
    preloadLogger.warn(`stt.audio_evidence.${stage}.failed`, {
      code: normalizedError.code,
      reason: normalizedError.reason,
      message: normalizedError.message,
    });
    try {
      eventHandlers.emitAudioEvidenceError(
        normalizedError,
        executionSessionContext
      );
    } catch (listenerError) {
      // 中文：错误观察器异常不能改变 STT 主链路或公共计费收口。
      preloadLogger.warn('stt.audio_evidence.error_listener.failed', {
        message:
          listenerError instanceof Error
            ? listenerError.message
            : String(listenerError),
      });
    }
  };
  /** 中文：所有 STT 会话（云端和 macOS）共用一个 Preload 事件交付器。 */
  const deliverSessionEvent = createSttSessionEventDelivery(eventHandlers);
  /** 中文：Batch 自动失败/超时的证据收口回调；待路由清理函数装配后绑定。 */
  let finalizeBatchTerminal:
    | ((reason: 'failed' | 'timeout') => Promise<void>)
    | null = null;
  const readStoredAudioFile = async (
    /** 中文：已关闭录音文件的绝对路径。 */
    storageRef: string,
    /** 中文：取消文件读取时传递给 Node 文件系统。 */
    signal?: AbortSignal
  ): Promise<Uint8Array> =>
    new Uint8Array(await readFile(storageRef, signal ? { signal } : undefined));
  const createUnaryFileClient = ({
    route,
    signal,
    language,
    listenConfig,
  }: {
    /** 中文：设置层冻结的 Provider + Service 路由。 */
    route: SttCapabilityRoute<string>;
    /** 中文：普通 unary 文件任务的公共取消信号。 */
    signal: AbortSignal;
    /** 中文：普通 unary 文件任务启动时冻结的识别语言。 */
    language?: string;
    /** 中文：普通 unary 文件任务启动时冻结的 Provider 配置。 */
    listenConfig?: SttFileTranscriptionRequest['listenConfig'];
  }) =>
    createSttBatchClient({
      executionRoute: route,
      language: language ?? listenConfig?.language,
      signal,
      authStore: options.authStore,
      controlPlaneClient: options.controlPlaneClient,
      reserveApiBaseUrl,
      reserveAmount: options.reserveAmount ?? DEFAULT_RESERVE_AMOUNT,
      reserveExpiresInSeconds:
        options.reserveExpiresInSeconds ?? DEFAULT_RESERVE_TTL_SECONDS,
      /** 中文：文件请求与实时请求复用当前运行时 Registry。 */
      registry: runtimeProviderRegistry,
      onUsageEvent: options.onUsageEvent,
    });
  /** 中文：所有 STT 业务入口共享 preload 根注入的唯一运行时 Registry。 */
  const runtimeProviderRegistry = options.providerRegistry;
  /** 中文：实时 local/cloud Session 的唯一运行时状态和生命周期所有者。 */
  const liveSessionController = createSttLiveSessionController({
    providerRegistry: runtimeProviderRegistry,
  });
  const batchController = createSttBatchController({
    session,
    eventHandlers,
    onSessionEvent: deliverSessionEvent,
    authStore: options.authStore,
    controlPlaneClient: options.controlPlaneClient,
    reserveApiBaseUrl,
    reserveAmount: options.reserveAmount ?? DEFAULT_RESERVE_AMOUNT,
    reserveExpiresInSeconds:
      options.reserveExpiresInSeconds ?? DEFAULT_RESERVE_TTL_SECONDS,
    /** 中文：实时与文件请求共享同一份 Provider Registry。 */
    registry: runtimeProviderRegistry,
    audioEvidenceCapture,
    /** 中文：Batch 失败/超时由协调器统一封存并清理公共音频证据。 */
    onSessionTerminal: reason => finalizeBatchTerminal?.(reason),
    onAudioEvidenceError: reportAudioEvidenceFailure,
    onUsageEvent: options.onUsageEvent,
  });
  const stateSync = createSttStateSync(eventHandlers);

  const fileTranscriptionCoordinator = createSttFileTranscriptionCoordinator({
    /** 中文：普通 unary 和 streaming 文件任务共享同一份 Registry。 */
    providerRegistry: runtimeProviderRegistry,
    /** 中文：保存音频通过统一来源注册表创建 recording 输入。 */
    audioSourceRegistry,
    /** 中文：文件读取和取消由协调器继续传入公共执行链。 */
    readFile: readStoredAudioFile,
    /** 中文：Streaming 文件转写复用同一份公共 Server 控制面配置。 */
    serverExecutionOptions,
    /** 中文：unary 文件请求沿用实时请求的公共批处理客户端。 */
    createUnaryClient: createUnaryFileClient,
    /** 中文：测试可以注入文件运行时，生产只创建一个实例。 */
    fileTranscriptionRuntime: options.fileTranscriptionRuntime,
    onUsageEvent: options.onUsageEvent,
    /** 中文：原生文件接口与实时请求共享同一份 Server 控制面配置。 */
    storedAudioExecution: {
      authStore: options.authStore,
      controlPlaneClient: options.controlPlaneClient,
      reserveApiBaseUrl,
      reserveAmount: options.reserveAmount ?? DEFAULT_RESERVE_AMOUNT,
      reserveExpiresInSeconds:
        options.reserveExpiresInSeconds ?? DEFAULT_RESERVE_TTL_SECONDS,
      onUsageEvent: options.onUsageEvent,
    },
  });

  const clearActiveRoute = () => {
    // 中文：公共 Session 已负责停止和注销 Adapter，路由清理只丢弃业务引用。
    liveSessionController.clearActiveSession();
    // 中文：活动会话结束后丢弃路由快照，下一次启动必须重新从设置边界接收路由。
    executionRoute = null;
    batchController.setExecutionRoute?.(null);
    executionSessionContext = undefined;
    batchController.setExecutionSessionContext?.(undefined);
    // 中文：清理运行时派生状态，避免上一会话的 Provider 影响 idle 辅助能力。
    providerName = null;
    reportedAudioEvidenceFailures.clear();
  };

  finalizeBatchTerminal = async (_reason: 'failed' | 'timeout') => {
    try {
      await stopAudioEvidenceCapture();
    } finally {
      isListening = false;
      lifecycleStatus = 'idle';
      clearActiveRoute();
    }
  };

  const isSentenceWindowRoute = (): boolean =>
    executionRoute?.mode === 'sentence_window_commit';

  /** 中文：本地与云端实时会话共用终态收口；会话身份由实时控制器保护。 */
  const finalizeLiveSession = async (): Promise<void> => {
    liveAudioActivity.reset();
    isListening = false;
    lifecycleStatus = 'idle';
    await stopAudioEvidenceCapture();
    clearActiveRoute();
  };

  const startListening = async (config?: SttListenConfig) => {
    lifecycleStatus = 'starting';
    const startAttempt = createSttStartAttempt();
    activeStartAttempt = startAttempt;
    try {
      if (!executionRoute) {
        throw {
          code: 'provider_not_configured',
          reason: 'stt_route_required',
        };
      }
      const resolvedService = resolveSttExecutionService(
        executionRoute,
        runtimeProviderRegistry
      );
      /** 中文：路由已在设置边界冻结音频来源，执行层不再从旧配置重新推导。 */
      const normalizedAudioSource = executionRoute.audioSource;
      /** 中文：在公共 STT 入口一次冻结中性来源，后续分支只消费这份配置。 */
      const normalizedConfig: SttListenConfig = {
        ...(config ?? {}),
        audioSource: normalizedAudioSource,
      };
      const captureConfig = resolveCaptureConfig(normalizedConfig);
      const sourcePermissions = audioSourceRegistry.resolve(
        normalizedAudioSource
      ).requiredPermissions;
      const localSessionBinding =
        liveSessionController.resolveLocalBinding(executionRoute);
      const requiresServerAuth = executionRoute.source === 'server';
      if (
        requiresServerAuth &&
        options.authStore?.getSnapshot().status !== 'authenticated'
      ) {
        const error: AppError = {
          code: 'permission_denied',
          reason: 'auth_required',
        };
        throw error;
      }
      /** 中文：仅按执行形态选择采集实例，后续所有分支共享一次准备与授权。 */
      const realtimeAudioInput =
        executionRoute.executionKind === 'unary'
          ? session
          : (options.audioCaptureSession ??
            new AudioCaptureSession(
              audioSourceRegistry.create(normalizedAudioSource)
            ));
      startAttempt.preparedAudioSession = realtimeAudioInput;
      /** 中文：用户操作同步发起采集准备，成功后 Provider 复用同一音频流。 */
      const audioPreparation = prepareSttAudioCapture(
        realtimeAudioInput,
        captureConfig
      );
      // 中文：Provider/计费请求开始前先保留用户手势触发的音频流准备。
      void audioPreparation.catch(() => undefined);
      preloadLogger.info('[stt] start listening', {
        providerId: providerName ?? 'unselected',
        requestedDeviceId: normalizedConfig.deviceId ?? null,
        resolvedCaptureMode: captureConfig.mode,
        resolvedCaptureDeviceId:
          'deviceId' in captureConfig ? captureConfig.deviceId : null,
      });
      await waitForSttStartAttempt(
        startAttempt,
        ensureAudioAccess(
          {
            /** 中文：执行层只消费选择层冻结的 Service 权限声明。 */
            declaredPermissions: resolvedService.capability.requiredPermissions,
            /** 中文：执行层只消费选择层冻结的采集权限策略。 */
            capturePermissionPolicy:
              resolvedService.capability.capturePermissionPolicy,
            /** 中文：来源权限由 Source Adapter 声明，公共入口只负责合并。 */
            sourcePermissions,
          },
          options.authorizationAPI,
          {
            /** 中文：复用用户点击时已经开始的真实采集准备。 */
            preparedCapture: audioPreparation,
          }
        )
      );
      await waitForAudioPreparation(startAttempt, audioPreparation);
      try {
        startAudioEvidenceCapture({
          format: STT_AUDIO_EVIDENCE_PCM_FORMAT,
          source: captureConfig.mode === 'system' ? 'system' : 'device',
          /** 中文：所有实时 STT 输入音频均属于面试对方轨道。 */
          audioParty: 'remote',
          captureConfig: {
            mode: captureConfig.mode ?? 'system',
            ...('deviceId' in captureConfig && captureConfig.deviceId
              ? { deviceId: captureConfig.deviceId }
              : {}),
          },
        });
      } catch (error) {
        reportAudioEvidenceFailure('start', error);
      }
      if (localSessionBinding) {
        if (!executionSessionContext) {
          throw {
            code: 'provider_not_configured',
            reason: 'stt_session_context_required',
          };
        }
        await liveSessionController.startLocalSession({
          audioInput: realtimeAudioInput,
          audioConfig: captureConfig,
          route: executionRoute,
          eventContext: executionSessionContext,
          startAttempt,
          listenConfig: normalizedConfig,
          binding: localSessionBinding,
          registry: runtimeProviderRegistry,
          onUsageEvent: options.onUsageEvent,
          onEvent: deliverSessionEvent,
          onAudioEvidenceError: reportAudioEvidenceFailure,
          onAudioChunk: chunk => {
            liveAudioActivity.accept(chunk);
            audioEvidenceCapture.appendChunk(chunk);
          },
          onTerminal: finalizeLiveSession,
        });
        isListening = true;
        lifecycleStatus = 'listening';
        return;
      }
      batchController.setLanguage(normalizedConfig.language);
      if (executionRoute.executionKind === 'streaming') {
        if (!executionSessionContext) {
          throw {
            code: 'provider_not_configured',
            reason: 'stt_session_context_required',
          };
        }
        await liveSessionController.startStreamingSession({
          audioInput: realtimeAudioInput,
          audioConfig: captureConfig,
          route: executionRoute,
          eventContext: executionSessionContext,
          language: normalizedConfig.language,
          startAttempt,
          registry: runtimeProviderRegistry,
          serverExecutionOptions,
          onUsageEvent: options.onUsageEvent,
          onEvent: deliverSessionEvent,
          onAudioEvidenceError: reportAudioEvidenceFailure,
          onAudioChunk: chunk => {
            liveAudioActivity.accept(chunk);
            audioEvidenceCapture.appendChunk(chunk);
          },
          onTerminal: finalizeLiveSession,
        });
        isListening = true;
        lifecycleStatus = 'listening';
        return;
      }
      await waitForSttStartAttempt(
        startAttempt,
        batchController.start(normalizedConfig)
      );
      isListening = true;
      lifecycleStatus = 'listening';
    } catch (error) {
      await cancelSttStartAttemptPreparation(startAttempt).catch(
        () => undefined
      );
      // 中文：Provider/权限/采集任一启动步骤失败时，公共证据捕获也必须真实停止。
      await stopAudioEvidenceCapture();
      lifecycleStatus = 'idle';
      const rawName =
        error && typeof error === 'object'
          ? (error as { name?: unknown }).name
          : undefined;
      const rawMessage =
        error && typeof error === 'object'
          ? (error as { message?: unknown }).message
          : undefined;
      let rawErrorSnapshot: string | undefined;
      if (!rawMessage && error && typeof error === 'object') {
        try {
          rawErrorSnapshot = JSON.stringify(error);
        } catch {
          rawErrorSnapshot = String(error);
        }
      }
      preloadLogger.warn('[stt] start listening failed', {
        providerId: providerName ?? 'unselected',
        code:
          typeof (error as { code?: unknown })?.code === 'string'
            ? (error as { code: string }).code
            : 'unknown',
        reason:
          typeof (error as { reason?: unknown })?.reason === 'string'
            ? (error as { reason: string }).reason
            : null,
        errorName:
          error instanceof Error
            ? error.name
            : typeof rawName === 'string'
              ? rawName
              : undefined,
        errorMessage:
          error instanceof Error
            ? error.message
            : typeof rawMessage === 'string'
              ? rawMessage
              : undefined,
        rawErrorSnapshot,
      });
      throw error;
    } finally {
      if (activeStartAttempt === startAttempt) {
        activeStartAttempt = null;
      }
    }
  };

  const startListeningWithRoute = async (input: {
    /** 中文：设置层冻结的 STT 能力路由。 */
    route: SttCapabilityRoute<string>;
    /** 中文：本次事件所属的 Renderer STT 会话代际。 */
    sessionGeneration?: number;
    /** 中文：本次 STT 会话的跨进程唯一标识。 */
    sessionId?: string;
    /** 中文：本次 STT 会话的并发隔离作用域。 */
    scopeKey?: string;
    /** 中文：本次会话的音频、VAD 和 Provider 配置。 */
    config?: SttListenConfig;
  }) => {
    if (input.route.domain !== 'stt') {
      throw { code: 'provider_not_configured', reason: 'invalid_stt_route' };
    }
    if (lifecycleStatus !== 'idle') {
      throw { code: 'conflict', reason: 'stt_not_idle' };
    }
    // 中文：跨越桥接边界后重新冻结一次，避免调用方继续修改启动上下文。
    executionRoute = Object.freeze({ ...input.route });
    const sessionId = input.sessionId ?? createClientTraceId();
    const scopeKey = input.scopeKey ?? `stt-scope-${sessionId}`;
    const sessionGeneration =
      input.sessionGeneration ?? ++nextSessionGeneration;
    executionSessionContext = Object.freeze({
      /** 中文：Renderer 侧生成或传入的当前 STT 会话代次。 */
      sessionGeneration,
      /** 中文：当前业务会话或窗口的并发隔离作用域。 */
      scopeKey,
      /** 中文：当前 STT 会话的跨进程唯一标识。 */
      sessionId,
    });
    providerName = executionRoute.providerId;
    batchController.setExecutionRoute?.(executionRoute);
    batchController.setExecutionSessionContext?.(executionSessionContext);
    try {
      await startListening(input.config);
    } catch (error) {
      // 中文：启动失败的路由不能泄漏到下一次请求，下一次请求必须重新接收设置快照。
      clearActiveRoute();
      throw error;
    }
  };

  return {
    startListeningWithRoute,
    stopListening: async () => {
      if (
        lifecycleStatus === 'idle' &&
        !executionRoute &&
        !liveSessionController.hasActiveSession()
      ) {
        // 中文：自动失败/超时已经完成清理时，重复 stop 只能幂等返回，不能误停批处理控制器。
        return null;
      }
      // 中文：必须在写入 stopping 之前保存启动态，否则启动中的取消分支永远不会命中。
      const wasStarting = lifecycleStatus === 'starting';
      lifecycleStatus = 'stopping';
      const startAttempt = activeStartAttempt;
      if (wasStarting && startAttempt) {
        // 中文：先唤醒所有公共等待，再释放底层采集，避免取消仍卡在权限或 MediaStream Promise 上。
        startAttempt.cancelled = true;
        startAttempt.cancel();
        await cancelSttStartAttemptPreparation(startAttempt).catch(
          () => undefined
        );
      }
      if (liveSessionController.hasActiveSession()) {
        try {
          return await liveSessionController.stopSession(
            wasStarting,
            stopAudioEvidenceCapture
          );
        } finally {
          liveAudioActivity.reset();
          isListening = false;
          lifecycleStatus = 'idle';
          clearActiveRoute();
        }
      }
      let audioSegment = null;
      try {
        await batchController.stop();
      } finally {
        audioSegment = await stopAudioEvidenceCapture();
        isListening = false;
        lifecycleStatus = 'idle';
        clearActiveRoute();
      }
      return audioSegment;
    },
    transcribeBoundAudio: fileTranscriptionCoordinator.transcribeBoundAudio,
    cancelBoundAudioTranscription:
      fileTranscriptionCoordinator.cancelBoundAudioTranscription,
    finalizeRemoteAudioSegment: async () => {
      try {
        if (!audioEvidenceCaptureActive) {
          return null;
        }
        return await audioEvidenceCapture.finalizeAndRotate();
      } catch (error) {
        reportAudioEvidenceFailure('finalize', error);
        return null;
      }
    },
    rotateTranscriptSegmentAtSend:
      async (): Promise<SttTranscriptBoundary | null> => {
        return liveSessionController.rotateTranscriptSegmentAtSend();
      },
    /** 中文：实时会话当前轮收尾；由已选 Service 能力处理，不读取设置。 */
    finalizeCurrentTurn: () => liveSessionController.finalizeCurrentTurn(),
    /** 中文：查询当前活动会话而不是用户设置中的候选服务。 */
    canFinalizeCurrentTurn: () =>
      liveSessionController.canFinalizeCurrentTurn(),
    commitWindowNow: async () => {
      if (!isSentenceWindowRoute()) {
        const error: AppError = { code: 'provider_not_configured' };
        throw error;
      }
      return batchController.commitNow();
    },
    clearWindowNow: async () => {
      if (!isSentenceWindowRoute()) {
        const error: AppError = { code: 'provider_not_configured' };
        throw error;
      }
      if (!batchController.clearNow) {
        const error: AppError = { code: 'provider_not_configured' };
        throw error;
      }
      await batchController.clearNow();
    },
    previewWindowAudio: async (input?: {
      mode?: 'play' | 'pause';
      startSeconds?: number;
    }) => {
      if (!isSentenceWindowRoute()) {
        const error: AppError = { code: 'provider_not_configured' };
        throw error;
      }
      if (!batchController.previewNow) {
        const error: AppError = { code: 'provider_not_configured' };
        throw error;
      }
      await batchController.previewNow(input);
    },
    debugRefineWindowNow: async () => {
      if (!isSentenceWindowRoute()) {
        const error: AppError = { code: 'provider_not_configured' };
        throw error;
      }
      if (!batchController.debugRefineNow) {
        const error: AppError = { code: 'provider_not_configured' };
        throw error;
      }
      await batchController.debugRefineNow();
    },
    updateConfig: async (
      /** 中文：当前本地会话允许热更新的配置。 */
      config: SttListenConfig,
      /** 中文：无活动会话时使用的显式本地 Service 路由。 */
      route?: SttCapabilityRoute<string> | null
    ) => {
      await liveSessionController.updateConfig(config, route ?? executionRoute);
    },
    listInputDevices: async (
      /** 中文：设备枚举使用设置层冻结的本地 Service 路由。 */
      route?: SttCapabilityRoute<string> | null
    ): Promise<SttInputDevice[]> => {
      return liveSessionController.listInputDevices(route ?? executionRoute);
    },
    validateCredentials: async (
      /** 中文：设置页提交的 Provider、Service、来源和不透明凭证字段。 */
      input: SttCredentialValidationRequest
    ): Promise<SttCredentialValidationResult> => {
      try {
        const service = options.providerRegistry.resolve({
          providerId: input.providerId,
          serviceId: input.serviceId,
        });
        if (!service.supportedSources.includes(input.source)) {
          return {
            ok: false,
            error: {
              code: 'provider_not_configured',
              reason: 'stt_credential_source_unsupported',
            },
          };
        }
        const validator =
          service.adapter?.validateCredentials ??
          service.streamingAdapter?.validateCredentials;
        if (!validator) {
          return {
            ok: false,
            error: {
              code: 'provider_not_configured',
              reason: 'stt_credential_validation_unsupported',
            },
          };
        }
        return validator(input);
      } catch {
        return {
          ok: false,
          error: {
            code: 'provider_not_configured',
            reason: 'stt_service_not_registered',
          },
        };
      }
    },
    onPartial: (listener: TextListener) => stateSync.onPartial(listener),
    onFinal: (listener: TextListener) => stateSync.onFinal(listener),
    onError: (listener: ErrorListener) => stateSync.onError(listener),
    onAudioEvidenceError: (listener: AudioEvidenceErrorListener) =>
      stateSync.onAudioEvidenceError(listener),
    onLevel: (listener: (payload: SttLevelPayload) => void) =>
      stateSync.onLevel(listener),
  };
};
