import type { AiProviderId } from 'shared/ai/types';
import { OcrProviderSectionContainer } from 'renderer/features/settings/OcrProviderSection.container';
import { OCR_SERVICE_CAPABILITIES } from 'shared/ocr/providerCapabilities';
// Build provider domain sections and card lists for SettingsProviderSection.
import type { ReactNode } from 'react';
import type { SettingsProviderSectionProps } from '../../../types/SettingsProviderSection.types';
import { AiProviderSection } from './AiProviderSection';
import type { AiProviderSectionContent } from './AiProviderSection';
import { EmbeddingProviderSection } from './EmbeddingProviderSection';
import { TtsProviderSection } from './TtsProviderSection';
import { SETTINGS_PAGE_TEXT } from '../../../text/settingsPageText';
import { SttProviderSection } from './SttProviderSection';

type ProviderSourceCaps = { byok: boolean; server: boolean };

/** 中文：已组装的能力域展示内容，不拥有配置或执行路由。 */
export type DomainSection = {
  /** 中文：展示页签身份，text 对应 AI 文本能力。 */
  id: 'text' | 'embedding' | 'stt' | 'tts' | 'ocr';
  /** 中文：本地化域名称。 */
  title: string;
  /** 中文：没有服务卡片时的提示。 */
  empty: string;
  /** 中文：可展示的卡片数量。 */
  count: number;
  /** 中文：复用原卡片组装函数，保留所有设置动作。 */
  renderProviders: () => ReactNode[] | null;
  /** 中文：仅文本模型域展示与活动 Provider 对应的参数区。 */
  modelSettings?: ReactNode | null;
  /** 中文：该域的配置、兼容性或错误说明。 */
  notice?: ReactNode;
};

const DOMAIN_SECTION_ORDER: DomainSection['id'][] = [
  'text',
  'embedding',
  'stt',
  'tts',
  'ocr',
];

