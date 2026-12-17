// SettingsPageSections assembles settings sections from spec contracts.
import { Fragment } from 'react';
import { STT_TUNING_DEFAULTS } from 'shared/stt/sttTuningConfig';
import { resolveSttTuningPresetId } from 'shared/stt/sttTuningPresets';

import type {
  SettingsSectionSpec,
  SettingsSectionsContext,
} from 'renderer/features/settings/model/SettingsSectionSpec';
import { isAiProviderId } from 'renderer/features/settings/model/providerDomain';
import { SettingsPageSectionFrame } from './SettingsPageSectionFrame';
import type { SettingsSectionNavItem } from './SettingsPageSectionNav';
import { createSettingsBehaviorSectionSpec } from './sections/behavior';
import { createSettingsDiagnosticsSectionSpec } from './sections/diagnostics';
import { createSettingsKnowledgeBaseSectionSpec } from './sections/knowledge-base';
import { createSettingsPromptSectionSpec } from './sections/prompt';
import { createSettingsProviderSectionSpec } from './sections/provider';
import { createSettingsQuitConfirmSectionSpec } from './sections/quit-confirm';
import { createSettingsShortcutSectionSpec } from './sections/shortcut';
import { createSettingsSoftwareUpdateSectionSpec } from './sections/software-update';
import { createSettingsStreamSectionSpec } from './sections/stream';
import { createSettingsUiControlSectionSpec } from './sections/ui-control';
import { SETTINGS_PAGE_TEXT } from './text/settingsPageText';
import type { SettingsPageProps } from './types/SettingsPage.types';

/** 中文：只组织展示分区，不保存或推断任何 AI 能力选择。 */
const SETTINGS_VIEW_SECTIONS: Record<string, readonly string[]> = {
  general: ['quit-confirm', 'ui-control', 'software-update'],
  provider: ['provider'],
  behavior: ['behavior'],
  'knowledge-base': ['knowledge-base', 'prompt'],
  shortcut: ['shortcut'],
  diagnostics: ['stream', 'diagnostics'],
};

export const buildSettingsSectionsContext = (
  props: SettingsPageProps
): SettingsSectionsContext => {
  const sttSentenceWindowSec = props.sttSentenceWindowSec ?? 60;
  const sttSentenceTrimLeadingSilence =
    props.sttSentenceTrimLeadingSilence ?? true;
  const sttSentenceMinSpeechMs = props.sttSentenceMinSpeechMs ?? 300;
  const sttVadEngine = props.sttVadEngine ?? 'energy';
  const sttVadCompactEnabled = props.sttVadCompactEnabled ?? true;
  const sttTuningConfig = props.sttTuningConfig ?? STT_TUNING_DEFAULTS;
  const sttTuningPresetSelection =
    props.sttTuningPresetSelection ?? resolveSttTuningPresetId(sttTuningConfig);
  const sttTuningCustomSnapshot =
    props.sttTuningCustomSnapshot ?? sttTuningConfig;
  const onSttSentenceWindowSecChange =
    props.onSttSentenceWindowSecChange ?? (() => undefined);
  const onSttSentenceTrimLeadingSilenceChange =
    props.onSttSentenceTrimLeadingSilenceChange ?? (() => undefined);
  const onSttSentenceMinSpeechMsChange =
    props.onSttSentenceMinSpeechMsChange ?? (() => undefined);
  const onSttVadEngineChange = props.onSttVadEngineChange ?? (() => undefined);
  const onSttVadCompactEnabledChange =
    props.onSttVadCompactEnabledChange ?? (() => undefined);
  const onSttTuningConfigChange =
    props.onSttTuningConfigChange ?? (() => undefined);
  const onSttTuningPresetSelectionChange =
    props.onSttTuningPresetSelectionChange ?? (() => undefined);
  const onSttTuningCustomSnapshotChange =
    props.onSttTuningCustomSnapshotChange ?? (() => undefined);
  const onResetSttTuningConfig =
    props.onResetSttTuningConfig ?? (() => undefined);

  const textAvailableProviders = props.availableAiProviders.filter(providerId =>
    isAiProviderId(providerId)
  );
  /** 中文：行为设置只展示上层按实时意图冻结的 Service 模式。 */
  const sttSessionMode = props.sttSessionMode ?? 'continuous_stream';

  return {
    props,
    textAvailableProviders,
    sttSessionMode,
    sttSentenceWindowSec,
    sttSentenceTrimLeadingSilence,
    sttSentenceMinSpeechMs,
    sttVadEngine,
    sttVadCompactEnabled,
    sttTuningConfig,
    sttTuningPresetSelection,
    sttTuningCustomSnapshot,
    onSttSentenceWindowSecChange,
    onSttSentenceTrimLeadingSilenceChange,
    onSttSentenceMinSpeechMsChange,
    onSttVadEngineChange,
    onSttVadCompactEnabledChange,
    onSttTuningConfigChange,
    onSttTuningPresetSelectionChange,
    onSttTuningCustomSnapshotChange,
    onResetSttTuningConfig,
  };
};

