import {
  MAX_LONG_TERM_RETRIEVAL_RESULTS,
  MAX_SHORT_TERM_MEMORY_TURNS,
} from 'lib/memory/memorySettingLimits';
import { useTranslation } from 'react-i18next';
// Memory configuration subsection used by SettingsBehaviorSection.
import { BehaviorToggles } from 'renderer/shared/ui/BehaviorToggles/BehaviorToggles';
import { GroupTitle } from 'renderer/shared/ui/shared/ui/GroupTitle';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import {
  DEFAULT_AUTO_QUESTION_SILENCE_MS,
  MAX_AUTO_QUESTION_SILENCE_MS,
  MIN_AUTO_QUESTION_SILENCE_MS,
} from 'shared/stt/automaticQuestionSilence';
import { SETTINGS_INPUT_C_SM } from '../../../fieldStyles';
import { SettingsFieldsGrid } from '../../common/ui/SettingsFieldsGrid';
import { SettingsLabeledField } from '../../common/ui/SettingsLabeledField';
import { SettingsNumberInput } from './SettingsNumberInput';

type MemoryText = {
  heading: string;
  description: string;
  interviewContextToggle: {
    title: string;
    description: string;
  };
  shortTermToggle: {
    title: string;
    description: string;
  };
  shortTermCountLabel: string;
  shortTermCountHelper: string;
  longTermTopKLabel: string;
  longTermTopKHelper: string;
};

type SettingsBehaviorMemoryProps = {
  text: MemoryText;
  longTermMemoryEnabled: boolean;
  autoSendEnabled: boolean;
  /** 中文：自动提问等待静音的毫秒数。 */
  autoQuestionSilenceMs?: number;
  /** 中文：保存自动提问等待时间。 */
  onAutoQuestionSilenceMsChange?: (value: number) => void;
  interviewContextEnabled: boolean;
  shortTermMemoryEnabled: boolean;
  shortTermMemoryCount: number;
  longTermMemoryTopK: number;
  onToggleLongTermMemory: () => void;
  onToggleAutoSend: () => void;
  onToggleInterviewContextEnabled: () => void;
  onToggleShortTermMemory: () => void;
  onShortTermMemoryCountChange: (value: number) => void;
  onLongTermMemoryTopKChange: (value: number) => void;
  showHeader?: boolean;
};