type BuildProviderDomainSectionsInput = {
  ttsSettings?: SettingsProviderSectionProps['ttsSettings'];
  onTtsCredentialDelete?: SettingsProviderSectionProps['onByokCredentialDelete'];
  text: SettingsProviderSectionProps['text'];
  textAvailableProviders: SettingsProviderSectionProps['textAvailableProviders'];
  embeddingAvailableProviders: SettingsProviderSectionProps['embeddingAvailableProviders'];
  sttAvailableProviders: SettingsProviderSectionProps['sttAvailableProviders'];
  /** 中文：生产设置页使用的有效 STT Binding 列表。 */
  sttCapabilityBindings: SettingsProviderSectionProps['sttCapabilityBindings'];
  /** 中文：生产设置页冻结的 STT 完整选择。 */
  sttCapabilitySelection: SettingsProviderSectionProps['sttCapabilitySelection'];
  activeAiProvider: SettingsProviderSectionProps['activeAiProvider'];
  activeOcrProvider: SettingsProviderSectionProps['activeOcrProvider'];
  activeEmbeddingProvider: SettingsProviderSectionProps['activeEmbeddingProvider'];
  aiProviderOrigins: SettingsProviderSectionProps['aiProviderOrigins'];
  embeddingProviderOrigins: SettingsProviderSectionProps['embeddingProviderOrigins'];
  aiProviderSourceCapabilities: SettingsProviderSectionProps['aiProviderSourceCapabilities'];
  embeddingProviderSourceCapabilities: SettingsProviderSectionProps['embeddingProviderSourceCapabilities'];
  aiModelOptions: SettingsProviderSectionProps['aiModelOptions'];
  aiSelectedModels: SettingsProviderSectionProps['aiSelectedModels'];
  aiTaskModelOverrides: NonNullable<
    SettingsProviderSectionProps['aiTaskModelOverrides']
  >;
  /** 中文：当前正式 Provider/source 下不可用的任务级模型覆盖。 */
  aiTaskModelOverrideUnavailable: SettingsProviderSectionProps['aiTaskModelOverrideUnavailable'];
  aiTaskParameterConfig: SettingsProviderSectionProps['aiTaskParameterConfig'];
  aiDefaultMaxOutputTokens?: number;
  /** 中文：全局生成额度的唯一设置动作。 */
  onAiDefaultMaxOutputTokensChange?: (value: number) => void;
  /** 中文：模型思考意图的只读设置投影。 */
  aiDefaultReasoning?: SettingsProviderSectionProps['aiDefaultReasoning'];
  /** 中文：全局默认思考意图提交动作。 */
  onAiDefaultReasoningChange?: SettingsProviderSectionProps['onAiDefaultReasoningChange'];
  aiModelCapabilitiesBySource: SettingsProviderSectionProps['aiModelCapabilitiesBySource'];
  aiProviderErrors: SettingsProviderSectionProps['aiProviderErrors'];
  aiProviderHealth: NonNullable<
    SettingsProviderSectionProps['aiProviderHealth']
  >;
  byokCredentialSummariesByProvider: NonNullable<
    SettingsProviderSectionProps['byokCredentialSummariesByProvider']
  >;
  aiByokSelectedKeyIds: NonNullable<
    SettingsProviderSectionProps['aiByokSelectedKeyIds']
  >;
  embeddingByokSelectedKeyIds: NonNullable<
    SettingsProviderSectionProps['embeddingByokSelectedKeyIds']
  >;
  /** 中文：当前设置页所选 BYOK 档案，供卡片编辑操作冻结精确引用。 */
  byokActiveProfileId: NonNullable<
    SettingsProviderSectionProps['byokActiveProfileId']
  >;
  incompatibleKnowledgeBases: NonNullable<
    SettingsProviderSectionProps['incompatibleKnowledgeBases']
  >;
  embeddingProviderLastValidatedAt: SettingsProviderSectionProps['embeddingProviderLastValidatedAt'];
  embeddingModelOptions: SettingsProviderSectionProps['embeddingModelOptions'];
  embeddingSelectedModels: SettingsProviderSectionProps['embeddingSelectedModels'];
  embeddingProviderErrors: SettingsProviderSectionProps['embeddingProviderErrors'];
  embeddingProviderHealth: NonNullable<
    SettingsProviderSectionProps['embeddingProviderHealth']
  >;
  providerLastValidatedAt: SettingsProviderSectionProps['providerLastValidatedAt'];
  sttLastValidatedAt: SettingsProviderSectionProps['sttLastValidatedAt'];
  sttProviderHealth: NonNullable<
    SettingsProviderSectionProps['sttProviderHealth']
  >;
  sttMacosAuthStatus: SettingsProviderSectionProps['sttMacosAuthStatus'];
  sttMacosAuthErrorCode: SettingsProviderSectionProps['sttMacosAuthErrorCode'];
  sttSwitchLocked: NonNullable<SettingsProviderSectionProps['sttSwitchLocked']>;
  onAiProviderChange: SettingsProviderSectionProps['onAiProviderChange'];
  onAiProviderSourceChange: NonNullable<
    SettingsProviderSectionProps['onAiProviderSourceChange']
  >;
  onAvailableProviderRemove: SettingsProviderSectionProps['onAvailableProviderRemove'];
  onAiProviderRevalidate: NonNullable<
    SettingsProviderSectionProps['onAiProviderRevalidate']
  >;
  onAiModelChange: SettingsProviderSectionProps['onAiModelChange'];
  onAiTaskModelOverrideChange: NonNullable<
    SettingsProviderSectionProps['onAiTaskModelOverrideChange']
  >;
  onAiTaskParameterOverrideChange: NonNullable<
    SettingsProviderSectionProps['onAiTaskParameterOverrideChange']
  >;
  onAiByokKeySelect: NonNullable<
    SettingsProviderSectionProps['onAiByokKeySelect']
  >;
  onAiByokKeyCopy: NonNullable<SettingsProviderSectionProps['onAiByokKeyCopy']>;
  onAiByokKeyDelete: NonNullable<
    SettingsProviderSectionProps['onAiByokKeyDelete']
  >;
  onEmbeddingProviderChange: SettingsProviderSectionProps['onEmbeddingProviderChange'];
  onEmbeddingProviderRevalidate: NonNullable<
    SettingsProviderSectionProps['onEmbeddingProviderRevalidate']
  >;
  onEmbeddingProviderSourceChange: NonNullable<
    SettingsProviderSectionProps['onEmbeddingProviderSourceChange']
  >;
  onEmbeddingModelChange: SettingsProviderSectionProps['onEmbeddingModelChange'];
  onEmbeddingByokKeySelect: NonNullable<
    SettingsProviderSectionProps['onEmbeddingByokKeySelect']
  >;
  onEmbeddingByokKeyCopy: NonNullable<
    SettingsProviderSectionProps['onEmbeddingByokKeyCopy']
  >;
  onEmbeddingByokKeyDelete: NonNullable<
    SettingsProviderSectionProps['onEmbeddingByokKeyDelete']
  >;
  onSttServiceChange?: SettingsProviderSectionProps['onSttServiceChange'];
  onByokCredentialEdit: NonNullable<
    SettingsProviderSectionProps['onByokCredentialEdit']
  >;
  onRequestSttMacosAuthStatus: NonNullable<
    SettingsProviderSectionProps['onRequestSttMacosAuthStatus']
  >;
  onSttProviderRemove: SettingsProviderSectionProps['onSttProviderRemove'];
  onSttProviderRevalidate: NonNullable<
    SettingsProviderSectionProps['onSttProviderRevalidate']
  >;
  availableCardBase: string;
  availableCardSelected: string;
  availableCardError: string;
};

