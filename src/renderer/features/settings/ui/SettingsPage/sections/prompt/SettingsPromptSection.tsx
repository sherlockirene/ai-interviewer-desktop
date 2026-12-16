// Prompt section view for system prompt editing.
import { InlineRichTextEditor } from 'renderer/shared/ui/documents/InlineRichTextEditor';
import { GroupTitle } from 'renderer/shared/ui/shared/ui/GroupTitle';

import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import type { SettingsPageProps } from 'renderer/features/settings/ui/SettingsPage/types/SettingsPage.types';

export interface SettingsPromptSectionProps
  extends Pick<SettingsPageProps, 'systemPrompt' | 'onSystemPromptChange'> {}

export function SettingsPromptSection({
  systemPrompt,
  onSystemPromptChange,
}: SettingsPromptSectionProps) {
  const text = SETTINGS_PAGE_TEXT.prompt;

  return (
    <section className="space-y-3">
      <GroupTitle title={text.heading} description={text.description} />
      <div className="space-y-2">
        <InlineRichTextEditor
          shellTestId="settings-system-prompt-card"
          editorId="settings-system-prompt"
          ariaLabel={text.heading}
          placeholder={text.placeholder}
          expandLabel={text.fullscreen}
          modalTitle={text.editorTitle}
          closeLabel={text.close}
          helperText={text.helper}
          value={systemPrompt}
          onChange={onSystemPromptChange}
          onExpandedSave={value => {
            onSystemPromptChange(value);
            return undefined;
          }}
        />
      </div>
    </section>
  );
}
