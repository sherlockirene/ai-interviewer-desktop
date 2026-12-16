// Top-level orchestrator that wires all shortcut sub-modules together.

import { join } from 'node:path';
import type { BrowserWindow, WebContents } from 'electron';
import { nativeImage } from 'electron';
import { createAppLogger } from 'lib/logger';
import { validateShortcutAccelerator } from 'shared/shortcut/accelerator';
import { SHORTCUT_IPC_CHANNELS } from 'shared/shortcut/ipc';
import type {
  ShortcutAction,
  ShortcutActionId,
  ShortcutBinding,
  ShortcutConfig,
  ShortcutConflict,
  ShortcutContext,
  ShortcutPlatform,
  ShortcutScope,
} from 'shared/shortcut/types';
import { ConflictDetector } from './ConflictDetector';
import { GlobalAdapter } from './GlobalAdapter';
import { LocalAdapter } from './LocalAdapter';
import { ShortcutContextManager } from './ShortcutContextManager';
import { type MainHandler, ShortcutDispatcher } from './ShortcutDispatcher';
import { ShortcutRegistry } from './ShortcutRegistry';
import { ShortcutResolver } from './ShortcutResolver';
import { ShortcutStore } from './ShortcutStore';
import { BUILT_IN_ACTIONS } from './shortcutActions';

const logger = createAppLogger('main');

export interface ElectronModules {
  globalShortcut: Electron.GlobalShortcut;
  app: Electron.App;
}

export class ShortcutManager {
  private initialized = false;
  private store: ShortcutStore;
  private registry: ShortcutRegistry;
  private resolver: ShortcutResolver;
  private contextManager: ShortcutContextManager;
  private conflictDetector: ConflictDetector;
  private dispatcher: ShortcutDispatcher;
  private globalAdapter: GlobalAdapter;
  private localAdapter: LocalAdapter | null = null;
  private config: ShortcutConfig | null = null;
  private platform: ShortcutPlatform;
  private ipcSend: (channel: string, ...args: unknown[]) => void;
  private getWindow: () => BrowserWindow | null;
  private isToggling = false;
  private app: Electron.App;
  private static readonly TOGGLE_COOLDOWN_MS = 300;
  private lastToggleTime = 0;

  constructor(
    electronModules: ElectronModules,
    ipcSend: (channel: string, ...args: unknown[]) => void,
    getWindow?: () => BrowserWindow | null
  ) {
    this.getWindow = getWindow ?? (() => null);
    this.platform = process.platform as ShortcutPlatform;
    this.ipcSend = ipcSend;
    this.app = electronModules.app;

    this.store = new ShortcutStore();
    this.registry = new ShortcutRegistry();
    this.resolver = new ShortcutResolver(this.platform);
    this.contextManager = new ShortcutContextManager();
    this.conflictDetector = new ConflictDetector();
    this.dispatcher = new ShortcutDispatcher(ipcSend);
    this.globalAdapter = new GlobalAdapter(
      electronModules.globalShortcut,
      this.resolver,
      this.platform
    );
  }

