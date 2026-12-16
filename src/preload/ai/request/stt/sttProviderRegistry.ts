import type { AuthSessionStore } from 'preload/auth/session/authSessionStore';
import type { ControlPlaneRequestExecutor } from 'preload/controlPlane/client/controlPlaneTypes';
import {
  getSttServiceRuntimeBindingKey,
  type SttServiceCapability,
  type SttServiceExecutionKind,
} from 'shared/stt/providerCapabilities';
import type { SttFileTranscriptionResult } from 'shared/stt/fileTranscription';
import {
  type AiCapabilityProviderRegistration,
  type AiCapabilityRegistry,
  createAiCapabilityRegistry,
} from '../../core/capabilityProviderRegistry';
import type {
  SttExecutionRequest,
  SttExecutionSource,
  SttServerExecutionOptions,
  SttServerExecution,
} from './sttExecutionTypes';
import type {
  SttLocalSessionAdapter,
  SttLocalSessionBinding,
  SttLocalSessionEventProjector,
  SttLocalSessionExtensions,
  SttProviderAdapter,
  SttStoredAudioProviderAdapter,
  SttStreamingProviderAdapter,
} from './sttProviderAdapter';
import { validateSttServiceDefinition } from './sttServiceDefinitionValidator';

/**
 * 中文：Provider 下单项 STT 服务的统一注册描述。
 *
 * 服务标识、执行形态和运行时适配器必须在同一项中绑定，避免
 * “Provider 级适配器 + 运行时默认模式”再次形成第二条隐式路径。
 */
export type SttServiceDefinition = {
  /** 中文：服务归属的 Provider 标识。 */
  providerId: string;
  /** 中文：Provider 内具体 STT 服务的稳定标识。 */
  serviceId: string;
  /** 中文：服务对应的单次、长连接或本地会话形态。 */
  executionKind: SttServiceExecutionKind;
  /** 中文：服务允许使用的 local、BYOK、Server 来源。 */
  supportedSources: readonly SttExecutionSource[];
  /** 中文：Server 服务按请求或按会话时长计费；非 Server 服务为 null。 */
  serverBillingKind: SttServiceCapability['serverBillingKind'];
  /** 中文：服务使用的能力描述，包含模式、归一化和音频限制。 */
  capability: SttServiceCapability;
  /** 中文：单次协议适配器；流式和本地服务使用各自会话适配器。 */
  adapter?: SttProviderAdapter;
  /** 中文：长连接 Service 的公共会话适配器。 */
  streamingAdapter?: SttStreamingProviderAdapter;
  /** 中文：Server unary 只提供公共执行器使用的控制面依赖。 */
  serverExecutionFactory?: SttServerExecutionFactory;
  /** 中文：Server 长连接使用的一次会话级计费执行工厂。 */
  serverSessionFactory?: SttServerSessionFactory;
  /** 中文：本地或其他长时会话的通用生命周期适配器。 */
  sessionAdapter?: SttLocalSessionAdapter;
  /** 中文：本地 Service 在公共执行器之前的 Provider 事件投影。 */
  eventProjector?: SttLocalSessionEventProjector;
  /** 中文：本地 Service 可选的平台或录音扩展，不进入公共会话执行器。 */
  sessionExtensions?: SttLocalSessionExtensions;
  /** 中文：Provider 原生保存音频协议；只有 common_audio 才走公共文件输入。 */
  storedAudioAdapter?: SttStoredAudioProviderAdapter;
  /** 中文：Provider 原生保存音频的 Server 计费/控制面工厂。 */
  storedAudioServerExecutionFactory?: SttStoredAudioServerExecutionFactory;
};

/** 中文：单个 Provider Service 的运行时实现绑定；不包含能力元数据。 */
export type SttServiceRuntimeRegistration = {
  /** 中文：需要绑定实现的 Service 稳定标识。 */
  serviceId: string;
  /** 中文：单次 Service 的协议适配器。 */
  adapter?: SttProviderAdapter;
  /** 中文：长连接 Service 的协议适配器。 */
  streamingAdapter?: SttStreamingProviderAdapter;
  /** 中文：单次 Server Service 的公共计费/控制面工厂。 */
  serverExecutionFactory?: SttServerExecutionFactory;
  /** 中文：长连接 Server Service 的会话计费工厂。 */
  serverSessionFactory?: SttServerSessionFactory;
  /** 中文：本地 Service 的通用会话端口和可选平台扩展。 */
  sessionAdapter?: SttLocalSessionBinding;
  /** 中文：本地 Service 可选的 Provider 原生保存音频协议适配器。 */
  storedAudioAdapter?: SttStoredAudioProviderAdapter;
  /** 中文：Provider 原生保存音频的 Server 计费/控制面工厂。 */
  storedAudioServerExecutionFactory?: SttStoredAudioServerExecutionFactory;
};

