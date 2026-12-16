import { FileText, Layers, Mic, Scan } from 'lucide-react';
// 中文：集中服务管理视觉原型，复用正式卡片与表单，只修改虚构内存数据。
import { useState } from 'react';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';
import { ByokCredentialEditDialog } from '../sections/provider/ui/ByokCredentialEditDialog';
import { SettingsProviderSection } from '../sections/provider/ui/SettingsProviderSection';
import modelPreview from '../sections/provider/ui/cards/__storybooks__/TaskModelSettingsCompactPreview.stories';
import type { SettingsProviderSectionProps } from '../types/SettingsProviderSection.types';
import providerPreview from './SettingsProviderSection.stories';
import { SettingsWorkspaceCredentialActions } from './SettingsWorkspaceCredentialActions';

/** 中文：集中服务管理的四个分类。 */
export type WorkspaceAiTab = 'text' | 'stt' | 'embedding' | 'ocr';
/** 中文：父页只控制可见分类，不重新创建服务演示状态。 */
export interface SettingsWorkspaceAiPreviewProps {
  /** 中文：当前能力分类。 */
  tab: WorkspaceAiTab;
  /** 中文：切换能力分类，不修改任何服务绑定。 */
  onTabChange: (/** 中文：目标能力分类。 */ tab: WorkspaceAiTab) => void;
  /** 中文：Storybook 中能力导航的视觉变体。 */
  navigationStyle: 'default' | 'compact-icons';
}
/** 中文：能力页签图标仅作快速识别，不代替文字标签。 */
const AI_TAB_ICONS = {
  text: FileText,
  embedding: Layers,
  stt: Mic,
  ocr: Scan,
} satisfies Record<WorkspaceAiTab, typeof FileText>;
/** 中文：四项服务能力以稳定顺序展示，标签本身保持简洁。 */
const AI_TAB_LABELS: Record<WorkspaceAiTab, string> = {
  text: '文本模型',
  stt: '语音转文本',
  embedding: 'Embedding',
  ocr: 'OCR',
};
const TEXT = {
  add: '添加凭据',
  success: '演示验证通过。',
  failed: '演示验证失败，请填写凭据字段后重试。',
};
/** 中文：示例目录复用生产故事；DeepSeek 与本地 Ollama 不提供 Server。 */
const INITIAL: SettingsProviderSectionProps = {
  ...providerPreview.args,
  heading: '',
  description: '',
  text: {
    ...providerPreview.args.text,
    selected: '当前使用',
    addByokHeading: TEXT.add,
  },
  textAvailableProviders: ['deepseek', 'openai', 'ollama'],
  activeAiProvider: 'deepseek',
  aiModelOptions: {
    ...providerPreview.args.aiModelOptions,
    deepseek: ['deepseek-flash', 'deepseek-v4-pro'],
  },
  aiSelectedModels: {
    ...providerPreview.args.aiSelectedModels,
    deepseek: 'deepseek-flash',
  },
  aiProviderOrigins: {
    ...providerPreview.args.aiProviderOrigins,
    deepseek: 'byok',
    ollama: 'byok',
  },
  aiProviderSourceCapabilities: {
    ...providerPreview.args.aiProviderSourceCapabilities,
    deepseek: { byok: true, server: false },
    ollama: { byok: true, server: false },
  },
  embeddingProviderOrigins: {
    ...providerPreview.args.embeddingProviderOrigins,
    ollama: 'byok',
  },
  embeddingProviderSourceCapabilities: {
    ...providerPreview.args.embeddingProviderSourceCapabilities,
    ollama: { byok: true, server: false },
  },
  aiModelCapabilitiesBySource: {
    deepseek: {
      byok: {
        [createCapabilityCredentialKey({
          secretsProfileId: 'work',
          credentialId: 'default',
        })]: modelPreview.args.modelCapabilities,
      },
    },
  },
  aiByokSelectedKeyIds: {
    ...providerPreview.args.aiByokSelectedKeyIds,
    deepseek: 'default',
  },
  byokCredentialSummariesByProvider: {
    ...providerPreview.args.byokCredentialSummariesByProvider,
    deepseek: [
      {
        credentialId: 'default',
        label: '个人 DeepSeek',
        displayMask: '•••• 4567',
        createdAt: 1,
        updatedAt: 1,
      },
    ],
  },
  byokAddFieldValues: {},
  byokAddLabel: '',
  byokActiveProfileId: 'work',
};

