/** 中文：设置验证公共入口的输入、结果与错误契约，不包含运行时实现。 */
import type { SettingsProviderState } from 'renderer/application/domain/settings/SettingsApplicationService';
import type { AiModelCapabilitiesBySource } from 'shared/ai/modelCapabilities';
import type { AiProviderId } from 'shared/ai/types';
import type { AppErrorCode } from 'shared/appError';
import type { CapabilityBinding } from 'shared/capabilities/capabilitySelection';
import type {
  CapabilityCredentialIdentity,
  CapabilityModelCatalogSource,
  CapabilityModelCatalogs,
} from 'shared/capabilities/modelCatalog';
import type {
  ByokPersistMeta,
  OllamaModelValidationOptions,
} from './provider/validateRunner';

/** 中文：公共验证入口消费的设置快照和受限写入端口。 */
export type UseProviderValidationInput = {
  /** 中文：当前设置可见的 Provider。 */
  aiAvailableProviders: AiProviderId[];
  /** 中文：账户授权的 Server Provider。 */
  aiServerManagedProviders: AiProviderId[];
  /** 中文：每个 Provider 的最近验证时间。 */
  aiLastValidatedAt: Partial<Record<AiProviderId, number | null>>;
  /** 中文：模型与基础地址，不持久保存明文凭据。 */
  providerRuntimeConfigs: Partial<
    Record<AiProviderId, { baseUrl: string; model: string }>
  >;
  /** 中文：平台下发的服务地址。 */
  providerServerBaseUrls: Partial<Record<AiProviderId, string>>;
  /** 中文：文本能力当前来源选择。 */
  aiProviderSourceByDomain: Partial<Record<AiProviderId, 'byok' | 'server'>>;
  /** 中文：同一份按能力域、Provider、来源隔离的模型目录真相源。 */
  capabilityModelCatalogs: CapabilityModelCatalogs;
  /** 中文：按 Provider 和 BYOK/Server 来源隔离的模型能力快照。 */
  aiModelCapabilitiesBySource?: AiModelCapabilitiesBySource;
  /** 中文：更新模型或服务地址。 */
  setProviderRuntimeConfigField: (
    /** 中文：本次操作的 Provider 标识。 */
    providerId: AiProviderId,
    /** 中文：需更新的配置字段。 */
    field: 'baseUrl' | 'model',
    /** 中文：写入的新值。 */
    value: string
  ) => void;
  /** 中文：原子替换指定 AI Provider/source 的模型目录。 */
  setCapabilityModelCatalog: (
    /** 中文：本次操作所属能力域。 */
    domain: 'ai' | 'embedding' | 'tts',
    /** 中文：本次操作的 Provider 标识。 */
    providerId: AiProviderId,
    /** 中文：本次操作的凭据或平台来源。 */
    source: CapabilityModelCatalogSource,
    /** 中文：该能力域可用的模型列表。 */
    models: string[],
    /** 中文：BYOK 目录的精确凭据身份；Server 目录不需要。 */
    credential?: CapabilityCredentialIdentity
  ) => void;
  /** 中文：原子写入按来源与凭据隔离的能力元数据。 */
  setAiModelCapabilitiesBySource?: (value: AiModelCapabilitiesBySource) => void;
  /** 中文：提交文本能力来源选择。 */
  setDomainProviderSource: (
    /** 中文：本次操作所属能力域。 */
    domain: 'ai',
    /** 中文：本次操作的 Provider 标识。 */
    providerId: AiProviderId,
    /** 中文：本次操作的凭据或平台来源。 */
    source: 'byok' | 'server',
    /** 中文：来源切到 BYOK 时使用的当前凭据 ID，不传密钥明文。 */
    credentialId?: string
  ) => void;
  /** 中文：写入最近验证时间。 */
  setAiLastValidatedAt: (
    /** 中文：写入的新值。 */
    value: Partial<Record<AiProviderId, number | null>>
  ) => void;
};

