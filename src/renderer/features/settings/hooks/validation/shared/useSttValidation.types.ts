import type { SttCredentialsByProvider } from 'renderer/features/settings/utils/sttCredentialAdapters';
// Shared types for STT validation hook and derived helpers.
import type { AppErrorCode } from 'shared/appError';
import type {
  CapabilityBinding,
  CapabilitySource,
} from 'shared/capabilities/capabilitySelection';
import type {
  MacosSttAuthorizationStatus,
  SttProviderId,
} from 'shared/stt/types';

import type { ProviderHealthState } from 'renderer/store/settings/settingsStoreDefaults';
import type { ByokCredentialPersistenceOperation } from '../provider/byokSecretsPersistence';

export type SttValidationProvider = 'none' | SttProviderId;

export type SttValidationState = {
  validation: Record<
    SttProviderId,
    {
      status: 'idle' | 'validating' | 'available' | 'error';
      errorCode?: AppErrorCode;
      errorReason?: string;
    }
  >;
  lastValidatedAt: Record<SttProviderId, number | null>;
};

/** 中文：设置页可选的 BYOK 凭据档案标识；一次验证可复用到多个 Service。 */
export type SttValidationPersistenceOptions = {
  /** 中文：显式创建或更新安全凭据；缺省仅验证，不写凭据。 */
  operation?: ByokCredentialPersistenceOperation;
  /** 中文：用户为多套同 Provider 凭据提供的稳定 ID。 */
  credentialId?: string;
  /** 中文：编辑目标冻结的安全配置档 ID，防止切换配置档后写错凭据。 */
  secretsProfileId?: string;
  /** 中文：用于能力卡片展示的凭据名称。 */
  credentialLabel?: string;
  /** 中文：本次显式提交的凭据字段；只在校验和写入时短暂使用，不进入普通设置持久化。 */
  credentialValues?: Readonly<Record<string, unknown>>;
};

export type UseSttValidationInput = {
  sttProvider: SttProviderId | null;
  sttAvailableProviders: SttProviderId[];
  sttLastValidatedAt: Record<SttProviderId, number | null>;
  /** 中文：当前正式 STT Binding 的来源；缺失时不猜测来源。 */
  selectedSttSource: CapabilitySource | null;
  /** 中文：当前正式 STT Binding 冻结的安全存储档案 ID。 */
  selectedSttSecretsProfileId: string | null;
  /** 中文：当前正式 STT Binding 冻结的具体凭据 ID。 */
  selectedSttCredentialId: string | null;
  /** 中文：当前正式 STT Binding 冻结的 Service 标识；用于恢复该服务所需字段。 */
  selectedSttServiceId: string | null;
  /** 中文：当前正式 STT Binding 的设置页验证事实；不依赖旧 Provider 时间戳镜像。 */
  selectedSttBindingValidation: CapabilityBinding['validation'] | null;
  /** 中文：设置单例中已经保存的完整 STT Binding。 */
  capabilityBindingsById: Readonly<Record<string, CapabilityBinding>>;
  /** 中文：按精确 Binding ID 原子移除能力并清理引用该绑定的正式选择。 */
  removeCapabilityBindingsById: (bindingIds: readonly string[]) => void;
  /** 中文：Preload Registry 当前实际注册的 STT Provider:Service 复合键。 */
  runtimeSttServiceKeys: readonly string[];
  /** 中文：设置表单按 Provider 收集的 STT 凭据；验证器不解释厂商字段。 */
  credentialsByProvider: SttCredentialsByProvider;
  /** 中文：把安全存储恢复的凭据交回对应 Provider 的设置表单状态。 */
  setRestoredCredentialsByProvider?: (
    /** 中文：已通过设置验证并恢复的 Provider。 */
    providerId: string,
    /** 中文：安全存储恢复的 Provider 专属字段。 */
    credentials: Readonly<Record<string, unknown>>
  ) => void;
  /** 中文：当前 UI 仍展示的 Tencent AppID 字段。 */
  tencentAppId?: string;
  tencentSecretId: string;
  tencentSecretKey: string;
  /** 中文：把校验得到的可用 Provider 写回 STT 能力域。 */
  setAvailableProviders: (providers: SttProviderId[]) => void;
  /** 中文：平台能力变化导致正式 STT 选择失效时，只清除完整选择。 */
  clearCapabilitySelection: () => void;
  /** 中文：验证成功后清除旧错误，向公共路由发布当前 Provider 健康状态。 */
  setDomainProviderHealth: (
    domain: 'stt',
    providerId: SttProviderId,
    value: ProviderHealthState | null
  ) => void;
  /** 中文：把每个 Service 的独立验证结果写入全局能力设置。 */
  upsertCapabilityBinding: (binding: CapabilityBinding) => void;
  setSttLastValidatedAt: (value: Record<SttProviderId, number | null>) => void;
  setTencentAppId: (value: string) => void;
  setTencentSecretId: (value: string) => void;
  setTencentSecretKey: (value: string) => void;
};

export type SttValidationResult = {
  sttValidationProvider: SttValidationProvider;
  sttValidationState: SttValidationState;
  activeSttValidation: {
    status: 'idle' | 'validating' | 'available' | 'error';
    errorCode?: AppErrorCode;
    errorReason?: string;
  };
  handleSttValidate: () => Promise<void>;
  validateSttProviderById: (
    providerId: SttProviderId,
    options?: SttValidationPersistenceOptions
  ) => Promise<{ ok: boolean; errorCode?: AppErrorCode; errorReason?: string }>;
  handleSttRemove: (
    /** 中文：待移除 BYOK 凭据的 STT Provider。 */
    providerId: SttProviderId,
    /** 中文：只移除该 Provider 下当前选择的具体 Service。 */
    serviceId: string
  ) => Promise<void>;
  handleSttValidationProviderChange: (value: SttValidationProvider) => void;
  /** 中文：设置页当前保存的 Tencent AppID。 */
  tencentAppId: string;
  tencentSecretId: string;
  tencentSecretKey: string;
  /** 中文：BYOK 表单修改公开 AppID 时更新设置快照。 */
  handleTencentAppIdChange: (value: string) => void;
  handleTencentSecretIdChange: (value: string) => void;
  handleTencentSecretKeyChange: (value: string) => void;
  macosAuthStatus: MacosSttAuthorizationStatus | null;
  macosAuthErrorCode: string | null;
  refreshMacosAuthStatus: () => Promise<void>;
  requestMacosAuthorization: () => Promise<void>;
};
