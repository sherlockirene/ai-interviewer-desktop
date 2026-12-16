// AI Provider cards and the single active model-parameter panel.
import type {
  AiTaskParameterConfig,
  AiTaskParameterOverride,
  AiTaskType,
} from 'lib/ai/types';
import type { ReactNode } from 'react';
import type { ByokCredentialEditTarget } from 'renderer/features/settings/model/settingsProviderUiRegistry';
import type { ProviderHealthState } from 'renderer/store/settings/settingsStoreDefaults';
import { resolveModelCapabilitiesForSource } from 'shared/ai/modelCapabilities';
import type { AiModelCapabilitiesBySource } from 'shared/ai/modelCapabilities';
import type { AiProviderId } from 'shared/ai/types';
import type { AppErrorCode } from 'shared/appError';
import type { ByokSecretCredentialSummary } from 'shared/secrets/types';
import type { AvailableText } from '../../../types/SettingsProviderSection.types';
import { AiProviderCard } from './cards/AiProviderCard';
import { AiTaskModelSettingsPanel } from './cards/AiTaskModelSettingsPanel';
import type {
  AiProviderCardProps,
  AiProviderRouteProps,
  AiTaskModelSettingsProps,
} from './cards/cardShared';

type CardSurfaceClassNames = {
  availableCardBase: string;
  availableCardSelected: string;
  availableCardError?: string;
};

/** 中文：AI 卡片与参数面板共用同一份设置投影和回调。 */
export type AiProviderSectionProps = CardSurfaceClassNames & {
  text: AvailableText;
  activeAiProvider: AiProviderId | null;
  aiProviderOrigins?: Partial<Record<AiProviderId, 'byok' | 'server' | null>>;
  aiProviderSourceCapabilities?: Partial<
    Record<AiProviderId, { byok: boolean; server: boolean }>
  >;
  textAvailableProviders: AiProviderId[];
  aiModelOptions: Partial<Record<AiProviderId, string[]>>;
  aiSelectedModels: Partial<Record<AiProviderId, string>>;
  aiTaskModelOverrides?: Partial<Record<AiTaskType, string | null>>;
  /** 中文：当前正式路由下不可用的任务级模型覆盖。 */
  aiTaskModelOverrideUnavailable?: Partial<Record<AiTaskType, boolean>>;
  aiTaskParameterConfig?: AiTaskParameterConfig;
  /** 中文：设置唯一真相源中的全局生成额度。 */
  aiDefaultMaxOutputTokens?: number;
  /** 中文：全局生成额度的唯一设置动作。 */
  onAiDefaultMaxOutputTokensChange?: (value: number) => void;
  /** 中文：模型思考意图的只读设置投影。 */
  aiDefaultReasoning?: import('lib/ai/types').AiReasoningPreference;
  /** 中文：提交全局默认思考意图的唯一设置动作。 */
  onAiDefaultReasoningChange?: (
    value: import('lib/ai/types').AiReasoningPreference
  ) => void;
  /** 中文：按 Provider、来源及凭据隔离的模型能力快照。 */
  aiModelCapabilitiesBySource?: AiModelCapabilitiesBySource;
  aiProviderErrors: Partial<Record<AiProviderId, AppErrorCode | null>>;
  aiProviderHealth?: Partial<Record<AiProviderId, ProviderHealthState>>;
  byokCredentialSummariesByProvider?: Readonly<
    Partial<Record<string, readonly ByokSecretCredentialSummary[]>>
  >;
  aiByokSelectedKeyIds?: Partial<Record<AiProviderId, string>>;
  /** 中文：当前设置快照中的安全凭据档案 ID。 */
  byokActiveProfileId: string;
  providerLastValidatedAt: Partial<Record<AiProviderId, number | null>>;
  onAiProviderChange: (value: AiProviderId) => void;
  onAiProviderSourceChange?: (
    providerId: AiProviderId,
    source: 'byok' | 'server'
  ) => void;
  onAvailableProviderRemove: (providerId: AiProviderId) => void | Promise<void>;
  onAiProviderRevalidate?: (providerId: AiProviderId) => void | Promise<void>;
  onAiModelChange: (providerId: AiProviderId, value: string) => void;
  onAiTaskModelOverrideChange?: (
    taskType: AiTaskType,
    value: string | null
  ) => void;
  onAiTaskParameterOverrideChange?: (
    bindingId: string,
    modelId: string,
    taskType: AiTaskType,
    value: AiTaskParameterOverride | null
  ) => void;
  onAiByokKeySelect?: (providerId: AiProviderId, keyId: string) => void;
  onAiByokKeyCopy?: (providerId: AiProviderId) => void | Promise<void>;
  onAiByokKeyDelete?: (providerId: AiProviderId) => void | Promise<void>;
  /** 中文：通过统一弹窗编辑精确的 BYOK 凭据。 */
  onByokCredentialEdit?: (target: ByokCredentialEditTarget) => Promise<boolean>;
};