export const SettingsBehaviorMemory = ({
  text,
  longTermMemoryEnabled,
  autoSendEnabled,
  autoQuestionSilenceMs = DEFAULT_AUTO_QUESTION_SILENCE_MS,
  onAutoQuestionSilenceMsChange,
  interviewContextEnabled,
  shortTermMemoryEnabled,
  shortTermMemoryCount,
  longTermMemoryTopK,
  onToggleLongTermMemory,
  onToggleAutoSend,
  onToggleInterviewContextEnabled,
  onToggleShortTermMemory,
  onShortTermMemoryCountChange,
  onLongTermMemoryTopKChange,
  showHeader = true,
}: SettingsBehaviorMemoryProps) => {
  const { t } = useTranslation('settings');
  // 中文：基础行为开关与容量字段在同一分组连续展示，不折叠或复制回调。
  const behaviorToggles = (
    <BehaviorToggles
      showHeader={false}
      longTermMemoryEnabled={longTermMemoryEnabled}
      autoSendEnabled={autoSendEnabled}
      onToggleLongTermMemory={onToggleLongTermMemory}
      onToggleAutoSend={onToggleAutoSend}
    />
  );
  return (
    <>
      <section className="space-y-3">
        {showHeader ? (
          <GroupTitle title={text.heading} description={text.description} />
        ) : null}
        <div data-settings-module-card="memory" className="space-y-3">
          <div className="space-y-2 border-t border-[var(--ui-border)] pt-2">
            <label
              className={[
                'flex items-center justify-between gap-4 border-b border-[var(--ui-border)] px-0 pb-2',
              ].join(' ')}
            >
              <div>
                <p className="select-text text-sm font-medium text-foreground">
                  {text.shortTermToggle.title}
                </p>
                <p className="mt-1 select-text text-xs text-muted-foreground">
                  {text.shortTermToggle.description}
                </p>
              </div>
              <span className="relative inline-flex items-center">
                <input
                  type="checkbox"
                  checked={shortTermMemoryEnabled}
                  onChange={onToggleShortTermMemory}
                  className="peer sr-only"
                />
                <span className="h-5 w-9 rounded-full bg-[var(--ui-control-track)] peer-checked:bg-[var(--ui-action)]" />
                <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-[var(--ui-control-thumb)] peer-checked:translate-x-4" />
              </span>
            </label>
            <label
              data-interview-context-toggle
              className={[
                'flex items-center justify-between gap-4 border-b border-[var(--ui-border)] px-0 pb-2',
              ].join(' ')}
            >
              <div>
                <p className="select-text text-sm font-medium text-foreground">
                  {text.interviewContextToggle.title}
                </p>
                <p className="mt-1 select-text text-xs text-muted-foreground">
                  {text.interviewContextToggle.description}
                </p>
              </div>
              <span className="relative inline-flex items-center">
                <input
                  type="checkbox"
                  checked={interviewContextEnabled}
                  onChange={onToggleInterviewContextEnabled}
                  className="peer sr-only"
                />
                <span className="h-5 w-9 rounded-full bg-[var(--ui-control-track)] peer-checked:bg-[var(--ui-action)]" />
                <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-[var(--ui-control-thumb)] peer-checked:translate-x-4" />
              </span>
            </label>
          </div>
          {behaviorToggles}
          <div
            data-auto-question-silence
            className="flex items-center justify-between gap-4"
          >
            <span className="text-sm text-muted-foreground">
              {t('behaviorToggles.autoSend.silenceLabel')}
            </span>
            <SettingsNumberInput
              aria-label={t('behaviorToggles.autoSend.silenceLabel')}
              className={`${SETTINGS_INPUT_C_SM} ${UI_SURFACE.textPrimary}`}
              min={MIN_AUTO_QUESTION_SILENCE_MS}
              max={MAX_AUTO_QUESTION_SILENCE_MS}
              step={100}
              value={autoQuestionSilenceMs}
              onValueChange={onAutoQuestionSilenceMsChange ?? (() => undefined)}
            />
          </div>
          <SettingsFieldsGrid columns={2}>
            <SettingsLabeledField label={text.shortTermCountLabel} className="memory-number-row">
              <SettingsNumberInput
                aria-label={text.shortTermCountLabel}
                className={`${SETTINGS_INPUT_C_SM} ${UI_SURFACE.textPrimary}`}
                min={1}
                max={MAX_SHORT_TERM_MEMORY_TURNS}
                step={1}
                inputWidth="two-digits"
                value={shortTermMemoryCount}
                onValueChange={onShortTermMemoryCountChange}
              />
              <p className="select-text text-xs text-muted-foreground">
                {text.shortTermCountHelper}
              </p>
            </SettingsLabeledField>
            <SettingsLabeledField label={text.longTermTopKLabel} className="memory-number-row">
              <SettingsNumberInput
                aria-label={text.longTermTopKLabel}
                className={`${SETTINGS_INPUT_C_SM} ${UI_SURFACE.textPrimary}`}
                min={1}
                max={MAX_LONG_TERM_RETRIEVAL_RESULTS}
                step={1}
                inputWidth="two-digits"
                value={longTermMemoryTopK}
                onValueChange={onLongTermMemoryTopKChange}
              />
              <p className="select-text text-xs text-muted-foreground">
                {text.longTermTopKHelper}
              </p>
            </SettingsLabeledField>
          </SettingsFieldsGrid>
        </div>
      </section>
    </>
  );
};
