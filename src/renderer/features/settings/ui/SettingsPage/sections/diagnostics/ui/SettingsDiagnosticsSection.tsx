// Diagnostics section UI for SettingsPage.
// Provides a toggle for debug logging and an export button for diagnostic logs.
import { useCallback, useSyncExternalStore } from 'react';

import { BEHAVIOR_SWITCH_CARD_CLASS_NAME } from 'renderer/features/settings/ui/SettingsPage/sections/behavior/behaviorItems';
import { BehaviorSwitchGroup } from 'renderer/features/settings/ui/SettingsPage/sections/behavior/ui/BehaviorSwitchGroup';
import { GroupTitle } from 'renderer/shared/ui/shared/ui/GroupTitle';
import {
  isDebugEnabled,
  onDebugChange,
  setDebugEnabled,
} from 'renderer/shared/utils/debugLog';

import type { DiagnosticsSectionText } from 'renderer/features/settings/ui/SettingsPage/text/commonSectionText';

type SettingsDiagnosticsSectionProps = {
  text: DiagnosticsSectionText;
};

const subscribeToDebugChange = (onChange: () => void): (() => void) => {
  const unsub = onDebugChange(() => onChange());
  return unsub;
};

const getSnapshot = (): boolean => isDebugEnabled();

export function SettingsDiagnosticsSection({
  text,
}: SettingsDiagnosticsSectionProps) {
  const debugEnabled = useSyncExternalStore(
    subscribeToDebugChange,
    getSnapshot,
    getSnapshot
  );

  const handleToggle = useCallback((value: boolean) => {
    setDebugEnabled(value);
  }, []);

  const handleExport = useCallback(() => {
    // For now, show a notice explaining how to access logs.
    // In future iterations this can trigger an IPC channel to read log files.
    const message = [
      '',
      '=== Diagnostic Log Export ===',
      '',
      'Debug logs are written to the browser console (DevTools).',
      '',
      'To export:',
      '  1. Open DevTools (Cmd+Option+I / Ctrl+Shift+I)',
      '  2. Go to the Console tab',
      '  3. Right-click and select "Save as..." or copy the relevant output',
      '',
      'Electron main process logs are written to the app userData directory.',
      '',
    ].join('\n');
    // eslint-disable-next-line no-console
    console.info(message);
    alert(message);
  }, []);

  return (
    <section className="space-y-2">
      <GroupTitle title={text.heading} description={text.description} />
      <div data-settings-module-card="diagnostics" className="space-y-2">
        <BehaviorSwitchGroup
          className={BEHAVIOR_SWITCH_CARD_CLASS_NAME}
          label={text.toggleLabel}
          checked={debugEnabled}
          onChange={handleToggle}
        />
        <div className="flex flex-col gap-2">
          <p className="select-text text-xs text-muted-foreground/70">
            {text.toggleHelper}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="rounded-md border border-[var(--ui-border)] px-3 py-2 text-xs font-medium text-foreground transition hover:bg-[var(--ui-neutral-hover)]"
            >
              {text.exportButtonLabel}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
