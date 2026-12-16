// 中文：以生产 Provider 卡片与参数面板构成的独立布局预览。
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ProviderHealthState } from 'renderer/store/settings/settingsStoreDefaults';
import type { AiProviderId } from 'shared/ai/types';
import type { ByokSecretCredentialSummary } from 'shared/secrets/types';
import { AiProviderCard } from '../AiProviderCard';
import { AiTaskModelSettingsPanel } from '../AiTaskModelSettingsPanel';
import type {
  AiProviderCardProps,
  AiTaskModelSettingsProps,
} from '../cardShared';

/** 中文：故事夹具允许展示来源切换，不连接正式设置 Store 或密钥仓库。 */
export type TaskModelSettingsLayoutPreviewProps = AiProviderCardProps &
  AiTaskModelSettingsProps;

/**
 * 中文：预览凭据只展示安全摘要，不能包含可用的真实密钥。
 * @param credentialId 中文：故事夹具使用的虚构凭据标识。
 * @param label 中文：卡片上展示的虚构凭据名称。
 */
const createPreviewCredential = (
  credentialId: string,
  label: string
): ByokSecretCredentialSummary => ({
  credentialId,
  label,
  displayMask: '•••• 1234',
  createdAt: 1,
  updatedAt: 1,
});

/** 中文：故事卡片使用虚构健康状态，明确呈现验证信息而非产品状态。 */
const createPreviewHealth = (
  source: 'byok' | 'server'
): ProviderHealthState => ({
  status: 'valid',
  code: null,
  source,
  canRevalidate: false,
  canDelete: source === 'byok',
});

export const TaskModelSettingsLayoutPreview = (
  props: TaskModelSettingsLayoutPreviewProps
) => {
  const { t } = useTranslation('settings');
  const [alternateSource, setAlternateSource] = useState<'byok' | 'server'>(
    'server'
  );
  const alternateProviderId: AiProviderId =
    props.providerId === 'aliyun' ? 'ollama' : 'aliyun';
  const alternateModel =
    alternateProviderId === 'ollama' ? 'gemma3:4b' : 'qwen3.6-flash';
  const previewCredentialId = props.selectedByokKeyId || 'storybook-credential';
  const previewCredential = createPreviewCredential(
    previewCredentialId,
    'Story credential'
  );
  // 中文：统一经生产卡片渲染；第二张卡只补充独立的虚构 Provider 快照。
  const primaryCard: AiProviderCardProps = {
    ...props,
    isSelected: props.isSelected,
    sourceCapabilities: { byok: true, server: true },
    byokKeySummaries: props.byokKeySummaries.length
      ? props.byokKeySummaries
      : [previewCredential],
    selectedByokKeyId: previewCredentialId,
    selectedByokSecretsProfileId:
      props.selectedByokSecretsProfileId || 'storybook-profile',
    lastValidatedAt: props.lastValidatedAt ?? Date.UTC(2026, 9, 3, 1),
    health: props.health ?? createPreviewHealth(props.source),
  };
  const alternateCard: AiProviderCardProps = {
    ...props,
    providerId: alternateProviderId,
    isSelected: false,
    source: alternateSource,
    sourceCapabilities: { byok: true, server: true },
    modelOptions: [alternateModel],
    selectedModel: alternateModel,
    selectedByokKeyId: `storybook-${alternateProviderId}-credential`,
    selectedByokSecretsProfileId: 'storybook-profile',
    byokKeySummaries: [
      createPreviewCredential(
        `storybook-${alternateProviderId}-credential`,
        `${props.text.providers[alternateProviderId] ?? alternateProviderId} credential`
      ),
    ],
    lastValidatedAt: Date.UTC(2026, 9, 3, 1),
    health: createPreviewHealth(alternateSource),
    errorCode: null,
    onSourceChange: (_providerId, source) => setAlternateSource(source),
  };
  // 中文：仅调整预览中的紧凑层级，Provider 行为与参数编辑均来自正式组件。
  const layoutStyle = `
    .task-layout-preview [data-testid="ai-task-model-settings-panel"] { margin-top:16px; padding-top:16px; }
    .task-layout-preview [data-testid="task-model-settings"] { margin-top:16px; padding-top:16px; }
    .task-layout-preview [data-testid="task-model-settings"] > section { padding:4px 0; }
    .task-layout-preview [data-testid="task-model-settings"] > section > div { padding-left:24px !important; }
    .task-layout-preview [data-ai-task-type] { padding:2px 0; }
    .task-layout-preview [data-testid="ai-task-parameters-summary"] { background:transparent; }
    .task-layout-preview [data-testid="ai-task-parameters-summary"] > span:first-child { display:flex; align-items:center; gap:24px; flex:1; }
    .task-layout-preview [data-testid="ai-task-parameters-summary"] > span:first-child > span:first-child { min-width:112px; font-size:12px; color:#d4d4d8; }
    .task-layout-preview [data-testid="ai-task-parameters-summary"] > span:first-child > span:last-child { margin-top:0; }
    .task-layout-preview [data-testid="ai-task-parameters-summary"] > span:last-child { background:transparent; }
    @media(max-width:600px) {
      .task-layout-preview [data-testid="ai-task-parameters-summary"] > span:first-child { display:block; }
      .task-layout-preview [data-testid="ai-task-parameters-summary"] > span:first-child > span:last-child { margin-top:4px; }
    }
  `;

  return (
    <div className="task-layout-preview mx-auto max-w-4xl space-y-6 p-6 text-zinc-200">
      <style>{layoutStyle}</style>
      <section>
        <h2 className="mb-3 text-sm font-semibold">
          {t('page.providerSettings.available.sections.text.title')}
        </h2>
        <div
          className="grid grid-cols-1 items-start gap-3 md:grid-cols-2"
          data-testid="preview-provider-gallery"
        >
          <AiProviderCard {...primaryCard} />
          <AiProviderCard {...alternateCard} />
        </div>
      </section>
      <section data-testid="preview-model-parameters">
        <AiTaskModelSettingsPanel {...props} />
      </section>
    </div>
  );
};
