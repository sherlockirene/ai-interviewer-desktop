import type { AudioEvidenceCapture } from 'lib/audio-core/pipeline/AudioEvidenceCapture';
import { createClientTraceId } from 'preload/ai/request/aiRequestHelpers';
import {
  type SttSessionContext,
  createSttExecutionRoute,
} from 'preload/ai/request/stt/sttExecutionTypes';
import type { SttServerExecutionOptions } from 'preload/ai/request/stt/sttExecutionTypes';
import type { SttLocalSessionExtensions } from 'preload/ai/request/stt/sttProviderAdapter';
import type { SttServiceResolver } from 'preload/ai/request/stt/sttProviderRegistry';
import type { SttStartAttempt } from 'preload/stt/api/sttStartAttempt';
import { waitForSttStartAttempt } from 'preload/stt/api/sttStartAttempt';
import type { AiCapabilityUsageObserver } from 'shared/ai/capabilityUsage';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import type {
  SttFinalizedTurn,
  SttInputDevice,
  SttListenConfig,
  SttSessionEventContext,
} from 'shared/stt/types';

import {
  type SttStreamingSessionRuntime,
  type SttStreamingSessionRuntimeOptions,
  createSttStreamingSessionRuntime,
} from '../orchestration/streaming/streamingSessionRuntime';

/** 中文：供实时 STT API 使用的本地会话绑定；不包含设置状态或执行结果。 */
type SttLocalSessionControlBinding = {
  /** 中文：本地 Service 可选的配置、设备和发送边界能力。 */
  extensions?: SttLocalSessionExtensions;
};

/** 中文：实时会话控制器当前唯一拥有的活动会话及其本地扩展。 */
type ActiveLiveSession =
  | {
      /** 中文：本地会话可额外响应配置、设备和文本分段操作。 */
      kind: 'local';
      /** 中文：本次本地识别使用的公共会话运行时。 */
      runtime: SttStreamingSessionRuntime;
      /** 中文：用于拒绝已经过期的会话终态回调。 */
      token: object;
      /** 中文：当前本地 Service 对应的能力和扩展。 */
      binding: SttLocalSessionControlBinding;
    }
  | {
      /** 中文：云端长连接仅使用公共运行时，不暴露本地设备扩展。 */
      kind: 'streaming';
      /** 中文：本次云端识别使用的公共会话运行时。 */
      runtime: SttStreamingSessionRuntime;
      /** 中文：用于拒绝已经过期的会话终态回调。 */
      token: object;
    };

/** 中文：实时 STT 控制器拥有的会话启动通用参数。 */
type LiveSessionStartBase = {
  /** 中文：当前 STT 会话正在使用的公共音频输入。 */
  audioInput: SttStreamingSessionRuntimeOptions['audioInput'];
  /** 中文：启动时冻结的音频来源、格式和分块配置。 */
  audioConfig: SttStreamingSessionRuntimeOptions['audioConfig'];
  /** 中文：设置层冻结的 Provider、Service、来源和模式路由。 */
  route: SttCapabilityRoute<string>;
  /** 中文：本次请求跨进程传递的会话身份快照。 */
  eventContext: SttSessionEventContext;
  /** 中文：与本次 Provider 启动绑定的取消状态。 */
  startAttempt: SttStartAttempt;
  /** 中文：归一化 Provider 事件的公共交付回调。 */
  onEvent: SttStreamingSessionRuntimeOptions['onEvent'];
  /** 中文：把同一份音频交给公共音频证据捕获。 */
  onAudioChunk: SttStreamingSessionRuntimeOptions['onAudioChunk'];
  /** 中文：报告与 Provider 请求相互独立的音频证据错误。 */
  onAudioEvidenceError: SttStreamingSessionRuntimeOptions['onAudioEvidenceError'];
  /** 中文：运行时失败、取消或超时时收口页面状态和证据资源。 */
  onTerminal: SttStreamingSessionRuntimeOptions['onTerminal'];
};

/** 中文：本地长识别启动参数，额外冻结语言配置和已解析的本地扩展。 */
type SttLocalLiveSessionStartInput = LiveSessionStartBase & {
  /** 中文：本地 Adapter 启动时消费的语言、设备和 VAD 配置快照。 */
  listenConfig: SttListenConfig;
  /** 中文：由相同冻结路由解析出的本地 Service 绑定。 */
  binding: SttLocalSessionControlBinding;
  /** 中文：本地执行只需要 Registry 和用量观察器，不涉及 Server 计费。 */
  registry: SttServiceResolver;
  /** 中文：跨能力用量观察器；本地能力不会伪造计费数据。 */
  onUsageEvent?: AiCapabilityUsageObserver;
};

/** 中文：云端长连接启动参数，显式携带公共 Server 鉴权和计费配置。 */
type SttStreamingLiveSessionStartInput = LiveSessionStartBase & {
  /** 中文：本次云端会话启动时冻结的识别语言。 */
  language?: string;
  /** 中文：云端 Adapter 仅通过运行时 Registry 按冻结路由解析。 */
  registry: SttServiceResolver;
  /** 中文：云端长会话预扣、上报与结算使用的公共控制面快照。 */
  serverExecutionOptions: SttServerExecutionOptions;
  /** 中文：跨能力用量观察器；计费语义仍由公共会话执行层负责。 */
  onUsageEvent?: AiCapabilityUsageObserver;
};

