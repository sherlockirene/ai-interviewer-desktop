import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { normalizeLanguagePreference } from './detect';
import {
  I18N_NAMESPACES,
  I18N_SUPPORTED_LANGUAGES,
  i18nResources,
} from './resources';
import { warnMissingKeyOnce } from './missingKeyWarn';

const FALLBACK_LANGUAGE = 'zh-CN';
const isDev = Boolean(import.meta.env?.DEV);
const initialLanguage = normalizeLanguagePreference(
  'auto',
  typeof navigator === 'undefined' ? undefined : navigator.language
);

if (!i18next.isInitialized) {
  void i18next.use(initReactI18next).init({
    resources: i18nResources,
    lng: initialLanguage,
    fallbackLng: FALLBACK_LANGUAGE,
    supportedLngs: I18N_SUPPORTED_LANGUAGES,
    defaultNS: 'common',
    ns: I18N_NAMESPACES,
    interpolation: {
      escapeValue: false,
    },
    saveMissing: isDev,
    missingKeyHandler: (_, namespace, key) => {
      warnMissingKeyOnce(isDev, namespace, String(key));
    },
  });
}

export default i18next;
