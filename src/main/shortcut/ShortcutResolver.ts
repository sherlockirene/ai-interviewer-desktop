import { validateShortcutAccelerator } from 'shared/shortcut/accelerator';
// Resolves symbolic Mod modifier to platform-specific key and normalizes accelerators.
import type {
  NormalizedKeyCombo,
  ParsedAccelerator,
  ShortcutPlatform,
} from 'shared/shortcut/types';

const MODIFIER_ORDER: Record<string, number> = {
  Cmd: 0,
  Command: 0,
  Super: 0,
  Meta: 0,
  Ctrl: 1,
  Control: 1,
  Alt: 2,
  Option: 2,
  Shift: 3,
};

const MOD_TO_PLATFORM: Record<ShortcutPlatform, string> = {
  darwin: 'Cmd',
  win32: 'Ctrl',
  linux: 'Ctrl',
  all: 'Cmd',
};

/** 中文：仅合并同义修饰键，不把 macOS Command 与 Control 混为一键。 */
const MODIFIER_CANONICAL: Record<string, string> = {
  Command: 'Cmd',
  Super: 'Cmd',
  Meta: 'Cmd',
  Control: 'Ctrl',
  Option: 'Alt',
};

export class ShortcutResolver {
  constructor(private readonly platform: ShortcutPlatform) {}

  resolve(accelerator: string): NormalizedKeyCombo {
    const parsed = this.parse(accelerator);
    const resolvedModifiers = parsed.modifiers.map(m =>
      m === 'Mod'
        ? MOD_TO_PLATFORM[this.platform]
        : (MODIFIER_CANONICAL[m] ?? m)
    );

    const normalized = [...resolvedModifiers].sort(
      (a, b) => (MODIFIER_ORDER[a] ?? 99) - (MODIFIER_ORDER[b] ?? 99)
    );

    const resolvedAccelerator =
      normalized.length > 0
        ? `${normalized.join('+')}+${parsed.key}`
        : parsed.key;

    return {
      accelerator: resolvedAccelerator,
      modifiers: normalized,
      key: parsed.key,
    };
  }

  parse(accelerator: string): ParsedAccelerator {
    const parts = accelerator.split('+');
    if (parts.length === 1) {
      return { modifiers: [], key: parts[0], raw: accelerator };
    }
    const key = parts[parts.length - 1];
    const modifiers = parts.slice(0, -1);
    return { modifiers, key, raw: accelerator };
  }

  validate(accelerator: string): { valid: boolean; error?: string } {
    return validateShortcutAccelerator(accelerator);
  }
}
