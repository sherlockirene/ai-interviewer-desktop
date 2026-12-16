import {
  createTencentServerExecution,
  createTencentServerSessionFactory,
} from 'preload/stt/controlPlane/lifecycle';
import type { SttServerExecutionOptions } from './sttExecutionTypes';
import { createOpenAiSttAdapter } from './openAiSttAdapter';
import { createTencentRealtimeSttStreamingAdapter } from './tencentRealtimeSttAdapter';
import type {
  SttLocalSessionBinding,
  SttStoredAudioProviderAdapter,
} from './sttProviderAdapter';
import type {
  SttProviderRuntimeRegistration,
  SttServiceRuntimeRegistration,
  SttStoredAudioServerExecutionFactory,
} from './sttProviderRegistry';
import { createTencentSttAdapter } from './tencentSttAdapter';

/** 中文：内置本地 Session Service 的运行时依赖；只在桌面运行时装配。 */
export type LocalSttRuntimeRegistrationOptions = {
  /** 中文：本地长会话及其可选平台扩展。 */
  sessionBinding?: SttLocalSessionBinding;
  /** 中文：本地 Provider 可选的原生保存音频协议适配器。 */
  storedAudioAdapter?: SttStoredAudioProviderAdapter;
  /** 中文：Provider 原生保存音频的 Server 计费/控制面工厂。 */
  storedAudioServerExecutionFactory?: SttStoredAudioServerExecutionFactory;
};

/** 中文：运行时装配根可追加的 Provider 注册描述。 */
export type BuiltinSttRuntimeRegistrationOptions = {
  /** 中文：macOS 原生 Service 的本地会话绑定。 */
  macos?: LocalSttRuntimeRegistrationOptions;
  /** 中文：随包 sherpa-onnx 本地模型 Service 的会话绑定。 */
  localSherpaOnnx?: LocalSttRuntimeRegistrationOptions;
  /** 中文：开发 Mock 或未来能力追加的完整 Provider 注册描述。 */
  additional?: readonly SttProviderRuntimeRegistration[];
  /** 中文：Tencent Server 长会话使用的公共控制面装配参数。 */
  serverExecutionOptions?: SttServerExecutionOptions;
};

/** 中文：测试和未创建 Preload API 时使用的非生产默认计费参数。 */
const DEFAULT_SERVER_EXECUTION_OPTIONS: SttServerExecutionOptions = {
  /** 中文：真实 Preload 会由装配根覆盖为后端地址。 */
  reserveApiBaseUrl: '',
  /** 中文：未提供精确价格时的最小预留额度。 */
  reserveAmount: 60,
  /** 中文：长会话控制面预留有效期，单位为秒。 */
  reserveExpiresInSeconds: 300,
};

/** 中文：创建内置云端 Provider 的 Service 级运行时注册描述。 */
const createCoreRegistrations =
  (options: {
    /** 中文：Tencent 长会话的控制面配置快照。 */
    serverExecutionOptions?: SttServerExecutionOptions;
  } = {}): readonly SttProviderRuntimeRegistration[] => [
    {
      /** 中文：OpenAI Provider 的稳定运行时标识。 */
      providerId: 'openai',
      entry: {
        services: [
          {
            /** 中文：OpenAI 当前窗口转写 Service 的稳定标识。 */
            serviceId: 'openai-window',
            /** 中文：OpenAI 的单次协议适配器。 */
            adapter: createOpenAiSttAdapter(),
          },
        ],
      },
    },
    {
      /** 中文：Tencent Provider 的稳定运行时标识。 */
      providerId: 'tencent-asr',
      entry: {
        services: [
          {
            /** 中文：Tencent 一句话转写 Service 的稳定标识。 */
            serviceId: 'tencent-sentence',
            /** 中文：Tencent 的单次协议适配器。 */
            adapter: createTencentSttAdapter(),
            /** 中文：Tencent Server 一句话的公共计费执行工厂。 */
            serverExecutionFactory: {
              /** 中文：Server 工厂归属的 Provider 标识。 */
              providerId: 'tencent-asr',
              /** 中文：为冻结请求创建 Tencent Server 公共执行依赖。 */
              create: createTencentServerExecution,
            },
          },
          {
            /** 中文：Tencent 实时长连接 Service 的稳定标识。 */
            serviceId: 'tencent-realtime',
            /** 中文：Tencent WebSocket 协议适配器，不包含计费编排。 */
            streamingAdapter: createTencentRealtimeSttStreamingAdapter(),
            /** 中文：Tencent 长会话使用统一 Server 计费工厂。 */
            serverSessionFactory: createTencentServerSessionFactory(
              options.serverExecutionOptions ?? DEFAULT_SERVER_EXECUTION_OPTIONS
            ),
          },
        ],
      },
    },
  ];

/** 中文：把本地会话绑定写入具体 Provider/Service，而不是公共 Registry 分支。 */
const createLocalSessionRegistration = (input: {
  /** 中文：本地 Provider 的稳定标识。 */
  providerId: string;
  /** 中文：本地 Provider 下的具体 Service 标识。 */
  serviceId: string;
  /** 中文：本地 Service 的运行时绑定。 */
  options: LocalSttRuntimeRegistrationOptions;
}): SttProviderRuntimeRegistration | null => {
  const { providerId, serviceId, options } = input;
  const service: SttServiceRuntimeRegistration = {
    /** 中文：本地 STT Service 的稳定标识。 */
    serviceId,
    ...(options.sessionBinding
      ? { sessionAdapter: options.sessionBinding }
      : {}),
    ...(options.storedAudioAdapter
      ? { storedAudioAdapter: options.storedAudioAdapter }
      : {}),
    ...(options.storedAudioServerExecutionFactory
      ? {
          storedAudioServerExecutionFactory:
            options.storedAudioServerExecutionFactory,
        }
      : {}),
  };
  if (!options.sessionBinding) {
    return null;
  }
  return {
    /** 中文：本地 Provider 的稳定运行时标识。 */
    providerId,
    entry: { services: [service] },
  };
};

/**
 * 中文：创建内置 Provider 的可组合运行时注册描述。
 *
 * Provider/Service 绑定在各自注册描述中声明；公共 Registry 不维护按
 * Provider ID 分派的中央表。新增 Provider 只需追加自己的注册描述。
 */
export const createBuiltinSttRuntimeRegistrations = (
  /** 中文：桌面、开发 Mock 和未来 Provider 的运行时装配依赖。 */
  options: BuiltinSttRuntimeRegistrationOptions = {}
): readonly SttProviderRuntimeRegistration[] => {
  const macosRegistration = options.macos
    ? createLocalSessionRegistration({
        /** 中文：macOS 原生 Provider 的稳定身份。 */
        providerId: 'macos',
        /** 中文：macOS 原生 Service 的稳定身份。 */
        serviceId: 'macos-native',
        options: options.macos,
      })
    : null;
  const localSherpaOnnxRegistration = options.localSherpaOnnx
    ? createLocalSessionRegistration({
        /** 中文：随包 sherpa-onnx Provider 的稳定身份。 */
        providerId: 'local-sherpa-onnx',
        /** 中文：随包中文流式模型 Service 的稳定身份。 */
        serviceId: 'streaming-zipformer-zh-int8',
        options: options.localSherpaOnnx,
      })
    : null;
  return [
    ...createCoreRegistrations({
      serverExecutionOptions: options.serverExecutionOptions,
    }),
    ...(macosRegistration ? [macosRegistration] : []),
    ...(localSherpaOnnxRegistration ? [localSherpaOnnxRegistration] : []),
    ...(options.additional ?? []),
  ];
};
