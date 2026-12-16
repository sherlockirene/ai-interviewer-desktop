// Shared provider manifest types for registry-driven provider composition.
import type { BuiltinAiProviderId } from 'shared/ai/types';
import type { AppErrorCode } from 'shared/appError';
import type { LocalModelReference } from 'shared/localModels/types';
import type { ProviderModelCatalogResolver } from './modelCatalogResolver';

export type ProviderDomain = 'ai' | 'embedding' | 'stt' | 'ocr' | 'tts';

export type ProviderSource = 'byok' | 'server';

/** 中文：TTS Service 能使用的资源来源；local 不参与 Server 计费。 */
export type ProviderTtsSource = ProviderSource | 'local';

/** 中文：可安全进入 Renderer 的 TTS 服务声明；只包含展示与路由元数据。 */
export type ProviderTtsServiceManifest = {
  /** 中文：Provider 下具体可执行的 TTS Service 标识。 */
  serviceId: string;
  /** 中文：设置卡片展示名称，不包含密钥或运行时对象。 */
  displayName: string;
  /** 中文：该 Service 明确支持的 BYOK、Server 或 Local 来源。 */
  sources: readonly ProviderTtsSource[];
  /** 中文：该 Service 可执行模型 ID 的正则表达式文本，可跨进程序列化。 */
  modelIdPattern: string;
  /** 中文：Service 仅支持一个固定模型时声明固定模型 ID。 */
  fixedModel?: string;
  /** 中文：本地服务所需的独立资源版本，必须与探测结果一致。 */
  resourceVersion?: string;
  /** 中文：本地模型管理器中的精确资源身份，用于部署状态门禁。 */
  resource?: LocalModelReference;
  /** 中文：设置页默认音色 ID。 */
  defaultVoiceId: string;
  /** 中文：该 Service 可选的稳定音色及展示信息。 */
  voices: readonly {
    /** 中文：传给 Service Adapter 的稳定音色 ID。 */
    id: string;
    /** 中文：设置页显示的可读音色名称。 */
    label: string;
    /** 中文：试听样本的语言提示。 */
    previewLanguage?: 'zh' | 'en';
    /** 中文：官方公开 HTTPS 样音，不调用收费合成。 */
    previewUrl?: string;
    /** 中文：官方声明的支持语种。 */
    languages?: readonly string[];
    /** 中文：适用的确切型号列表，省略时适用于整个服务。 */
    models?: readonly string[];
  }[];
};

export type ProviderSourceCapabilities = {
  byok: boolean;
  server: boolean;
};

export type ProviderRuntimeDefaults = {
  baseUrl: string;
  model: string;
  defaultModels?: readonly string[];
};

/** Provider 或模型支持的结构化输出约束等级。 */
export type AiStructuredOutputLevel =
  | 'json_schema'
  | 'json_object'
  | 'prompt_only';

/** 中文：协议可执行的生成限制范围；分离型必须同时限制思考和回答。 */
export type AiGenerationLimitSupport =
  | 'total'
  | 'separate'
  | 'answer'
  | 'unknown';

export type ProviderCapabilityDefaults = {
  protocolFamily: 'openai-compatible' | 'ollama' | 'anthropic' | 'custom';
  reasoning?: {
    enabled: boolean;
    deltaField?: string;
    messageField?: string;
  };
  request?: {
    /** 中文：协议统一保证的生成限制；模型声明可覆盖协议默认。 */
    generationLimit?: AiGenerationLimitSupport;
    /** Provider 默认支持的结构化输出等级。 */
    structuredOutput?: AiStructuredOutputLevel;
    /** Provider 是否允许请求在运行时调整上下文窗口。 */
    runtimeContextWindowConfigurable?: boolean;
  };
};

/** 中文：Provider 对模型能力的稳定契约；与协议字段解析规则分离。 */
export type ProviderModelCapabilityDefaults = {
  reasoning?: {
    /** 中文：契约适用范围；all_models 用于 Provider 明确统一保证的能力。 */
    scope: 'all_models' | 'default_models';
    /** 中文：模型是否支持 reasoning。 */
    supported: boolean;
    /** 中文：支持切换还是固定状态。 */
    control?: 'toggle' | 'fixed_on' | 'fixed_off';
    /** 中文：模型默认是否开启 reasoning。 */
    defaultEnabled?: boolean;
    /** 中文：模型支持的思考强度。 */
    efforts?: Array<'low' | 'medium' | 'high' | 'max'>;
    /** 中文：模型允许的最大思考预算。 */
    maxBudgetTokens?: number;
  };
};

