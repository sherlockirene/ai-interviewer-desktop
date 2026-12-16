// BehaviorToggles exposes default behavior switches for the interview flow.
import { createI18nTextProxy } from 'i18n/proxyText';
import { GroupTitle } from 'renderer/shared/ui/shared/ui/GroupTitle';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
export interface BehaviorTogglesProps {
  /** 中文：嵌入记忆分组时省略重复标题，开关能力保持不变。 */
  showHeader?: boolean;
  longTermMemoryEnabled: boolean;
  autoSendEnabled: boolean;
  onToggleLongTermMemory: () => void;
  onToggleAutoSend: () => void;
}

const BEHAVIOR_TOGGLES_TEXT_FALLBACK = {
  heading: 'Behavior Settings',
  description: 'Choose default behaviors before each interview session.',
  longTermMemory: {
    title: 'Enable long-term memory',
    description:
      'Search selected knowledge sources before answering. Interview sessions must be added manually before they can be searched.',
  },
  autoSend: {
    title: 'Auto-send finalized questions',
    description: 'Keep manual control by disabling automatic AI requests.',
  },
};

const TEXT = createI18nTextProxy(
  'settings',
  'behaviorToggles',
  BEHAVIOR_TOGGLES_TEXT_FALLBACK
);

export function BehaviorToggles({
  showHeader = true,
  longTermMemoryEnabled,
  autoSendEnabled,
  onToggleLongTermMemory,
  onToggleAutoSend,
}: BehaviorTogglesProps) {
  return (
    <section className="space-y-4">
      {showHeader ? (
        <GroupTitle title={TEXT.heading} description={TEXT.description} />
      ) : null}
      <div className="space-y-3">
        <label
          data-testid="behavior-long-term-memory-toggle"
          className={[
            'flex items-center justify-between gap-4 rounded-xl px-4 py-3',
            UI_SURFACE.surface1,
            UI_SURFACE.ring,
          ].join(' ')}
        >
          <div>
            <p className="select-text text-sm font-medium text-foreground">
              {TEXT.longTermMemory.title}
            </p>
            <p className="mt-1 select-text text-xs text-muted-foreground">
              {TEXT.longTermMemory.description}
            </p>
          </div>
          <span className="relative inline-flex items-center">
            <input
              type="checkbox"
              checked={longTermMemoryEnabled}
              onChange={onToggleLongTermMemory}
              className="peer sr-only"
            />
            <span className="h-5 w-9 rounded-full bg-[var(--ui-control-track)] peer-checked:bg-[var(--ui-action)]" />
            <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-[var(--ui-control-thumb)] peer-checked:translate-x-4" />
          </span>
        </label>

        <label
          className={[
            'flex items-center justify-between gap-4 rounded-xl px-4 py-3',
            UI_SURFACE.surface1,
            UI_SURFACE.ring,
          ].join(' ')}
        >
          <div>
            <p className="select-text text-sm font-medium text-foreground">
              {TEXT.autoSend.title}
            </p>
            <p className="mt-1 select-text text-xs text-muted-foreground">
              {TEXT.autoSend.description}
            </p>
          </div>
          <span className="relative inline-flex items-center">
            <input
              type="checkbox"
              checked={autoSendEnabled}
              onChange={onToggleAutoSend}
              className="peer sr-only"
            />
            <span className="h-5 w-9 rounded-full bg-[var(--ui-control-track)] peer-checked:bg-[var(--ui-action)]" />
            <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-[var(--ui-control-thumb)] peer-checked:translate-x-4" />
          </span>
        </label>
      </div>
    </section>
  );
}
