import type { globalShortcut } from 'electron';
import { createAppLogger } from 'lib/logger';
import { validateShortcutAccelerator } from 'shared/shortcut/accelerator';
import type {
  AdapterRegisterResult,
  ShortcutBinding,
  ShortcutPlatform,
} from 'shared/shortcut/types';
import type { ShortcutResolver } from './ShortcutResolver';

const logger = createAppLogger('main');

export class GlobalAdapter {
  private registrations = new Map<string, () => void>();

  constructor(
    private gs: typeof globalShortcut,
    private resolver: ShortcutResolver,
    private platform: ShortcutPlatform
  ) {}

  register(binding: ShortcutBinding, callback: () => void): boolean {
    if (!binding.enabled || binding.scope !== 'global') return true;
    if (!validateShortcutAccelerator(binding.accelerator, 'global').valid)
      return false;
    const resolved = this.resolver.resolve(binding.accelerator);
    let ok: boolean;
    try {
      ok = this.gs.register(resolved.accelerator, callback);
    } catch (error) {
      // 中文：单个系统注册失败不能中断其余绑定；只记录绑定标识和异常类型。
      logger.warn('shortcut.registration.failed', {
        bindingId: binding.id,
        errorName: error instanceof Error ? error.name : 'unknown',
      });
      return false;
    }
    if (ok)
      this.registrations.set(binding.id, () =>
        this.gs.unregister(resolved.accelerator)
      );
    else logger.warn(`globalShortcut.register failed: ${resolved.accelerator}`);
    return ok;
  }

  registerAll(
    bindings: ShortcutBinding[],
    callback: (binding: ShortcutBinding) => void
  ): AdapterRegisterResult[] {
    return bindings.map(b => {
      if (!b.enabled || b.scope !== 'global')
        return { bindingId: b.id, ok: true };
      if (!validateShortcutAccelerator(b.accelerator, 'global').valid)
        return { bindingId: b.id, ok: false, reason: 'invalid' };
      const ok = this.register(b, () => callback(b));
      return { bindingId: b.id, ok, reason: ok ? undefined : 'os-conflict' };
    });
  }

  unregister(binding: ShortcutBinding): void {
    const cleanup = this.registrations.get(binding.id);
    if (cleanup) {
      cleanup();
      this.registrations.delete(binding.id);
    }
  }

  unregisterAll(): void {
    this.gs.unregisterAll();
    this.registrations.clear();
  }
  isRegistered(accelerator: string): boolean {
    return this.gs.isRegistered(accelerator);
  }
}
