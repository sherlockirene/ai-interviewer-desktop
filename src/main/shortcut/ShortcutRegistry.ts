// Centralized action registry and binding index. Match only, no dispatch.
import type {
  NormalizedKeyCombo,
  ShortcutAction,
  ShortcutActionId,
  ShortcutBinding,
  ShortcutPlatform,
  ShortcutScope,
} from 'shared/shortcut/types';
import { ShortcutResolver } from './ShortcutResolver';

export class ShortcutRegistry {
  private actions = new Map<ShortcutActionId, ShortcutAction>();
  private bindings: ShortcutBinding[] = [];
  private readonly resolver: ShortcutResolver;

  constructor(
    /** 中文：按平台解析 Mod，显式 Cmd/Ctrl 保持各自含义。 */ platform: ShortcutPlatform = process.platform as ShortcutPlatform
  ) {
    this.resolver = new ShortcutResolver(platform);
  }

  registerActions(actions: ShortcutAction[]): void {
    for (const action of actions) {
      this.actions.set(action.id, action);
    }
  }

  setBindings(bindings: ShortcutBinding[]): void {
    this.bindings = bindings;
  }

  match(combo: NormalizedKeyCombo, scope: ShortcutScope): ShortcutBinding[] {
    return this.bindings.filter(b => {
      if (!b.enabled) return false;
      if (b.scope !== scope) return false;
      return this.comboMatches(b.accelerator, combo);
    });
  }

  private comboMatches(
    accelerator: string,
    combo: NormalizedKeyCombo
  ): boolean {
    return (
      this.resolver.resolve(accelerator).accelerator ===
      this.resolver.resolve([...combo.modifiers, combo.key].join('+'))
        .accelerator
    );
  }

  getAction(id: ShortcutActionId): ShortcutAction | undefined {
    return this.actions.get(id);
  }

  getAllActions(): ShortcutAction[] {
    return Array.from(this.actions.values());
  }

  getBindingsForAction(actionId: ShortcutActionId): ShortcutBinding[] {
    return this.bindings.filter(b => b.actionId === actionId);
  }
}
