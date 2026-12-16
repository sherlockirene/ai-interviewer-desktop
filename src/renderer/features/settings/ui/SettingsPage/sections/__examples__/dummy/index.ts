// Dummy section spec example for future section onboarding.
import type { SettingsSectionSpec } from
  'renderer/features/settings/model/SettingsSectionSpec';

export const DUMMY_SETTINGS_SECTION_SPEC: SettingsSectionSpec = {
  id: 'dummy-example',
  title: 'Dummy Example Section',
  order: 999,
  featureFlag: 'example-only',
  validate: () => true,
  render: () => null,
};
