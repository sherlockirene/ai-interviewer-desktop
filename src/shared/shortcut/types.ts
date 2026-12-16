// Shared shortcut types used across main, preload, and renderer.

export type ShortcutScope = 'global' | 'local';

export type ShortcutPlatform = 'all' | 'darwin' | 'win32' | 'linux';

export type ShortcutTarget = 'main' | 'renderer';

export type ShortcutCategory =
  | 'window'
  | 'capture'
  | 'stt'
  | 'ai'
  | 'prompter'
  | 'session';

export type ShortcutActionId =
  | 'window.toggleAlwaysOnTop'
  | 'window.toggleVisibility'
  | 'window.increaseOpacity'
  | 'window.decreaseOpacity'
  | 'capture.screenshot'
  | 'stt.toggleRecording'
  | 'ai.send'
  | 'ai.regenerate'
  | 'prompter.toggleMode'
  | 'app.openSettings'
  | 'session.create';

export type ShortcutFocusedArea =
  | 'chatInput'
  | 'promptEditor'
  | 'questionPanel'
  | 'settings'
  | 'sttPanel'
  | 'none';

export interface ShortcutContext {
  route: string;
  focusedArea: ShortcutFocusedArea;
  modalOpen: boolean;
  isRecordingShortcut: boolean;
  prompterVisible: boolean;
  hasLastAnswer: boolean;
  canSubmitPendingQuestion: boolean;
}

export interface ShortcutBindingPreset {
  accelerator: string;
  scope: ShortcutScope;
  when?: string;
  platform?: ShortcutPlatform;
  enabled?: boolean;
}

export interface ShortcutAction {
  id: ShortcutActionId;
  label: string;
  description: string;
  category: ShortcutCategory;
  target: ShortcutTarget;
  allowScopes: ShortcutScope[];
  defaultBindings: ShortcutBindingPreset[];
}

export interface ShortcutBinding {
  id: string;
  actionId: ShortcutActionId;
  accelerator: string;
  scope: ShortcutScope;
  enabled: boolean;
  when?: string;
  platform: ShortcutPlatform;
  priority?: number;
  source: 'default' | 'user';
}

export interface ShortcutConfig {
  version: number;
  bindings: ShortcutBinding[];
  lastModified: number;
}

export type ConflictLevel = 'error' | 'warning' | 'info';

export type ConflictSource = 'internal' | 'os' | 'known-app' | 'validation';

export interface ShortcutConflict {
  /** 中文：稳定错误码供界面翻译，不将主进程错误原文当作用户提示。 */
  code?:
    | 'invalid'
    | 'typingConflict'
    | 'globalModifierRequired'
    | 'registrationFailed'
    | 'saveFailed';
  level: ConflictLevel;
  source: ConflictSource;
  message: string;
  affectedBindings: string[];
}

export interface AdapterRegisterResult {
  bindingId: string;
  ok: boolean;
  reason?: 'os-conflict' | 'invalid' | 'unsupported';
}

export interface ParsedAccelerator {
  modifiers: string[];
  key: string;
  raw: string;
}

export interface NormalizedKeyCombo {
  accelerator: string;
  modifiers: string[];
  key: string;
}

export const SHORTCUT_CONFIG_VERSION = 1;

export const DEFAULT_SHORTCUT_CONTEXT: ShortcutContext = {
  route: '/chat',
  focusedArea: 'none',
  modalOpen: false,
  isRecordingShortcut: false,
  prompterVisible: false,
  hasLastAnswer: false,
  canSubmitPendingQuestion: false,
};