/** 中文：STT Provider 的领域运行时实现入口；Service 绑定集中在 entry 内。 */
export type SttProviderRuntimeEntry = {
  /** 中文：该 Provider 下各 Service 的实现绑定列表。 */
  services: readonly SttServiceRuntimeRegistration[];
};

/** 中文：STT Provider 统一使用 providerId + entry 注册。 */
export type SttProviderRuntimeRegistration =
  AiCapabilityProviderRegistration<SttProviderRuntimeEntry>;

/** 中文：STT Registry 的复合查询；Provider 和 Service 共同决定执行能力。 */
export type SttServiceRegistryQuery = Readonly<{
  /** 中文：服务归属的 Provider 标识。 */
  providerId: string;
  /** 中文：Provider 下具体服务标识。 */
  serviceId: string;
}>;

/** 中文：STT Registry 统一提供域标识、列举、存在性和 Service 解析。 */
export type SttProviderRegistry = AiCapabilityRegistry<
  SttServiceRegistryQuery,
  string,
  SttServiceDefinition
>;

/** 中文：STT 下游依赖的最小解析端口，避免业务组件依赖 Registry 组装细节。 */
export type SttServiceResolver = Pick<SttProviderRegistry, 'resolve'>;

/**
 * 中文：Server unary 公共执行依赖的创建输入。
 *
 * 工厂只能创建控制面和计费描述，不能创建可绕过公共生命周期的客户端。
 */
export type SttServerUnaryExecutionInput = SttServerExecutionOptions & {
  /** 中文：包含音频和冻结 Provider 路由的公共 unary 请求。 */
  request: SttExecutionRequest;
};

/** 中文：Server unary 只创建公共计费执行依赖，不返回可执行客户端。 */
export type SttServerExecutionFactory = {
  /** 中文：该工厂负责的运行时 Provider 标识。 */
  providerId: string;
  /** 中文：根据冻结请求创建一次公共 Server 执行依赖。 */
  create: (input: SttServerUnaryExecutionInput) => SttServerExecution;
};

/**
 * 中文：Provider 原生保存音频的 Server 执行工厂。
 *
 * 文件协议只由 Adapter 负责，reserve、authorize、report、settle 仍由
 * 公共能力执行器统一完成；工厂只能提供公共控制面依赖。
 */
export type SttStoredAudioServerExecutionFactory = {
  /** 中文：该工厂负责的运行时 Provider 标识。 */
  providerId: string;
  /** 中文：根据冻结的保存音频请求创建公共 Server 执行依赖。 */
  create: (
    input: SttStoredAudioServerExecutionInput
  ) => SttServerExecution<SttFileTranscriptionResult>;
};

/** 中文：Provider 原生保存音频 Server 工厂的创建参数。 */
export type SttStoredAudioServerExecutionInput = {
  /** 中文：包含已关闭音频引用和冻结路由的保存音频请求。 */
  request: import('shared/stt/fileTranscription').SttFileTranscriptionRequest;
  /** 中文：Server 控制面认证会话。 */
  authStore?: AuthSessionStore;
  /** 中文：可替换的 Server 控制面请求执行器。 */
  controlPlaneClient?: ControlPlaneRequestExecutor;
  /** 中文：reserve、authorize、report、settle 使用的 API 地址。 */
  reserveApiBaseUrl: string;
  /** 中文：Server 预留失败时使用的兼容金额。 */
  reserveAmount: number;
  /** 中文：Server 预留的最长有效期，单位为秒。 */
  reserveExpiresInSeconds: number;
};

/**
 * 中文：Provider Service 的 Server 长连接执行工厂。
 *
 * 工厂只创建公共计费描述和控制面；Provider 协议仍由
 * `streamingAdapter` 负责，确保一次长会话只对应一次 Server 计费生命周期。
 */
export type SttServerSessionFactory = {
  /** 中文：该工厂负责的运行时 Provider 标识。 */
  providerId: string;
  /** 中文：根据冻结请求创建一次会话级 Server 执行依赖。 */
  create: (input: SttServerSessionExecutionInput) => SttServerExecution;
};

