import type { LocalModelReference } from 'shared/localModels/types';
import type { PermissionId } from 'shared/permissions/types';
// STT provider capability matrix for mode-aware runtime and UI behavior.
import type { SttProviderId, SttSessionMode } from './types';

/** 中文：STT 服务底层采用的公共执行形态。 */
export type SttServiceExecutionKind = 'unary' | 'streaming' | 'local_session';

/** 中文：Server STT 服务实际采用的计量粒度。 */
export type SttServerBillingKind =
  | 'per_request'
  | 'per_session_duration'
  | null;

/** 中文：已保存音频交给 Provider 时使用公共音频链还是厂商原生文件接口。 */
export type SttStoredAudioExecutionKind = 'common_audio' | 'provider_native';

/** 中文：保存音频执行形态及其独立的 Server 计费粒度。 */
export type SttStoredAudioCapability = {
  /** 中文：公共音频输入或 Provider 原生文件协议。 */
  executionKind: SttStoredAudioExecutionKind;
  /** 中文：保存音频请求的 Server 计费粒度；本地/BYOK 为 null。 */
  serverBillingKind: SttServerBillingKind;
};

/** 中文：Provider Service 需要的凭据字段；设置层只按声明收集和检查字段。 */
export type SttCredentialSchema = {
  /** 中文：该 Service 调用前必须存在的凭据字段。 */
  requiredFields: readonly string[];
  /** 中文：该 Service 可选的凭据字段；缺失时由 Adapter 决定是否可用。 */
  optionalFields: readonly string[];
};

/** 中文：Service 凭据验证策略；协议验证仍由对应 Adapter 完成。 */
export type SttCredentialValidationStrategy = 'local' | 'adapter';

/** 中文：凭据由哪一层负责保存；避免验证器重复写入 AI 自身的凭据仓。 */
export type SttCredentialStorage = 'secure' | 'external' | 'none';

/** 中文：STT 采集能力如何组合 Service 声明权限与输入设备权限。 */
export type SttCapturePermissionPolicy =
  | 'declared_only'
  | 'declared_plus_input';

/** 中文：Service 路由解析失败时区分“不可用”和“配置歧义”。 */
export type SttServiceCapabilityResolutionErrorCode =
  | 'unsupported_service'
  | 'ambiguous_service';

/** 中文：设置路由边界向上层暴露的稳定 Service 解析错误。 */
export class SttServiceCapabilityResolutionError extends Error {
  /** 中文：稳定错误码；上层不得通过错误文案判断分支。 */
  public readonly code: SttServiceCapabilityResolutionErrorCode;
  /** 中文：发生 Service 解析问题的 Provider 标识。 */
  public readonly providerId: string;

  constructor(
    /** 中文：本次解析失败属于不可用还是配置歧义。 */
    code: SttServiceCapabilityResolutionErrorCode,
    /** 中文：本次解析所针对的 Provider 标识。 */
    providerId: string,
    /** 中文：供日志和诊断使用的人类可读错误信息。 */
    message: string
  ) {
    super(message);
    this.name = 'SttServiceCapabilityResolutionError';
    this.code = code;
    this.providerId = providerId;
  }
}

/** 中文：设置层选择 STT Service 时允许使用的资源来源。 */
export type SttCapabilitySource = 'local' | 'byok' | 'server';

