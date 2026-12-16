import type { ShortcutPlatform } from 'shared/shortcut/types';

export interface KnownShortcutEntry {
  accelerator: string;
  platforms: ShortcutPlatform[];
  description: string;
  app: string;
  source: 'os' | 'known-app';
}

export const KNOWN_OS_CONFLICTS: KnownShortcutEntry[] = [
  { accelerator: 'Cmd+Space', platforms: ['darwin', 'all'], description: 'Spotlight Search', app: 'macOS', source: 'os' },
  { accelerator: 'Cmd+Shift+3', platforms: ['darwin', 'all'], description: 'Screenshot (full screen)', app: 'macOS', source: 'os' },
  { accelerator: 'Cmd+Shift+4', platforms: ['darwin', 'all'], description: 'Screenshot (area)', app: 'macOS', source: 'os' },
  { accelerator: 'Cmd+Shift+5', platforms: ['darwin', 'all'], description: 'Screenshot (record)', app: 'macOS', source: 'os' },
  { accelerator: 'Cmd+Tab', platforms: ['darwin', 'all'], description: 'App Switcher', app: 'macOS', source: 'os' },
  { accelerator: 'Cmd+Option+Esc', platforms: ['darwin', 'all'], description: 'Force Quit', app: 'macOS', source: 'os' },
  { accelerator: 'Ctrl+Shift+Esc', platforms: ['win32', 'all'], description: 'Task Manager', app: 'Windows', source: 'os' },
  { accelerator: 'Win+D', platforms: ['win32', 'all'], description: 'Show Desktop', app: 'Windows', source: 'os' },
  { accelerator: 'Win+Shift+S', platforms: ['win32', 'all'], description: 'Snipping Tool', app: 'Windows', source: 'os' },
  { accelerator: 'Ctrl+Alt+T', platforms: ['linux', 'all'], description: 'Terminal', app: 'Linux', source: 'os' },
  { accelerator: 'Alt+F4', platforms: ['win32', 'linux', 'all'], description: 'Close Window', app: 'OS', source: 'os' },
];

export const KNOWN_APP_CONFLICTS: KnownShortcutEntry[] = [
  { accelerator: 'Alt+Shift+T', platforms: ['all'], description: 'Screenshot in Zoom', app: 'Zoom', source: 'known-app' },
  { accelerator: 'Alt+A', platforms: ['all'], description: 'Mute/Unmute in Zoom', app: 'Zoom', source: 'known-app' },
  { accelerator: 'Alt+V', platforms: ['all'], description: 'Start/Stop Video in Zoom', app: 'Zoom', source: 'known-app' },
  { accelerator: 'Alt+Shift+A', platforms: ['all'], description: 'Mute/Unmute in Tencent Meeting', app: '腾讯会议', source: 'known-app' },
  { accelerator: 'Alt+Shift+V', platforms: ['all'], description: 'Start/Stop Video in Tencent Meeting', app: '腾讯会议', source: 'known-app' },
];
