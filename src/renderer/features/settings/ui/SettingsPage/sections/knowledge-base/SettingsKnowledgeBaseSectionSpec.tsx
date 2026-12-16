import type { SettingsSectionSpec } from 'renderer/features/settings/model/SettingsSectionSpec';
// Knowledge base section spec and public entry.
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import { SettingsKnowledgeBaseSection } from '../common/ui/SettingsKnowledgeBaseSection';

export { SettingsKnowledgeBaseSection } from '../common/ui/SettingsKnowledgeBaseSection';

export const SETTINGS_KNOWLEDGE_BASE_SECTION_ID = 'knowledge-base';

export const createSettingsKnowledgeBaseSectionSpec =
  (): SettingsSectionSpec => ({
    id: SETTINGS_KNOWLEDGE_BASE_SECTION_ID,
    title: SETTINGS_PAGE_TEXT.memory.heading,
    order: 30,
    validate: () => true,
    render: ({ props }) => (
      <SettingsKnowledgeBaseSection
        progressiveDisclosure
        text={SETTINGS_PAGE_TEXT.knowledgeBase}
        memoryPanel={{
          text: {
            ...SETTINGS_PAGE_TEXT.advanced.memory,
            heading: SETTINGS_PAGE_TEXT.knowledgeBase.memorySection.heading,
            description:
              SETTINGS_PAGE_TEXT.knowledgeBase.memorySection.description,
            interviewContextToggle:
              SETTINGS_PAGE_TEXT.knowledgeBase.memorySection
                .interviewContextToggle,
          },
          longTermMemoryEnabled: props.longTermMemoryEnabled,
          autoSendEnabled: props.autoSendEnabled,
          autoQuestionSilenceMs: props.autoQuestionSilenceMs,
          onAutoQuestionSilenceMsChange: props.onAutoQuestionSilenceMsChange,
          interviewContextEnabled: props.interviewContextEnabled ?? false,
          shortTermMemoryEnabled: props.shortTermMemoryEnabled,
          shortTermMemoryCount: props.shortTermMemoryCount,
          longTermMemoryTopK: props.longTermMemoryTopK,
          onToggleLongTermMemory: props.onToggleLongTermMemory,
          onToggleAutoSend: props.onToggleAutoSend,
          onToggleInterviewContextEnabled:
            props.onToggleInterviewContextEnabled ?? (() => undefined),
          onToggleShortTermMemory: props.onToggleShortTermMemory,
          onShortTermMemoryCountChange: props.onShortTermMemoryCountChange,
          onLongTermMemoryTopKChange: props.onLongTermMemoryTopKChange,
          showHeader: true,
        }}
        knowledgeBases={props.knowledgeBases}
        onToggleSearchEnabled={props.onToggleKnowledgeBaseSearch}
        onRemoveKnowledgeBase={props.onRemoveKnowledgeBase}
        onUpdateKnowledgeBaseName={props.onUpdateKnowledgeBaseName}
        onImportFiles={props.onImportKnowledgeBaseFiles}
        knowledgeImport={props.knowledgeImport}
        knowledgeImportText={SETTINGS_PAGE_TEXT.knowledgeBase.documentImport}
      />
    ),
  });
