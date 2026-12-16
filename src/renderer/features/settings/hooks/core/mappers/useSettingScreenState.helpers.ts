import { reportCapabilitySelectionFailure } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import type { EmbeddingProviderId } from 'renderer/store/settings/useSettingsStore';
import type { AiProviderId } from 'shared/ai/types';
// Helper builders for Settings screen state orchestration.
import type { AppErrorCode } from 'shared/appError';
import type { KnowledgeImportStatus } from 'shared/documents/knowledgeImportTypes';

import { translateI18nText } from 'i18n/proxyText';
import { INTERVIEW_KNOWLEDGE_BASE_ID } from 'lib/memory/knowledgeBase';
import { resolveEmbeddingProviderLabel } from 'renderer/features/settings/model/embeddingProviderLabel';
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';

import {
  setIpcFn,
  throttledSetOpacity,
} from 'renderer/shared/utils/throttledSetOpacity';

type ValidateResult = {
  ok: boolean;
  errorCode?: AppErrorCode;
};

export const createAiModelSelectHandler = (deps: {
  setAiModelByProvider: (providerId: AiProviderId, value: string) => void;
  setProviderModelErrorCode: (
    providerId: AiProviderId,
    value: AppErrorCode | null
  ) => void;
  validateModelByProvider: Partial<
    Record<AiProviderId, (candidate: string) => Promise<ValidateResult>>
  >;
  onSelectionCommitted?: (providerId: AiProviderId) => void;
}) => {
  const validationSequenceByProvider = new Map<AiProviderId, number>();
  const bumpValidationSequence = (providerId: AiProviderId): number => {
    const nextSequence =
      (validationSequenceByProvider.get(providerId) ?? 0) + 1;
    validationSequenceByProvider.set(providerId, nextSequence);
    return nextSequence;
  };

  return (providerId: AiProviderId, value: string) => {
    const validationSequence = bumpValidationSequence(providerId);
    if (!value) {
      deps.setProviderModelErrorCode(providerId, null);
      deps.setAiModelByProvider(providerId, value);
      deps.onSelectionCommitted?.(providerId);
      return;
    }
    const validator = deps.validateModelByProvider[providerId];
    const candidate = value;
    deps.setProviderModelErrorCode(providerId, null);
    deps.setAiModelByProvider(providerId, candidate);
    deps.onSelectionCommitted?.(providerId);
    if (!validator) {
      return;
    }
    void (async () => {
      const result = await validator(candidate);
      if (validationSequenceByProvider.get(providerId) !== validationSequence) {
        return;
      }
      if (result.ok) {
        deps.setProviderModelErrorCode(providerId, null);
        return;
      }
      deps.setProviderModelErrorCode(
        providerId,
        result.errorCode ?? 'provider_not_configured'
      );
    })();
  };
};