const resolveSource = (
  origin: 'byok' | 'server' | null | undefined,
  capabilities: ProviderSourceCaps
): 'byok' | 'server' => {
  if (origin === 'byok' || origin === 'server') {
    return origin;
  }
  if (capabilities.server && !capabilities.byok) {
    return 'server';
  }
  return 'byok';
};

export const buildProviderDomainSections = (
  input: BuildProviderDomainSectionsInput
): DomainSection[] => {
  const renderOcrProviderCards = (): ReactNode[] => [
    <OcrProviderSectionContainer key="ocr" availableCardBase={input.availableCardBase} availableCardSelected={input.availableCardSelected}/>,
  ];

  let aiSectionContent: AiProviderSectionContent | undefined;
  const resolveAiSectionContent = (): AiProviderSectionContent => {
    if (aiSectionContent) return aiSectionContent;
    aiSectionContent = AiProviderSection({
      text: input.text,
      activeAiProvider: input.activeAiProvider,
      aiProviderOrigins: input.aiProviderOrigins,
      aiProviderSourceCapabilities: input.aiProviderSourceCapabilities,
      textAvailableProviders: input.textAvailableProviders,
      aiModelOptions: input.aiModelOptions,
      aiSelectedModels: input.aiSelectedModels,
      aiTaskModelOverrides: input.aiTaskModelOverrides,
      aiTaskModelOverrideUnavailable: input.aiTaskModelOverrideUnavailable,
      aiTaskParameterConfig: input.aiTaskParameterConfig,
      aiDefaultMaxOutputTokens: input.aiDefaultMaxOutputTokens,
      onAiDefaultMaxOutputTokensChange: input.onAiDefaultMaxOutputTokensChange,
      aiDefaultReasoning: input.aiDefaultReasoning,
      onAiDefaultReasoningChange: input.onAiDefaultReasoningChange,
      aiModelCapabilitiesBySource: input.aiModelCapabilitiesBySource,
      aiProviderErrors: input.aiProviderErrors,
      aiProviderHealth: input.aiProviderHealth,
      byokCredentialSummariesByProvider:
        input.byokCredentialSummariesByProvider,
      aiByokSelectedKeyIds: input.aiByokSelectedKeyIds,
      byokActiveProfileId: input.byokActiveProfileId,
      providerLastValidatedAt: input.providerLastValidatedAt,
      onAiProviderChange: input.onAiProviderChange,
      onAiProviderSourceChange: input.onAiProviderSourceChange,
      onAvailableProviderRemove: input.onAvailableProviderRemove,
      onAiProviderRevalidate: input.onAiProviderRevalidate,
      onAiModelChange: input.onAiModelChange,
      onAiTaskModelOverrideChange: input.onAiTaskModelOverrideChange,
      onAiTaskParameterOverrideChange: input.onAiTaskParameterOverrideChange,
      onAiByokKeySelect: input.onAiByokKeySelect,
      onAiByokKeyCopy: input.onAiByokKeyCopy,
      onAiByokKeyDelete: input.onAiByokKeyDelete,
      onByokCredentialEdit: input.onByokCredentialEdit,
      availableCardBase: input.availableCardBase,
      availableCardSelected: input.availableCardSelected,
      availableCardError: input.availableCardError,
    });
    return aiSectionContent;
  };

  const renderAiProviderCards = (): ReactNode[] | null => {
    return resolveAiSectionContent().cards;
  };

  let embeddingNotice: ReactNode | null = null;

  const renderEmbeddingProviderCards = (): ReactNode[] | null => {
    const result = EmbeddingProviderSection({
      text: input.text,
      activeEmbeddingProvider: input.activeEmbeddingProvider,
      embeddingProviderOrigins: input.embeddingProviderOrigins,
      embeddingProviderSourceCapabilities:
        input.embeddingProviderSourceCapabilities,
      embeddingAvailableProviders: input.embeddingAvailableProviders,
      embeddingModelOptions: input.embeddingModelOptions,
      embeddingSelectedModels: input.embeddingSelectedModels,
      embeddingProviderErrors: input.embeddingProviderErrors,
      embeddingProviderHealth: input.embeddingProviderHealth,
      byokCredentialSummariesByProvider:
        input.byokCredentialSummariesByProvider,
      embeddingByokSelectedKeyIds: input.embeddingByokSelectedKeyIds,
      byokActiveProfileId: input.byokActiveProfileId,
      incompatibleKnowledgeBases: input.incompatibleKnowledgeBases,
      embeddingProviderLastValidatedAt: input.embeddingProviderLastValidatedAt,
      onEmbeddingProviderChange: input.onEmbeddingProviderChange,
      onEmbeddingProviderSourceChange: input.onEmbeddingProviderSourceChange,
      onAvailableProviderRemove: input.onAvailableProviderRemove,
      onEmbeddingProviderRevalidate: input.onEmbeddingProviderRevalidate,
      onEmbeddingModelChange: input.onEmbeddingModelChange,
      onEmbeddingByokKeySelect: input.onEmbeddingByokKeySelect,
      onEmbeddingByokKeyCopy: input.onEmbeddingByokKeyCopy,
      onEmbeddingByokKeyDelete: input.onEmbeddingByokKeyDelete,
      onByokCredentialEdit: input.onByokCredentialEdit,
      availableCardBase: input.availableCardBase,
      availableCardSelected: input.availableCardSelected,
      availableCardError: input.availableCardError,
    });
    if (!result) {
      return null;
    }
    embeddingNotice = result.notice;
    return result.cards;
  };

  const renderSttProviderCards = (): ReactNode[] | null => {
    return SttProviderSection({
      text: input.text,
      sttAvailableProviders: input.sttAvailableProviders,
      sttCapabilityBindings: input.sttCapabilityBindings,
      sttCapabilitySelection: input.sttCapabilitySelection,
      byokCredentialSummariesByProvider:
        input.byokCredentialSummariesByProvider,
      sttMacosAuthStatus: input.sttMacosAuthStatus,
      sttMacosAuthErrorCode: input.sttMacosAuthErrorCode,
      sttSwitchLocked: input.sttSwitchLocked,
      sttLastValidatedAt: input.sttLastValidatedAt,
      sttProviderHealth: input.sttProviderHealth,
      onSttServiceChange: input.onSttServiceChange,
      onByokCredentialEdit: input.onByokCredentialEdit,
      onSttProviderRemove: input.onSttProviderRemove,
      onSttProviderRevalidate: input.onSttProviderRevalidate,
      onRequestSttMacosAuthStatus: input.onRequestSttMacosAuthStatus,
      availableCardBase: input.availableCardBase,
      availableCardSelected: input.availableCardSelected,
      availableCardError: input.availableCardError,
    });
  };

  const renderProvidersByDomain = (
    domain: DomainSection['id']
  ): (() => ReactNode[] | null) => {
    if (domain === 'tts') {
      return () => input.ttsSettings ? [
        <TtsProviderSection key="tts" state={input.ttsSettings}
          onCredentialEdit={input.onByokCredentialEdit}
          onCredentialDelete={input.onTtsCredentialDelete}
          onProviderRemove={providerId =>
            input.onAvailableProviderRemove(providerId as AiProviderId)
          }
          availableCardBase={input.availableCardBase}
          availableCardSelected={input.availableCardSelected}
          availableCardError={input.availableCardError}
        />,
      ] : null;
    }
    if (domain === 'text') {
      return renderAiProviderCards;
    }
    if (domain === 'embedding') {
      return renderEmbeddingProviderCards;
    }
    if (domain === 'stt') {
      return renderSttProviderCards;
    }
    return renderOcrProviderCards;
  };

  const resolveSectionCount = (domain: DomainSection['id']): number => {
    if (domain === 'tts') return input.ttsSettings?.cards.length ?? 0;
    if (domain === 'text') {
      return input.textAvailableProviders.length;
    }
    if (domain === 'embedding') {
      return input.embeddingAvailableProviders.length;
    }
    if (domain === 'stt') {
      return input.sttAvailableProviders.length;
    }
    return OCR_SERVICE_CAPABILITIES.filter(service=>service.sources.includes('local')).length;
  };

  const resolveSectionText = (domain: DomainSection['id']) => {
    if (domain === 'tts') {
      return input.text.sections.tts ??
        SETTINGS_PAGE_TEXT.providerSettings.available.sections.tts;
    }
    if (domain === 'text') {
      return input.text.sections.text;
    }
    if (domain === 'embedding') {
      return input.text.sections.embedding;
    }
    if (domain === 'stt') {
      return input.text.sections.stt;
    }
    return input.text.sections.ocr;
  };

  return DOMAIN_SECTION_ORDER.map(domain => {
    const sectionText = resolveSectionText(domain);
    return {
      id: domain,
      title: sectionText.title,
      empty: sectionText.empty,
      count: resolveSectionCount(domain),
      renderProviders: renderProvidersByDomain(domain),
      get modelSettings() {
        return domain === 'text'
          ? resolveAiSectionContent().modelSettings
          : null;
      },
      get notice() {
        return domain === 'embedding' ? embeddingNotice : null;
      },
    };
  });
};
