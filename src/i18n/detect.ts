import type { SupportedLanguage } from './resources';

const CHINESE_LANGUAGE_PREFIX = 'zh';

export type LanguagePreference = 'auto' | SupportedLanguage;

export const normalizeLanguagePreference = (
  preference: LanguagePreference,
  navigatorLanguage?: string | null
): SupportedLanguage => {
  if (preference === 'zh-CN' || preference === 'en') {
    return preference;
  }

  const resolvedLanguage = navigatorLanguage?.toLowerCase() ?? '';
  if (resolvedLanguage.startsWith(CHINESE_LANGUAGE_PREFIX)) {
    return 'zh-CN';
  }

  if (resolvedLanguage.length > 0) {
    return 'en';
  }

  return 'zh-CN';
};