export const createEmbeddingHandlers = (deps: {
  embeddingAvailableProviders: EmbeddingProviderId[];
  embeddingProvider: EmbeddingProviderId | null;
  selectedEmbeddingModels: Partial<Record<EmbeddingProviderId, string>>;
  /** 中文：原子提交完整 Embedding 路由；返回值表示正式 Selection 是否已写入。 */
  setEmbeddingCapabilityRoute: (
    providerId: EmbeddingProviderId,
    model: string
  ) => boolean;
  setEmbeddingModel: (value: string) => void;
  setDomainSelectedModel: (
    domain: 'embedding',
    providerId: EmbeddingProviderId,
    model: string
  ) => void;
  setEmbeddingModelErrorCode: (
    providerId: EmbeddingProviderId,
    value: AppErrorCode | null
  ) => void;
  validateModelByProvider: Partial<
    Record<EmbeddingProviderId, (candidate: string) => Promise<ValidateResult>>
  >;
  onSelectionCommitted?: (providerId: EmbeddingProviderId) => void;
}) => {
  const handleEmbeddingProviderSelect = (providerId: EmbeddingProviderId) => {
    if (!deps.embeddingAvailableProviders.includes(providerId)) {
      reportCapabilitySelectionFailure({ domain: 'embedding', providerId });
      return;
    }
    const model = deps.selectedEmbeddingModels[providerId] ?? '';
    if (!model.trim()) {
      reportCapabilitySelectionFailure({
        domain: 'embedding',
        providerId,
        reason: 'model_missing',
      });
      deps.setEmbeddingModelErrorCode(
        providerId,
        'provider_source_not_selected'
      );
      return;
    }
    if (!deps.setEmbeddingCapabilityRoute(providerId, model.trim())) {
      reportCapabilitySelectionFailure({ domain: 'embedding', providerId });
      return;
    }
    deps.setEmbeddingModelErrorCode(providerId, null);
    deps.onSelectionCommitted?.(providerId);
  };

  const handleEmbeddingModelSelect = (
    providerId: EmbeddingProviderId,
    value: string
  ) => {
    const candidate = value.trim();
    if (!candidate) {
      deps.setEmbeddingModelErrorCode(providerId, null);
      deps.setDomainSelectedModel('embedding', providerId, '');
      if (deps.embeddingProvider === providerId) {
        deps.setEmbeddingModel('');
      }
      deps.onSelectionCommitted?.(providerId);
      return;
    }
    const validator = deps.validateModelByProvider[providerId];
    if (!validator) {
      deps.setEmbeddingModelErrorCode(providerId, null);
      deps.setDomainSelectedModel('embedding', providerId, candidate);
      if (deps.embeddingProvider === providerId) {
        deps.setEmbeddingModel(candidate);
      }
      deps.onSelectionCommitted?.(providerId);
      return;
    }
    void (async () => {
      const result = await validator(candidate);
      if (result.ok) {
        deps.setEmbeddingModelErrorCode(providerId, null);
        deps.setDomainSelectedModel('embedding', providerId, candidate);
        if (deps.embeddingProvider === providerId) {
          deps.setEmbeddingModel(candidate);
        }
        deps.onSelectionCommitted?.(providerId);
        return;
      }
      deps.setEmbeddingModelErrorCode(
        providerId,
        result.errorCode ?? 'provider_not_configured'
      );
      // 中文：验证失败不能清空原有模型，更不能把失败候选写成正式路由。
      reportCapabilitySelectionFailure({
        domain: 'embedding',
        providerId,
        reason: result.errorCode,
      });
    })();
  };

  return {
    handleEmbeddingProviderSelect,
    handleEmbeddingModelSelect,
  };
};

export const isEmbeddingReadyForLongTermMemory = (input: {
  embeddingProvider: EmbeddingProviderId | null;
  embeddingModel: string;
  embeddingAvailableProviders: EmbeddingProviderId[];
  embeddingModelOptions: Record<EmbeddingProviderId, string[]>;
}): boolean => {
  if (!input.embeddingProvider) {
    return false;
  }
  const options = input.embeddingModelOptions[input.embeddingProvider] ?? [];
  return (
    input.embeddingModel.length > 0 &&
    input.embeddingAvailableProviders.includes(input.embeddingProvider) &&
    options.includes(input.embeddingModel)
  );
};

export const createOverlayHandlers = (deps: {
  setOverlayOpacity: (value: number) => void;
  toggleAlwaysOnTop: () => void;
  alwaysOnTop: boolean;
}) => {
  const handleOverlayOpacityChange = (value: number) => {
    deps.setOverlayOpacity(value);
    if (window.App?.window?.setOpacity) setIpcFn(window.App.window.setOpacity);
    throttledSetOpacity(value);
  };

  const handleToggleAlwaysOnTop = () => {
    const nextValue = !deps.alwaysOnTop;
    deps.toggleAlwaysOnTop();
    void window.App?.window?.setAlwaysOnTop?.(nextValue);
  };

  return {
    handleOverlayOpacityChange,
    handleToggleAlwaysOnTop,
  };
};

export const createLongTermMemoryToggleHandler = (deps: {
  longTermMemoryEnabled: boolean;
  toggleLongTermMemory: () => void;
  setLongTermMemoryEnabled: (value: boolean) => void;
  isEmbeddingReady: boolean;
  hasSearchableKnowledgeBase: boolean;
}) => {
  return () => {
    if (deps.longTermMemoryEnabled) {
      deps.toggleLongTermMemory();
      return;
    }
    if (!deps.isEmbeddingReady) {
      deps.setLongTermMemoryEnabled(false);
      if (typeof window !== 'undefined') {
        window.alert?.(
          SETTINGS_PAGE_TEXT.advanced.memory.missingEmbeddingAlert
        );
      }
      return;
    }
    if (!deps.hasSearchableKnowledgeBase) {
      deps.setLongTermMemoryEnabled(false);
      if (typeof window !== 'undefined') {
        window.alert?.(
          SETTINGS_PAGE_TEXT.advanced.memory.missingKnowledgeBaseAlert
        );
      }
      return;
    }
    deps.toggleLongTermMemory();
  };
};

