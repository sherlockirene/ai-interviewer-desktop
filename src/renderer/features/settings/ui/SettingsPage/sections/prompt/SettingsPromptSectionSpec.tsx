import type { SettingsSectionSpec } from 'renderer/features/settings/model/SettingsSectionSpec';
// Prompt section spec and public entry.
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import { SettingsPromptSection } from './SettingsPromptSection';

export { SettingsPromptSection } from './SettingsPromptSection';

export const SETTINGS_PROMPT_SECTION_ID = 'prompt';

export const createSettingsPromptSectionSpec = (): SettingsSectionSpec => ({
  id: SETTINGS_PROMPT_SECTION_ID,
  title: SETTINGS_PAGE_TEXT.prompt.heading,
  order: 40,
  validate: () => true,
  render: ({ props }) => (
    <SettingsPromptSection
      systemPrompt={props.systemPrompt}
      onSystemPromptChange={props.onSystemPromptChange}
    />
  ),
});