/** 中文：Provider 下单项 STT 服务的能力和限制描述。 */
export type SttServiceCapability = {
  /** 中文：Provider 内具体 STT 服务的稳定标识。 */
  serviceId: string;
  /** 中文：本地服务对应的模型资源身份与精确版本。 */
  resource?: LocalModelReference;
  /** 中文：运行时 Registry 使用的稳定 Service 绑定键；缺省为 providerId:serviceId。 */
  runtimeBindingKey?: string;
  /** 中文：设置页展示的服务名称；缺省时由 UI 使用稳定 serviceId 兜底。 */
  displayName?: string;
  /** 中文：运行时适配器是否必须在当前装配中提供；未声明时默认为必需。 */
  runtimeBinding?: 'required' | 'optional';
  /** 中文：服务对应的单次、长连接或本地会话形态。 */
  executionKind: SttServiceExecutionKind;
  /** 中文：服务允许使用的 local、BYOK、Server 来源。 */
  supportedSources: readonly ('local' | 'byok' | 'server')[];
  /** 中文：该 Service 的凭据字段声明；不把厂商字段判断写进公共验证器。 */
  credentialSchema?: SttCredentialSchema;
  /** 中文：设置层是否需要调用 Service Adapter 完成协议验证。 */
  credentialValidationStrategy?: SttCredentialValidationStrategy;
  /** 中文：验证成功后由安全凭据仓、外部能力域或无需保存负责。 */
  credentialStorage?: SttCredentialStorage;
  /** 中文：服务支持的音频调度模式。 */
  supportedModes: readonly SttSessionMode[];
  /** 中文：启动该 Service 前必须满足的系统权限；Provider 名称不得隐式补充权限。 */
  requiredPermissions?: readonly PermissionId[];
  /** 中文：是否在 Service 声明之外，根据音频输入设备补充麦克风或屏幕权限。 */
  capturePermissionPolicy?: SttCapturePermissionPolicy;
  /** 中文：Server 服务按请求或按会话时长计费；非 Server 服务为 null。 */
  serverBillingKind: SttServerBillingKind;
  /** 中文：保存音频的独立执行形态和计费声明。 */
  storedAudio: SttStoredAudioCapability;
  /** 中文：Provider 返回的 partial/final 文本累计语义。 */
  textNormalization: {
    /** 中文：partial 文本是否包含本次请求之前的完整文本。 */
    partialTextIsCumulative: boolean;
    /** 中文：final 文本是否包含本次请求之前的完整文本。 */
    finalTextIsCumulative: boolean;
  };
  /** 中文：单次请求允许的最大音频字节数。 */
  maxAudioBytes?: number;
  /** 中文：单次请求允许使用的最大窗口时长。 */
  maxWindowSec?: number;
};

export type SttProviderCapability = {
  /** 中文：该 Provider 在 fallback、诊断和设置提示中的统一展示名称。 */
  displayName: string;
  /** 中文：设置层首次初始化该 Provider 时写入的 Service；请求运行时不得读取此字段猜选。 */
  initialServiceId?: string;
  /** 中文：该 Provider 下可独立选择的 Service 能力列表。 */
  services: readonly SttServiceCapability[];
};

const CORE_STT_PROVIDER_CAPABILITIES: Record<
  Exclude<SttProviderId, 'aliyun-stt-mock'>,
  SttProviderCapability