export const resolveEmbeddingModelLabel = (
  providerId: string,
  model?: string
): string => {
  const providerLabel = resolveEmbeddingProviderLabel(providerId);
  return model ? `${providerLabel} (${model})` : providerLabel;
};

export const mapKnowledgeBaseListItems = (
  knowledgeBases: Array<{
    id: string;
    name: string;
    /** 中文：资料创建时间。 */
    createdAt?: number;
    description?: string;
    source: 'interview' | 'file';
    searchEnabled: boolean;
    indexingStatus?: KnowledgeImportStatus;
    embeddingProviderId?: string;
    embeddingModel?: string;
    /** 中文：内部保留的历史容器不显示在资料列表。 */
    hidden?: boolean;
    /** 中文：新建文件资料已具备独立身份。 */
    fileSource?: boolean;
    /** 中文：删除尚未完成，检索必须保持关闭。 */
    deletionPending?: boolean;
    /** 中文：历史文件在原库中的精确检索范围。 */
    searchScope?: import(
      'lib/memory/knowledgeSourceScope'
    ).KnowledgeSourceScope;
  }>,
  currentEmbeddingProvider?: string | null,
  currentEmbeddingModel?: string
) => {
  return (
    knowledgeBases
      // 中文：新导入库仅在完整入库后加入“可用知识库”；旧版配置无状态时仍视为可用。
      .filter(
        base =>
          !base.hidden &&
          (base.source !== 'file' || base.fileSource || !!base.searchScope) &&
          (base.indexingStatus === undefined || base.indexingStatus === 'ready')
      )
      .map(base => {
        const isCurrentEmbedding = Boolean(
          base.embeddingProviderId &&
            base.embeddingModel &&
            currentEmbeddingProvider &&
            currentEmbeddingModel &&
            base.embeddingProviderId === currentEmbeddingProvider &&
            base.embeddingModel === currentEmbeddingModel
        );
        const isMismatched = base.embeddingProviderId
          ? base.embeddingProviderId !== currentEmbeddingProvider ||
            (!!base.embeddingModel &&
              base.embeddingModel !== currentEmbeddingModel)
          : false;

        const embeddingModelLabel = base.embeddingProviderId
          ? resolveEmbeddingModelLabel(
              base.embeddingProviderId,
              base.embeddingModel
            )
          : SETTINGS_PAGE_TEXT.knowledgeBase.legacyLabel;

        const mismatchProviderLabel =
          isMismatched && base.embeddingProviderId
            ? resolveEmbeddingProviderLabel(base.embeddingProviderId)
            : undefined;

        return {
          id: base.id,
          name: base.name,
          ...(base.createdAt !== undefined
            ? { createdAt: base.createdAt }
            : {}),
          description: base.description ?? '',
          ...(base.searchScope ? { searchScope: base.searchScope } : {}),
          sourceLabel:
            base.searchScope && 'excludedDocumentVersions' in base.searchScope
              ? translateI18nText(
                  'settings',
                  'page.knowledgeBase.sourceTable.legacySource',
                  'Historical content (unattributed)'
                )
              : base.source === 'interview'
                ? SETTINGS_PAGE_TEXT.knowledgeBase.sourceLabels.interview
                : SETTINGS_PAGE_TEXT.knowledgeBase.sourceLabels.file,
          searchEnabled: base.searchEnabled,
          ...(base.deletionPending ? { deletionPending: true } : {}),
          ...(base.indexingStatus !== undefined
            ? { indexingStatus: base.indexingStatus }
            : {}),
          isDefault: base.id === INTERVIEW_KNOWLEDGE_BASE_ID,
          embeddingModelLabel,
          isCurrentEmbedding,
          isMismatched,
          mismatchProviderLabel,
          // 中文：追加文件会写入当前模型集合；必须同时明确库路由和当前路由完全一致。
          canAppend:
            (base.indexingStatus === undefined ||
              base.indexingStatus === 'ready') &&
            Boolean(
              base.embeddingProviderId &&
                base.embeddingModel &&
                currentEmbeddingProvider &&
                currentEmbeddingModel &&
                base.embeddingProviderId === currentEmbeddingProvider &&
                base.embeddingModel === currentEmbeddingModel
            ),
        };
      })
  );
};

export const resolveOllamaStatus = (
  status: 'idle' | 'validating' | 'available' | 'error'
): 'unset' | 'set' | 'error' | 'validating' => {
  if (status === 'available') {
    return 'set';
  }
  if (status === 'validating') {
    return 'validating';
  }
  if (status === 'error') {
    return 'error';
  }
  return 'unset';
};
