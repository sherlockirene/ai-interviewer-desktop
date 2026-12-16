// Text constants for MainScreen UI.
import { createI18nTextProxy } from 'i18n/proxyText';

const MAIN_SCREEN_TEXT_FALLBACK = {
  nav: {
    settings: 'Settings',
    about: 'About',
    reviewPlan: 'Review plans',
  },
  title: '',
  description: '',
  header: {
    navigationItems: ['Interviews', 'Replay', 'Settings'],
  },
  audio: {
    system: 'System Audio',
    unknown: 'Unknown Device',
  },
  stt: {
    disabledHint: 'Configure STT in Settings.',
  },
  status: {
    permissionDenied: 'Microphone permission denied.',
    micRequestFailed: 'Microphone request failed.',
    micSettingsOpenFailed: 'Unable to open microphone settings.',
    authRequired: 'Sign in required before generating AI answers.',
    providerNotConfigured: 'Provider not configured.',
    retryableError: 'Something went wrong. Try again.',
    fatalError: 'Unexpected error. Please restart.',
  },
  replayControls: {
    collapse: 'Collapse interviews',
    expand: 'Expand interviews',
    create: 'New interview',
    updateAvailable: 'Update Available',
    updateVersion: 'v{{version}}',
    updateReady: 'Update Ready',
    updatingUpdate: 'Updating...',
    installUpdate: 'Install Update',
    updateError: 'Update Failed',
    updateRetry: 'Retry',
    updateChecking: 'Checking...',
    updateDownload: 'Download Update',
    updateInstallHint: 'The app will quit. Open the disk image and drag the app to the Applications folder.',
  },
  modal: {
    settingsTitle: 'Settings',
    settingsAria: 'Settings dialog',
    aboutTitle: 'About',
    aboutAria: 'About dialog',
    close: 'Close dialog',
  },
} as const;

export const MAIN_SCREEN_TEXT = createI18nTextProxy(
  'interview',
  'main',
  MAIN_SCREEN_TEXT_FALLBACK
);

export type MainScreenText = typeof MAIN_SCREEN_TEXT;