> = {
  'local-sherpa-onnx': {
    /** 中文：随桌面应用发布的本地模型统一展示名称。 */
    displayName: 'sherpa-onnx（本地）',
    /** 中文：本地 Provider 只有一个 Service，设置初始化直接冻结它。 */
    initialServiceId: 'streaming-zipformer-zh-int8',
    services: [
      {
        /** 中文：首个内置中文流式模型的稳定服务标识。 */
        serviceId: 'streaming-zipformer-zh-int8',
        /** 中文：设置选择门禁与模型管理共用该本地资源引用。 */
        resource: {
          modelId: 'local-sherpa-onnx',
          version: '2025-06-30',
        },
        /** 中文：运行时 Registry 与设置目录共享的稳定复合键。 */
        runtimeBindingKey: 'local-sherpa-onnx:streaming-zipformer-zh-int8',
        /** 中文：运行时 Adapter 在桌面装配阶段注入；没有注入时不进入执行 Registry。 */
        runtimeBinding: 'optional',
        /** 中文：本地模型不读取用户凭据。 */
        credentialSchema: { requiredFields: [], optionalFields: [] },
        /** 中文：本地能力通过运行时装配确认，不调用云端凭据校验。 */
        credentialValidationStrategy: 'local',
        /** 中文：本地能力不保存凭据。 */
        credentialStorage: 'none',
        /** 中文：本地模型以持续会话方式接收公共 AudioChunk。 */
        executionKind: 'local_session',
        /** 中文：模型不读取 Server 或 BYOK 凭证，只支持本地音频来源。 */
        supportedSources: ['local'],
        /** 中文：本地模型只支持长占用连续识别。 */
        supportedModes: ['continuous_stream'],
        /** 中文：模型本身不要求 macOS 专属语音权限，权限由公共 Audio Source 声明。 */
        requiredPermissions: [],
        /** 中文：麦克风、系统音频等来源权限由公共采集能力补充。 */
        capturePermissionPolicy: 'declared_plus_input',
        /** 中文：本地执行不进入 Server 计费链。 */
        serverBillingKind: null,
        /** 中文：本地模型保存音频复用公共 PCM/Session 链。 */
        storedAudio: {
          executionKind: 'common_audio',
          serverBillingKind: null,
        },
        /** 中文：流式模型通常返回累计快照，Adapter 将其归一化为公共事件语义。 */
        textNormalization: {
          partialTextIsCumulative: true,
          finalTextIsCumulative: true,
        },
      },
    ],
  },
  macos: {
    /** 中文：macOS 原生语音能力的统一展示名称。 */
    displayName: 'macOS Speech',
    /** 中文：macOS Provider 只有一个 Service，设置初始化直接冻结它。 */
    initialServiceId: 'macos-native',
    services: [
      {
        /** 中文：macOS 原生语音识别服务。 */
        serviceId: 'macos-native',
        /** 中文：运行时 Registry 与设置目录共享的稳定复合键。 */
        runtimeBindingKey: 'macos:macos-native',
        /** 中文：macOS 绑定由桌面运行时按平台注入，默认 Registry 可暂不提供。 */
        runtimeBinding: 'optional',
        /** 中文：macOS 原生服务不读取用户凭据。 */
        credentialSchema: { requiredFields: [], optionalFields: [] },
        /** 中文：macOS 能力通过本机权限和运行时装配确认。 */
        credentialValidationStrategy: 'local',
        /** 中文：macOS 能力不保存云端凭据。 */
        credentialStorage: 'none',
        /** 中文：macOS 服务由本地会话适配器驱动。 */
        executionKind: 'local_session',
        /** 中文：macOS 服务只允许本地来源。 */
        supportedSources: ['local'],
        /** 中文：macOS 服务使用持续识别模式。 */
        supportedModes: ['continuous_stream'],
        /** 中文：Speech Provider 自身只声明 macOS 语音识别权限。 */
        requiredPermissions: ['speech'],
        /** 中文：麦克风或系统音频权限由公共 Audio Source 声明补充。 */
        capturePermissionPolicy: 'declared_plus_input',
        /** 中文：本地服务不进入 Server 计费。 */
        serverBillingKind: null,
        /** 中文：macOS 文件识别使用原生 URL 协议，但仍是本地执行。 */
        storedAudio: {
          executionKind: 'provider_native',
          serverBillingKind: null,
        },
        /** 中文：macOS Adapter 已将累计快照投影为公共增量语义。 */
        textNormalization: {
          partialTextIsCumulative: false,
          finalTextIsCumulative: false,
        },
      },
    ],
  },
  openai: {
    /** 中文：OpenAI Whisper STT 的统一展示名称。 */
    displayName: 'OpenAI Whisper',
    /** 中文：OpenAI 当前只有一个窗口 Service，设置初始化直接冻结它。 */
    initialServiceId: 'openai-window',
    services: [
      {
        /** 中文：OpenAI 当前客户端窗口转写服务。 */
        serviceId: 'openai-window',
        /** 中文：运行时 Registry 与设置目录共享的稳定复合键。 */
        runtimeBindingKey: 'openai:openai-window',
        /** 中文：运行 OpenAI BYOK 需要 API Key。 */
        credentialSchema: { requiredFields: ['apiKey'], optionalFields: [] },
        /** 中文：OpenAI 当前设置流程用已有 AI 凭据确认，不重复调用 STT 网络校验。 */
        credentialValidationStrategy: 'local',
        /** 中文：OpenAI API Key 由 AI Provider 凭据流程负责保存。 */
        credentialStorage: 'external',
        /** 中文：当前实现按音频窗口发起单次请求。 */
        executionKind: 'unary',
        /** 中文：OpenAI 当前服务只允许 BYOK 来源。 */
        supportedSources: ['byok'],
        /** 中文：窗口循环使用持续识别调度模式。 */
        supportedModes: ['continuous_stream'],
        /** 中文：OpenAI 不拥有采集权限，所需权限由 Audio Source 声明。 */
        requiredPermissions: [],
        /** 中文：麦克风、设备或系统音频权限由公共 Audio Source 补充。 */
        capturePermissionPolicy: 'declared_plus_input',
        /** 中文：当前 OpenAI 服务没有 Server 计费入口。 */
        serverBillingKind: null,
        /** 中文：OpenAI 文件输入当前复用公共 unary 音频链。 */
        storedAudio: {
          executionKind: 'common_audio',
          serverBillingKind: null,
        },
        /** 中文：OpenAI partial/final 采用当前 Provider 归一化语义。 */
        textNormalization: {
          partialTextIsCumulative: true,
          finalTextIsCumulative: true,
        },
      },
    ],
  },
  'tencent-asr': {
    /** 中文：Tencent ASR 的统一展示名称。 */
    displayName: 'Tencent ASR',
    /** 中文：沿用历史默认的一句话能力，但只作为设置初始化值。 */
    initialServiceId: 'tencent-sentence',
    services: [
      {
        /** 中文：Tencent 一句话句窗转写服务。 */
        serviceId: 'tencent-sentence',
        /** 中文：运行时 Registry 与设置目录共享的稳定复合键。 */
        runtimeBindingKey: 'tencent-asr:tencent-sentence',
        /** 中文：一句话识别需要 SecretId/SecretKey，AppID 对该接口可选。 */
        credentialSchema: {
          requiredFields: ['secretId', 'secretKey'],
          optionalFields: ['appId'],
        },
        /** 中文：一句话识别由 Tencent STT Adapter 做协议验证。 */
        credentialValidationStrategy: 'adapter',
        /** 中文：Tencent BYOK 凭据由 STT 安全存储流程保存一次。 */
        credentialStorage: 'secure',
        /** 中文：一句话识别能力卡片名称。 */
        displayName: '一句话识别',
        /** 中文：Tencent 当前实现按音频窗口发起单次请求。 */
        executionKind: 'unary',
        /** 中文：Tencent 服务允许 BYOK 和 Server 来源。 */
        supportedSources: ['byok', 'server'],
        /** 中文：Tencent 服务使用句窗提交调度模式。 */
        supportedModes: ['sentence_window_commit'],
        /** 中文：Tencent 不拥有采集权限，所需权限由 Audio Source 声明。 */
        requiredPermissions: [],
        /** 中文：麦克风、设备或系统音频权限由公共 Audio Source 补充。 */
        capturePermissionPolicy: 'declared_plus_input',
        /** 中文：Server 侧按每次句窗请求计费。 */
        serverBillingKind: 'per_request',
        /** 中文：Tencent 保存音频默认复用公共 unary 文件输入；厂商文件接口可独立声明。 */
        storedAudio: {
          executionKind: 'common_audio',
          serverBillingKind: 'per_request',
        },
        /** 中文：Tencent partial/final 采用当前 Provider 归一化语义。 */
        textNormalization: {
          partialTextIsCumulative: true,
          finalTextIsCumulative: false,
        },
        /** 中文：沿用 Tencent 单次请求的音频字节限制。 */
        maxAudioBytes: 3 * 1024 * 1024,
        /** 中文：沿用 Tencent 单次请求的窗口时长限制。 */
        maxWindowSec: 60,
      },
      {
        /** 中文：Tencent 实时 WebSocket 长连接服务。 */
        serviceId: 'tencent-realtime',
        /** 中文：运行时 Registry 与设置目录共享的稳定复合键。 */
        runtimeBindingKey: 'tencent-asr:tencent-realtime',
        /** 中文：持续识别需要 AppID、SecretId 和 SecretKey。 */
        credentialSchema: {
          requiredFields: ['appId', 'secretId', 'secretKey'],
          optionalFields: [],
        },
        /** 中文：持续识别由 Tencent 实时 Adapter 做协议验证。 */
        credentialValidationStrategy: 'adapter',
        /** 中文：Tencent BYOK 凭据与一句话 Service 共享同一安全档案。 */
        credentialStorage: 'secure',
        /** 中文：长时连续识别能力卡片名称。 */
        displayName: '持续识别',
        /** 中文：实时服务由公共 streaming 会话执行器驱动。 */
        executionKind: 'streaming',
        /** 中文：Tencent 实时服务允许 BYOK 和 Server 两种资源来源。 */
        supportedSources: ['byok', 'server'],
        /** 中文：实时服务持续接收公共音频分片。 */
        supportedModes: ['continuous_stream'],
        /** 中文：Tencent 不拥有桌面采集权限，权限由公共 Audio Source 声明。 */
        requiredPermissions: [],
        /** 中文：实际输入设备权限仍由公共采集能力补充。 */
        capturePermissionPolicy: 'declared_plus_input',
        /** 中文：Server 实时服务按会话识别时长计费。 */
        serverBillingKind: 'per_session_duration',
        /** 中文：保存音频继续进入公共音频输入和公共长会话链。 */
        storedAudio: {
          executionKind: 'common_audio',
          serverBillingKind: 'per_session_duration',
        },
        /** 中文：每一条 Tencent 结果只覆盖当前分段，跨句累计由公共会话处理。 */
        textNormalization: {
          partialTextIsCumulative: false,
          finalTextIsCumulative: false,
        },
      },
    ],
  },
};

