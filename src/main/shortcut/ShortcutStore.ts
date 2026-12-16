// Persistence layer for shortcut configuration using manual JSON file persistence.
import { app } from 'electron';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import type {
  ShortcutAction,
  ShortcutBinding,
  ShortcutConfig,
} from 'shared/shortcut/types';
import { SHORTCUT_CONFIG_VERSION } from 'shared/shortcut/types';
import { createAppLogger } from 'lib/logger';
import { ShortcutResolver } from './ShortcutResolver';

const SHORTCUT_CONFIG_FILE = 'shortcut-config.json';
const OLD_AI_SEND_FOCUS_WHEN = "focusedArea == 'chatInput' && !modalOpen";
const AI_SEND_PENDING_WHEN = 'canSubmitPendingQuestion == true && !modalOpen';
const logger = createAppLogger('main');
let storeWriteQueue = Promise.resolve();

const getConfigPath = () => join(app.getPath('userData'), SHORTCUT_CONFIG_FILE);

const enqueueWrite = <T>(operation: () => Promise<T>): Promise<T> => {
  const next = storeWriteQueue.then(operation, operation);
  storeWriteQueue = next.then(() => undefined, () => undefined);
  return next;
};

const writeConfig = async (config: ShortcutConfig): Promise<void> => {
  const filePath = getConfigPath();
  const tempPath = `${filePath}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  await writeFile(tempPath, JSON.stringify(config, null, 2), 'utf8');
  await rename(tempPath, filePath);
};

const readConfig = async (): Promise<ShortcutConfig | null> => {
  const filePath = getConfigPath();
  try {
    const contents = await readFile(filePath, 'utf8');
    const parsed = JSON.parse(contents) as ShortcutConfig;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.bindings)) {
      return null;
    }
    return parsed;
  } catch {
    try {
      await readFile(filePath, 'utf8'); // check if file exists but is corrupt
      const corruptedPath = `${filePath}.corrupt-${Date.now()}`;
      await rename(filePath, corruptedPath);
      logger.warn('shortcut.config.corrupted', { path: filePath, backupPath: corruptedPath });
    } catch {
      // file doesn't exist, expected on first run
    }
    return null;
  }
};

export class ShortcutStore {
  expandDefaults(actions: ShortcutAction[]): ShortcutBinding[] {
    const bindings: ShortcutBinding[] = [];
    for (const action of actions) {
      for (const preset of action.defaultBindings) {
        const id = `default-${action.id}-${preset.scope}-${preset.accelerator}`;
        bindings.push({
          id,
          actionId: action.id,
          accelerator: preset.accelerator,
          scope: preset.scope,
          enabled: preset.enabled ?? true,
          when: preset.when,
          platform: preset.platform ?? 'all',
          priority: 0,
          source: 'default',
        });
      }
    }
    return bindings;
  }

  getDefaults(actions: ShortcutAction[]): ShortcutConfig {
    return {
      version: SHORTCUT_CONFIG_VERSION,
      bindings: this.expandDefaults(actions),
      lastModified: Date.now(),
    };
  }

  async load(actions: ShortcutAction[]): Promise<ShortcutConfig> {
    try {
      const raw = await enqueueWrite(() => readConfig());
      if (!raw) return this.getDefaults(actions);

      let config = raw;
      if (raw.version < SHORTCUT_CONFIG_VERSION) {
        config = this.migrate(raw);
      }

      // Merge default bindings for actions not present in the saved config
      const existingActionIds = new Set(config.bindings.map((b) => b.actionId));
      const missingActions = actions.filter((a) => !existingActionIds.has(a.id));
      if (missingActions.length > 0) {
        const defaults = this.expandDefaults(missingActions);
        config = {
          ...config,
          bindings: [...config.bindings, ...defaults],
          lastModified: Date.now(),
        };
      }

      config = this.migrateSavedDefaultBindings(config);

      return config;
    } catch (err) {
      logger.error('shortcut.config.loadFailed', { error: String(err) });
      return this.getDefaults(actions);
    }
  }

  async save(config: ShortcutConfig): Promise<void> {
    config.lastModified = Date.now();
    await enqueueWrite(() => writeConfig(config));
  }

  migrate(config: ShortcutConfig): ShortcutConfig {
    return {
      version: SHORTCUT_CONFIG_VERSION,
      bindings: config.bindings.map((b) => ({
        ...b,
        platform: b.platform ?? 'all',
        source: b.source ?? 'user',
        priority: b.priority ?? 0,
      })),
      lastModified: Date.now(),
    };
  }

  private migrateSavedDefaultBindings(config: ShortcutConfig): ShortcutConfig {
    let changed = false;
    const bindings = config.bindings.map((binding) => {
      // 中文：只迁移旧默认键；若新组合已被占用则保留旧键，避免覆盖用户设置。
      if (
        binding.source === 'default' &&
        binding.actionId === 'window.toggleVisibility' &&
        binding.accelerator === 'Mod+Shift+O'
      ) {
        const occupied = config.bindings.some(
          other =>
            other.id !== binding.id &&
            other.enabled &&
            (['darwin', 'win32', 'linux'] as const).some(platform => {
              if (other.platform !== 'all' && other.platform !== platform)
                return false;
              const resolver = new ShortcutResolver(platform);
              return (
                resolver.resolve(other.accelerator).accelerator.toLowerCase() ===
                resolver.resolve('Mod+Shift+H').accelerator.toLowerCase()
              );
            })
        );
        if (!occupied) {
          changed = true;
          return { ...binding, accelerator: 'Mod+Shift+H' };
        }
      }
      if (
        binding.source !== 'default' ||
        binding.actionId !== 'ai.send' ||
        binding.when !== OLD_AI_SEND_FOCUS_WHEN
      ) {
        return binding;
      }
      changed = true;
      return {
        ...binding,
        when: AI_SEND_PENDING_WHEN,
      };
    });
    if (!changed) {
      return config;
    }
    return {
      ...config,
      bindings,
      lastModified: Date.now(),
    };
  }
}
