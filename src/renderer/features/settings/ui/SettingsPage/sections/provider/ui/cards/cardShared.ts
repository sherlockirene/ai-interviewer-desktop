// Shared props and styles for provider cards in settings section.
import type { CardSurfaceClassNames } from 'shared/ui/types';
import type {
  AiTaskParameterConfig,
  AiTaskParameterOverride,
  AiTaskType,
} from 'lib/ai/types';
import type { ByokCredentialEditTarget } from 'renderer/features/settings/model/settingsProviderUiRegistry';
import type { ProviderHealthState } from 'renderer/store/settings/settingsStoreDefaults';
import type { EmbeddingProviderId } from 'renderer/store/settings/useSettingsStore';
import type { SttProviderSource } from 'renderer/store/settings/useSettingsStore';
import type { AiProviderId } from 'shared/ai/types';
import type { AppErrorCode } from 'shared/appError';
import type { AuthModelCapabilities } from 'shared/auth/types';
import type { ByokSecretCredentialSummary } from 'shared/secrets/types';
import type { SttServiceCapability } from 'shared/stt/providerCapabilities';
import type {
  MacosSttAuthorizationStatus,
  SttProviderId,
} from 'shared/stt/types';
import type { AvailableText } from '../../../../types/SettingsProviderSection.types';

/** 中文：卡片和参数区共用的当前 Provider、来源、凭据及模型路由快照。 */
export type AiProviderRouteProps = {
  /** 中文：设置中选中的 AI Provider 身份。 */
  providerId: AiProviderId;
  /** 中文：设置页 Provider 区域所需的本地化文案。 */
  text: AvailableText;
  /** 中文：当前设置冻结的 BYOK 或 Server 来源。 */
  source: 'byok' | 'server';
  /** 中文：当前来源目录中的模型列表。 */
  modelOptions: string[];
  /** 中文：当前 Binding 已选择的模型 ID。 */
  selectedModel: string;
  /** 中文：当前 BYOK Binding 对应的凭据 ID。 */
  selectedByokKeyId: string;
  /** 中文：当前 BYOK Binding 对应的安全存储档案 ID。 */
  selectedByokSecretsProfileId: string;
  /** 中文：当前 Provider、来源和凭据下发现的模型能力。 */
  modelCapabilities?: AuthModelCapabilities;
};

/** 中文：完整 Provider 服务卡片专属的选择、凭据和验证交互。 */
export type AiProviderCardProps = CardSurfaceClassNames &
  AiProviderRouteProps & {
    /** 中文：当前设置是否已选中该 Provider。 */
    isSelected: boolean;
    /** 中文：该 Provider 可切换的凭据来源。 */
    sourceCapabilities: { byok: boolean; server: boolean };
    /** 中文：当前 Provider 下展示的 BYOK 凭据摘要。 */
    byokKeySummaries: readonly ByokSecretCredentialSummary[];
    /** 中文：最近一次成功验证的时间戳。 */
    lastValidatedAt: number | null;
    /** 中文：当前 Provider 卡片关联的错误码。 */
    errorCode: AppErrorCode | null;
    /** 中文：当前 Provider 的验证健康状态。 */
    health?: ProviderHealthState | null;
    onSourceChange: (
      providerId: AiProviderId,
      source: 'byok' | 'server'
    ) => void;
    onModelChange: (providerId: AiProviderId, value: string) => void;
    onByokKeySelect: (providerId: AiProviderId, keyId: string) => void;
    onByokKeyCopy: (providerId: AiProviderId) => void | Promise<void>;
    onByokKeyDelete: (providerId: AiProviderId) => void | Promise<void>;
    /** 中文：编辑卡片当前选中的精确 BYOK 凭据。 */
    onCredentialEdit?: (target: ByokCredentialEditTarget) => Promise<boolean>;
    onSelect: (providerId: AiProviderId) => void;
    /** 中文：删除 AI Provider 的 BYOK 凭据，异步错误由公用卡片展示。 */
    onRemove: (providerId: AiProviderId) => void | Promise<void>;
    onRevalidate?: (providerId: AiProviderId) => void | Promise<void>;
  };

/** 中文：活动 AI Binding 的默认参数和任务例外设置，不属于 Provider 卡片。 */
export type AiTaskModelSettingsProps = AiProviderRouteProps & {
  /** 中文：按任务保存的模型覆盖；空值表示继承当前 Provider 模型。 */
  taskModelOverrides?: Partial<Record<AiTaskType, string | null>>;
  /** 中文：按任务标记当前来源目录已不可用的旧模型覆盖。 */
  taskModelOverrideUnavailable?: Partial<Record<AiTaskType, boolean>>;
  /** 中文：按 Binding、模型和任务保存的参数覆盖。 */
  aiTaskParameterConfig?: AiTaskParameterConfig;
  /** 中文：全局默认最大生成 Token 数。 */
  aiDefaultMaxOutputTokens?: number;
  /** 中文：提交全局默认最大生成 Token 数的设置动作。 */
  onAiDefaultMaxOutputTokensChange?: (value: number) => void;
  /** 中文：全局默认思考意图。 */
  aiDefaultReasoning?: import('lib/ai/types').AiReasoningPreference;
  /** 中文：提交全局默认思考意图的设置动作。 */
  onAiDefaultReasoningChange?: (
    value: import('lib/ai/types').AiReasoningPreference
  ) => void;
  /** 中文：提交任务模型覆盖；空值表示继承 Provider 默认模型。 */
  onTaskModelOverrideChange?: (
    taskType: AiTaskType,
    value: string | null
  ) => void;
  /** 中文：提交精确 Binding、模型和任务下的参数覆盖。 */
  onTaskResourceOverrideChange?: (
    bindingId: string,
    modelId: string,
    taskType: AiTaskType,
    value: AiTaskParameterOverride | null
  ) => void;
};