/** 中文：仅开发和测试环境用于验证云端长连接及计费链的 Mock 能力。 */
const DEV_MOCK_STT_PROVIDER_CAPABILITY: SttProviderCapability = {
  /** 中文：开发 Mock 在设置、诊断和测试中的展示名称。 */
  displayName: 'DashScope STT Mock',
  /** 中文：开发 Mock 只有一个 Service，设置初始化直接冻结它。 */
  initialServiceId: 'aliyun-streaming-mock',
  services: [
    {
      /** 中文：开发 Mock 的云端长连接 Service 标识。 */
      serviceId: 'aliyun-streaming-mock',
      /** 中文：运行时 Registry 与设置目录共享的稳定复合键。 */
      runtimeBindingKey: 'aliyun-stt-mock:aliyun-streaming-mock',
      /** 中文：Mock 不读取用户凭据。 */
      credentialSchema: { requiredFields: [], optionalFields: [] },
      /** 中文：Mock 的可用性由开发运行时装配确认。 */
      credentialValidationStrategy: 'local',
      /** 中文：Mock 不保存用户凭据。 */
      credentialStorage: 'none',
      /** 中文：开发 Mock 只在开发/测试装配根注入运行时实现。 */
      runtimeBinding: 'optional',
      /** 中文：Mock Service 使用公共 streaming 会话执行形态。 */
      executionKind: 'streaming',
      /** 中文：Mock Service 只允许平台 Server 来源。 */
      supportedSources: ['server'],
      /** 中文：Mock Service 模拟持续音频输入模式。 */
      supportedModes: ['continuous_stream'],
      /** 中文：Mock 不拥有采集权限，所需权限由 Audio Source 声明。 */
      requiredPermissions: [],
      /** 中文：Mock 与真实云端采集一样按输入方式补充来源权限。 */
      capturePermissionPolicy: 'declared_plus_input',
      /** 中文：Mock Service 按长会话时长进入 Server 计费。 */
      serverBillingKind: 'per_session_duration',
      /** 中文：开发 Mock 的保存音频复用公共长会话输入和时长计费。 */
      storedAudio: {
        executionKind: 'common_audio',
        serverBillingKind: 'per_session_duration',
      },
      /** 中文：Mock partial/final 事件按累计文本语义归一化。 */
      textNormalization: {
        partialTextIsCumulative: true,
        finalTextIsCumulative: true,
      },
    },
  ],
};