/** 中文：Server 长会话工厂的创建参数；请求和控制面参数保持同一冻结边界。 */
export type SttServerSessionExecutionInput = {
  /** 中文：包含音频占位和冻结 Provider 路由的公共长会话请求。 */
  request: SttExecutionRequest;
  /** 中文：当前 Preload 应用注入的控制面参数；工厂可用注册默认值补齐。 */
  serverExecutionOptions?: SttServerExecutionOptions;
};

/**
 * 中文：单个 STT Provider 的完整运行时注册描述。
 *
 * Provider 只作为归属身份；真正可执行的能力全部挂在 Service 上。
 */
export type SttProviderDefinition = {
  /** 中文：Provider 的唯一运行时标识。 */
  providerId: string;
  /** 中文：Provider 下可独立选择和执行的 STT 服务列表。 */
  services: readonly SttServiceDefinition[];
};

const normalizeId = (
  /** 中文：需要进入 Registry 索引的 Provider 或 Service 标识。 */
  value: string
): string => value.trim().toLowerCase();

/** 中文：把 Provider + Service 查询归一化为 Registry 的稳定复合键。 */
const normalizeSttServiceQuery = (query: unknown): string | null => {
  if (!query || typeof query !== 'object' || Array.isArray(query)) {
    return null;
  }
  const candidate = query as Partial<SttServiceRegistryQuery>;
  if (
    typeof candidate.providerId !== 'string' ||
    typeof candidate.serviceId !== 'string'
  ) {
    return null;
  }
  const providerId = normalizeId(candidate.providerId);
  const serviceId = normalizeId(candidate.serviceId);
  if (!providerId || !serviceId) {
    return null;
  }
  return `${providerId}:${serviceId}`;
};

/**
 * 创建 STT Provider Registry。
 *
 * Registry 只保留一份 `(providerId, serviceId)` 索引；所有运行时绑定都从
 * 返回的 Service Definition 读取，避免 Provider 级 maps 与 Service maps 漂移。
 */
export const createSttProviderRegistry = (
  /** 中文：本次运行时允许使用的完整 STT Provider 注册描述列表。 */
  definitions: readonly SttProviderDefinition[]
): SttProviderRegistry => {
  const serviceMap = new Map<string, SttServiceDefinition>();
  /** 中文：只用于拒绝重复 Provider 注册，不承担任何运行时路由查找。 */
  const registeredProviders = new Set<string>();

  for (const definition of definitions) {
    const providerId = normalizeId(definition.providerId);
    if (!providerId) {
      throw new Error('STT provider definition id cannot be empty');
    }
    if (registeredProviders.has(providerId)) {
      throw new Error(`Duplicate STT provider definition: ${providerId}`);
    }
    registeredProviders.add(providerId);
    if (definition.services.length === 0) {
      throw new Error(`STT provider has no services: ${providerId}`);
    }

    for (const service of definition.services) {
      const serviceProviderId = normalizeId(service.providerId);
      const serviceId = normalizeId(service.serviceId);
      if (!serviceId) {
        throw new Error(
          `STT service definition id cannot be empty: ${providerId}`
        );
      }
      if (serviceProviderId !== providerId) {
        throw new Error(
          `STT service definition provider mismatch: ${providerId}`
        );
      }
      validateSttServiceDefinition(service, providerId, serviceId);
      const serviceKey = getSttServiceRuntimeBindingKey(
        providerId,
        service.capability
      );
      if (serviceMap.has(serviceKey)) {
        throw new Error(`Duplicate STT service definition: ${serviceKey}`);
      }
      serviceMap.set(serviceKey, service);
    }
  }

  return createAiCapabilityRegistry<
    SttServiceRegistryQuery,
    string,
    SttServiceDefinition
  >({
    /** 中文：STT Registry 属于语音转文本能力域。 */
    domain: 'stt',
    /** 中文：Registry 键是 Provider 与 Service 的稳定复合身份。 */
    keys: [...serviceMap.keys()],
    /** 中文：冻结 Route 的 Provider + Service 只在此处归一化和查找。 */
    normalizeQuery: normalizeSttServiceQuery,
    /** 中文：解析后的值是完整 Service 定义，包含执行形态和计费绑定。 */
    resolveKey: key => {
      const service = serviceMap.get(key);
      if (!service) {
        throw new Error(`Unsupported STT service: ${key}`);
      }
      return service;
    },
    /** 中文：未知 STT Service 显式失败，不回退到其他 Provider。 */
    createMissingError: key => new Error(`Unsupported STT service: ${key}`),
  });
};