export type EmbeddingProviderCardProps = CardSurfaceClassNames & {
  providerId: EmbeddingProviderId;
  text: AvailableText;
  isSelected: boolean;
  source: 'byok' | 'server';
  sourceCapabilities: { byok: boolean; server: boolean };
  byokKeySummaries: readonly ByokSecretCredentialSummary[];
  selectedByokKeyId: string;
  /** 中文：当前凭据摘要对应的设置档案 ID；与凭据 ID 一起形成精确身份。 */
  selectedByokSecretsProfileId: string;
  modelOptions: string[];
  selectedModel: string;
  lastValidatedAt: number | null;
  errorCode: AppErrorCode | null;
  health?: ProviderHealthState | null;
  onSourceChange: (
    providerId: EmbeddingProviderId,
    source: 'byok' | 'server'
  ) => void;
  onByokKeySelect: (providerId: EmbeddingProviderId, keyId: string) => void;
  onByokKeyCopy: (providerId: EmbeddingProviderId) => void | Promise<void>;
  onByokKeyDelete: (providerId: EmbeddingProviderId) => void | Promise<void>;
  /** 中文：编辑卡片当前选中的精确 BYOK 凭据。 */
  onCredentialEdit?: (target: ByokCredentialEditTarget) => Promise<boolean>;
  onModelChange: (providerId: EmbeddingProviderId, value: string) => void;
  onSelect: (providerId: EmbeddingProviderId) => void;
  /** 中文：删除 Embedding Provider 的 BYOK 凭据，异步错误由公用卡片展示。 */
  onRemove: (providerId: EmbeddingProviderId) => void | Promise<void>;
  onRevalidate?: (providerId: EmbeddingProviderId) => void | Promise<void>;
};

export type SttProviderCardProps = CardSurfaceClassNames & {
  /** 中文：该卡片对应的具体 STT Service；每个 Service 独立展示一张能力卡。 */
  service: SttServiceCapability;
  providerId: SttProviderId;
  /** 中文：当前卡片对应的完整能力绑定 ID；多凭据场景不能只用 Provider/Service 猜测。 */
  bindingId: string;
  /** 中文：同一张卡切换来源时，各来源对应的完整能力绑定 ID。 */
  bindingIdBySource?: Partial<Record<SttProviderSource, string>>;
  /** 中文：从凭据摘要派生的卡片标签，用于区分同 Provider 的多套凭据。 */
  credentialLabel?: string | null;
  /** 中文：用户设置的真实别名；不得传入脱敏摘要或内部凭据 ID。 */
  credentialDisplayName?: string | null;
  /** 中文：BYOK Binding 冻结的安全存储档案 ID。 */
  secretsProfileId?: string | null;
  /** 中文：BYOK Binding 冻结的具体凭据 ID。 */
  credentialId?: string | null;
  text: AvailableText;
  isSelected: boolean;
  source: SttProviderSource;
  sourceCapabilities: { local?: boolean; byok: boolean; server: boolean };
  macosAuthStatus?: MacosSttAuthorizationStatus | null;
  macosAuthErrorCode?: string | null;
  selectionLocked?: boolean;
  selectionLockedHint?: string;
  lastValidatedAt: number | null;
  health?: ProviderHealthState | null;
  /** 中文：选择具体 Service 时一次提交完整 Provider/Service/来源绑定。 */
  onServiceSelect: (
    providerId: SttProviderId,
    serviceId: string,
    source?: SttProviderSource,
    bindingId?: string
  ) => void;
  /** 中文：编辑卡片 Binding 精确引用的 BYOK 凭据。 */
  onCredentialEdit?: (target: ByokCredentialEditTarget) => Promise<boolean>;
  onRequestMacosAuthStatus?: () => void;
  onRemove: (
    providerId: SttProviderId,
    serviceId: string
  ) => void | Promise<void>;
  onRevalidate?: (providerId: SttProviderId) => void | Promise<void>;
};

export const resolveProviderHealthMessage = (
  text: Pick<AvailableText, 'invalidReasons'>,
  health: ProviderHealthState | null | undefined
): string | null => {
  if (!health || health.status !== 'invalid' || !health.code) {
    return null;
  }
  return text.invalidReasons[health.code] ?? null;
};
