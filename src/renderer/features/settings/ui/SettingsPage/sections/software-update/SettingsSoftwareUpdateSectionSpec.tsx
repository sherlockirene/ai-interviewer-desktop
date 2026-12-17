// 中文：将主进程更新状态与操作接入通用设置。
import type { SettingsSectionSpec } from 'renderer/features/settings/model/SettingsSectionSpec';
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import { SettingsSoftwareUpdateSectionContainer } from './SettingsSoftwareUpdateSectionContainer';

export const SETTINGS_SOFTWARE_UPDATE_SECTION_ID = 'software-update';

export const createSettingsSoftwareUpdateSectionSpec =
  (): SettingsSectionSpec => ({
    id: SETTINGS_SOFTWARE_UPDATE_SECTION_ID,
    title: SETTINGS_PAGE_TEXT.softwareUpdate.heading,
    order: 52,
    validate: () => true,
    render: () => <SettingsSoftwareUpdateSectionContainer />,
  });
