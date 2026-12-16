import type { WebContents } from 'electron';
import { keyboardEventToAccelerator } from 'shared/shortcut/accelerator';
import type { ShortcutPlatform, ShortcutScope } from 'shared/shortcut/types';
import type { ShortcutResolver } from './ShortcutResolver';

const MODIFIER_MAP: Record<string, string> = {
  cmd: 'Cmd',
  command: 'Cmd',
  super: 'Cmd',
  meta: 'Cmd',
  ctrl: 'Ctrl',
  control: 'Ctrl',
  alt: 'Alt',
  option: 'Alt',
  shift: 'Shift',
};

// Accelerators that Electron would handle as page reload if not prevented.
// These are always blocked to prevent accidental navigations, even when no
// matching shortcut binding exists. The input still flows through to the
// handler so the shortcut matching system can dispatch bound actions.
const BLOCKED_RELOAD_ACCELERATORS = new Set([
  'Cmd+R',
  'Cmd+Shift+R',
  'Ctrl+R',
  'Ctrl+Shift+R',
  'Command+R',
  'Command+Shift+R',
  'F5',
]);

export class LocalAdapter {
  private attached = false;
  constructor(
    private webContents: WebContents,
    private resolver: ShortcutResolver,
    private platform: ShortcutPlatform
  ) {}

  attach(
    handler: (combo: {
      accelerator: string;
      key: string;
      modifiers: string[];
      scope: ShortcutScope;
    }) => boolean
  ): void {
    if (this.attached) return;
    this.attached = true;
    this.webContents.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown') return;
      const modifierNames = input.modifiers
        .map((m: string) => MODIFIER_MAP[m.toLowerCase()] ?? null)
        .filter(Boolean) as string[];
      const accelerator = keyboardEventToAccelerator(
        {
          key: input.key,
          code: input.code,
          isComposing: input.isComposing,
          metaKey: modifierNames.includes('Cmd'),
          ctrlKey: modifierNames.includes('Ctrl'),
          altKey: modifierNames.includes('Alt'),
          shiftKey: modifierNames.includes('Shift'),
        },
        this.platform,
        false
      );
      if (!accelerator) return;

      // Always block Electron's page reload shortcuts to prevent accidental
      // navigations. The input still continues through to the handler below
      // so the shortcut matching system can dispatch any bound action.
      if (BLOCKED_RELOAD_ACCELERATORS.has(accelerator)) {
        event.preventDefault();
      }

      const validation = this.resolver.validate(accelerator);
      if (!validation.valid) return;
      const normalized = this.resolver.resolve(accelerator);

      const handled = handler({
        accelerator: normalized.accelerator,
        key: normalized.key,
        modifiers: normalized.modifiers,
        scope: 'local',
      });

      // Only prevent default browser behavior when we actually handled the shortcut
      if (handled) {
        event.preventDefault();
      }
    });
  }

  detach(): void {
    this.webContents.removeAllListeners('before-input-event');
    this.attached = false;
  }
}
