import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  normalizeInterfaceFontFamily,
  normalizeInterfaceFontScale,
} from '../../shared/ui/theme/interfaceTypography';
import { normalizeThemePreferences } from '../../shared/ui/theme/themePreferences';
import { restoreSettingsCapabilityDomains } from './settingsCapabilityDefaults';
import { createSettingsActions } from './settingsStore.actions';
import type {
  CapabilityDomain,
  EmbeddingProviderId,
  ProviderSource,
  QuestionFormatStrategy,
  SettingsState,
  SttProviderSource,
  SttVadEngine,
  TeleprompterSettings,
} from './settingsStore.types';
import {
  DEFAULT_SETTINGS,
  type SettingsLanguagePreference,
  migrateSettingsSnapshot,
} from './settingsStoreDefaults';
import {
  createSettingsPersistStorage,
  partializeSettingsSnapshot,
} from './settingsStorePersist';
// Zustand store entrypoint for UI settings state persistence and actions.
import { migrateTtsModelSnapshot } from './settingsTtsModelMigration';

export type { SettingsLanguagePreference };
export type {
  CapabilityDomain,
  EmbeddingProviderId,
  ProviderSource,
  QuestionFormatStrategy,
  SettingsState,
  SttProviderSource,
  SttVadEngine,
  TeleprompterSettings,
};

/** 中文：版本 28 增加本机许可协议确认记录；旧设置默认要求首次确认。 */
const SETTINGS_PERSIST_VERSION = 28;

export const useSettingsStore = create<SettingsState>()(
  persist(
    set => ({
      ...DEFAULT_SETTINGS,
      ...createSettingsActions(set),
    }),
    {
      name: 'settings.v1',
      version: SETTINGS_PERSIST_VERSION,
      storage: createSettingsPersistStorage(),
      partialize: (state: SettingsState) => partializeSettingsSnapshot(state),
      migrate: (persisted: any) => ({
        ...migrateSettingsSnapshot(
          migrateTtsModelSnapshot(persisted.state ?? persisted)
        ),
      }),
      /** 中文：同版本也补齐能力域默认值并校验主题，避免旧的嵌套映射覆盖新域。 */
      merge: (persisted: unknown, current: SettingsState) => {
        const snapshot = persisted as Partial<SettingsState> | undefined;
        return {
          ...current,
          ...snapshot,
          ...restoreSettingsCapabilityDomains(current, snapshot),
          themePreferences: normalizeThemePreferences(
            snapshot?.themePreferences ?? current.themePreferences
          ),
          uiFontFamily: normalizeInterfaceFontFamily(
            snapshot &&
              Object.prototype.hasOwnProperty.call(snapshot, 'uiFontFamily')
              ? snapshot.uiFontFamily
              : current.uiFontFamily
          ),
          uiFontScale: normalizeInterfaceFontScale(
            snapshot &&
              Object.prototype.hasOwnProperty.call(snapshot, 'uiFontScale')
              ? snapshot.uiFontScale
              : current.uiFontScale
          ),
        };
      },
    }
  )
);
