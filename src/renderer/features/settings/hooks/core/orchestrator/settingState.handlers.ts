import { buildKnowledgeBaseIo } from '../io/useSettingScreenState.io';
// Handler composition for Settings screen state core hook.
import {
  createAiModelSelectHandler,
  createEmbeddingHandlers,
  createLongTermMemoryToggleHandler,
  createOverlayHandlers,
} from '../mappers/useSettingScreenState.helpers';

export const buildSettingStateHandlers = (input: {
  setAiModelByProvider: Parameters<
    typeof createAiModelSelectHandler
  >[0]['setAiModelByProvider'];
  setProviderModelErrorCode: Parameters<
    typeof createAiModelSelectHandler
  >[0]['setProviderModelErrorCode'];
  validateModelByProvider: Parameters<
    typeof createAiModelSelectHandler
  >[0]['validateModelByProvider'];
  onAiSelectionCommitted?: Parameters<
    typeof createAiModelSelectHandler
  >[0]['onSelectionCommitted'];
  embeddingAvailableProviders: Parameters<
    typeof createEmbeddingHandlers
  >[0]['embeddingAvailableProviders'];
  embeddingProvider: Parameters<
    typeof createEmbeddingHandlers
  >[0]['embeddingProvider'];
  selectedEmbeddingModels: Parameters<
    typeof createEmbeddingHandlers
  >[0]['selectedEmbeddingModels'];
  setEmbeddingCapabilityRoute: Parameters<
    typeof createEmbeddingHandlers
  >[0]['setEmbeddingCapabilityRoute'];
  setEmbeddingModel: (value: string) => void;
  setDomainSelectedModel: Parameters<
    typeof createEmbeddingHandlers
  >[0]['setDomainSelectedModel'];
  setEmbeddingModelErrorCode: Parameters<
    typeof createEmbeddingHandlers
  >[0]['setEmbeddingModelErrorCode'];
  onEmbeddingSelectionCommitted?: Parameters<
    typeof createEmbeddingHandlers
  >[0]['onSelectionCommitted'];
  setOverlayOpacity: Parameters<
    typeof createOverlayHandlers
  >[0]['setOverlayOpacity'];
  toggleAlwaysOnTop: Parameters<
    typeof createOverlayHandlers
  >[0]['toggleAlwaysOnTop'];
  alwaysOnTop: boolean;
  longTermMemoryEnabled: boolean;
  toggleLongTermMemory: Parameters<
    typeof createLongTermMemoryToggleHandler
  >[0]['toggleLongTermMemory'];
  setLongTermMemoryEnabled: Parameters<
    typeof createLongTermMemoryToggleHandler
  >[0]['setLongTermMemoryEnabled'];
  isEmbeddingReady: boolean;
  hasSearchableKnowledgeBase: boolean;
  addKnowledgeBase: Parameters<
    typeof buildKnowledgeBaseIo
  >[0]['addKnowledgeBase'];
  updateKnowledgeBase: Parameters<
    typeof buildKnowledgeBaseIo
  >[0]['updateKnowledgeBase'];
  removeKnowledgeBase: Parameters<
    typeof buildKnowledgeBaseIo
  >[0]['removeKnowledgeBase'];
  setKnowledgeBaseSearchEnabled: Parameters<
    typeof buildKnowledgeBaseIo
  >[0]['setKnowledgeBaseSearchEnabled'];
}) => {
  const handleAiModelSelect = createAiModelSelectHandler({
    setAiModelByProvider: input.setAiModelByProvider,
    setProviderModelErrorCode: input.setProviderModelErrorCode,
    validateModelByProvider: input.validateModelByProvider,
    onSelectionCommitted: input.onAiSelectionCommitted,
  });

  const { handleEmbeddingProviderSelect, handleEmbeddingModelSelect } =
    createEmbeddingHandlers({
      embeddingAvailableProviders: input.embeddingAvailableProviders,
      embeddingProvider: input.embeddingProvider,
      selectedEmbeddingModels: input.selectedEmbeddingModels,
      setEmbeddingCapabilityRoute: input.setEmbeddingCapabilityRoute,
      setEmbeddingModel: input.setEmbeddingModel,
      setDomainSelectedModel: input.setDomainSelectedModel,
      setEmbeddingModelErrorCode: input.setEmbeddingModelErrorCode,
      validateModelByProvider: {
        ollama: input.validateModelByProvider.ollama,
      },
      onSelectionCommitted: input.onEmbeddingSelectionCommitted,
    });

  const { handleOverlayOpacityChange, handleToggleAlwaysOnTop } =
    createOverlayHandlers({
      setOverlayOpacity: input.setOverlayOpacity,
      toggleAlwaysOnTop: input.toggleAlwaysOnTop,
      alwaysOnTop: input.alwaysOnTop,
    });

  const handleToggleLongTermMemory = createLongTermMemoryToggleHandler({
    longTermMemoryEnabled: input.longTermMemoryEnabled,
    toggleLongTermMemory: input.toggleLongTermMemory,
    setLongTermMemoryEnabled: input.setLongTermMemoryEnabled,
    isEmbeddingReady: input.isEmbeddingReady,
    hasSearchableKnowledgeBase: input.hasSearchableKnowledgeBase,
  });

  const {
    handleToggleKnowledgeBaseSearch,
    handleRemoveKnowledgeBase,
    handleUpdateKnowledgeBaseName,
    handleImportKnowledgeBaseFiles,
  } = buildKnowledgeBaseIo({
    addKnowledgeBase: input.addKnowledgeBase,
    updateKnowledgeBase: input.updateKnowledgeBase,
    removeKnowledgeBase: input.removeKnowledgeBase,
    setKnowledgeBaseSearchEnabled: input.setKnowledgeBaseSearchEnabled,
  });

  return {
    handleAiModelSelect,
    handleEmbeddingProviderSelect,
    handleEmbeddingModelSelect,
    handleOverlayOpacityChange,
    handleToggleAlwaysOnTop,
    handleToggleLongTermMemory,
    handleToggleKnowledgeBaseSearch,
    handleRemoveKnowledgeBase,
    handleUpdateKnowledgeBaseName,
    handleImportKnowledgeBaseFiles,
  };
};