export const createSettingsPageSectionSpecs = (): SettingsSectionSpec[] => {
  return [
    createSettingsProviderSectionSpec(),
    createSettingsBehaviorSectionSpec(),
    createSettingsStreamSectionSpec(),
    createSettingsKnowledgeBaseSectionSpec(),
    createSettingsPromptSectionSpec(),
    createSettingsQuitConfirmSectionSpec(),
    createSettingsUiControlSectionSpec(),
    createSettingsSoftwareUpdateSectionSpec(),
    createSettingsShortcutSectionSpec(),
    createSettingsDiagnosticsSectionSpec(),
  ];
};

export const resolveSettingsSectionsByView = (
  sections: SettingsSectionSpec[],
  activeSectionId: 'all' | string
): SettingsSectionSpec[] => {
  if (activeSectionId === 'all') {
    return sections;
  }
  const sectionIds = SETTINGS_VIEW_SECTIONS[activeSectionId] ?? [
    activeSectionId,
  ];
  return sections.filter(section => sectionIds.includes(section.id));
};

export const resolveSettingsSectionNavItems = (
  sections: SettingsSectionSpec[]
): SettingsSectionNavItem[] => {
  const text = SETTINGS_PAGE_TEXT.workspace;
  const labels = {
    general: text.general,
    provider: text.provider,
    behavior: text.behavior,
    'knowledge-base': text.memory,
    shortcut: text.shortcut,
    diagnostics: text.diagnostics,
  };
  return Object.entries(labels)
    .filter(([id]) =>
      sections.some(section => SETTINGS_VIEW_SECTIONS[id].includes(section.id))
    )
    .map(([id, label]) => ({ id, label }));
};

const resolveRenderableSettingsSections = (): SettingsSectionSpec[] => {
  return createSettingsPageSectionSpecs()
    .filter(section => section.featureFlag !== 'example-only')
    .sort((a, b) => a.order - b.order);
};

export function SettingsPageSections(
  props: SettingsPageProps & { activeSectionId?: 'all' | string }
) {
  const context = buildSettingsSectionsContext(props);
  const sections = resolveRenderableSettingsSections();
  const visibleSections = resolveSettingsSectionsByView(
    sections,
    props.activeSectionId ?? 'all'
  );

  return (
    <>
      {visibleSections.map(section => (
        <Fragment key={section.id}>
          <SettingsPageSectionFrame
            sectionId={section.id}
            appearance={section.id === 'prompt' ? 'plain' : 'card'}
          >
            {section.render(context)}
          </SettingsPageSectionFrame>
        </Fragment>
      ))}
    </>
  );
}

export const listSettingsSections = (): SettingsSectionSpec[] => {
  return resolveRenderableSettingsSections();
};
