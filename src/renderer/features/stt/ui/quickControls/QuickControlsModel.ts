// View-model helpers for QuickControls rendering decisions.
import { createI18nTextProxy } from 'i18n/proxyText';

const QUICK_CONTROLS_TEXT_FALLBACK = {
  aria: {
    toggleCollapse: 'Collapse quick controls',
    toggleExpand: 'Expand quick controls',
    audioSource: 'Select audio source',
    audioRefresh: 'Refresh audio devices',
    transparency: 'Adjust transparency',
    pinOn: 'Unpin from top',
    pinOff: 'Pin on top',
    sttStart: 'Start STT listening',
    sttStop: 'Stop STT listening',
    sttCommit: 'Send sentence window to STT',
  },
  tooltip: {
    audioSource: 'Audio Source',
    stopToChangeDevice: 'Stop speech recognition before changing audio devices',
    audioRefresh: 'Refresh devices',
    transparency: 'Transparency',
    pin: 'Always on top',
    stt: 'STT control',
  },
  permission: {
    statusLabels: {
      checking: 'Checking',
      needsVerification: 'Verify source',
      available: 'Ready',
      needsUserAction: 'Action required',
      unavailable: 'Unavailable',
    },
    checking: 'Checking audio source permission',
    verificationRequired:
      'System audio permission is granted; verify the audio source',
    ready: 'Audio source ready',
    microphoneRequired: 'Microphone permission is required for this source',
    systemAudioRequired:
      'Screen recording permission is required to capture system audio',
    unavailable: 'Selected audio source is unavailable',
    request: 'Allow permission',
    openSettings: 'Open System Settings',
    retry: 'Check again',
    switchSource: 'Choose another audio source',
  },
} as const;

export const QUICK_CONTROLS_TEXT = createI18nTextProxy(
  'interview',
  'quickControls',
  QUICK_CONTROLS_TEXT_FALLBACK
);

type QuickControlAudioDevice = {
  id: string;
  label: string;
  isActive: boolean;
};

export const resolveToggleLabel = (isCollapsed: boolean): string => {
  return isCollapsed
    ? QUICK_CONTROLS_TEXT.aria.toggleExpand
    : QUICK_CONTROLS_TEXT.aria.toggleCollapse;
};

export const resolvePinLabel = (isAlwaysOnTop: boolean): string => {
  return isAlwaysOnTop
    ? QUICK_CONTROLS_TEXT.aria.pinOn
    : QUICK_CONTROLS_TEXT.aria.pinOff;
};

export const resolveSttLabel = (
  sttState: 'idle' | 'capturing' | 'error'
): string => {
  return sttState === 'capturing'
    ? QUICK_CONTROLS_TEXT.aria.sttStop
    : QUICK_CONTROLS_TEXT.aria.sttStart;
};

export const resolveSttTitle = (input: {
  sttControlEnabled: boolean;
  sttControlHint?: string;
}): string | undefined => {
  return input.sttControlEnabled
    ? QUICK_CONTROLS_TEXT.tooltip.stt
    : input.sttControlHint;
};

export const resolveActiveDeviceId = (
  audioDevices: QuickControlAudioDevice[]
): string => {
  return audioDevices.find(device => device.isActive)?.id ?? '';
};
