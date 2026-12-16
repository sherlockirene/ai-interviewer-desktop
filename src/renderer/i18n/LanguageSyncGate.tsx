import { useEffect, useState, type ReactNode } from 'react';
import i18n from 'i18n';
import {
  normalizeLanguagePreference,
  type LanguagePreference,
} from 'i18n/detect';
import { useSettingsStore } from '../store/settings/useSettingsStore';

const resolveNavigatorLanguage = (): string | undefined => {
  if (typeof navigator === 'undefined') {
    return undefined;
  }
  return navigator.language;
};

const syncLanguagePreference = async (
  preference: LanguagePreference
): Promise<void> => {
  const normalizedLanguage = normalizeLanguagePreference(
    preference,
    resolveNavigatorLanguage()
  );
  if (i18n.language === normalizedLanguage) {
    return;
  }
  await i18n.changeLanguage(normalizedLanguage);
};

export interface LanguageSyncGateProps {
  children: ReactNode;
}

export const LanguageSyncGate = ({ children }: LanguageSyncGateProps) => {
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let isMounted = true;
    let syncRevision = 0;
    const applyLanguage = async (
      preference: LanguagePreference
    ): Promise<void> => {
      const revision = ++syncRevision;
      try {
        await syncLanguagePreference(preference);
      } finally {
        if (isMounted && revision === syncRevision) {
          setIsReady(true);
        }
      }
    };

    const unsubscribeStore = useSettingsStore.subscribe((state, previous) => {
      if (state.language === previous.language) {
        return;
      }
      void applyLanguage(state.language);
    });

    const persistApi = useSettingsStore.persist;
    let unsubscribeHydration: () => void = () => {};

    if (persistApi.hasHydrated()) {
      void applyLanguage(useSettingsStore.getState().language);
    } else {
      unsubscribeHydration = persistApi.onFinishHydration(state => {
        void applyLanguage(state.language);
      });
    }

    return () => {
      isMounted = false;
      unsubscribeHydration();
      unsubscribeStore();
    };
  }, []);

  return isReady ? children : null;
};