/** 中文：开发宿主及显式启用的签名开发包共享同一个 Mock 能力开关。 */
export const DEV_STT_MOCK_ENABLED =
  import.meta.env.MODE !== 'production' ||
  process.env.ENABLE_DEV_STT_MOCK === '1';

/** 中文：正式生产构建默认不声明开发 Mock。 */
export const STT_PROVIDER_CAPABILITIES: Record<string, SttProviderCapability> =
  {
    ...CORE_STT_PROVIDER_CAPABILITIES,
    ...(DEV_STT_MOCK_ENABLED
      ? { 'aliyun-stt-mock': DEV_MOCK_STT_PROVIDER_CAPABILITY }
      : {}),
  };

/**
 * 判断认证目录中的 Provider 是否声明了 Server STT 能力。
 *
 * Server 目录是运行时能力来源；开发 mock 或未来新增 Provider 都应
 * 由自己的能力声明参与目录同步。
 */
export const isSttServerManagedProviderId = (
  /** 中文：认证目录返回的 Provider 标识，可能尚未通过类型收窄。 */
  providerId: string
): providerId is SttProviderId => {
  const normalizedProviderId = providerId.trim().toLowerCase();
  const capability =
    STT_PROVIDER_CAPABILITIES[normalizedProviderId as SttProviderId];
  return Boolean(
    capability?.services.some(service =>
      service.supportedSources.includes('server')
    )
  );
};