  async init(): Promise<void> {
    if (this.initialized) return;

    // 1. Register built-in actions
    this.registry.registerActions(BUILT_IN_ACTIONS);

    // 2. Load config from persistent store
    this.config = await this.store.load(BUILT_IN_ACTIONS);

    // 3. Set bindings in the registry for matching
    this.registry.setBindings(this.config.bindings);

    // 4. Register global shortcuts with OS
    const globalBindings = this.config.bindings.filter(
      b => b.scope === 'global' && b.enabled
    );
    this.globalAdapter.registerAll(globalBindings, b => {
      this.handleTrigger(b, 'global');
    });

    // 5. Register main-process action handlers
    this.dispatcher.registerMainHandler('window.toggleVisibility', () => {
      const win = this.getWindow();
      if (!win) {
        logger.debug('[dock] toggleVisibility: no window');
        return;
      }
      const now = Date.now();
      if (now - this.lastToggleTime < ShortcutManager.TOGGLE_COOLDOWN_MS) {
        logger.debug('[dock] toggleVisibility: cooldown');
        return;
      }
      this.lastToggleTime = now;

      if (this.isToggling) {
        logger.debug('[dock] toggleVisibility: blocked by isToggling guard');
        return;
      }

      this.isToggling = true;
      const wasVisible = win.isVisible();
      const wasMinimized = win.isMinimized();
      const becomingVisible = wasMinimized || !wasVisible;
      logger.debug(
        `[dock] toggleVisibility: visible=${wasVisible} minimized=${wasMinimized} becomingVisible=${becomingVisible}`
      );
      try {
        if (becomingVisible) {
          // ORDER: 1. show dock tile → 2. set icon (tile exists now) → 3. show window
          if (process.platform === 'darwin') {
            logger.debug('[dock] setActivationPolicy: regular');
            this.app.setActivationPolicy('regular');
          }
          logger.debug('[dock] win.show / restore...');
          if (wasMinimized) {
            win.restore();
          } else {
            win.show();
          }
          win.focus();
        } else {
          // ORDER MATTERS: hide dock BEFORE window to avoid flash
          if (process.platform === 'darwin') {
            logger.debug('[dock] setActivationPolicy: accessory');
            this.app.setActivationPolicy('accessory');
          }
          logger.debug('[dock] win.hide...');
          win.hide();
        }
        logger.debug(`[dock] done: now visible=${win.isVisible()}`);
        this.ipcSend(SHORTCUT_IPC_CHANNELS.visibilityChanged, {
          visible: win.isVisible(),
        });
      } finally {
        this.isToggling = false;
      }
    });

    this.initialized = true;
  }

  attachLocal(webContents: WebContents): void {
    if (this.localAdapter) {
      this.localAdapter.detach();
    }
    const localAdapter = new LocalAdapter(
      webContents,
      this.resolver,
      this.platform
    );
    localAdapter.attach(combo => {
      return this.handleTriggerFromCombo(
        combo.accelerator,
        combo.modifiers,
        combo.key,
        combo.scope
      );
    });
    this.localAdapter = localAdapter;
  }

  async handleConfigUpdate(newConfig: ShortcutConfig): Promise<{
    saved: boolean;
    conflicts: ShortcutConflict[];
    config?: ShortcutConfig;
  }> {
    // Validate the new config for conflicts
    const actions = this.registry.getAllActions();
    const conflicts = this.conflictDetector
      .checkAll(newConfig.bindings, actions, this.platform)
      .filter(conflict => {
        // 中文：保留历史非法项供重新录制，但不让未改动的坏键阻塞其他项的修复。
        // 新增、启用或更改组合仍需严格校验；动作、作用域及冲突校验不能跳过。
        if (conflict.source !== 'validation' || !conflict.code) return true;
        return conflict.affectedBindings.some(id => {
          const previous = this.config?.bindings.find(
            binding => binding.id === id
          );
          const next = newConfig.bindings.find(binding => binding.id === id);
          return (
            !previous ||
            !next ||
            previous.accelerator !== next.accelerator ||
            previous.scope !== next.scope ||
            previous.enabled !== next.enabled
          );
        });
      });

    // Reject if there are error-level conflicts
    const hasErrors = conflicts.some(c => c.level === 'error');
    if (hasErrors) {
      return { saved: false, conflicts };
    }

    // Persist the new config
    await this.store.save(newConfig);
    this.config = newConfig;

    // Update the registry
    this.registry.setBindings(newConfig.bindings);

    // Re-register global shortcuts with the new bindings
    this.globalAdapter.unregisterAll();
    const globalBindings = newConfig.bindings.filter(
      b => b.scope === 'global' && b.enabled
    );
    const results = this.globalAdapter.registerAll(globalBindings, b => {
      this.handleTrigger(b, 'global');
    });

    // Emit registerFailed for any adapter failures
    for (const result of results) {
      if (!result.ok) {
        conflicts.push({
          level: 'error',
          source: 'os',
          code: result.reason === 'invalid' ? 'invalid' : 'registrationFailed',
          message: 'Shortcut could not be registered',
          affectedBindings: [result.bindingId],
        });
        this.ipcSend(SHORTCUT_IPC_CHANNELS.registerFailed, {
          bindingId: result.bindingId,
          accelerator:
            globalBindings.find(b => b.id === result.bindingId)?.accelerator ??
            '',
        });
      }
    }

    // Emit config-changed with the actual config
    this.ipcSend(SHORTCUT_IPC_CHANNELS.configChanged, newConfig);

    return { saved: true, conflicts, config: newConfig };
  }

