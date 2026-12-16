import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const SETTINGS_SOURCE_FILES = [
  'ui/SettingsPage.tsx',
  'ui/SettingsPage/types/SettingsPage.types.ts',
  'ui/SettingsPage/types/SettingsProviderSection.types.ts',
  'ui/SettingsPage/sections/provider/SettingsProviderSectionSpec.tsx',
  'ui/SettingsPage/sections/provider/providerCardModel.ts',
  'ui/SettingsPage/sections/provider/ui/SettingsProviderDomainSections.tsx',
  'ui/SettingsPage/sections/provider/ui/SettingsProviderSection.tsx',
  'ui/SettingsPage/sections/provider/ui/SttProviderSection.tsx',
  'ui/SettingsPage/sections/provider/ui/cards/SttProviderCard.tsx',
  'ui/SettingsPage/sections/provider/ui/cards/cardShared.ts',
  'hooks/core/orchestrator/settingsCore.viewModelInput.ts',
  'hooks/core/orchestrator/settingsCore.viewModelInput.types.ts',
  'hooks/core/orchestrator/useSettingScreenState.core.ts',
] as const;

const LEGACY_SOURCE_PERMISSION_FIELDS = [
  'sttAudioSource',
  'screenPermissionStatus',
  'screenPermissionSupported',
  'onRequestSttSystemAudioPermission',
] as const;

describe('settings provider boundary', () => {
  it('does not carry source-level permission state through the settings tree', () => {
    /** 中文：设置页只允许携带 Provider 基础授权，来源权限必须留在主页面来源控件。 */
    for (const relativePath of SETTINGS_SOURCE_FILES) {
      const source = readFileSync(
        resolve(import.meta.dirname, '../../..', relativePath),
        'utf8'
      );

      for (const field of LEGACY_SOURCE_PERMISSION_FIELDS) {
        expect(source, `${relativePath} still contains ${field}`).not.toContain(
          field
        );
      }
    }
  });
});
