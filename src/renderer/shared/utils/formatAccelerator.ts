const MAC_DISPLAY_MAP: Record<string, string> = {
  Mod: '\u2318',    // ⌘
  Cmd: '\u2318',    // ⌘
  Command: '\u2318', // ⌘
  Ctrl: '\u2303',   // ⌃
  Control: '\u2303', // ⌃
  Alt: '\u2325',    // ⌥
  Option: '\u2325', // ⌥
  Shift: '\u21E7',  // ⇧
};

const KEY_DISPLAY_MAP: Record<string, string> = {
  Enter: '\u21B5', // ↵
  Left: '\u2190',  // ←
  Right: '\u2192', // →
  Up: '\u2191',    // ↑
  Down: '\u2193',  // ↓
  Space: '\u2423', // ␣
};

export function formatAcceleratorForDisplay(
  accelerator: string,
  platform: string,
): string[] {
  if (!accelerator) return [];

  const parts = accelerator.split('+');
  const isMac = platform === 'darwin';

  if (isMac) {
    return parts.map((part) => {
      return MAC_DISPLAY_MAP[part] ?? KEY_DISPLAY_MAP[part] ?? part;
    });
  }

  // Windows / Linux: replace Mod with Ctrl
  return parts.map((part) => (part === 'Mod' ? 'Ctrl' : part));
}