/**
 * 判断设置层冻结的 Provider/source 是否属于已声明能力。
 * 未声明的组合不得生成可执行路由，避免执行层再猜测来源。
 */
export const isSttSourceSupported = (
  /** 中文：设置页选中的 STT Provider；运行时目录可能暂时仍是字符串。 */
  providerId: SttProviderId | string,
  /** 中文：本次请求使用的 local、BYOK 或 Server 来源。 */
  source: 'local' | 'byok' | 'server'
): boolean =>
  STT_PROVIDER_CAPABILITIES[providerId as SttProviderId]?.services.some(
    service => service.supportedSources.includes(source)
  ) ?? false;

/**
 * 判断 Provider 是否只能使用本地来源。
 *
 * 设置迁移、Provider 切换和重新验证必须共享这个判断，不能各自按
 * Provider 名称维护特判，否则新增本地模型时会再次产生失效来源。
 */
export const isSttLocalOnlyProvider = (
  /** 中文：待判断的 STT Provider 标识。 */
  providerId: SttProviderId | string
): boolean =>
  isSttSourceSupported(providerId, 'local') &&
  !isSttSourceSupported(providerId, 'byok') &&
  !isSttSourceSupported(providerId, 'server');

export const getSttProviderCapability = (
  /** 中文：设置层在请求开始时冻结的 Provider 标识。 */
  providerId: SttProviderId
): SttProviderCapability => {
  const capability = STT_PROVIDER_CAPABILITIES[providerId];
  if (!capability) {
    throw new SttServiceCapabilityResolutionError(
      'unsupported_service',
      providerId,
      `Unsupported STT provider: ${providerId}`
    );
  }
  return capability;
};

/** 中文：返回设置层首次初始化时应持久化的 Service，不参与请求运行时路由兜底。 */
export const getSttInitialServiceId = (
  /** 中文：待初始化的 STT Provider 标识。 */
  providerId: string
): string | null => {
  const capability = STT_PROVIDER_CAPABILITIES[providerId.trim().toLowerCase()];
  if (!capability) {
    return null;
  }
  const declaredInitialService = capability.initialServiceId?.trim();
  if (
    declaredInitialService &&
    capability.services.some(
      service => service.serviceId === declaredInitialService
    )
  ) {
    return declaredInitialService;
  }
  // 中文：单 Service Provider 无需维护额外配置；多 Service 必须由设置动作明确选择。
  return capability.services.length === 1
    ? (capability.services[0]?.serviceId ?? null)
    : null;
};

/**
 * 中文：Route 对应的最小服务引用；只用于读取非敏感的展示能力。
 *
 * 这里不接收设置 Store，也不接收 Provider 配置，避免展示层重新参与选择。
 */
export type SttServiceRouteReference = Readonly<{
  /** 中文：Route 已冻结的 Provider 标识。 */
  providerId: string;
  /** 中文：Route 已冻结的 Service 标识。 */
  serviceId: string;
}>;

/**
 * 中文：按冻结 Route 读取具体 Service 能力。
 *
 * 找不到能力时返回 null；调用方应将其视为当前能力不可展示，而不是猜测
 * Provider 的默认 Service。
 */
export const getSttServiceCapabilityForRoute = (
  /** 中文：只包含 Provider 和 Service 身份的冻结路由引用。 */
  route: SttServiceRouteReference | null | undefined
): SttServiceCapability | null => {
  if (!route) {
    return null;
  }
  const providerId = route.providerId.trim().toLowerCase();
  const serviceId = route.serviceId.trim().toLowerCase();
  const capability = STT_PROVIDER_CAPABILITIES[providerId];
  return (
    capability?.services.find(
      service => service.serviceId.trim().toLowerCase() === serviceId
    ) ?? null
  );
};