/** 中文：模型目录可使用的能力发现协议；它只属于验证/目录层，不参与 AI 执行。 */
export type ProviderModelCapabilityDiscovery = 'provider_adapter';

/** 中文：声明模型目录接口的分页查询参数与总数响应位置。 */
export type ProviderModelListPagination = {
  /** 中文：请求 URL 中页码查询参数的名称。 */
  pageParam: string;
  /** 中文：请求 URL 中每页条数查询参数的名称。 */
  pageSizeParam: string;
  /** 中文：首次和后续请求使用的每页条数。 */
  pageSize: number;
  /** 中文：响应中模型总数的点分隔字段路径。 */
  totalPath: string;
  /** 中文：响应中实际每页条数的点分隔字段路径；缺省时使用配置值。 */
  pageSizePath?: string;
};

// Validation adapter: declares validation capabilities and methods.
export type ValidationAdapter = {
  /** Core validation type used by settings validation runner. */
  validate: {
    type: 'ai' | 'ollama_with_models' | 'stt';
  };
  /** Model listing capability (optional). */
  listModels?: {
    supported: boolean;
    /** Endpoint path override; defaults to '/models' if not specified. */
    endpoint?: string;
    /** Authentication header strategy for model-list validation requests. */
    authScheme?: 'bearer' | 'optional-bearer' | 'anthropic';
    /** 中文：按 Provider 的原生响应协议解析模型 ID。 */
    modelResolver?: 'openai' | 'ollama' | 'dashscope';
    /** 中文：多能力域 Provider 声明的模型目录分域规则。 */
    modelCatalogResolver?: ProviderModelCatalogResolver;
    /** 中文：服务端只有模型 ID 白名单时使用的独立分域规则。 */
    serverModelCatalogResolver?: ProviderModelCatalogResolver;
    /** 中文：模型目录请求固定查询参数；数组表示重复传递同名参数。 */
    queryParams?: Record<string, string[]>;
    /** 中文：Provider 将业务能力域翻译成原生过滤条件。 */
    queryParamsByDomain?: Partial<
      Record<'ai' | 'embedding' | 'tts', Record<string, string[]>>
    >;
    /** 中文：声明模型能力发现方式，未声明时只返回模型列表。 */
    capabilityDiscovery?: ProviderModelCapabilityDiscovery;
    /** 中文：目录被分页时声明如何取全量，避免只把第一页发布给设置页。 */
    pagination?: ProviderModelListPagination;
  };
  /** Single model validation capability (optional). */
  validateModel?: {
    supported: boolean;
    strategy?: 'model_list';
  };
  /** Whether model list must be fetched after validation (for providers that require model selection). */
  modelListRequired?: boolean;
};

/** Secret field configuration for BYOK validation. */
export type SecretFieldsConfig = {
  /** Secret fields required for this provider (e.g., ['apiKey'], ['apiKey', 'baseUrl']). */
  fields: readonly (
    | 'apiKey'
    | 'baseUrl'
    | 'appId'
    | 'secretId'
    | 'secretKey'
  )[];
};

// Request policy: declares request composition rules.
export type RequestPolicy = {
  /** Default endpoint path for chat completion. */
  endpoint: string;
  /** Whether BYOK mode requires a non-empty apiKey before request execution. */
  byokApiKeyRequired: boolean;
  /** Streaming support configuration. */
  stream: {
    supported: boolean;
    /** Parameter name for enabling stream; defaults to 'stream'. */
    param?: string;
  };
  /** Optional server binding policy for server-managed endpoints. */
  serverBinding?: {
    supported: boolean;
    /** Snapshot field name that stores the server endpoint. */
    snapshotField: string;
  };
  /** Response format support (e.g., JSON mode). */
  response_format?: {
    supported: boolean;
    /** Parameter name; defaults to 'response_format'. */
    param?: string;
  };
};

// Error mapper: maps HTTP status/body to AppErrorCode.
export type ErrorMapper = {
  /** Unauthorized (401) mapping. */
  401: AppErrorCode;
  /** Forbidden (403) mapping. */
  403: AppErrorCode;
  /** Rate limited (429) mapping. */
  429: AppErrorCode;
  /** Default mapper for other status codes. */
  default: (statusCode: number, body: unknown) => AppErrorCode;
};

