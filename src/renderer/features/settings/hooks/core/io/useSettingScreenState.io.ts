// IO wrappers for SettingScreen handler wiring and side-effect execution.
import type { KnowledgeBaseConfig } from 'lib/memory/knowledgeBase';
import { getKnowledgeDocumentImportRuntime } from 'renderer/application/runtime/bootstrap/knowledgeDocumentImportRuntime';
import { createKnowledgeBaseHandlers } from 'renderer/features/settings/utils/settingsKnowledgeBaseHandlers';
import { useSettingScreenStateEffects } from '../orchestrator/useSettingScreenStateEffects';

type BuildKnowledgeBaseIoInput = {
  addKnowledgeBase: (base: KnowledgeBaseConfig) => void;
  updateKnowledgeBase: (
    id: string,
    updates: {
      name?: string;
      searchEnabled?: boolean;
    }
  ) => void;
  removeKnowledgeBase: (id: string) => void;
  setKnowledgeBaseSearchEnabled: (id: string, enabled: boolean) => void;
};

export const buildKnowledgeBaseIo = (input: BuildKnowledgeBaseIoInput) => {
  return createKnowledgeBaseHandlers({
    addKnowledgeBase: input.addKnowledgeBase,
    updateKnowledgeBase: input.updateKnowledgeBase,
    removeKnowledgeBase: input.removeKnowledgeBase,
    setKnowledgeBaseSearchEnabled: input.setKnowledgeBaseSearchEnabled,
    knowledgeDocumentImport: getKnowledgeDocumentImportRuntime(),
  });
};

export const useSettingScreenIoEffects = (
  input: Parameters<typeof useSettingScreenStateEffects>[0]
) => {
  useSettingScreenStateEffects(input);
};
