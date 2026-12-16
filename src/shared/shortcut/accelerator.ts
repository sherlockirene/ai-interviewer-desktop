// 中文：录制和本地触发共用的纯按键转换及安全规则，不访问 DOM、IPC 或系统注册。
import type { ShortcutPlatform, ShortcutScope } from './types';

/** 中文：浏览器/Electron 按键事件的最小只读输入。 */
export interface ShortcutKeyInput {
  /** 中文：布局或输入法产生的键值，不直接持久化。 */
  key: string;
  /** 中文：基础按键代码，用于还原 Shift 标点及全角字符。 */
  code?: string;
  /** 中文：命令、控制、选项及 Shift 修饰键状态。 */
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  /** 中文：输入法组合中事件不得作为快捷键。 */
  isComposing?: boolean;
}

/** 中文：可打印键的基础字符，Shift 单独保留，避免产生不可解析的双加号。 */
const CODE_KEYS: Record<string, string> = {
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Backquote: '`',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Space: 'Space',
  NumpadAdd: 'numadd',
  NumpadSubtract: 'numsub',
  NumpadMultiply: 'nummult',
  NumpadDivide: 'numdiv',
  NumpadDecimal: 'numdec',
};
const NAMED_KEYS = new Set([
  'Space',
  'Plus',
  'Tab',
  'CapsLock',
  'Numlock',
  'Backspace',
  'Delete',
  'Insert',
  'Return',
  'Enter',
  'Up',
  'Down',
  'Left',
  'Right',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'Escape',
  'Esc',
  'PrintScreen',
  'VolumeUp',
  'VolumeDown',
  'VolumeMute',
  'MediaNextTrack',
  'MediaPreviousTrack',
  'MediaStop',
  'MediaPlayPause',
  'numadd',
  'numsub',
  'nummult',
  'numdiv',
  'numdec',
]);
/** 中文：允许的修饰键名称，录制转换与持久化校验共用。 */
export const SHORTCUT_MODIFIERS = new Set([
  'Mod',
  'Cmd',
  'Command',
  'Super',
  'Meta',
  'Ctrl',
  'Control',
  'Alt',
  'Option',
  'Shift',
]);

/** 中文：将布局事件转换为 Electron 基础键名；无法确定或输入法组合中返回空值。 */
export function keyboardEventToAccelerator(
  /** 中文：原始按键与修饰键，只读。 */
  input: ShortcutKeyInput,
  /** 中文：决定主命令键为 macOS Command 或其他平台 Control。 */
  platform: ShortcutPlatform,
  /** 中文：录制保存用 Mod；本地触发用显式 Cmd/Ctrl。 */
  symbolic = true
): string | null {
  if (
    input.isComposing ||
    ['Process', 'Dead', 'Unidentified'].includes(input.key) ||
    SHORTCUT_MODIFIERS.has(input.key) ||
    !input.key
  )
    return null;
  let key = input.key;
  const code = input.code ?? '';
  if (key.startsWith('Arrow')) key = key.slice(5);
  else if (key === ' ') key = 'Space';
  else if (/^[a-z]$/i.test(key)) key = key.toUpperCase();
  else if (input.code && CODE_KEYS[input.code]) key = CODE_KEYS[input.code];
  else if (/^Digit[0-9]$/.test(code)) key = code.slice(5);
  else if (/^Key[A-Z]$/.test(code) && !/^[\x20-\x7e]$/.test(key))
    key = code.slice(3);
  else if (key === '+') key = 'Plus';
  const modifiers: string[] = [];
  if (input.metaKey)
    modifiers.push(
      symbolic && (platform === 'darwin' || platform === 'all') ? 'Mod' : 'Cmd'
    );
  if (input.ctrlKey)
    modifiers.push(
      symbolic && platform !== 'darwin' && platform !== 'all' ? 'Mod' : 'Ctrl'
    );
  if (input.altKey) modifiers.push('Alt');
  if (input.shiftKey) modifiers.push('Shift');
  return [...modifiers, key].join('+');
}

/** 中文：安全校验原因直接用于本地化提示，主进程保存及 UI 录制使用同一规则。 */
export type ShortcutValidationCode =
  | 'invalid'
  | 'typingConflict'
  | 'globalModifierRequired';

/** 中文：语法和打字冲突校验，不调用原生注册或修改绑定。 */
export function validateShortcutAccelerator(
  /** 中文：待保存的 Electron 基础键组合。 */
  accelerator: string,
  /** 中文：全局普通按键要求命令修饰键；局部允许导航键。 */
  scope: ShortcutScope = 'local'
): { valid: boolean; code?: ShortcutValidationCode; error?: string } {
  const parts = accelerator.split('+');
  const key = parts[parts.length - 1];
  const mods = parts.slice(0, -1);
  const functionKey = /^F([1-9]|1[0-9]|2[0-4])$/.test(key);
  const printable =
    /^[\x21-\x7e]$/.test(key) ||
    key === 'Space' ||
    key === 'Plus' ||
    /^num([0-9]|add|sub|mult|div|dec)$/.test(key);
  if (
    !accelerator ||
    parts.length > 5 ||
    mods.some(mod => !SHORTCUT_MODIFIERS.has(mod)) ||
    new Set(mods).size !== mods.length ||
    !(printable || functionKey || NAMED_KEYS.has(key))
  ) {
    return {
      valid: false,
      code: 'invalid',
      error: 'Unsupported shortcut key or modifier',
    };
  }
  const command = mods.some(mod =>
    ['Mod', 'Cmd', 'Command', 'Super', 'Meta', 'Ctrl', 'Control'].includes(mod)
  );
  if (printable && !command)
    return {
      valid: false,
      code: 'typingConflict',
      error: 'Add Command or Ctrl to avoid interfering with typing',
    };
  if (scope === 'global' && !command && !functionKey)
    return {
      valid: false,
      code: 'globalModifierRequired',
      error: 'Global shortcuts require Command or Ctrl',
    };
  return { valid: true };
}