/** 中文：UI 消费的验证状态和操作，不暴露 IO 实现或明文凭据。 */
export type ProviderValidationResult = {
  /** 中文：验证状态与可见目录。 */
  providerState: SettingsProviderState;
  /** 中文：暴露设置 Store 的同一目录快照，不在 Hook 内复制另一份目录状态。 */
  capabilityModelCatalogs: CapabilityModelCatalogs;
  /** 中文：验证 Provider，并按选项持久保存凭据。 */
  validateProvider: (
    /** 中文：待验证的 Provider 标识。 */
    id: string,
    /** 中文：本次验证选项。 */
    options?: {
      /** 中文：凭据身份及持久化操作。 */
      persistMeta?: ByokPersistMeta;
      /** 中文：是否将成功验证的自有凭据保存。 */
      persistByok?: boolean;
      /** 中文：本次验证的临时配置覆盖。 */
      configOverride?: Partial<
        Record<
          AiProviderId,
          Partial<{ apiKey: string; baseUrl: string; model: string }>
        >
      >;
      /** 中文：本次验证的临时凭据字段，不返回 UI。 */
      secretPayloadOverride?: Record<string, string>;
    }
  ) => Promise<{ ok: boolean; errorCode?: AppErrorCode }>;
  /** 中文：沿用 Ollama 专有探针与通用凭据流程。 */
  handleValidateOllama: (options?: {
    /** 中文：凭据身份及持久化操作。 */
    persistMeta?: ByokPersistMeta;
    /** 中文：是否将成功验证的自有凭据保存。 */
    persistByok?: boolean;
    /** 中文：本次验证的临时配置覆盖。 */
    configOverride?: Partial<
      Record<
        AiProviderId,
        Partial<{ apiKey: string; baseUrl: string; model: string }>
      >
    >;
    /** 中文：本次验证的临时凭据字段，不返回 UI。 */
    secretPayloadOverride?: Record<string, string>;
  }) => Promise<{ ok: boolean; errorCode?: AppErrorCode }>;
  /** 中文：验证某个 Ollama 模型的能力。 */
  validateOllamaModel: (
    /** 中文：待验证的具体模型。 */
    model: string,
    /** 中文：本次验证选项。 */
    options?: OllamaModelValidationOptions
  ) => Promise<{ ok: boolean; errorCode?: AppErrorCode }>;
  /** 中文：按指定 BYOK 凭据补齐缺失目录，不改写当前能力路由或模型选择。 */
  refreshByokModelCatalog: (
    /** 中文：缺少模型目录的能力 Provider。 */
    providerId: AiProviderId,
    /** 中文：被选择的稳定凭据 ID，不是用户展示别名。 */
    credentialId: string,
    /** 中文：凭据所属安全档案。 */
    secretsProfileId: string,
    /** 中文：本次需要确保可见模型的能力域。 */
    domain: 'ai' | 'embedding' | 'tts',
    /** 中文：显式刷新绕过目录缓存。 */
    options?: { force?: boolean }
  ) => Promise<void>;
  /** 中文：按卡片冻结的身份重验文本或向量模型，不要求选中，也不改变选择。 */
  revalidateModelProvider: (
    /** 中文：卡片对应的 Provider。 */
    providerId: AiProviderId,
    /** 中文：被重验的确切模型与凭据身份。 */
    target: CapabilityBinding
  ) => Promise<ModelProviderRevalidationResult>;
  /** 中文：移除 Provider 并执行共享清理。 */
  onAvailableProviderRemove: (id: AiProviderId) => void;
  /** 中文：校验来源能力后提交切换。 */
  onAiProviderSourceChange: (
    /** 中文：本次操作的 Provider 标识。 */
    providerId: AiProviderId,
    /** 中文：本次操作的凭据或平台来源。 */
    source: 'byok' | 'server',
    /** 中文：设置页当前明确选中的 BYOK 凭据 ID。 */
    credentialId?: string
  ) => void;
  /** 中文：供 UI 展示的来源归属。 */
  aiProviderOrigins: Partial<Record<AiProviderId, 'byok' | 'server' | null>>;
  /** 中文：Provider 支持的来源能力。 */
  aiProviderSourceCapabilities: Partial<
    Record<AiProviderId, { byok: boolean; server: boolean }>
  >;
};

/** 中文：模型能力重验的安全结果；不包含密钥或用户可控错误文本。 */
export type ModelProviderRevalidationResult =
  | {
      /** 中文：成功获取目录但目标能力没有任何模型。 */ status: 'catalog_empty';
    }
  | {
      /** 中文：目录已有模型，但卡片尚未明确选择模型。 */ status: 'model_missing';
    }
  | { /** 中文：适配器确认连接被拒绝。 */ status: 'service_unreachable' }
  | {
      /** 中文：目录请求失败，不猜测具体网络原因。 */ status: 'catalog_refresh_failed';
    }
  | {
      /** 中文：目标模型已在该凭据的对应能力目录中确认可用。 */
      status: 'valid';
    }
  | {
      /** 中文：凭据目录可读取，但未包含目标能力模型。 */
      status: 'model_unavailable';
    }
  | {
      /** 中文：当前 Binding 冻结的档案或凭据无法从安全存储恢复。 */
      status: 'credentials_missing';
    }
  | {
      /** 中文：请求失败、Provider 不支持目录验证或目录解析失败。 */
      status: 'validation_failed';
    }
  | {
      /** 中文：重验期间目标绑定已删除或模型已被更改，忽略晚到响应。 */
      status: 'no_active_binding';
    };

/** 中文：验证边界的运行配置，安全凭据只在 IO 时解析。 */
export type ProviderValidationRuntimeConfigs = Partial<
  Record<
    AiProviderId,
    {
      /** 中文：临时验证密钥，默认空值，避免 Store 持有明文。 */ apiKey: string;
      /** 中文：Provider 基础地址。 */ baseUrl: string;
      /** 中文：本次模型标识。 */ model: string;
    }
  >
>;