/** 中文：一个能力域只渲染完整服务卡片和当前活动参数面板。 */
export type AiProviderSectionContent = {
  cards: ReactNode[] | null;
  modelSettings: ReactNode | null;
};

type ProviderSourceCaps = { byok: boolean; server: boolean };

const resolveSource = (
  origin: 'byok' | 'server' | null | undefined,
  capabilities: ProviderSourceCaps
): 'byok' | 'server' => {
  if (origin === 'byok' || origin === 'server') return origin;
  if (capabilities.server && !capabilities.byok) return 'server';
  return 'byok';
};

/** 中文：一次解析同一 Binding 的完整服务卡片和独立参数区投影。 */
type AiProviderProjection = {
  card: AiProviderCardProps;
  modelSettings: AiTaskModelSettingsProps;
};

/** 中文：从同一设置快照构造服务卡片与参数面板，避免两处各自选择路由。 */
const resolveProviderProjection = (
  props: AiProviderSectionProps,
  providerId: AiProviderId
): AiProviderProjection => {
  const sourceCapabilities = props.aiProviderSourceCapabilities?.[
    providerId
  ] ?? {
    byok: true,
    server: false,
  };
  const source = resolveSource(
    props.aiProviderOrigins?.[providerId],
    sourceCapabilities
  );
  const isSelected = props.activeAiProvider === providerId;
  const selectedByokKeyId = props.aiByokSelectedKeyIds?.[providerId] ?? '';
  const selectedByokSecretsProfileId = props.byokActiveProfileId;
  const modelCapabilities = resolveModelCapabilitiesForSource({
    modelCapabilitiesBySource: props.aiModelCapabilitiesBySource,
    providerId,
    source,
    credential:
      source === 'byok' && selectedByokKeyId.trim()
        ? {
            secretsProfileId: selectedByokSecretsProfileId,
            credentialId: selectedByokKeyId.trim(),
          }
        : undefined,
  });
  const route: AiProviderRouteProps = {
    providerId,
    text: props.text,
    source,
    modelOptions: props.aiModelOptions[providerId] ?? [],
    selectedModel: props.aiSelectedModels[providerId] ?? '',
    selectedByokKeyId,
    selectedByokSecretsProfileId,
    modelCapabilities,
  };

  return {
    card: {
      ...route,
      isSelected,
      sourceCapabilities,
      byokKeySummaries:
        props.byokCredentialSummariesByProvider?.[providerId] ?? [],
      lastValidatedAt: props.providerLastValidatedAt[providerId] ?? null,
      errorCode: props.aiProviderErrors[providerId] ?? null,
      health: props.aiProviderHealth?.[providerId] ?? null,
      availableCardBase: props.availableCardBase,
      availableCardSelected: props.availableCardSelected,
      availableCardError: props.availableCardError,
      onSourceChange: props.onAiProviderSourceChange ?? (() => undefined),
      onModelChange: props.onAiModelChange,
      onByokKeySelect: props.onAiByokKeySelect ?? (() => undefined),
      onByokKeyCopy: props.onAiByokKeyCopy ?? (() => undefined),
      onByokKeyDelete: props.onAiByokKeyDelete ?? (() => undefined),
      onCredentialEdit: props.onByokCredentialEdit,
      onSelect: props.onAiProviderChange,
      onRemove: props.onAvailableProviderRemove,
      onRevalidate: props.onAiProviderRevalidate,
    },
    modelSettings: {
      ...route,
      taskModelOverrides: isSelected ? props.aiTaskModelOverrides : undefined,
      taskModelOverrideUnavailable: isSelected
        ? props.aiTaskModelOverrideUnavailable
        : undefined,
      aiTaskParameterConfig: props.aiTaskParameterConfig,
      aiDefaultMaxOutputTokens: props.aiDefaultMaxOutputTokens,
      onAiDefaultMaxOutputTokensChange: props.onAiDefaultMaxOutputTokensChange,
      aiDefaultReasoning: props.aiDefaultReasoning,
      onAiDefaultReasoningChange: props.onAiDefaultReasoningChange,
      onTaskModelOverrideChange: props.onAiTaskModelOverrideChange,
      onTaskResourceOverrideChange: props.onAiTaskParameterOverrideChange,
    },
  };
};

/** 中文：服务卡片保留全功能，参数仅在当前活动 Provider 下方出现一次。 */
export const AiProviderSection = (
  props: AiProviderSectionProps
): AiProviderSectionContent => {
  if (props.textAvailableProviders.length === 0) {
    return { cards: null, modelSettings: null };
  }

  const projections = props.textAvailableProviders.map(providerId =>
    resolveProviderProjection(props, providerId)
  );
  const selectedProjection = projections.find(
    projection => projection.card.isSelected
  );
  const modelSettings = selectedProjection ? (
    <AiTaskModelSettingsPanel {...selectedProjection.modelSettings} />
  ) : null;

  return {
    cards: projections.map(({ card }) => (
      <AiProviderCard key={card.providerId} {...card} />
    )),
    modelSettings,
  };
};