/**
 * 中文：返回 Service 在运行时 Registry 可用性目录中的稳定绑定键。
 *
 * 该键由能力声明集中定义；没有显式别名时统一使用 Provider + Service，
 * 调用方不得再次自行拼接，避免设置目录和 Route Factory 的身份漂移。
 */
export const getSttServiceRuntimeBindingKey = (
  /** 中文：Service 所属的 Provider 标识。 */
  providerId: string,
  /** 中文：需要生成运行时绑定键的 Service 能力声明。 */
  service: Pick<SttServiceCapability, 'serviceId' | 'runtimeBindingKey'>
): string => {
  const normalizedProviderId = providerId.trim().toLowerCase();
  const normalizedServiceId = service.serviceId.trim().toLowerCase();
  const canonicalKey = `${normalizedProviderId}:${normalizedServiceId}`;
  const declaredKey = service.runtimeBindingKey?.trim().toLowerCase();
  return declaredKey === canonicalKey ? declaredKey : canonicalKey;
};

/** 中文：按 Provider 和 Service 标识取得具体 STT 服务能力。 */
export const getSttServiceCapability = (
  /** 中文：服务归属的 Provider 标识。 */
  providerId: SttProviderId,
  /** 中文：Provider 下具体服务的稳定标识。 */
  serviceId: string
): SttServiceCapability => {
  const service = getSttServiceCapabilityForRoute({ providerId, serviceId });
  if (!service) {
    throw new SttServiceCapabilityResolutionError(
      'unsupported_service',
      providerId,
      `Unsupported STT service: ${providerId}:${serviceId}`
    );
  }
  return service;
};

/**
 * 中文：返回一个 Provider 多个 BYOK Service 共同需要恢复的字段。
 *
 * 同一套凭据可能同时服务多个 Service；只有每个 Service 都需要的字段
 * 才能在不误把可选字段当必填字段的前提下统一恢复。
 */
export const getSttCredentialRestoreFields = (
  /** 中文：需要从安全存储恢复凭据的 STT Provider。 */
  providerId: SttProviderId | string,
  /** 中文：正式 Binding 选中的 Service；传入时只返回该服务必需字段。 */
  serviceId?: string
): string[] => {
  const capability = STT_PROVIDER_CAPABILITIES[providerId.trim().toLowerCase()];
  const byokServices = capability?.services.filter(service =>
    service.supportedSources.includes('byok')
  );
  if (!byokServices?.length) {
    return [];
  }
  if (serviceId) {
    return [
      ...(byokServices.find(service => service.serviceId === serviceId)
        ?.credentialSchema?.requiredFields ?? []),
    ];
  }
  const firstRequired = byokServices[0]?.credentialSchema?.requiredFields ?? [];
  return firstRequired.filter(field =>
    byokServices.every(service =>
      service.credentialSchema?.requiredFields.includes(field)
    )
  );
};

/** 中文：按能力条件过滤 Service；只用于设置校验和凭证验证，不参与运行时路由猜选。 */
export const findSttServiceCapability = (
  /** 中文：设置层当前选定的 STT Provider。 */
  providerId: SttProviderId,
  /** 中文：可选的底层执行形态过滤条件。 */
  executionKind?: SttServiceExecutionKind,
  /** 中文：业务本次需要的音频调度模式；用于进一步校验 Service。 */
  mode?: SttSessionMode,
  /** 中文：本次凭证或设置校验要使用的 local、BYOK 或 Server 来源。 */
  source?: SttCapabilitySource
): SttServiceCapability => {
  const services = getSttProviderCapability(providerId).services;
  const matches = services.filter(
    item =>
      (!executionKind || item.executionKind === executionKind) &&
      (!mode || item.supportedModes.includes(mode)) &&
      (!source || item.supportedSources.includes(source))
  );
  if (matches.length === 1) {
    return matches[0];
  }
  if (matches.length > 1) {
    throw new SttServiceCapabilityResolutionError(
      'ambiguous_service',
      providerId,
      `STT provider has ambiguous execution shape: ${providerId}:${executionKind ?? 'any'}:${mode ?? 'any'}:${source ?? 'any'}`
    );
  }

  throw new SttServiceCapabilityResolutionError(
    'unsupported_service',
    providerId,
    `STT provider does not support execution shape: ${providerId}:${executionKind ?? 'any'}:${mode ?? 'any'}:${source ?? 'any'}`
  );
};