export const SettingsWorkspaceAiPreview = ({
  tab,
  onTabChange,
  navigationStyle,
}: SettingsWorkspaceAiPreviewProps) => {
  const [settings, setSettings] = useState(INITIAL);
  const [managerEditing, setManagerEditing] = useState(false);
  /** 中文：预览投影的唯一更新入口，不连接正式设置 Store。 */
  const update = (
    /** 中文：本次更改的示例字段。 */ patch: Partial<SettingsProviderSectionProps>
  ) => setSettings(current => ({ ...current, ...patch }));
  /** 中文：删除指定示例凭据，保留其他凭据和账户提供的 Server。 */
  const remove = (
    /** 中文：所属 Provider。 */ providerId: string,
    /** 中文：精确凭据 ID。 */ credentialId: string
  ) => {
    setSettings(current => ({
      ...current,
      byokCredentialSummariesByProvider: {
        ...current.byokCredentialSummariesByProvider,
        [providerId]:
          current.byokCredentialSummariesByProvider?.[providerId]?.filter(
            item => item.credentialId !== credentialId
          ) ?? [],
      },
      sttCapabilityBindings: current.sttCapabilityBindings?.filter(
        item =>
          !(
            item.providerId === providerId &&
            item.source === 'byok' &&
            item.credentialId === credentialId
          )
      ),
    }));
  };
  /** 中文：关闭后清空表单草稿，原型不会保留用户输入的敏感字段。 */
  const closeEdit = () => {
    setManagerEditing(false);
    update({
      editingCredentialId: null,
      byokAddFieldValues: {},
      byokAddStatus: 'idle',
      byokAddErrorMessage: null,
    });
  };
  /** 中文：仅模拟验证的视觉状态，不调用任何服务商。 */
  const submit = async () => {
    update({ byokAddStatus: 'validating', byokAddErrorMessage: null });
    await new Promise(resolve => setTimeout(resolve, 500));
    if (
      !Object.values(settings.byokAddFieldValues ?? {}).some(value =>
        value?.trim()
      )
    ) {
      update({ byokAddStatus: 'error', byokAddErrorMessage: TEXT.failed });
      return;
    }
    const provider = settings.byokAddProvider ?? 'openai';
    const id = settings.editingCredentialId ?? `preview-${Date.now()}`;
    update({
      byokAddStatus: 'success',
      byokAddErrorMessage: null,
      byokAddFieldValues: {},
      byokCredentialSummariesByProvider: {
        ...settings.byokCredentialSummariesByProvider,
        [provider]: [
          ...(
            settings.byokCredentialSummariesByProvider?.[provider] ?? []
          ).filter(item => item.credentialId !== id),
          {
            credentialId: id,
            label: settings.byokAddLabel || provider,
            displayMask: '•••• 演示',
            createdAt: 1,
            updatedAt: 1,
          },
        ],
      },
    });
  };
  const props = {
    ...settings,
    textAvailableProviders: settings.textAvailableProviders.filter(
      provider =>
        Boolean(
          settings.byokCredentialSummariesByProvider?.[provider]?.length
        ) || settings.aiProviderSourceCapabilities?.[provider]?.server
    ),
    embeddingAvailableProviders: settings.embeddingAvailableProviders.filter(
      provider =>
        Boolean(
          settings.byokCredentialSummariesByProvider?.[provider]?.length
        ) || settings.embeddingProviderSourceCapabilities?.[provider]?.server
    ),
    activeAiProvider:
      settings.activeAiProvider &&
      (settings.aiProviderOrigins?.[settings.activeAiProvider] === 'server' ||
        settings.byokCredentialSummariesByProvider?.[settings.activeAiProvider]
          ?.length)
        ? settings.activeAiProvider
        : null,
    aiProviderSourceCapabilities: Object.fromEntries(
      Object.entries(settings.aiProviderSourceCapabilities ?? {}).map(
        ([provider, caps]) => [
          provider,
          {
            server: caps?.server ?? false,
            byok: Boolean(
              settings.byokCredentialSummariesByProvider?.[provider]?.length
            ),
          },
        ]
      )
    ),
    embeddingProviderSourceCapabilities: Object.fromEntries(
      Object.entries(settings.embeddingProviderSourceCapabilities ?? {}).map(
        ([provider, caps]) => [
          provider,
          {
            server: caps?.server ?? false,
            byok: Boolean(
              settings.byokCredentialSummariesByProvider?.[provider]?.length
            ),
          },
        ]
      )
    ),
    onAiProviderChange: activeAiProvider => update({ activeAiProvider }),
    onAiModelChange: (provider, value) =>
      update({
        aiSelectedModels: { ...settings.aiSelectedModels, [provider]: value },
      }),
    onAiProviderSourceChange: (provider, source) =>
      update({
        aiProviderOrigins: {
          ...settings.aiProviderOrigins,
          [provider]: source,
        },
      }),
    onEmbeddingProviderChange: activeEmbeddingProvider =>
      update({ activeEmbeddingProvider }),
    onEmbeddingModelChange: (provider, value) =>
      update({
        embeddingSelectedModels: {
          ...settings.embeddingSelectedModels,
          [provider]: value,
        },
      }),
    onEmbeddingProviderSourceChange: (provider, source) =>
      update({
        embeddingProviderOrigins: {
          ...settings.embeddingProviderOrigins,
          [provider]: source,
        },
      }),
    onSttServiceChange: (_provider, _service, _source, bindingId) => {
      if (bindingId)
        update({ sttCapabilitySelection: { domain: 'stt', bindingId } });
    },
    onAiDefaultReasoningChange: aiDefaultReasoning =>
      update({ aiDefaultReasoning }),
    onAiDefaultMaxOutputTokensChange: aiDefaultMaxOutputTokens =>
      update({ aiDefaultMaxOutputTokens }),
    onAiTaskModelOverrideChange: (task, value) =>
      update({
        aiTaskModelOverrides: {
          ...settings.aiTaskModelOverrides,
          [task]: value,
        },
      }),
    onAiTaskParameterOverrideChange: (binding, model, task, value) =>
      update({
        aiTaskParameterConfig: {
          ...settings.aiTaskParameterConfig,
          [binding]: {
            ...settings.aiTaskParameterConfig?.[binding],
            [model]: {
              ...settings.aiTaskParameterConfig?.[binding]?.[model],
              [task]: value ?? undefined,
            },
          },
        },
      }),
    onAiByokKeySelect: (provider, id) =>
      update({
        aiByokSelectedKeyIds: {
          ...settings.aiByokSelectedKeyIds,
          [provider]: id,
        },
      }),
    onEmbeddingByokKeySelect: (provider, id) =>
      update({
        embeddingByokSelectedKeyIds: {
          ...settings.embeddingByokSelectedKeyIds,
          [provider]: id,
        },
      }),
    onAiByokKeyDelete: provider =>
      remove(provider, settings.aiByokSelectedKeyIds?.[provider] ?? ''),
    onEmbeddingByokKeyDelete: provider =>
      remove(provider, settings.embeddingByokSelectedKeyIds?.[provider] ?? ''),
    onAvailableProviderRemove: provider => {
      for (const credential of settings.byokCredentialSummariesByProvider?.[
        provider
      ] ?? [])
        remove(provider, credential.credentialId);
    },
    onSttProviderRemove: provider => {
      for (const credential of settings.byokCredentialSummariesByProvider?.[
        provider
      ] ?? [])
        remove(provider, credential.credentialId);
    },
    onByokCredentialEdit: async target => {
      update({
        editingCredentialId: target.credentialId,
        byokAddProvider:
          target.providerId as SettingsProviderSectionProps['byokAddProvider'],
        byokAddLabel: target.displayName ?? '',
        byokAddFieldValues: {},
        byokAddStatus: 'idle',
        byokAddErrorMessage: null,
      });
      setManagerEditing(true);
      return true;
    },
    onByokCredentialDelete: async target =>
      remove(target.providerId, target.credentialId),
    onByokAddProviderChange: byokAddProvider =>
      update({
        byokAddProvider,
        byokAddFieldValues: {},
        byokAddStatus: 'idle',
      }),
    onByokAddLabelChange: byokAddLabel => update({ byokAddLabel }),
    onByokAddFieldValueChange: (key, value) =>
      update({
        byokAddFieldValues: { ...settings.byokAddFieldValues, [key]: value },
      }),
    onByokAddSubmit: submit,
    onByokAddCancel: closeEdit,
  } satisfies SettingsProviderSectionProps;
  return (
    <div className="sw-ai-manager" data-domain={tab}>
      <SettingsWorkspaceCredentialActions
        profileId={settings.byokActiveProfileId ?? 'default'}
        summaries={settings.byokCredentialSummariesByProvider ?? {}}
        text={settings.text}
        addProvider={settings.byokAddProvider ?? 'openai'}
        addLabel={settings.byokAddLabel ?? ''}
        addFieldValues={settings.byokAddFieldValues ?? {}}
        addStatus={settings.byokAddStatus ?? 'idle'}
        addErrorMessage={settings.byokAddErrorMessage ?? null}
        onEditCredential={props.onByokCredentialEdit}
        onDeleteCredential={props.onByokCredentialDelete}
        onAddProviderChange={props.onByokAddProviderChange}
        onAddLabelChange={props.onByokAddLabelChange}
        onAddFieldValueChange={props.onByokAddFieldValueChange}
        onAddSubmit={props.onByokAddSubmit}
        onAddCancel={props.onByokAddCancel}
      />
      <div
        className={`sw-segment${navigationStyle === 'compact-icons' ? ' sw-segment--compact-icons' : ''}`}
        role="tablist"
        aria-label="AI 能力"
        data-testid="ai-domain-nav"
        data-navigation-style={navigationStyle}
      >
        {(Object.entries(AI_TAB_LABELS) as [WorkspaceAiTab, string][]).map(
          ([id, label]) => {
            const Icon = AI_TAB_ICONS[id];
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                aria-controls={`settings-service-panel-${id}`}
                data-testid={`ai-domain-tab-${id}`}
                onClick={() => onTabChange(id)}
              >
                {navigationStyle === 'compact-icons' ? (
                  <Icon size={15} strokeWidth={1.8} aria-hidden="true" />
                ) : null}
                <span>{label}</span>
              </button>
            );
          }
        )}
      </div>
      <SettingsProviderSection
        {...props}
        settingsNavigationTarget={{
          section: 'provider',
          domain: tab === 'text' ? 'ai' : tab,
        }}
      />
      <ByokCredentialEditDialog
        state={managerEditing ? 'ready' : 'closed'}
        text={settings.text}
        provider={settings.byokAddProvider ?? 'openai'}
        label={settings.byokAddLabel ?? ''}
        fieldValues={settings.byokAddFieldValues ?? {}}
        status={settings.byokAddStatus ?? 'idle'}
        errorMessage={settings.byokAddErrorMessage ?? null}
        editingCredentialId={settings.editingCredentialId ?? null}
        onProviderChange={props.onByokAddProviderChange}
        onLabelChange={props.onByokAddLabelChange}
        onFieldValueChange={props.onByokAddFieldValueChange}
        onSubmit={submit}
        onClose={closeEdit}
      />
    </div>
  );
};