// Fallback policy: declares retry/fallback behavior.
export type FallbackPolicy = {
  /** Whether errors are retryable. */
  retryable: boolean;
  /** Header name for retry-after; defaults to 'Retry-After'. */
  retryAfterHeader?: string;
  /** Whether to fallback to default provider on persistent failure. */
  fallbackToDefault: boolean;
};

// Field binding for BYOK add form - maps UI field to internal handler token.
export type ByokFieldBinding = {
  field: 'apiKey' | 'baseUrl' | 'appId' | 'secretId' | 'secretKey';
  bindingKey: string; // e.g., 'openai.apiKey'
  handlerToken: string; // e.g., 'api_key', 'base_url', 'secret_id', 'secret_key'
};

// Field label metadata for UI rendering.
export type ByokFieldLabels = {
  apiKey?: string;
  baseUrl?: string;
  appId?: string;
  secretId?: string;
  secretKey?: string;
};

// Error messages for provider-specific validation errors.
export type ProviderErrorMessages = {
  provider_not_configured: string;
  retryable: string;
  fatal: string;
  permission_denied?: string;
  [key: string]: string | undefined;
};

export type ProviderUiManifest = {
  displayName: string;
  byokAdd?: {
    fields: readonly (
      | 'apiKey'
      | 'baseUrl'
      | 'appId'
      | 'secretId'
      | 'secretKey'
    )[];
    validateType: 'ai' | 'ollama_with_models' | 'stt';
    /** Optional binding prefix for handler/value keys. Defaults to provider id. */
    bindingPrefix?: string;
    /** Field labels for BYOK form. */
    fieldLabels: ByokFieldLabels;
    /** Optional: field bindings for handler dispatch. If not specified, auto-generated. */
    fieldBindings?: readonly ByokFieldBinding[];
  };
  /** Error messages for provider-specific errors. */
  errorMessages?: ProviderErrorMessages;
};

export type BuiltinAiProviderManifest = {
  id: BuiltinAiProviderId;
  domains: readonly ProviderDomain[];
  sourceCapabilities: ProviderSourceCapabilities;
  /** 中文：本 Provider 声明的可设置 TTS Service；不包含协议函数。 */
  ttsServices?: readonly ProviderTtsServiceManifest[];
  /** 中文：OCR 已实现并可开放设置的来源；云端需同时具备授权与价格。 */
  ocrSources?: readonly ('local' | 'byok' | 'server')[];
  /** 中文：设置/运行路由共用的 OCR 服务。 */
  ocrServices?: readonly ProviderOcrServiceManifest[];
  runtimeDefaults: ProviderRuntimeDefaults;
  capabilityDefaults?: ProviderCapabilityDefaults;
  /** 中文：模型能力契约；不承载 Provider 协议解析规则。 */
  modelCapabilityDefaults?: ProviderModelCapabilityDefaults;
  validationAdapter: ValidationAdapter;
  requestPolicy: RequestPolicy;
  errorMapper: ErrorMapper;
  fallbackPolicy: FallbackPolicy;
  ui: ProviderUiManifest;
  /** Secret field configuration for BYOK validation. If not specified, derived from ui.byokAdd.fields. */
  secretFields?: SecretFieldsConfig;
};

/** 中文：OCR 的可设置服务声明，业务只消费标准图像识别路由。 */
export interface ProviderOcrServiceManifest {
  /** 中文：Provider 内稳定服务身份。 */ serviceId: string;
  /** 中文：服务名称，不携带部署状态。 */ displayName: string;
  /** 中文：实现支持的来源。 */ sources: readonly (
    | 'local'
    | 'byok'
    | 'server'
  )[];
  /** 中文：固定本地模型；旧 Tesseract 没有模型字段，保持兼容。 */ fixedModel?: string;
  /** 中文：服务要求的模型资源身份与精确版本。 */ resource?: LocalModelReference;
}

export type NonAiProviderManifest = {
  id: string;
  domains: readonly ProviderDomain[];
  /** 中文：本地或独立能力 Provider 声明的可设置 TTS Service。 */
  ttsServices?: readonly ProviderTtsServiceManifest[];
  /** 中文：OCR 已实现并可开放设置的来源；云端需同时具备授权与价格。 */
  ocrSources?: readonly ('local' | 'byok' | 'server')[];
  /** 中文：设置/运行路由共用的 OCR 服务。 */
  ocrServices?: readonly ProviderOcrServiceManifest[];
  ui: ProviderUiManifest;
};
