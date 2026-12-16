// Unit tests for SettingsPage composition rendering.
import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

import { SettingsPage } from '..';
import type { SettingsPageProps } from '../types/SettingsPage.types';
import { SETTINGS_PAGE_TEXT } from '../text/settingsPageText';
import {
  createEmptyAiModelOptions,
  createEmptyAiSelectedModels,
  createEmptyAiProviderErrors,
} from 'renderer/features/settings/__fixtures__/providerFixtures';

const { observedSettingsSectionsProps } = vi.hoisted(() => ({
  observedSettingsSectionsProps: {
    onSttServiceChange: undefined as SettingsPageProps['onSttServiceChange'],
    onByokCredentialEdit:
      undefined as SettingsPageProps['onByokCredentialEdit'],
    editingCredentialId: undefined as SettingsPageProps['editingCredentialId'],
    onByokAddCancel: undefined as SettingsPageProps['onByokAddCancel'],
    onByokCredentialDelete: undefined as SettingsPageProps['onByokCredentialDelete'],
  },
}));

vi.mock('renderer/features/settings/ui/SettingsPage/index', async importOriginal => {
  const actual = await importOriginal<
    typeof import('renderer/features/settings/ui/SettingsPage/index')
  >();
  return {
    ...actual,
    SettingsPageSections: (
      props: SettingsPageProps & { activeSectionId?: 'all' | string }
    ) => {
      observedSettingsSectionsProps.onSttServiceChange =
        props.onSttServiceChange;
      observedSettingsSectionsProps.onByokCredentialEdit =
        props.onByokCredentialEdit;
      observedSettingsSectionsProps.editingCredentialId = props.editingCredentialId;
      observedSettingsSectionsProps.onByokAddCancel = props.onByokAddCancel;
      observedSettingsSectionsProps.onByokCredentialDelete = props.onByokCredentialDelete;
      return actual.SettingsPageSections(props);
    },
  };
});

describe('SettingsPage', () => {
  it('renders the settings sections', () => {
    const onSttServiceChange = vi.fn();
    const onByokCredentialEdit = vi.fn().mockResolvedValue(true);
    const onByokAddCancel = vi.fn();
    const onByokCredentialDelete = vi.fn();
    const html = renderToString(
      <MemoryRouter>
        <SettingsPage
          authPanel={<div data-testid="private-account-panel" />}
          longTermMemoryEnabled={false}
          autoSendEnabled={false}
          activeAiProvider={null}
          availableAiProviders={[]}
          providerLastValidatedAt={{
            openai: null,
            claude: null,
            aliyun: null,
            ollama: null,
          }}
          sttAvailableProviders={[]}
          sttLastValidatedAt={{
            macos: null,
            openai: null,
            'tencent-asr': null,
          }}
          sttAutoCommitSilenceMs={900}
          sttAutoCommitMinChars={6}
          questionFormatStrategy="basic"
          overlayOpacity={85}
          alwaysOnTop={false}
          hotkeyHint="Shift + Cmd + O"
          aiRequestTimeoutMs={2000}
          shortTermMemoryEnabled={false}
          shortTermMemoryCount={3}
          longTermMemoryTopK={3}
          knowledgeBases={[]}
          systemPrompt="Default system prompt"
          onToggleLongTermMemory={() => undefined}
          onToggleAutoSend={() => undefined}
          onAiProviderChange={() => undefined}
          onSttServiceChange={onSttServiceChange}
          onByokCredentialEdit={onByokCredentialEdit}
          editingCredentialId="credential-under-edit"
          onByokAddCancel={onByokAddCancel}
          onByokCredentialDelete={onByokCredentialDelete}
          onSttProviderRemove={() => undefined}
          onSttAutoCommitSilenceMsChange={() => undefined}
          onSttAutoCommitMinCharsChange={() => undefined}
          onQuestionFormatStrategyChange={() => undefined}
          aiModelOptions={createEmptyAiModelOptions()}
          aiSelectedModels={createEmptyAiSelectedModels()}
          aiProviderErrors={createEmptyAiProviderErrors()}
          onAiModelSelect={() => undefined}
          embeddingAvailableProviders={[]}
          activeEmbeddingProvider={null}
          embeddingProviderLastValidatedAt={{ ollama: null }}
          embeddingModelOptions={{ ollama: [] }}
          embeddingSelectedModels={{ ollama: '' }}
          embeddingProviderErrors={{ ollama: null }}
          onEmbeddingModelSelect={() => undefined}
          onEmbeddingProviderChange={() => undefined}
          onAvailableProviderRemove={() => undefined}
          onOverlayOpacityChange={() => undefined}
          onToggleAlwaysOnTop={() => undefined}
          onAiRequestTimeoutMsChange={() => undefined}
          onToggleShortTermMemory={() => undefined}
          onShortTermMemoryCountChange={() => undefined}
          onLongTermMemoryTopKChange={() => undefined}
          onToggleKnowledgeBaseSearch={() => undefined}
          onRemoveKnowledgeBase={() => undefined}
          onUpdateKnowledgeBaseName={() => undefined}
          onImportKnowledgeBaseFiles={() => undefined}
          onSystemPromptChange={() => undefined}
        />
      </MemoryRouter>
    );

    expect(html).toContain(SETTINGS_PAGE_TEXT.title);
    expect(html).not.toContain('private-account-panel');
    expect(html).not.toContain('data-testid="byok-add-toggle"');
    expect(html).not.toContain('data-settings-memory-section');
    expect(html).toContain('data-testid="settings-section-nav-general"');
    expect(html).toContain('data-testid="settings-section-nav-account"');
    const sectionFrameCount = (
      html.match(/data-settings-section-frame="/g) ?? []
    ).length;
    expect(sectionFrameCount).toBe(2);
    expect(/UI Controls|界面控制/.test(html)).toBe(true);
    expect(observedSettingsSectionsProps.onSttServiceChange).toBe(
      onSttServiceChange
    );
    expect(observedSettingsSectionsProps.onByokCredentialEdit).toBe(
      onByokCredentialEdit
    );
    expect(observedSettingsSectionsProps.editingCredentialId).toBe('credential-under-edit');
    expect(observedSettingsSectionsProps.onByokAddCancel).toBe(onByokAddCancel);
    expect(observedSettingsSectionsProps.onByokCredentialDelete).toBe(onByokCredentialDelete);
  });
});