  handleContextUpdate(partial: Partial<ShortcutContext>): void {
    this.contextManager.updateContext(partial);
  }

  getAllActions(): ShortcutAction[] {
    return this.registry.getAllActions();
  }

  getConfig(): ShortcutConfig | null {
    if (!this.config) return null;
    return {
      ...this.config,
      bindings: this.config.bindings.map(b => ({ ...b })),
    };
  }

  getDefaults(): ShortcutConfig {
    return this.store.getDefaults(BUILT_IN_ACTIONS);
  }

  validateBinding(binding: ShortcutBinding): ShortcutConflict[] {
    const existingBindings = this.config?.bindings ?? [];
    const actions = this.registry.getAllActions();
    return this.conflictDetector.check(
      binding,
      existingBindings,
      actions,
      this.platform
    );
  }

  registerMainHandler(actionId: ShortcutActionId, handler: MainHandler): void {
    this.dispatcher.registerMainHandler(actionId, handler);
  }

  /** Trigger a registered action by ID (for E2E testing). */
  triggerAction(actionId: string): boolean {
    const action = this.registry.getAction(actionId as ShortcutActionId);
    if (!action) return false;
    const binding: ShortcutBinding = {
      id: `test-${actionId}`,
      actionId: actionId as ShortcutActionId,
      accelerator: '',
      scope: 'global',
      enabled: true,
      platform: this.platform,
      source: 'default',
    };
    this.dispatcher.dispatch({
      action,
      binding,
      context: this.contextManager.getContext(),
    });
    return true;
  }

  /** Set macOS dock icon from the project's icon file */
  private setDockIcon(): void {
    const iconPath = join(
      __dirname,
      '../../../src/resources/build/icons/icon.png'
    );
    const icon = nativeImage.createFromPath(iconPath);
    if (!icon.isEmpty()) {
      this.app.dock?.setIcon(icon);
      logger.debug(`[dock] setDockIcon: ok path=${iconPath}`);
    } else {
      logger.warn(`[dock] setDockIcon: icon empty path=${iconPath}`);
    }
  }

  destroy(): void {
    this.globalAdapter.unregisterAll();
    if (this.localAdapter) {
      this.localAdapter.detach();
      this.localAdapter = null;
    }
    this.initialized = false;
  }

  // --- Private trigger pipeline ---

  private handleTrigger(
    binding: ShortcutBinding,
    scope: 'global' | 'local'
  ): boolean {
    const parsed = this.resolver.parse(binding.accelerator);
    return this.handleTriggerFromCombo(
      binding.accelerator,
      parsed.modifiers,
      parsed.key,
      scope
    );
  }

  private handleTriggerFromCombo(
    accelerator: string,
    modifiers: string[],
    key: string,
    scope: ShortcutScope
  ): boolean {
    if (this.contextManager.getContext().isRecordingShortcut) return false;

    const candidates = this.registry
      .match({ accelerator, modifiers, key }, scope)
      .filter(
        binding =>
          validateShortcutAccelerator(binding.accelerator, binding.scope).valid
      );
    if (candidates.length === 0) {
      logger.debug(
        `[shortcut] key=${accelerator} scope=${scope} matched=0 \u274c`
      );
      return false;
    }

    const context = this.contextManager.getContext();
    const matched: ShortcutBinding[] = [];
    const filtered: ShortcutBinding[] = [];
    for (const b of candidates) {
      const result = this.contextManager.evaluateWhen(b.when);
      if (result.matched) {
        matched.push(b);
      } else {
        filtered.push(b);
      }
    }

    if (matched.length === 0) {
      const explainWhy = filtered[0]?.when ?? 'unknown';
      logger.debug(
        `[shortcut] key=${accelerator} scope=${scope} matched=${candidates.length} filtered=0 reason="when: ${explainWhy}" \u274c`
      );
      return false;
    }

    matched.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
    const selected = matched[0];
    const action = this.registry.getAction(selected.actionId);
    if (!action) {
      logger.warn(`[shortcut] action not found for ${selected.actionId}`);
      return false;
    }

    logger.debug(
      `[shortcut] key=${accelerator} scope=${scope} matched=${candidates.length} filtered=${matched.length} dispatched=${action.id}(binding=${selected.id}) \u2705`
    );
    this.dispatcher.dispatch({ action, binding: selected, context });
    return true;
  }
}
