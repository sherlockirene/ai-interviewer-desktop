// Helper utilities for useSettingScreenState core orchestration.
import i18n from 'i18n';
import { normalizeLanguagePreference } from 'i18n/detect';

export const handleLanguagePreferenceChange = (
  value: 'auto' | 'zh-CN' | 'en',
  setLanguage: (value: 'auto' | 'zh-CN' | 'en') => void
): void => {
  setLanguage(value);
  const navigatorLanguage =
    typeof navigator === 'undefined' ? undefined : navigator.language;
  const normalizedLanguage = normalizeLanguagePreference(
    value,
    navigatorLanguage
  );
  void i18n.changeLanguage(normalizedLanguage);
};