/** 中文：实时会话控制器唯一需要的服务注册依赖。 */
type SttLiveSessionControllerOptions = {
  /** 中文：按设置层冻结的 Provider + Service 路由解析本地会话能力。 */
  providerRegistry: SttServiceResolver;
};

/**
 * 管理本地及云端实时 STT 会话的创建、启动、停止和会话扩展。
 * 路由选择、音频准备、按次识别与证据捕获仍由外层 API 协调器负责。
 */
export const createSttLiveSessionController = (
  /** 中文：本地会话协议从应用装配时注入的统一 Registry 中解析。 */
  options: SttLiveSessionControllerOptions
) => {
  let activeSession: ActiveLiveSession | null = null;

  const resolveLocalBinding = (
    /** 中文：当前设置层选择的冻结路由；非 local 来源不能解析本地会话。 */
    route?: SttCapabilityRoute<string> | null
  ): SttLocalSessionControlBinding | null => {
    if (!route || route.source !== 'local') {
      return null;
    }
    const service = options.providerRegistry.resolve({
      providerId: route.providerId,
      serviceId: route.serviceId,
    });
    if (
      service.executionKind !== 'local_session' ||
      !service.supportedSources.includes('local') ||
      !service.sessionAdapter
    ) {
      return null;
    }
    return {
      ...(service.sessionExtensions
        ? { extensions: service.sessionExtensions }
        : {}),
    };
  };

  const startRuntime = async (
    /** 中文：实时公共 Session 的形态和启动运行时参数。 */
    input:
      | {
          /** 中文：此会话使用本地 Service 及其可选运行时扩展。 */
          kind: 'local';
          /** 中文：启动时验证过的本地 Service 配置/设备扩展。 */
          binding: SttLocalSessionControlBinding;
          /** 中文：已组装的公共长会话运行时请求。 */
          runtimeOptions: SttStreamingSessionRuntimeOptions;
          /** 中文：与当前运行时启动绑定的取消状态。 */
          startAttempt: SttStartAttempt;
        }
      | {
          /** 中文：此会话使用云端 streaming Service。 */
          kind: 'streaming';
          /** 中文：已组装的公共长会话运行时请求。 */
          runtimeOptions: SttStreamingSessionRuntimeOptions;
          /** 中文：与当前运行时启动绑定的取消状态。 */
          startAttempt: SttStartAttempt;
        }
  ): Promise<void> => {
    const token = {};
    const runtime = createSttStreamingSessionRuntime({
      ...input.runtimeOptions,
      /** 中文：终态先释放控制器的活动引用，再通知外层清理页面与公共证据。 */
      onTerminal: async reason => {
        if (activeSession?.token !== token) {
          return;
        }
        activeSession = null;
        await input.runtimeOptions.onTerminal?.(reason);
      },
    });
    const active: ActiveLiveSession =
      input.kind === 'local'
        ? { kind: 'local', runtime, token, binding: input.binding }
        : { kind: 'streaming', runtime, token };
    activeSession = active;
    try {
      await waitForSttStartAttempt(input.startAttempt, runtime.start());
      if (activeSession !== active || !runtime.isActive()) {
        throw new DOMException('STT session stopped', 'AbortError');
      }
    } catch (error) {
      if (activeSession === active) {
        activeSession = null;
      }
      await runtime.cancel().catch(() => undefined);
      throw error;
    }
  };

  return {
    resolveLocalBinding,
    startLocalSession: async (
      /** 中文：本地连续识别使用的音频、冻结路由、语言和生命周期回调。 */
      input: SttLocalLiveSessionStartInput
    ): Promise<void> => {
      const route = createSttExecutionRoute(input.route, {
        language: input.listenConfig.language,
      });
      const sessionContext: SttSessionContext = Object.freeze({
        route,
        scopeKey: input.eventContext.scopeKey,
        generation: input.eventContext.sessionGeneration,
        sessionId: input.eventContext.sessionId,
      });
      const runtimeOptions: SttStreamingSessionRuntimeOptions = {
        audioInput: input.audioInput,
        audioConfig: input.audioConfig,
        request: {
          requestId: createClientTraceId(),
          scopeKey: sessionContext.scopeKey,
          sessionId: sessionContext.sessionId,
          mode: route.mode,
          route,
          sessionContext,
          listenConfig: input.listenConfig,
        },
        sessionContext,
        dependencies: {
          registry: input.registry,
          onUsageEvent: input.onUsageEvent,
        },
        onEvent: input.onEvent,
        onAudioChunk: input.onAudioChunk,
        onAudioEvidenceError: input.onAudioEvidenceError,
        onTerminal: input.onTerminal,
      };
      await startRuntime({
        kind: 'local',
        binding: input.binding,
        runtimeOptions,
        startAttempt: input.startAttempt,
      });
    },
    startStreamingSession: async (
      /** 中文：云端连续识别使用的音频、冻结路由和公共计费配置。 */
      input: SttStreamingLiveSessionStartInput
    ): Promise<void> => {
      const route = createSttExecutionRoute(input.route, {
        language: input.language,
      });
      const sessionContext: SttSessionContext = Object.freeze({
        route,
        scopeKey: input.eventContext.scopeKey,
        generation: input.eventContext.sessionGeneration,
        sessionId: input.eventContext.sessionId,
      });
      const runtimeOptions: SttStreamingSessionRuntimeOptions = {
        audioInput: input.audioInput,
        audioConfig: input.audioConfig,
        request: {
          requestId: createClientTraceId(),
          scopeKey: sessionContext.scopeKey,
          sessionId: sessionContext.sessionId,
          mode: route.mode,
          route,
        },
        sessionContext,
        dependencies: {
          registry: input.registry,
          onUsageEvent: input.onUsageEvent,
          serverExecutionOptions: input.serverExecutionOptions,
        },
        onEvent: input.onEvent,
        onAudioChunk: input.onAudioChunk,
        onAudioEvidenceError: input.onAudioEvidenceError,
        onTerminal: input.onTerminal,
      };
      await startRuntime({
        kind: 'streaming',
        runtimeOptions,
        startAttempt: input.startAttempt,
      });
    },
    hasActiveSession: () => activeSession !== null,
    clearActiveSession: () => {
      activeSession = null;
    },
    stopSession: async (
      /** 中文：启动未完成时取消 Provider；正常监听时等待公共 stop 及结果收尾。 */
      wasStarting: boolean,
      /** 中文：停止后封存公共录音证据，与实时识别结果保持同一生命周期。 */
      stopAudioEvidenceCapture: () => Promise<
        Awaited<ReturnType<AudioEvidenceCapture['stop']>>
      >
    ): Promise<Awaited<ReturnType<AudioEvidenceCapture['stop']>>> => {
      const active = activeSession;
      if (!active) {
        return null;
      }
      let audioSegment: Awaited<ReturnType<AudioEvidenceCapture['stop']>> =
        null;
      if (active.kind === 'local') {
        try {
          if (wasStarting) {
            await active.runtime.cancel();
          } else {
            await active.runtime.stop();
          }
          audioSegment = await stopAudioEvidenceCapture();
        } finally {
          if (activeSession === active) {
            activeSession = null;
          }
        }
      } else {
        try {
          await active.runtime.stop();
        } finally {
          audioSegment = await stopAudioEvidenceCapture();
          if (activeSession === active) {
            activeSession = null;
          }
        }
      }
      return audioSegment;
    },
    /** 中文：读取活动会话适配器的收尾能力，不根据服务名称猜测。 */
    canFinalizeCurrentTurn: (): boolean =>
      activeSession?.kind === 'streaming'
        ? activeSession.runtime.canFinalizeCurrentTurn()
        : activeSession?.kind === 'local' &&
          Boolean(activeSession.binding.extensions?.finalizeCurrentSegment),
    /** 中文：在公共采集边界获取已确认文本；缺少能力的服务必须明确拒绝。 */
    finalizeCurrentTurn: async (): Promise<SttFinalizedTurn> => {
      const current = activeSession;
      if (current?.kind === 'streaming') {
        const result = await current.runtime.finalizeCurrentTurn();
        if (activeSession?.token !== current.token)
          throw { code: 'conflict', reason: 'stt_session_changed' };
        return result;
      }
      if (
        current?.kind !== 'local' ||
        !current.binding.extensions?.finalizeCurrentSegment
      ) {
        throw {
          code: 'provider_not_configured',
          reason: 'stt_turn_finalization_unsupported',
        };
      }
      const finalize = current.binding.extensions.finalizeCurrentSegment;
      const text = await current.runtime.runAtAudioBoundary(finalize);
      if (activeSession?.token !== current.token)
        throw { code: 'conflict', reason: 'stt_session_changed' };
      return text;
    },
    rotateTranscriptSegmentAtSend: async () => {
      if (activeSession?.kind !== 'local') {
        return null;
      }
      return (
        (await activeSession.binding.extensions?.rotateTranscriptSegmentAtSend?.()) ??
        null
      );
    },
    updateConfig: async (
      /** 中文：当前本地会话允许热更新的识别配置。 */
      config: SttListenConfig,
      /** 中文：空闲时使用的设置页本地 Service 路由。 */
      route?: SttCapabilityRoute<string> | null
    ) => {
      const extensions =
        activeSession?.kind === 'local'
          ? activeSession.binding.extensions
          : resolveLocalBinding(route)?.extensions;
      await extensions?.updateConfig?.(config);
    },
    listInputDevices: async (
      /** 中文：设备枚举使用设置页冻结的本地 Service 路由。 */
      route?: SttCapabilityRoute<string> | null
    ): Promise<SttInputDevice[]> => {
      const extensions =
        activeSession?.kind === 'local'
          ? activeSession.binding.extensions
          : resolveLocalBinding(route)?.extensions;
      return (await extensions?.listInputDevices?.()) ?? [];
    },
  };
};
