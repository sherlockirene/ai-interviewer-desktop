# ShortcutManager Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a unified shortcut management module that centralizes all keyboard shortcuts (global + local) with user customization, conflict detection, and cross-platform support.

**Architecture:** 9 main-process modules (8 core + 1 orchestrator) in `src/main/shortcut/`, shared types/IPC in `src/shared/shortcut/`, preload bridge in `src/preload/shortcut/`, renderer UI cache and settings in `src/renderer/store/shortcut/` and `src/renderer/features/settings/`. Follows existing project patterns: `register*Ipc.ts`, `__test__/` sibling dirs, `shared/*/ipc.ts` channel constants, `create*API()` preload functions.

**Tech Stack:** Electron 34, TypeScript, React 19, Zustand (renderer cache), electron-store (main persistence), Vitest (TDD), vite (build)

---

## File Structure

```
src/shared/shortcut/
  types.ts                     — All shared type definitions + default actions
  ipc.ts                       — IPC channel constants (Query/Command/Event)

src/main/shortcut/
  shortcutActions.ts           — Built-in ShortcutAction[] definitions
  ShortcutResolver.ts          — Mod→Cmd/Ctrl, accelerator parse & validate
  ShortcutStore.ts             — electron-store persistence, schema migration, defaults expansion, default binding merge
  ShortcutRegistry.ts          — Action+binding index, match only; compares resolved combos via ShortcutResolver
  WhenEvaluator.ts             — Tokenize→parse AST→evaluate (no eval)
  ShortcutContextManager.ts    — UI state receiver, when expression evaluator
  ConflictDetector.ts          — L1 internal + L2 OS + L3 known app
  ShortcutDispatcher.ts        — Route to main handler or IPC event
  GlobalAdapter.ts             — globalShortcut wrapper
  LocalAdapter.ts              — before-input-event wrapper
  ShortcutManager.ts           — Top-level orchestrator
  knownConflicts.ts            — L3 known OS/app shortcut knowledge base
  registerShortcutIpc.ts       — IPC handlers (query/command)
  __test__/                    — Unit + integration tests

src/preload/shortcut/
  shortcutApi.ts               — window.App.shortcut API (query/command/event)

src/renderer/store/shortcut/
  shortcutCacheStore.ts        — Zustand UI cache (reads via IPC, not source of truth)

src/renderer/features/settings/ui/shortcutSettings/
  ShortcutSettingsView.tsx     — Main settings section (list, enable/disable, restore)
  ShortcutRecorder.tsx         — Keystroke recorder input component
  __storybooks__/              — Storybook stories
  __test__/                    — Component tests

src/renderer/features/settings/ui/shortcutSettings/
  useShortcutConfig.ts         — Hook: loads config from IPC, caches in Zustand
  useShortcutRecorder.ts       — Hook: recording state, suppresses LocalAdapter
```

### Files to Modify

| File | Change |
|------|--------|
| `package.json` | Add `electron-store` dependency |
| `src/preload/api.ts` | Add `shortcut: createShortcutAPI()` to API object and `PreloadAPI` type |
| `src/main/index.ts` | Add `ShortcutManager.init()` during bootstrap, `destroy()` on quit |
| `src/renderer/features/settings/ui/SettingsPage.tsx` | Add ShortcutSettings section |
| `index.d.ts` | Only modify if project does not derive `window.App` from `PreloadAPI` automatically |
| `src/renderer/globals.css` | Add shortcut settings UI styles (if needed beyond existing tailwind) |

---

## Implementation Order

Tasks are ordered so each builds on the previous. Pure-logic modules come first (testable in isolation), then adapters (mock Electron APIs), then orchestration, then IPC/renderer bridge.

---

### Task 1: Install Dependencies + Create Shared Types

**Files:**
- Modify: `package.json` (add electron-store)
- Create: `src/shared/shortcut/types.ts`
- Create: `src/shared/shortcut/ipc.ts`

- [ ] **Step 1: Add electron-store dependency**

```bash
cd /Users/developer/Code/interviewer_workspace/ai-interviewer
pnpm add electron-store
```

- [ ] **Step 2: Write shared types**

Create `src/shared/shortcut/types.ts`:

```ts
// Shared shortcut types used across main, preload, and renderer.

export type ShortcutScope = 'global' | 'local';

export type ShortcutPlatform = 'all' | 'darwin' | 'win32' | 'linux';

export type ShortcutTarget = 'main' | 'renderer';

export type ShortcutCategory =
  | 'window'
  | 'capture'
  | 'stt'
  | 'ai'
  | 'prompter';

export type ShortcutActionId =
  | 'window.toggleAlwaysOnTop'
  | 'window.toggleVisibility'
  | 'capture.screenshot'
  | 'stt.toggleRecording'
  | 'ai.send'
  | 'ai.regenerate'
  | 'prompter.toggleMode';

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
};
```

- [ ] **Step 3: Write IPC channel constants**

Create `src/shared/shortcut/ipc.ts`:

```ts
// IPC channel names for shortcut management.

export const SHORTCUT_IPC_CHANNELS = {
  // Query
  getConfig: 'shortcut:get-config',
  getDefaults: 'shortcut:get-defaults',
  validateBinding: 'shortcut:validate-binding',

  // Command
  updateBinding: 'shortcut:update-binding',
  removeBinding: 'shortcut:remove-binding',
  resetDefaults: 'shortcut:reset-defaults',
  setContext: 'shortcut:set-context',

  // Event
  configChanged: 'shortcut:config-changed',
  actionTriggered: 'shortcut:action-triggered',
  registerFailed: 'shortcut:register-failed',
} as const;
```

- [ ] **Step 4: Verify types compile**

```bash
cd /Users/developer/Code/interviewer_workspace/ai-interviewer
pnpm typecheck
```

Expected: PASS (types are not yet imported by anything, but the files themselves should compile)

- [ ] **Step 5: Commit**

```bash
git add package.json pnpm-lock.yaml src/shared/shortcut/
git commit -m "feat(shortcut): add shared types, IPC channels, and electron-store dependency"
```

---

### Task 2: ShortcutResolver

**Files:**
- Create: `src/main/shortcut/ShortcutResolver.ts`
- Create: `src/main/shortcut/__test__/ShortcutResolver.test.ts`

- [ ] **Step 1: Write failing tests**

Create `src/main/shortcut/__test__/ShortcutResolver.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';

// Stub process.platform before importing module under test
vi.mock('node:process', () => ({
  default: { platform: 'darwin' },
  platform: 'darwin',
}));

// We import dynamically so the platform mock takes effect
const { ShortcutResolver } = await import('../ShortcutResolver');

describe('ShortcutResolver', () => {
  const resolver = new ShortcutResolver('darwin');

  describe('resolve', () => {
    it('resolves Mod to Cmd on darwin', () => {
      const result = resolver.resolve('Mod+Shift+O');
      expect(result.accelerator).toBe('Cmd+Shift+O');
      expect(result.key).toBe('O');
      expect(result.modifiers).toEqual(['Cmd', 'Shift']);
    });

    it('resolves Mod to Ctrl on win32', () => {
      const winResolver = new ShortcutResolver('win32');
      const result = winResolver.resolve('Mod+Enter');
      expect(result.accelerator).toBe('Ctrl+Enter');
    });

    it('resolves Mod to Ctrl on linux', () => {
      const linuxResolver = new ShortcutResolver('linux');
      const result = linuxResolver.resolve('Mod+Enter');
      expect(result.accelerator).toBe('Ctrl+Enter');
    });

    it('preserves explicit Cmd and Ctrl modifiers', () => {
      const result = resolver.resolve('Cmd+Ctrl+K');
      expect(result.accelerator).toBe('Cmd+Ctrl+K');
    });

    it('normalizes modifier ordering', () => {
      const result = resolver.resolve('Shift+Mod+K');
      expect(result.accelerator).toBe('Cmd+Shift+K');
    });

    it('rejects duplicate modifiers', () => {
      const result = resolver.validate('Mod+Mod+K');
      expect(result.valid).toBe(false);
    });

    it('normalizes lowercase modifiers', () => {
      const result = resolver.resolve('cmd+shift+k');
      expect(result.accelerator).toBe('Cmd+Shift+K');
    });

    it('trims whitespace around accelerator parts', () => {
      const result = resolver.resolve(' Mod + Shift + O ');
      expect(result.accelerator).toBe('Cmd+Shift+O');
    });

    it('normalizes Return to Enter', () => {
      const result = resolver.resolve('Mod+Return');
      expect(result.accelerator).toBe('Cmd+Enter');
    });

    it('normalizes CommandOrControl to Mod', () => {
      const result = resolver.resolve('CommandOrControl+Enter');
      expect(result.accelerator).toBe('Cmd+Enter');
    });
  });

  describe('parse', () => {
    it('parses a simple accelerator', () => {
      const parsed = resolver.parse('Mod+Shift+O');
      expect(parsed.key).toBe('O');
      expect(parsed.modifiers).toContain('Mod');
      expect(parsed.modifiers).toContain('Shift');
      expect(parsed.raw).toBe('Mod+Shift+O');
    });

    it('parses single key with no modifiers', () => {
      const parsed = resolver.parse('Enter');
      expect(parsed.key).toBe('Enter');
      expect(parsed.modifiers).toEqual([]);
    });

    it('parses accelerator with Alt modifier', () => {
      const parsed = resolver.parse('Alt+S');
      expect(parsed.key).toBe('S');
      expect(parsed.modifiers).toEqual(['Alt']);
    });
  });

  describe('validate', () => {
    it('accepts valid accelerators', () => {
      expect(resolver.validate('Mod+Shift+O').valid).toBe(true);
      expect(resolver.validate('Mod+Enter').valid).toBe(true);
      expect(resolver.validate('Escape').valid).toBe(true);
    });

    it('rejects empty string', () => {
      const result = resolver.validate('');
      expect(result.valid).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('rejects invalid modifier', () => {
      const result = resolver.validate('Fn+O');
      expect(result.valid).toBe(false);
    });

    it('rejects too many modifiers', () => {
      const result = resolver.validate('Cmd+Ctrl+Alt+Shift+Meta+K');
      expect(result.valid).toBe(false);
    });

    it('rejects multiple non-modifier keys', () => {
      const result = resolver.validate('A+B');
      expect(result.valid).toBe(false);
    });
  });
});
```

Run: `pnpm vitest src/main/shortcut/__test__/ShortcutResolver.test.ts`
Expected: FAIL (module not found)

- [ ] **Step 2: Implement ShortcutResolver**

Create `src/main/shortcut/ShortcutResolver.ts`:

```ts
// Resolves symbolic Mod modifier to platform-specific key and normalizes accelerators.
import type {
  NormalizedKeyCombo,
  ParsedAccelerator,
  ShortcutPlatform,
} from 'shared/shortcut/types';

const MODIFIER_ALIASES: Record<string, string> = {
  mod: 'Mod',
  cmd: 'Cmd',
  command: 'Cmd',
  commandorcontrol: 'Mod',
  cmdorctrl: 'Mod',
  ctrl: 'Ctrl',
  control: 'Ctrl',
  alt: 'Alt',
  option: 'Alt',
  shift: 'Shift',
  meta: 'Meta',
  super: 'Meta',
};

const KEY_ALIASES: Record<string, string> = {
  return: 'Enter',
  esc: 'Escape',
  spacebar: 'Space',
};

const VALID_MODIFIERS = new Set([
  'Mod',
  'Cmd',
  'Ctrl',
  'Alt',
  'Shift',
  'Meta',
]);

const MODIFIER_ORDER: Record<string, number> = {
  Cmd: 0,
  Ctrl: 1,
  Alt: 2,
  Shift: 3,
  Meta: 4,
};

function normalizeModifier(input: string): string {
  const key = input.trim().toLowerCase();
  return MODIFIER_ALIASES[key] ?? input.trim();
}

function normalizeKey(input: string): string {
  const trimmed = input.trim();
  const alias = KEY_ALIASES[trimmed.toLowerCase()];
  if (alias) return alias;

  if (trimmed.length === 1) {
    return trimmed.toUpperCase();
  }

  return trimmed;
}

const MOD_TO_PLATFORM: Record<ShortcutPlatform, string> = {
  darwin: 'Cmd',
  win32: 'Ctrl',
  linux: 'Ctrl',
  all: 'Cmd',
};

export class ShortcutResolver {
  constructor(private platform: ShortcutPlatform) {}

  resolve(accelerator: string): NormalizedKeyCombo {
    const parsed = this.parse(accelerator);
    const resolvedModifiers = parsed.modifiers.map((m) =>
      m === 'Mod' ? MOD_TO_PLATFORM[this.platform] : m
    );

    const normalized = [...resolvedModifiers]
      .sort((a, b) => (MODIFIER_ORDER[a] ?? 99) - (MODIFIER_ORDER[b] ?? 99));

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
    const parts = accelerator
      .split('+')
      .map((part) => part.trim())
      .filter(Boolean);

    if (parts.length === 0) {
      return { modifiers: [], key: '', raw: accelerator };
    }

    if (parts.length === 1) {
      return {
        modifiers: [],
        key: normalizeKey(parts[0]),
        raw: accelerator,
      };
    }

    const key = normalizeKey(parts[parts.length - 1]);
    const modifiers = parts.slice(0, -1).map(normalizeModifier);

    return { modifiers, key, raw: accelerator };
  }

  validate(accelerator: string): { valid: boolean; error?: string } {
    if (!accelerator || accelerator.trim() === '') {
      return { valid: false, error: 'Accelerator must not be empty' };
    }
    const parsed = this.parse(accelerator);
    const { modifiers, key } = parsed;

    if (!key) {
      return { valid: false, error: 'Key must not be empty' };
    }

    if (modifiers.length > 4) {
      return { valid: false, error: 'Too many modifiers (max 4)' };
    }

    const seenModifiers = new Set<string>();

    for (const mod of modifiers) {
      if (!VALID_MODIFIERS.has(mod)) {
        return { valid: false, error: `Invalid modifier: ${mod}` };
      }

      if (seenModifiers.has(mod)) {
        return { valid: false, error: `Duplicate modifier: ${mod}` };
      }

      seenModifiers.add(mod);
    }

    if (VALID_MODIFIERS.has(key)) {
      return { valid: false, error: `Key "${key}" is a modifier, not a valid key` };
    }

    return { valid: true };
  }
}
```

- [ ] **Step 3: Run tests**

Run: `pnpm vitest src/main/shortcut/__test__/ShortcutResolver.test.ts`
Expected: PASS (all green)

- [ ] **Step 4: Verify typecheck and lint**

```bash
pnpm typecheck && pnpm lint
```

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/main/shortcut/ShortcutResolver.ts src/main/shortcut/__test__/ShortcutResolver.test.ts
git commit -m "feat(shortcut): implement ShortcutResolver with Mod→Cmd/Ctrl normalization"
```

---

### Task 3: ShortcutStore

**Files:**
- Create: `src/main/shortcut/ShortcutStore.ts`
- Create: `src/main/shortcut/__test__/ShortcutStore.test.ts`

- [ ] **Step 1: Write failing tests**

Create `src/main/shortcut/__test__/ShortcutStore.test.ts`:

```ts
import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { ShortcutAction } from 'shared/shortcut/types';

// Mock electron-store
const mockStore = {
  get: vi.fn(),
  set: vi.fn(),
  store: {} as Record<string, unknown>,
};

vi.mock('electron-store', () => ({
  default: vi.fn(() => mockStore),
}));

const { ShortcutStore } = await import('../ShortcutStore');

const sampleActions: ShortcutAction[] = [
  {
    id: 'ai.send',
    label: 'AI Send',
    description: 'Send to AI',
    category: 'ai',
    target: 'renderer',
    allowScopes: ['local'],
    defaultBindings: [
      { accelerator: 'Mod+Enter', scope: 'local', when: "focusedArea == 'chatInput'" },
    ],
  },
  {
    id: 'window.toggleVisibility',
    label: 'Toggle Visibility',
    description: 'Show/hide overlay',
    category: 'window',
    target: 'main',
    allowScopes: ['global'],
    defaultBindings: [
      { accelerator: 'Mod+Shift+O', scope: 'global' },
    ],
  },
];

describe('ShortcutStore', () => {
  let store: ShortcutStore;

  beforeEach(() => {
    vi.clearAllMocks();
    store = new ShortcutStore();
  });

  describe('expandDefaults', () => {
    it('expands presets into full bindings', () => {
      const bindings = store.expandDefaults(sampleActions);
      expect(bindings).toHaveLength(2);
      expect(bindings[0].source).toBe('default');
      expect(bindings[0].actionId).toBe('ai.send');
      expect(bindings[0].enabled).toBe(true);
      expect(bindings[0].platform).toBe('all');
    });

    it('assigns unique ids to expanded bindings', () => {
      const bindings = store.expandDefaults(sampleActions);
      const ids = bindings.map((b) => b.id);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it('uses preset platform when specified', () => {
      const actions: ShortcutAction[] = [{
        id: 'window.toggleVisibility',
        label: 'Toggle',
        description: 'Toggle',
        category: 'window',
        target: 'main',
        allowScopes: ['global'],
        defaultBindings: [{
          accelerator: 'Mod+Shift+O', scope: 'global', platform: 'darwin',
        }],
      }];
      const bindings = store.expandDefaults(actions);
      expect(bindings[0].platform).toBe('darwin');
    });

    it('generates different ids for same accelerator on different platforms', () => {
      const actions: ShortcutAction[] = [{
        id: 'stt.toggleRecording',
        label: 'STT',
        description: 'STT',
        category: 'stt',
        target: 'renderer',
        allowScopes: ['global', 'local'],
        defaultBindings: [
          { accelerator: 'Mod+Shift+T', scope: 'global', platform: 'darwin' },
          { accelerator: 'Mod+Shift+T', scope: 'global', platform: 'win32' },
        ],
      }];

      const bindings = store.expandDefaults(actions);
      expect(bindings[0].id).not.toBe(bindings[1].id);
    });
  });

  describe('getDefaults', () => {
    it('returns a ShortcutConfig with expanded defaults', () => {
      const config = store.getDefaults(sampleActions);
      expect(config.version).toBe(1);
      expect(config.bindings).toHaveLength(2);
      expect(config.lastModified).toBeGreaterThan(0);
    });
  });

  describe('load', () => {
    it('returns defaults when store is empty', () => {
      mockStore.get.mockReturnValue(undefined);
      const config = store.load(sampleActions);
      expect(config.bindings).toHaveLength(2);
      expect(config.bindings[0].source).toBe('default');
    });

    it('returns persisted config and merges missing defaults', () => {
      const persisted = {
        version: 1,
        bindings: [{
          id: 'user-1',
          actionId: 'ai.send',
          accelerator: 'Cmd+Return',
          scope: 'local',
          enabled: true,
          platform: 'darwin',
          source: 'user',
        }],
        lastModified: 1234567890,
      };
      mockStore.get.mockReturnValue(persisted);
      const config = store.load(sampleActions);
      // 1 user binding + default bindings from sampleActions (ai.send + window.toggleVisibility)
      expect(config.bindings.length).toBeGreaterThanOrEqual(1);
      expect(config.bindings.some((b) => b.source === 'user')).toBe(true);
    });

    it('migrates old config versions', () => {
      const oldConfig = {
        version: 0,
        bindings: [],
        lastModified: 0,
      };
      mockStore.get.mockReturnValue(oldConfig);
      const config = store.load(sampleActions);
      expect(config.version).toBe(1);
    });

    it('falls back to defaults when config is unreadable', () => {
      mockStore.get.mockImplementation(() => {
        throw new Error('Disk error');
      });
      const config = store.load(sampleActions);
      expect(config.bindings).toHaveLength(2);
    });
    it('merges newly added default bindings into existing config', () => {
      const existingConfig = {
        version: 1,
        bindings: [{
          id: 'default-ai.send-local-all-0',
          actionId: 'ai.send',
          accelerator: 'Mod+Enter',
          scope: 'local',
          enabled: true,
          when: "focusedArea == 'chatInput'",
          platform: 'all',
          priority: 0,
          source: 'default',
        }],
        lastModified: 123,
      };

      mockStore.get.mockReturnValue(existingConfig);

      const config = store.load(sampleActions);

      expect(config.bindings.some((b) => b.actionId === 'window.toggleVisibility')).toBe(true);
    });

    it('does not re-enable a disabled default binding during merge', () => {
      const existingConfig = {
        version: 1,
        bindings: [{
          id: 'default-ai.send-local-all-0',
          actionId: 'ai.send',
          accelerator: 'Mod+Enter',
          scope: 'local',
          enabled: false,
          when: "focusedArea == 'chatInput'",
          platform: 'all',
          priority: 0,
          source: 'default',
        }],
        lastModified: 123,
      };

      mockStore.get.mockReturnValue(existingConfig);

      const config = store.load(sampleActions);
      const binding = config.bindings.find((b) => b.id === 'default-ai.send-local-all-0');

      expect(binding?.enabled).toBe(false);
    });
    
  });

  describe('save', () => {
    it('persists config to electron-store', async () => {
      const config = store.getDefaults(sampleActions);
      await store.save(config);
      expect(mockStore.set).toHaveBeenCalledWith('config', config);
    });
  });
});
```

Run: `pnpm vitest src/main/shortcut/__test__/ShortcutStore.test.ts`
Expected: FAIL

- [ ] **Step 2: Implement ShortcutStore**

Create `src/main/shortcut/ShortcutStore.ts`:

```ts
// Persistence layer for shortcut configuration using electron-store.
import Store from 'electron-store';

import type {
  ShortcutAction,
  ShortcutBinding,
  ShortcutConfig,
} from 'shared/shortcut/types';
import { SHORTCUT_CONFIG_VERSION } from 'shared/shortcut/types';

export class ShortcutStore {
  private store: Store;

  constructor() {
    this.store = new Store({ name: 'shortcut-config' });
  }

  expandDefaults(actions: ShortcutAction[]): ShortcutBinding[] {
    const bindings: ShortcutBinding[] = [];

    for (const action of actions) {
      action.defaultBindings.forEach((preset, index) => {
        const platform = preset.platform ?? 'all';

        const id = [
          'default',
          action.id,
          preset.scope,
          platform,
          index,
        ].join('-');

        bindings.push({
          id,
          actionId: action.id,
          accelerator: preset.accelerator,
          scope: preset.scope,
          enabled: preset.enabled ?? true,
          when: preset.when,
          platform,
          priority: 0,
          source: 'default',
        });
      });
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

  load(actions: ShortcutAction[]): ShortcutConfig {
    try {
      const raw = this.store.get('config') as ShortcutConfig | undefined;

      if (!raw || !Array.isArray(raw.bindings)) {
        return this.getDefaults(actions);
      }

      // Always run migrate — it is idempotent and rewrites legacy IDs
      const migrated = this.migrate(raw, actions);

      return this.mergeNewDefaults(migrated, actions);
    } catch {
      return this.getDefaults(actions);
    }
  }

  async save(config: ShortcutConfig): Promise<void> {
    config.lastModified = Date.now();
    this.store.set('config', config);
  }

  migrate(config: ShortcutConfig, actions: ShortcutAction[]): ShortcutConfig {
    // v0 → v1:
    // 1. Fill missing fields (platform, source, priority)
    // 2. Rewrite old default binding IDs to new stable format
    const defaults = this.expandDefaults(actions);

    const migratedBindings = config.bindings.map((b) => {
      const filled = {
        ...b,
        platform: b.platform ?? 'all',
        source: b.source ?? (b.id.startsWith('default-') ? 'default' : 'user'),
        priority: b.priority ?? 0,
      };

      // Rewrite old-format default IDs → new stable format
      if (filled.source === 'default') {
        const match = defaults.find(
          (d) =>
            d.actionId === filled.actionId &&
            d.scope === filled.scope &&
            d.accelerator === filled.accelerator &&
            d.platform === filled.platform
        );
        if (match) {
          filled.id = match.id;
        }
      }

      return filled;
    });

    return {
      version: SHORTCUT_CONFIG_VERSION,
      bindings: migratedBindings,
      lastModified: Date.now(),
    };
  }

  private mergeNewDefaults(
    config: ShortcutConfig,
    actions: ShortcutAction[]
  ): ShortcutConfig {
    const defaults = this.expandDefaults(actions);
    const existingIds = new Set(config.bindings.map((binding) => binding.id));

    const missingDefaults = defaults.filter((binding) => !existingIds.has(binding.id));

    if (missingDefaults.length === 0) {
      return config;
    }

    return {
      ...config,
      bindings: [
        ...config.bindings,
        ...missingDefaults,
      ],
      lastModified: Date.now(),
    };
  }
}
```

- [ ] **Step 3: Run tests**

Run: `pnpm vitest src/main/shortcut/__test__/ShortcutStore.test.ts`
Expected: PASS

- [ ] **Step 4: Verify typecheck and lint**

```bash
pnpm typecheck && pnpm lint
```

- [ ] **Step 5: Commit**

```bash
git add src/main/shortcut/ShortcutStore.ts src/main/shortcut/__test__/ShortcutStore.test.ts
git commit -m "feat(shortcut): implement ShortcutStore with electron-store persistence"
```

---

### Task 4: ShortcutRegistry

**Files:**
- Create: `src/main/shortcut/ShortcutRegistry.ts`
- Create: `src/main/shortcut/__test__/ShortcutRegistry.test.ts`

- [ ] **Step 1: Write failing tests**

Create `src/main/shortcut/__test__/ShortcutRegistry.test.ts`:

```ts
import { describe, expect, it, beforeEach } from 'vitest';
import type { ShortcutAction, ShortcutBinding, NormalizedKeyCombo } from 'shared/shortcut/types';
import { ShortcutRegistry } from '../ShortcutRegistry';
import { ShortcutResolver } from '../ShortcutResolver';

const sampleActions: ShortcutAction[] = [
  {
    id: 'ai.send',
    label: 'Send',
    description: 'Send to AI',
    category: 'ai',
    target: 'renderer',
    allowScopes: ['local'],
    defaultBindings: [],
  },
  {
    id: 'window.toggleVisibility',
    label: 'Toggle',
    description: 'Show/hide',
    category: 'window',
    target: 'main',
    allowScopes: ['global'],
    defaultBindings: [],
  },
];

const sampleBindings: ShortcutBinding[] = [
  {
    id: 'b1',
    actionId: 'ai.send',
    accelerator: 'Mod+Enter',
    scope: 'local',
    enabled: true,
    when: "focusedArea == 'chatInput'",
    platform: 'all',
    source: 'default',
  },
  {
    id: 'b2',
    actionId: 'ai.send',
    accelerator: 'Enter',
    scope: 'local',
    enabled: true,
    when: "focusedArea == 'promptEditor'",
    platform: 'all',
    source: 'user',
  },
  {
    id: 'b3',
    actionId: 'window.toggleVisibility',
    accelerator: 'Mod+Shift+O',
    scope: 'global',
    enabled: true,
    platform: 'all',
    source: 'default',
  },
  {
    id: 'b4',
    actionId: 'ai.send',
    accelerator: 'Mod+Enter',
    scope: 'local',
    enabled: false,
    platform: 'all',
    source: 'user',
  },
];

describe('ShortcutRegistry', () => {
  let registry: ShortcutRegistry;

  beforeEach(() => {
    const resolver = new ShortcutResolver('darwin');
    registry = new ShortcutRegistry(resolver);
    registry.registerActions(sampleActions);
    registry.setBindings(sampleBindings);
  });

  describe('getAction', () => {
    it('returns action by id', () => {
      const action = registry.getAction('ai.send');
      expect(action).toBeDefined();
      expect(action!.label).toBe('Send');
    });

    it('returns undefined for unknown id', () => {
      expect(registry.getAction('unknown')).toBeUndefined();
    });
  });

  describe('getAllActions', () => {
    it('returns all registered actions', () => {
      expect(registry.getAllActions()).toHaveLength(2);
    });
  });

  describe('match', () => {
    it('returns enabled binding matching combo and scope', () => {
      const combo: NormalizedKeyCombo = {
        accelerator: 'Cmd+Enter',
        modifiers: ['Cmd'],
        key: 'Enter',
      };
      const result = registry.match(combo, 'local');
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('b1');
    });

    it('returns multiple candidates for same combo', () => {
      const combo: NormalizedKeyCombo = {
        accelerator: 'Enter',
        modifiers: [],
        key: 'Enter',
      };
      const result = registry.match(combo, 'local');
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('b2');
    });

    it('returns empty for unmatched scope', () => {
      const combo: NormalizedKeyCombo = {
        accelerator: 'Cmd+Enter',
        modifiers: ['Cmd'],
        key: 'Enter',
      };
      const result = registry.match(combo, 'global');
      expect(result).toHaveLength(0);
    });

    it('does not return disabled bindings', () => {
      const combo: NormalizedKeyCombo = {
        accelerator: 'Cmd+Enter',
        modifiers: ['Cmd'],
        key: 'Enter',
      };
      const result = registry.match(combo, 'local');
      const ids = result.map((b) => b.id);
      expect(ids).not.toContain('b4');
    });

    it('does not treat Ctrl as Mod on darwin when matching already-resolved combos', () => {
      const combo: NormalizedKeyCombo = {
        accelerator: 'Ctrl+Enter',
        modifiers: ['Ctrl'],
        key: 'Enter',
      };

      const result = registry.match(combo, 'local');

      expect(result).toHaveLength(0);
    });

    it('matches resolved Cmd combo against Mod binding on darwin', () => {
      const combo: NormalizedKeyCombo = {
        accelerator: 'Cmd+Enter',
        modifiers: ['Cmd'],
        key: 'Enter',
      };

      const result = registry.match(combo, 'local');

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('b1');
    });
  });

  describe('getBindingsForAction', () => {
    it('returns all bindings for an action', () => {
      const bindings = registry.getBindingsForAction('ai.send');
      expect(bindings).toHaveLength(3);
    });

    it('returns empty for unknown action', () => {
      expect(registry.getBindingsForAction('unknown')).toHaveLength(0);
    });
  });
});
```

Run: `pnpm vitest src/main/shortcut/__test__/ShortcutRegistry.test.ts`
Expected: FAIL

- [ ] **Step 2: Implement ShortcutRegistry**

Create `src/main/shortcut/ShortcutRegistry.ts`:

```ts
// Centralized action registry and binding index. Match only, no dispatch.
import type {
  ShortcutAction,
  ShortcutActionId,
  ShortcutBinding,
  ShortcutScope,
  NormalizedKeyCombo,
} from 'shared/shortcut/types';
import { ShortcutResolver } from './ShortcutResolver';

export class ShortcutRegistry {
  private actions = new Map<ShortcutActionId, ShortcutAction>();
  private bindings: ShortcutBinding[] = [];

  constructor(private resolver: ShortcutResolver) {}

  registerActions(actions: ShortcutAction[]): void {
    this.actions.clear();
    for (const action of actions) {
      this.actions.set(action.id, action);
    }
  }

  setBindings(bindings: ShortcutBinding[]): void {
    this.bindings = bindings;
  }

  match(combo: NormalizedKeyCombo, scope: ShortcutScope): ShortcutBinding[] {
    return this.bindings.filter((b) => {
      if (!b.enabled) return false;
      if (b.scope !== scope) return false;
      return this.comboMatches(b.accelerator, combo);
    });
  }

  private comboMatches(accelerator: string, combo: NormalizedKeyCombo): boolean {
    const resolvedBinding = this.resolver.resolve(accelerator);
    return resolvedBinding.accelerator === combo.accelerator;
  }

  getAction(id: ShortcutActionId): ShortcutAction | undefined {
    return this.actions.get(id);
  }

  getAllActions(): ShortcutAction[] {
    return Array.from(this.actions.values());
  }

  getBindingsForAction(actionId: ShortcutActionId): ShortcutBinding[] {
    return this.bindings.filter((b) => b.actionId === actionId);
  }
}
```

- [ ] **Step 3: Run tests**

Run: `pnpm vitest src/main/shortcut/__test__/ShortcutRegistry.test.ts`
Expected: PASS

- [ ] **Step 4: Verify typecheck and lint**

```bash
pnpm typecheck && pnpm lint
```

- [ ] **Step 5: Commit**

```bash
git add src/main/shortcut/ShortcutRegistry.ts src/main/shortcut/__test__/ShortcutRegistry.test.ts
git commit -m "feat(shortcut): implement ShortcutRegistry with centralized action+binding index"
```

---

### Task 5: WhenEvaluator + ShortcutContextManager

**Files:**
- Create: `src/main/shortcut/WhenEvaluator.ts`
- Create: `src/main/shortcut/ShortcutContextManager.ts`
- Create: `src/main/shortcut/__test__/WhenEvaluator.test.ts`
- Create: `src/main/shortcut/__test__/ShortcutContextManager.test.ts`

- [ ] **Step 1: Write failing tests for WhenEvaluator**

Create `src/main/shortcut/__test__/WhenEvaluator.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import type { ShortcutContext } from 'shared/shortcut/types';
import { DEFAULT_SHORTCUT_CONTEXT } from 'shared/shortcut/types';
import { evaluateWhen } from '../WhenEvaluator';

describe('WhenEvaluator', () => {
  const ctx: ShortcutContext = {
    ...DEFAULT_SHORTCUT_CONTEXT,
    focusedArea: 'chatInput',
    modalOpen: false,
    hasLastAnswer: true,
  };

  describe('evaluateWhen', () => {
    it('returns matched: true for undefined expression', () => {
      const result = evaluateWhen(undefined, ctx);
      expect(result.matched).toBe(true);
    });

    it('evaluates simple equality', () => {
      const result = evaluateWhen("focusedArea == 'chatInput'", ctx);
      expect(result.matched).toBe(true);
    });

    it('evaluates simple inequality', () => {
      const result = evaluateWhen("focusedArea != 'promptEditor'", ctx);
      expect(result.matched).toBe(true);
    });

    it('evaluates boolean field', () => {
      expect(evaluateWhen('modalOpen == false', ctx).matched).toBe(true);
      expect(evaluateWhen('modalOpen == true', ctx).matched).toBe(false);
    });

    it('evaluates negation', () => {
      expect(evaluateWhen('!modalOpen', ctx).matched).toBe(true);
    });

    it('evaluates AND expression', () => {
      const result = evaluateWhen(
        "focusedArea == 'chatInput' && !modalOpen",
        ctx
      );
      expect(result.matched).toBe(true);
    });

    it('evaluates OR expression', () => {
      const result = evaluateWhen(
        "focusedArea == 'settings' || hasLastAnswer == true",
        ctx
      );
      expect(result.matched).toBe(true);
    });

    it('evaluates parenthesized expression', () => {
      const result = evaluateWhen(
        "(focusedArea == 'chatInput' || focusedArea == 'promptEditor') && !modalOpen",
        ctx
      );
      expect(result.matched).toBe(true);
    });

    it('returns false for mismatched value', () => {
      const result = evaluateWhen("focusedArea == 'settings'", ctx);
      expect(result.matched).toBe(false);
    });

    it('returns error for invalid field', () => {
      const result = evaluateWhen("unknownField == 'x'", ctx);
      expect(result.matched).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('returns error for syntax error', () => {
      const result = evaluateWhen("focusedArea == 'chatInput' &&", ctx);
      expect(result.matched).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('returns error for non-boolean result', () => {
      const result = evaluateWhen('focusedArea', ctx);
      expect(result.matched).toBe(false);
      expect(result.error).toBeDefined();
    });
  });
});
```

Run: `pnpm vitest src/main/shortcut/__test__/WhenEvaluator.test.ts`
Expected: FAIL

- [ ] **Step 2: Implement WhenEvaluator**

Create `src/main/shortcut/WhenEvaluator.ts`:

```ts
// Eval-free DSL evaluator for when conditions.
// Supports: == != && || ! () with string, boolean, null values.
// Tokens refer to keys of ShortcutContext.
import type { ShortcutContext } from 'shared/shortcut/types';

type Token =
  | { type: 'field'; value: string }
  | { type: 'string'; value: string }
  | { type: 'boolean'; value: boolean }
  | { type: 'null' }
  | { type: 'op'; value: '==' | '!=' }
  | { type: 'and' }
  | { type: 'or' }
  | { type: 'not' }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'eof' };

type ASTNode =
  | { type: 'binary'; op: '==' | '!=' | 'and' | 'or'; left: ASTNode; right: ASTNode }
  | { type: 'unary'; op: 'not'; expr: ASTNode }
  | { type: 'field'; name: string }
  | { type: 'literal'; value: string | boolean | null };

type EvalResult = { matched: boolean; error?: string };

const CONTEXT_FIELDS: Set<string> = new Set([
  'route', 'focusedArea', 'modalOpen', 'isRecordingShortcut',
  'prompterVisible', 'hasLastAnswer',
]);

export function evaluateWhen(
  expression: string | undefined,
  context: ShortcutContext
): EvalResult {
  if (expression === undefined) {
    return { matched: true };
  }
  try {
    const tokens = tokenize(expression);
    const parser = new Parser(tokens);
    const ast = parser.parse();
    // Check remaining tokens — should be only EOF
    if (parser.current().type !== 'eof') {
      return { matched: false, error: 'Unexpected token after expression' };
    }
    const value = evaluateNode(ast, context);

    if (typeof value !== 'boolean') {
      return {
        matched: false,
        error: 'When expression must evaluate to boolean',
      };
    }

    return { matched: value };
  } catch (err) {
    return { matched: false, error: (err as Error).message };
  }
}

// --- Tokenizer ---

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (ch === ' ' || ch === '\t') { i++; continue; }
    if (ch === '(') { tokens.push({ type: 'lparen' }); i++; continue; }
    if (ch === ')') { tokens.push({ type: 'rparen' }); i++; continue; }

    if (ch === '=' && input[i + 1] === '=') {
      tokens.push({ type: 'op', value: '==' }); i += 2; continue;
    }
    if (ch === '!' && input[i + 1] === '=') {
      tokens.push({ type: 'op', value: '!=' }); i += 2; continue;
    }
    if (ch === '!' && (i === 0 || input[i - 1] === '(' || input[i - 1] === ' ')) {
      tokens.push({ type: 'not' }); i++; continue;
    }
    if (ch === '&' && input[i + 1] === '&') {
      tokens.push({ type: 'and' }); i += 2; continue;
    }
    if (ch === '|' && input[i + 1] === '|') {
      tokens.push({ type: 'or' }); i += 2; continue;
    }

    // String literal
    if (ch === "'") {
      let str = '';
      i++;
      while (i < input.length && input[i] !== "'") {
        str += input[i]; i++;
      }
      if (input[i] !== "'") throw new Error('Unterminated string');
      i++;
      tokens.push({ type: 'string', value: str });
      continue;
    }

    // Identifier / keyword
    if (/[a-zA-Z_]/.test(ch)) {
      let ident = '';
      while (i < input.length && /[a-zA-Z0-9_]/.test(input[i])) {
        ident += input[i]; i++;
      }
      if (ident === 'true') tokens.push({ type: 'boolean', value: true });
      else if (ident === 'false') tokens.push({ type: 'boolean', value: false });
      else if (ident === 'null') tokens.push({ type: 'null' });
      else tokens.push({ type: 'field', value: ident });
      continue;
    }

    throw new Error(`Unexpected character: ${ch}`);
  }
  tokens.push({ type: 'eof' });
  return tokens;
}

// --- Parser (recursive descent) ---

class Parser {
  private pos = 0;
  constructor(private tokens: Token[]) {}

  current(): Token {
    return this.tokens[this.pos];
  }

  private advance(): Token {
    const t = this.tokens[this.pos];
    this.pos++;
    return t;
  }

  parse(): ASTNode {
    return this.parseOr();
  }

  private parseOr(): ASTNode {
    let left = this.parseAnd();
    while (this.current().type === 'or') {
      this.advance();
      left = { type: 'binary', op: 'or', left, right: this.parseAnd() };
    }
    return left;
  }

  private parseAnd(): ASTNode {
    let left = this.parseUnary();
    while (this.current().type === 'and') {
      this.advance();
      left = { type: 'binary', op: 'and', left, right: this.parseUnary() };
    }
    return left;
  }

  private parseUnary(): ASTNode {
    if (this.current().type === 'not') {
      this.advance();
      return { type: 'unary', op: 'not', expr: this.parseUnary() };
    }
    return this.parseComparison();
  }

  private parseComparison(): ASTNode {
    const left = this.parsePrimary();
    if (this.current().type === 'op') {
      const op = this.advance().value as '==' | '!=';
      return { type: 'binary', op, left, right: this.parsePrimary() };
    }
    return left;
  }

  private parsePrimary(): ASTNode {
    const tok = this.current();
    if (tok.type === 'field') {
      this.advance();
      if (!CONTEXT_FIELDS.has(tok.value)) {
        throw new Error(`Unknown context field: ${tok.value}`);
      }
      return { type: 'field', name: tok.value };
    }
    if (tok.type === 'string') {
      this.advance();
      return { type: 'literal', value: tok.value };
    }
    if (tok.type === 'boolean') {
      this.advance();
      return { type: 'literal', value: tok.value };
    }
    if (tok.type === 'null') {
      this.advance();
      return { type: 'literal', value: null };
    }
    if (tok.type === 'lparen') {
      this.advance();
      const node = this.parseOr();
      if (this.current().type !== 'rparen') {
        throw new Error('Expected )');
      }
      this.advance();
      return node;
    }
    throw new Error(`Unexpected token: ${tok.type}`);
  }
}

// --- Evaluator ---

function evaluateNode(node: ASTNode, ctx: ShortcutContext): boolean | string | null {
  switch (node.type) {
    case 'binary': {
      const left = evaluateNode(node.left, ctx);
      const right = evaluateNode(node.right, ctx);
      if (node.op === '==' || node.op === '!=') {
        const eq = left === right;
        return node.op === '==' ? eq : !eq;
      }
      if (node.op === 'and') {
        if (typeof left !== 'boolean' || typeof right !== 'boolean') {
          throw new Error('&& requires boolean operands');
        }
        return left && right;
      }
      if (node.op === 'or') {
        if (typeof left !== 'boolean' || typeof right !== 'boolean') {
          throw new Error('|| requires boolean operands');
        }
        return left || right;
      }
      throw new Error(`Unknown binary op: ${node.op}`);
    }
    case 'unary': {
      const val = evaluateNode(node.expr, ctx);
      if (typeof val !== 'boolean') throw new Error('! requires boolean operand');
      return !val;
    }
    case 'field': {
      return ctx[node.name as keyof ShortcutContext];
    }
    case 'literal': {
      return node.value;
    }
  }
}
```

- [ ] **Step 3: Run WhenEvaluator tests**

Run: `pnpm vitest src/main/shortcut/__test__/WhenEvaluator.test.ts`
Expected: PASS

- [ ] **Step 4: Write failing tests for ContextManager**

Create `src/main/shortcut/__test__/ShortcutContextManager.test.ts`:

```ts
import { describe, expect, it, beforeEach } from 'vitest';
import { DEFAULT_SHORTCUT_CONTEXT } from 'shared/shortcut/types';
import { ShortcutContextManager } from '../ShortcutContextManager';

describe('ShortcutContextManager', () => {
  let manager: ShortcutContextManager;

  beforeEach(() => {
    manager = new ShortcutContextManager();
  });

  it('starts with default context', () => {
    expect(manager.getContext()).toEqual(DEFAULT_SHORTCUT_CONTEXT);
  });

  it('updates context with partial', () => {
    manager.updateContext({ focusedArea: 'chatInput', modalOpen: true });
    const ctx = manager.getContext();
    expect(ctx.focusedArea).toBe('chatInput');
    expect(ctx.modalOpen).toBe(true);
    expect(ctx.route).toBe('/chat'); // unchanged default
  });

  it('evaluates when expression against current context', () => {
    manager.updateContext({ focusedArea: 'chatInput' });
    const result = manager.evaluateWhen("focusedArea == 'chatInput'");
    expect(result.matched).toBe(true);
  });

  it('returns matched: true for undefined expression', () => {
    expect(manager.evaluateWhen(undefined).matched).toBe(true);
  });
});
```

Run: `pnpm vitest src/main/shortcut/__test__/ShortcutContextManager.test.ts`
Expected: FAIL

- [ ] **Step 5: Implement ContextManager**

Create `src/main/shortcut/ShortcutContextManager.ts`:

```ts
// Manages shortcut context state received from renderer and evaluates when expressions.
import type { ShortcutContext } from 'shared/shortcut/types';
import { DEFAULT_SHORTCUT_CONTEXT } from 'shared/shortcut/types';
import { evaluateWhen } from './WhenEvaluator';

export class ShortcutContextManager {
  private context: ShortcutContext = { ...DEFAULT_SHORTCUT_CONTEXT };

  updateContext(partial: Partial<ShortcutContext>): void {
    Object.assign(this.context, partial);
  }

  getContext(): ShortcutContext {
    return { ...this.context };
  }

  evaluateWhen(expression: string | undefined): { matched: boolean; error?: string } {
    return evaluateWhen(expression, this.context);
  }
}
```

- [ ] **Step 6: Run ContextManager tests**

Run: `pnpm vitest src/main/shortcut/__test__/ShortcutContextManager.test.ts`
Expected: PASS

- [ ] **Step 7: Verify typecheck and lint**

```bash
pnpm typecheck && pnpm lint
```

- [ ] **Step 8: Commit**

```bash
git add src/main/shortcut/WhenEvaluator.ts src/main/shortcut/ShortcutContextManager.ts \
  src/main/shortcut/__test__/WhenEvaluator.test.ts src/main/shortcut/__test__/ShortcutContextManager.test.ts
git commit -m "feat(shortcut): implement WhenEvaluator and ShortcutContextManager"
```

---

### Task 6: ConflictDetector

**Files:**
- Create: `src/main/shortcut/ConflictDetector.ts`
- Create: `src/main/shortcut/knownConflicts.ts`
- Create: `src/main/shortcut/__test__/ConflictDetector.test.ts`

- [ ] **Step 1: Write known conflicts database**

Create `src/main/shortcut/knownConflicts.ts`:

```ts
// L3 known OS/app shortcut conflict knowledge base.
// Extensible — add entries for new apps as needed.
import type { ShortcutPlatform } from 'shared/shortcut/types';

export interface KnownShortcutEntry {
  accelerator: string;
  platforms: ShortcutPlatform[];
  description: string;
  app: string;
  source: 'os' | 'known-app';
}

export const KNOWN_OS_CONFLICTS: KnownShortcutEntry[] = [
  // macOS
  { accelerator: 'Cmd+Space', platforms: ['darwin', 'all'], description: 'Spotlight Search', app: 'macOS', source: 'os' },
  { accelerator: 'Cmd+Shift+3', platforms: ['darwin', 'all'], description: 'Screenshot (full screen)', app: 'macOS', source: 'os' },
  { accelerator: 'Cmd+Shift+4', platforms: ['darwin', 'all'], description: 'Screenshot (area)', app: 'macOS', source: 'os' },
  { accelerator: 'Cmd+Shift+5', platforms: ['darwin', 'all'], description: 'Screenshot (record)', app: 'macOS', source: 'os' },
  { accelerator: 'Cmd+Tab', platforms: ['darwin', 'all'], description: 'App Switcher', app: 'macOS', source: 'os' },
  { accelerator: 'Cmd+Option+Esc', platforms: ['darwin', 'all'], description: 'Force Quit', app: 'macOS', source: 'os' },
  // Windows
  { accelerator: 'Ctrl+Shift+Esc', platforms: ['win32', 'all'], description: 'Task Manager', app: 'Windows', source: 'os' },
  { accelerator: 'Ctrl+Alt+Delete', platforms: ['win32', 'all'], description: 'Security Screen', app: 'Windows', source: 'os' },
  { accelerator: 'Win+D', platforms: ['win32', 'all'], description: 'Show Desktop', app: 'Windows', source: 'os' },
  { accelerator: 'Win+Tab', platforms: ['win32', 'all'], description: 'Task View', app: 'Windows', source: 'os' },
  { accelerator: 'Win+Shift+S', platforms: ['win32', 'all'], description: 'Snipping Tool', app: 'Windows', source: 'os' },
  // Linux
  { accelerator: 'Ctrl+Alt+T', platforms: ['linux', 'all'], description: 'Terminal', app: 'Linux', source: 'os' },
  { accelerator: 'Alt+F4', platforms: ['win32', 'linux', 'all'], description: 'Close Window', app: 'OS', source: 'os' },
];

export const KNOWN_APP_CONFLICTS: KnownShortcutEntry[] = [
  // Zoom
  { accelerator: 'Alt+Shift+T', platforms: ['all'], description: 'Screenshot in Zoom', app: 'Zoom', source: 'known-app' },
  { accelerator: 'Alt+A', platforms: ['all'], description: 'Mute/Unmute in Zoom', app: 'Zoom', source: 'known-app' },
  { accelerator: 'Alt+V', platforms: ['all'], description: 'Start/Stop Video in Zoom', app: 'Zoom', source: 'known-app' },
  // Tencent Meeting (腾讯会议)
  { accelerator: 'Alt+Shift+A', platforms: ['all'], description: 'Mute/Unmute in Tencent Meeting', app: '腾讯会议', source: 'known-app' },
  { accelerator: 'Alt+Shift+V', platforms: ['all'], description: 'Start/Stop Video in Tencent Meeting', app: '腾讯会议', source: 'known-app' },
];
```

- [ ] **Step 2: Write failing tests for ConflictDetector**

Create `src/main/shortcut/__test__/ConflictDetector.test.ts`:

```ts
import { describe, expect, it, beforeEach } from 'vitest';
import type { ShortcutAction, ShortcutBinding } from 'shared/shortcut/types';
import { ConflictDetector } from '../ConflictDetector';

const actions: ShortcutAction[] = [
  {
    id: 'ai.send', label: 'Send', description: 'Send to AI',
    category: 'ai', target: 'renderer', allowScopes: ['local'], defaultBindings: [],
  },
  {
    id: 'window.toggleVisibility', label: 'Toggle', description: 'Show/hide',
    category: 'window', target: 'main', allowScopes: ['global'], defaultBindings: [],
  },
  {
    id: 'stt.toggleRecording', label: 'STT', description: 'Toggle recording',
    category: 'stt', target: 'renderer', allowScopes: ['global', 'local'], defaultBindings: [],
  },
];

const makeBinding = (overrides: Partial<ShortcutBinding> = {}): ShortcutBinding => ({
  id: 'test-1',
  actionId: 'ai.send',
  accelerator: 'Mod+Enter',
  scope: 'local',
  enabled: true,
  platform: 'all',
  source: 'user',
  ...overrides,
});

describe('ConflictDetector', () => {
  let detector: ConflictDetector;

  beforeEach(() => {
    detector = new ConflictDetector();
  });

  describe('check', () => {
    it('returns no conflicts for a valid new binding', () => {
      const result = detector.check(makeBinding(), [], actions, 'darwin');
      expect(result.filter((c) => c.level === 'error')).toHaveLength(0);
    });

    it('detects internal same-scope same-combo conflict (L1)', () => {
      const existing: ShortcutBinding[] = [
        makeBinding({ id: 'other', accelerator: 'Mod+Enter', scope: 'local' }),
      ];
      const result = detector.check(
        makeBinding({ accelerator: 'Mod+Enter', scope: 'local' }),
        existing, actions, 'darwin'
      );
      const errors = result.filter((c) => c.level === 'error');
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].source).toBe('internal');
    });

    it('allows different scope same combo', () => {
      const existing: ShortcutBinding[] = [
        makeBinding({ id: 'other', actionId: 'stt.toggleRecording', accelerator: 'Mod+Shift+T', scope: 'global' }),
      ];
      const result = detector.check(
        makeBinding({ actionId: 'stt.toggleRecording', accelerator: 'Mod+Shift+T', scope: 'local' }),
        existing, actions, 'darwin'
      );
      const errors = result.filter((c) => c.level === 'error');
      expect(errors).toHaveLength(0);
    });

    it('rejects scope not in allowScopes', () => {
      const result = detector.check(
        makeBinding({ actionId: 'ai.send', scope: 'global' }),
        [], actions, 'darwin'
      );
      const errors = result.filter((c) => c.level === 'error');
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].source).toBe('validation');
    });

    it('rejects global binding with when', () => {
      const result = detector.check(
        makeBinding({
          actionId: 'window.toggleVisibility',
          scope: 'global',
          when: "focusedArea == 'chatInput'",
        }),
        [], actions, 'darwin'
      );
      const errors = result.filter((c) => c.level === 'error');
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].source).toBe('validation');
    });

    it('rejects unknown actionId', () => {
      const result = detector.check(
        makeBinding({ actionId: 'unknown.action' as any }),
        [], actions, 'darwin'
      );
      const errors = result.filter((c) => c.level === 'error');
      expect(errors.length).toBeGreaterThan(0);
    });

    it('warns on macOS Spotlight shortcut (L3 OS)', () => {
      const result = detector.check(
        makeBinding({ accelerator: 'Cmd+Space' }),
        [], actions, 'darwin'
      );
      const warnings = result.filter((c) => c.level === 'warning');
      expect(warnings.length).toBeGreaterThan(0);
      expect(warnings[0].source).toBe('os');
    });

    it('warns on Zoom conflict (L3 known-app)', () => {
      const result = detector.check(
        makeBinding({ accelerator: 'Alt+A' }),
        [], actions, 'darwin'
      );
      const warnings = result.filter((c) => c.level === 'warning');
      expect(warnings.length).toBeGreaterThan(0);
      expect(warnings[0].source).toBe('known-app');
    });

    it('registers custom known conflicts', () => {
      detector.registerKnownConflicts([
        { accelerator: 'Mod+K', platforms: ['all'], description: 'Custom', app: 'MyApp', source: 'known-app' },
      ]);
      const result = detector.check(
        makeBinding({ accelerator: 'Mod+K' }),
        [], actions, 'darwin'
      );
      const warnings = result.filter((c) => c.level === 'warning');
      expect(warnings.length).toBeGreaterThan(0);
    });
  });

  describe('checkAll', () => {
    it('returns all conflicts across bindings', () => {
      const bindings: ShortcutBinding[] = [
        makeBinding({ id: 'b1', accelerator: 'Mod+Enter', scope: 'local' }),
        makeBinding({ id: 'b2', accelerator: 'Mod+Enter', scope: 'local' }),
      ];
      const result = detector.checkAll(bindings, actions, 'darwin');
      const errors = result.filter((c) => c.level === 'error');
      expect(errors.length).toBeGreaterThan(0);
    });
  });
});
```

Run: `pnpm vitest src/main/shortcut/__test__/ConflictDetector.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement ConflictDetector**

Create `src/main/shortcut/ConflictDetector.ts`:

```ts
// Three-level conflict detection: L1 internal, L2 OS (deferred to adapter), L3 known apps.
import type {
  ShortcutAction,
  ShortcutBinding,
  ShortcutConflict,
  ShortcutPlatform,
} from 'shared/shortcut/types';
import {
  KNOWN_OS_CONFLICTS,
  KNOWN_APP_CONFLICTS,
  type KnownShortcutEntry,
} from './knownConflicts';

export class ConflictDetector {
  private knownConflicts: KnownShortcutEntry[] = [
    ...KNOWN_OS_CONFLICTS,
    ...KNOWN_APP_CONFLICTS,
  ];

  registerKnownConflicts(conflicts: KnownShortcutEntry[]): void {
    this.knownConflicts.push(...conflicts);
  }

  check(
    candidate: ShortcutBinding,
    existingBindings: ShortcutBinding[],
    actions: ShortcutAction[],
    platform: ShortcutPlatform
  ): ShortcutConflict[] {
    const conflicts: ShortcutConflict[] = [];
    const action = actions.find((a) => a.id === candidate.actionId);

    // Validation errors
    if (!action) {
      conflicts.push({
        level: 'error', source: 'validation',
        message: `Unknown action: ${candidate.actionId}`,
        affectedBindings: [candidate.id],
      });
      return conflicts;
    }

    if (!action.allowScopes.includes(candidate.scope)) {
      conflicts.push({
        level: 'error', source: 'validation',
        message: `Action "${action.id}" does not allow scope "${candidate.scope}"`,
        affectedBindings: [candidate.id],
      });
    }

    if (candidate.scope === 'global' && candidate.when !== undefined) {
      conflicts.push({
        level: 'error', source: 'validation',
        message: 'Global bindings cannot have when conditions',
        affectedBindings: [candidate.id],
      });
    }

    // L1: Internal conflicts
    for (const existing of existingBindings) {
      if (existing.id === candidate.id) continue;
      if (!existing.enabled) continue;

      const sameCombo = existing.accelerator === candidate.accelerator;
      const sameScope = existing.scope === candidate.scope;

      if (sameCombo && sameScope) {
        conflicts.push({
          level: 'error', source: 'internal',
          message: `Binding conflict with "${existing.id}" — same scope and accelerator`,
          affectedBindings: [candidate.id, existing.id],
        });
      } else if (sameCombo && !sameScope) {
        conflicts.push({
          level: 'info', source: 'internal',
          message: `Same accelerator used for both global and local scope`,
          affectedBindings: [candidate.id, existing.id],
        });
      }
    }

    // Same-action multiple bindings (info only)
    const sameActionBindings = existingBindings.filter(
      (b) => b.actionId === candidate.actionId && b.id !== candidate.id && b.enabled
    );
    if (sameActionBindings.length > 0) {
      conflicts.push({
        level: 'info', source: 'internal',
        message: `Action "${candidate.actionId}" has multiple bindings`,
        affectedBindings: [candidate.id, ...sameActionBindings.map((b) => b.id)],
      });
    }

    // L3: Known app/OS conflicts
    for (const known of this.knownConflicts) {
      if (known.accelerator === candidate.accelerator &&
          (known.platforms.includes(platform) || known.platforms.includes('all'))) {
        conflicts.push({
          level: 'warning', source: known.source,
          message: `May conflict with ${known.app}: ${known.description}`,
          affectedBindings: [candidate.id],
        });
      }
    }

    return conflicts;
  }

  checkAll(
    bindings: ShortcutBinding[],
    actions: ShortcutAction[],
    platform: ShortcutPlatform
  ): ShortcutConflict[] {
    const seen = new Set<string>();
    const allConflicts: ShortcutConflict[] = [];
    for (let i = 0; i < bindings.length; i++) {
      // Only check against later bindings to avoid duplicate reports
      const others = bindings.slice(i + 1);
      const conflicts = this.check(bindings[i], others, actions, platform);
      for (const c of conflicts) {
        const key = `${c.level}:${c.source}:${c.affectedBindings.sort().join(',')}`;
        if (!seen.has(key)) {
          seen.add(key);
          allConflicts.push(c);
        }
      }
    }
    return allConflicts;
  }
}
```

- [ ] **Step 4: Run tests**

Run: `pnpm vitest src/main/shortcut/__test__/ConflictDetector.test.ts`
Expected: PASS

- [ ] **Step 5: Verify typecheck and lint**

```bash
pnpm typecheck && pnpm lint
```

- [ ] **Step 6: Commit**

```bash
git add src/main/shortcut/ConflictDetector.ts src/main/shortcut/knownConflicts.ts \
  src/main/shortcut/__test__/ConflictDetector.test.ts
git commit -m "feat(shortcut): implement ConflictDetector with L1/L2/L3 conflict detection"
```

---

### Task 7: ShortcutDispatcher

**Files:**
- Create: `src/main/shortcut/ShortcutDispatcher.ts`
- Create: `src/main/shortcut/__test__/ShortcutDispatcher.test.ts`

- [ ] **Step 1: Write failing tests**

Create `src/main/shortcut/__test__/ShortcutDispatcher.test.ts`:

```ts
import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { ShortcutAction, ShortcutBinding, ShortcutContext } from 'shared/shortcut/types';
import { DEFAULT_SHORTCUT_CONTEXT } from 'shared/shortcut/types';
import { ShortcutDispatcher } from '../ShortcutDispatcher';

describe('ShortcutDispatcher', () => {
  let dispatcher: ShortcutDispatcher;
  let mainHandler: ReturnType<typeof vi.fn>;
  let ipcSend: ReturnType<typeof vi.fn>;

  const mainAction: ShortcutAction = {
    id: 'window.toggleVisibility', label: 'Toggle', description: 'Toggle',
    category: 'window', target: 'main', allowScopes: ['global'], defaultBindings: [],
  };

  const rendererAction: ShortcutAction = {
    id: 'ai.send', label: 'Send', description: 'Send',
    category: 'ai', target: 'renderer', allowScopes: ['local'], defaultBindings: [],
  };

  const binding: ShortcutBinding = {
    id: 'b1', actionId: 'window.toggleVisibility', accelerator: 'Mod+Shift+O',
    scope: 'global', enabled: true, platform: 'all', source: 'default',
  };

  const context: ShortcutContext = { ...DEFAULT_SHORTCUT_CONTEXT };

  beforeEach(() => {
    mainHandler = vi.fn();
    ipcSend = vi.fn();
    dispatcher = new ShortcutDispatcher(ipcSend);
  });

  it('calls handler for main-target action', () => {
    dispatcher.registerMainHandler('window.toggleVisibility', mainHandler);
    dispatcher.dispatch({ action: mainAction, binding, context });
    expect(mainHandler).toHaveBeenCalledTimes(1);
    expect(mainHandler).toHaveBeenCalledWith({ binding, context });
    expect(ipcSend).not.toHaveBeenCalled();
  });

  it('sends IPC for renderer-target action', () => {
    dispatcher.dispatch({
      action: rendererAction,
      binding: { ...binding, actionId: 'ai.send' },
      context,
    });
    expect(ipcSend).toHaveBeenCalledWith('shortcut:action-triggered', {
      actionId: 'ai.send',
      bindingId: 'b1',
    });
    expect(mainHandler).not.toHaveBeenCalled();
  });

  it('logs and does not throw for unregistered main handler', () => {
    expect(() => {
      dispatcher.dispatch({ action: mainAction, binding, context });
    }).not.toThrow();
    expect(ipcSend).not.toHaveBeenCalled();
  });
});
```

Run: `pnpm vitest src/main/shortcut/__test__/ShortcutDispatcher.test.ts`
Expected: FAIL

- [ ] **Step 2: Implement ShortcutDispatcher**

Create `src/main/shortcut/ShortcutDispatcher.ts`:

```ts
// Routes shortcut actions to main handlers or IPC events.
import type {
  ShortcutAction,
  ShortcutActionId,
  ShortcutBinding,
  ShortcutContext,
} from 'shared/shortcut/types';
import { SHORTCUT_IPC_CHANNELS } from 'shared/shortcut/ipc';
import { createAppLogger } from 'lib/logger';

const logger = createAppLogger('main');

export type DispatchInput = {
  action: ShortcutAction;
  binding: ShortcutBinding;
  context: ShortcutContext;
};

export type MainHandler = (input: { binding: ShortcutBinding; context: ShortcutContext }) => void;

export class ShortcutDispatcher {
  private handlers = new Map<ShortcutActionId, MainHandler>();

  constructor(private ipcSend: (channel: string, ...args: unknown[]) => void) {}

  registerMainHandler(actionId: ShortcutActionId, handler: MainHandler): void {
    this.handlers.set(actionId, handler);
  }

  dispatch(input: DispatchInput): void {
    const { action, binding, context } = input;

    if (action.target === 'main') {
      const handler = this.handlers.get(action.id);
      if (handler) {
        handler({ binding, context });
      } else {
        logger.warn(`No main handler registered for action: ${action.id}`);
      }
      return;
    }

    if (action.target === 'renderer') {
      this.ipcSend(SHORTCUT_IPC_CHANNELS.actionTriggered, {
        actionId: action.id,
        bindingId: binding.id,
      });
    }
  }
}
```

- [ ] **Step 3: Run tests**

Run: `pnpm vitest src/main/shortcut/__test__/ShortcutDispatcher.test.ts`
Expected: PASS

- [ ] **Step 4: Verify typecheck and lint**

```bash
pnpm typecheck && pnpm lint
```

- [ ] **Step 5: Commit**

```bash
git add src/main/shortcut/ShortcutDispatcher.ts src/main/shortcut/__test__/ShortcutDispatcher.test.ts
git commit -m "feat(shortcut): implement ShortcutDispatcher for main/renderer action routing"
```

---

### Task 8: GlobalAdapter

**Files:**
- Create: `src/main/shortcut/GlobalAdapter.ts`
- Create: `src/main/shortcut/__test__/GlobalAdapter.test.ts`

- [ ] **Step 1: Write failing tests**

Create `src/main/shortcut/__test__/GlobalAdapter.test.ts`:

```ts
import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { ShortcutBinding, ShortcutPlatform } from 'shared/shortcut/types';
import { GlobalAdapter } from '../GlobalAdapter';

describe('GlobalAdapter', () => {
  let adapter: GlobalAdapter;
  let mockGlobalShortcut: { register: ReturnType<typeof vi.fn>; unregister: ReturnType<typeof vi.fn>; unregisterAll: ReturnType<typeof vi.fn>; isRegistered: ReturnType<typeof vi.fn> };
  let mockResolver: { resolve: ReturnType<typeof vi.fn>; validate: ReturnType<typeof vi.fn> };

  const binding: ShortcutBinding = {
    id: 'b1', actionId: 'window.toggleVisibility', accelerator: 'Mod+Shift+O',
    scope: 'global', enabled: true, platform: 'all', source: 'default',
  };

  beforeEach(() => {
    mockGlobalShortcut = {
      register: vi.fn(),
      unregister: vi.fn(),
      unregisterAll: vi.fn(),
      isRegistered: vi.fn(),
    };
    mockResolver = {
      resolve: vi.fn((acc: string) => ({
        accelerator: acc.replace('Mod', 'Cmd'),
        modifiers: ['Cmd', 'Shift'],
        key: 'O',
      })),
      validate: vi.fn(() => ({ valid: true })),
    };
    adapter = new GlobalAdapter(mockGlobalShortcut as any, mockResolver as any, 'darwin');
  });

  describe('register', () => {
    it('registers a global shortcut', () => {
      const result = adapter.register(binding, vi.fn());
      expect(result).toBe(true);
      expect(mockGlobalShortcut.register).toHaveBeenCalledWith(
        'Cmd+Shift+O',
        expect.any(Function)
      );
    });

    it('returns false when globalShortcut.register fails', () => {
      mockGlobalShortcut.register.mockReturnValue(undefined);
      const result = adapter.register(binding, vi.fn());
      expect(result).toBe(false);
    });

    it('skips disabled bindings', () => {
      const result = adapter.register(
        { ...binding, enabled: false },
        vi.fn()
      );
      expect(result).toBe(true);
      expect(mockGlobalShortcut.register).not.toHaveBeenCalled();
    });

    it('skips non-global bindings', () => {
      const result = adapter.register(
        { ...binding, scope: 'local' },
        vi.fn()
      );
      expect(result).toBe(true);
      expect(mockGlobalShortcut.register).not.toHaveBeenCalled();
    });
  });

  describe('registerAll', () => {
    it('registers all global bindings', () => {
      const bindings = [
        binding,
        { ...binding, id: 'b2', accelerator: 'Mod+Shift+P' },
        { ...binding, id: 'b3', scope: 'local' as const }, // should skip
      ];
      const results = adapter.registerAll(bindings, vi.fn());
      expect(results).toHaveLength(3);
      expect(results[0].ok).toBe(true);
      expect(results[2].ok).toBe(true); // skipped, not failed
      expect(mockGlobalShortcut.register).toHaveBeenCalledTimes(2);
    });

    it('reports failures in results', () => {
      mockGlobalShortcut.register.mockReturnValueOnce(undefined);
      const results = adapter.registerAll([binding], vi.fn());
      expect(results[0].ok).toBe(false);
      expect(results[0].reason).toBe('os-conflict');
    });
  });

  describe('unregisterAll', () => {
    it('unregisters all shortcuts', () => {
      adapter.register(binding, vi.fn());
      adapter.unregisterAll();
      expect(mockGlobalShortcut.unregisterAll).toHaveBeenCalled();
    });
  });
});
```

Run: `pnpm vitest src/main/shortcut/__test__/GlobalAdapter.test.ts`
Expected: FAIL

- [ ] **Step 2: Implement GlobalAdapter**

Create `src/main/shortcut/GlobalAdapter.ts`:

```ts
// Wraps Electron globalShortcut API for global keyboard shortcuts.
import { globalShortcut } from 'electron';

import type {
  ShortcutBinding,
  ShortcutPlatform,
  AdapterRegisterResult,
} from 'shared/shortcut/types';
import type { ShortcutResolver } from './ShortcutResolver';
import { createAppLogger } from 'lib/logger';

const logger = createAppLogger('main');

export class GlobalAdapter {
  private registrations = new Map<string, () => void>();

  constructor(
    private gs: typeof globalShortcut,
    private resolver: ShortcutResolver,
    private platform: ShortcutPlatform
  ) {}

  register(binding: ShortcutBinding, callback: () => void): boolean {
    if (!binding.enabled || binding.scope !== 'global') {
      return true;
    }

    const resolved = this.resolver.resolve(binding.accelerator);
    const ok = this.gs.register(resolved.accelerator, callback);
    if (ok) {
      this.registrations.set(binding.id, () => this.gs.unregister(resolved.accelerator));
    } else {
      logger.warn(`globalShortcut.register failed: ${resolved.accelerator}`);
    }
    return ok;
  }

  registerAll(
    bindings: ShortcutBinding[],
    callback: (binding: ShortcutBinding) => void
  ): AdapterRegisterResult[] {
    return bindings.map((b) => {
      if (!b.enabled || b.scope !== 'global') {
        return { bindingId: b.id, ok: true };
      }
      const ok = this.register(b, () => callback(b));
      return {
        bindingId: b.id,
        ok,
        reason: ok ? undefined : 'os-conflict',
      };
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
```

- [ ] **Step 3: Run tests**

Run: `pnpm vitest src/main/shortcut/__test__/GlobalAdapter.test.ts`
Expected: PASS

- [ ] **Step 4: Verify typecheck and lint**

```bash
pnpm typecheck && pnpm lint
```

- [ ] **Step 5: Commit**

```bash
git add src/main/shortcut/GlobalAdapter.ts src/main/shortcut/__test__/GlobalAdapter.test.ts
git commit -m "feat(shortcut): implement GlobalAdapter wrapping electron globalShortcut"
```

---

### Task 9: LocalAdapter

**Files:**
- Create: `src/main/shortcut/LocalAdapter.ts`
- Create: `src/main/shortcut/__test__/LocalAdapter.test.ts`

- [ ] **Step 1: Write failing tests**

Create `src/main/shortcut/__test__/LocalAdapter.test.ts`:

```ts
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { LocalAdapter } from '../LocalAdapter';

describe('LocalAdapter', () => {
  let adapter: LocalAdapter;
  let mockWebContents: { on: ReturnType<typeof vi.fn> };
  let handler: ReturnType<typeof vi.fn>;
  let resolver: { resolve: ReturnType<typeof vi.fn>; validate: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    mockWebContents = { on: vi.fn() };
    handler = vi.fn();
    resolver = {
      resolve: vi.fn((acc: string) => ({
        accelerator: acc.replace('Mod', 'Cmd'),
        modifiers: ['Cmd'],
        key: 'Enter',
      })),
      validate: vi.fn(() => ({ valid: true })),
    };
    adapter = new LocalAdapter(mockWebContents as any, resolver as any, 'darwin');
  });

  it('attaches before-input-event listener', () => {
    adapter.attach(handler);
    expect(mockWebContents.on).toHaveBeenCalledWith(
      'before-input-event',
      expect.any(Function)
    );
  });

  it('calls handler when a known shortcut combo is intercepted', () => {
    adapter.attach(handler);
    const listener = mockWebContents.on.mock.calls[0][1];

    listener(
      {} as Electron.Event,
      { key: 'Enter', code: 'Enter', modifiers: ['cmd'], type: 'keyDown' }
    );

    expect(resolver.resolve).toHaveBeenCalled();
    expect(handler).toHaveBeenCalled();
  });

  it('formats before-input-event into an accelerator string', () => {
    adapter.attach(handler);
    const listener = mockWebContents.on.mock.calls[0][1];

    listener(
      {} as Electron.Event,
      { key: 'O', code: 'KeyO', modifiers: ['cmd', 'shift'], type: 'keyDown' }
    );

    expect(resolver.resolve).toHaveBeenCalledWith('Cmd+Shift+O');
  });
});
```

Run: `pnpm vitest src/main/shortcut/__test__/LocalAdapter.test.ts`
Expected: FAIL

- [ ] **Step 2: Implement LocalAdapter**

Create `src/main/shortcut/LocalAdapter.ts`:

```ts
// Wraps webContents.before-input-event for local keyboard shortcuts.
import type { WebContents } from 'electron';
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

export class LocalAdapter {
  private attached = false;

  constructor(
    private webContents: WebContents,
    private resolver: ShortcutResolver,
    private platform: ShortcutPlatform
  ) {}

  attach(handler: (combo: { accelerator: string; key: string; modifiers: string[]; scope: ShortcutScope }) => void): void {
    if (this.attached) return;
    this.attached = true;

    this.webContents.on('before-input-event', (_event, input) => {
      if (input.type !== 'keyDown') return;

      const modifierNames = input.modifiers
        .map((m: string) => MODIFIER_MAP[m.toLowerCase()] ?? null)
        .filter(Boolean) as string[];

      const accelerator = modifierNames.length > 0
        ? `${modifierNames.join('+')}+${input.key}`
        : input.key;

      const validation = this.resolver.validate(accelerator);
      if (!validation.valid) return;

      const normalized = this.resolver.resolve(accelerator);

      handler({
        accelerator: normalized.accelerator,
        key: normalized.key,
        modifiers: normalized.modifiers,
        scope: 'local',
      });
    });
  }

  detach(): void {
    this.webContents.removeAllListeners('before-input-event');
    this.attached = false;
  }
}
```

- [ ] **Step 3: Run tests**

Run: `pnpm vitest src/main/shortcut/__test__/LocalAdapter.test.ts`
Expected: PASS

- [ ] **Step 4: Verify typecheck and lint**

```bash
pnpm typecheck && pnpm lint
```

- [ ] **Step 5: Commit**

```bash
git add src/main/shortcut/LocalAdapter.ts src/main/shortcut/__test__/LocalAdapter.test.ts
git commit -m "feat(shortcut): implement LocalAdapter wrapping before-input-event"
```

---

### Task 10: ShortcutActions (Built-in Definitions)

**Files:**
- Create: `src/main/shortcut/shortcutActions.ts`

- [ ] **Step 1: Define built-in actions**

Create `src/main/shortcut/shortcutActions.ts`:

```ts
// Built-in shortcut action definitions with default bindings.
import type { ShortcutAction } from 'shared/shortcut/types';

export const BUILT_IN_ACTIONS: ShortcutAction[] = [
  {
    id: 'window.toggleVisibility',
    label: 'shortcut.action.toggleVisibility',
    description: 'shortcut.action.toggleVisibility.description',
    category: 'window',
    target: 'main',
    allowScopes: ['global'],
    defaultBindings: [
      { accelerator: 'Mod+Shift+O', scope: 'global' },
    ],
  },
  {
    id: 'window.toggleAlwaysOnTop',
    label: 'shortcut.action.toggleAlwaysOnTop',
    description: 'shortcut.action.toggleAlwaysOnTop.description',
    category: 'window',
    target: 'main',
    allowScopes: ['global'],
    defaultBindings: [
      { accelerator: 'Mod+Shift+P', scope: 'global' },
    ],
  },
  {
    id: 'capture.screenshot',
    label: 'shortcut.action.screenshot',
    description: 'shortcut.action.screenshot.description',
    category: 'capture',
    target: 'renderer',
    allowScopes: ['global', 'local'],
    defaultBindings: [
      { accelerator: 'Mod+Shift+S', scope: 'global' },
    ],
  },
  {
    id: 'stt.toggleRecording',
    label: 'shortcut.action.toggleRecording',
    description: 'shortcut.action.toggleRecording.description',
    category: 'stt',
    target: 'renderer',
    allowScopes: ['global', 'local'],
    defaultBindings: [
      { accelerator: 'Mod+Shift+T', scope: 'global' },
    ],
  },
  {
    id: 'ai.send',
    label: 'shortcut.action.aiSend',
    description: 'shortcut.action.aiSend.description',
    category: 'ai',
    target: 'renderer',
    allowScopes: ['local'],
    defaultBindings: [
      {
        accelerator: 'Mod+Enter',
        scope: 'local',
        when: "focusedArea == 'chatInput' && !modalOpen",
      },
    ],
  },
  {
    id: 'ai.regenerate',
    label: 'shortcut.action.aiRegenerate',
    description: 'shortcut.action.aiRegenerate.description',
    category: 'ai',
    target: 'renderer',
    allowScopes: ['local'],
    defaultBindings: [
      {
        accelerator: 'Mod+Shift+R',
        scope: 'local',
        when: 'hasLastAnswer && !modalOpen',
      },
    ],
  },
  {
    id: 'prompter.toggleMode',
    label: 'shortcut.action.prompterToggleMode',
    description: 'shortcut.action.prompterToggleMode.description',
    category: 'prompter',
    target: 'renderer',
    allowScopes: ['local'],
    defaultBindings: [
      {
        accelerator: 'Ctrl+Shift+V',
        scope: 'local',
        when: 'prompterVisible == true',
      },
    ],
  },
];
```

- [ ] **Step 2: Verify typecheck**

```bash
pnpm typecheck
```

Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/main/shortcut/shortcutActions.ts
git commit -m "feat(shortcut): add built-in ShortcutAction definitions with default bindings"
```

---

### Task 11: ShortcutManager Orchestrator

**Files:**
- Create: `src/main/shortcut/ShortcutManager.ts`
- Create: `src/main/shortcut/__test__/ShortcutManager.test.ts`

- [ ] **Step 1: Write failing tests**

Create `src/main/shortcut/__test__/ShortcutManager.test.ts`:

```ts
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { ShortcutManager } from '../ShortcutManager';
import type { ShortcutBinding } from 'shared/shortcut/types';

// Mock electron-store to return empty config
vi.mock('electron-store', () => ({
  default: vi.fn(() => ({
    get: vi.fn(() => undefined),
    set: vi.fn(),
  })),
}));

describe('ShortcutManager', () => {
  let manager: ShortcutManager;
  let mockIpcSend: ReturnType<typeof vi.fn>;
  let mockGlobalShortcut: {
    register: ReturnType<typeof vi.fn>;
    unregister: ReturnType<typeof vi.fn>;
    unregisterAll: ReturnType<typeof vi.fn>;
    isRegistered: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockIpcSend = vi.fn();
    mockGlobalShortcut = {
      register: vi.fn(() => true),
      unregister: vi.fn(),
      unregisterAll: vi.fn(),
      isRegistered: vi.fn(() => false),
    };
    manager = new ShortcutManager(
      { globalShortcut: mockGlobalShortcut as any },
      mockIpcSend
    );
  });

  describe('init', () => {
    it('registers expanded default bindings on globalShortcut', async () => {
      await manager.init();
      // Should register each default global binding via globalShortcut
      expect(mockGlobalShortcut.register).toHaveBeenCalled();
      // Verify config is populated
      expect(manager.getConfig()).toBeDefined();
      expect(manager.getConfig().bindings.length).toBeGreaterThan(0);
    });

    it('does not double-initialize', async () => {
      await manager.init();
      const callCount = mockGlobalShortcut.register.mock.calls.length;
      await manager.init();
      expect(mockGlobalShortcut.register).toHaveBeenCalledTimes(callCount);
    });
  });

  describe('handleConfigUpdate', () => {
    it('saves config and re-registers global shortcuts', async () => {
      await manager.init();
      mockGlobalShortcut.register.mockClear();
      const updatedConfig = {
        ...manager.getConfig(),
        bindings: manager.getConfig().bindings.map((b) => ({ ...b })),
        lastModified: Date.now(),
      };
      const result = await manager.handleConfigUpdate(updatedConfig);
      expect(result.saved).toBe(true);
      // Should re-register global bindings
      expect(mockGlobalShortcut.register).toHaveBeenCalled();
      // Should emit config-changed event
      expect(mockIpcSend).toHaveBeenCalledWith('shortcut:config-changed', expect.any(Object));
    });

    it('rejects config with internal conflict (L1 error)', async () => {
      await manager.init();
      const existing = manager.getConfig();
      const duplicateBinding: ShortcutBinding = {
        ...existing.bindings[0],
        id: 'test-duplicate',
      };
      const conflictingConfig = {
        ...existing,
        bindings: [...existing.bindings, duplicateBinding],
        lastModified: Date.now(),
      };
      const result = await manager.handleConfigUpdate(conflictingConfig);
      expect(result.saved).toBe(false);
      expect(result.conflicts.some((c) => c.level === 'error')).toBe(true);
    });

    it('returns saved=false with OS warning when globalShortcut register fails (L2)', async () => {
      await manager.init();

      // Make all future register calls fail
      mockGlobalShortcut.register.mockReturnValue(undefined);

      const existing = manager.getConfig();
      const updatedConfig = {
        ...existing,
        bindings: existing.bindings.map((b) => ({ ...b })),
        lastModified: Date.now(),
      };

      const result = await manager.handleConfigUpdate(updatedConfig);
      expect(result.saved).toBe(false);
      expect(result.conflicts.some((c) => c.source === 'os' && c.level === 'warning')).toBe(true);
    });
  });

  describe('handleContextUpdate', () => {
    it('propagates context to ContextManager', async () => {
      await manager.init();
      manager.handleContextUpdate({ focusedArea: 'chatInput', modalOpen: true });
      // Verify context is stored (via getConfig behavior or explicit getter)
      expect(() => manager.getConfig()).not.toThrow();
    });
  });

  describe('getDefaults', () => {
    it('returns config with all default bindings', async () => {
      await manager.init();
      const defaults = manager.getDefaults();
      expect(defaults.bindings.every((b) => b.source === 'default')).toBe(true);
    });
  });

  describe('destroy', () => {
    it('unregisters all global shortcuts', async () => {
      await manager.init();
      manager.destroy();
      expect(mockGlobalShortcut.unregisterAll).toHaveBeenCalled();
    });
  });
});
```

Run: `pnpm vitest src/main/shortcut/__test__/ShortcutManager.test.ts`
Expected: FAIL

- [ ] **Step 2: Implement ShortcutManager**

Create `src/main/shortcut/ShortcutManager.ts`:

```ts
// Top-level orchestrator that coordinates all shortcut sub-modules.
import type { WebContents } from 'electron';

import type {
  ShortcutAction,
  ShortcutBinding,
  ShortcutConfig,
  ShortcutContext,
  ShortcutConflict,
} from 'shared/shortcut/types';
import { SHORTCUT_IPC_CHANNELS } from 'shared/shortcut/ipc';
import { ShortcutStore } from './ShortcutStore';
import { ShortcutRegistry } from './ShortcutRegistry';
import { ShortcutResolver } from './ShortcutResolver';
import { ShortcutContextManager } from './ShortcutContextManager';
import { ConflictDetector } from './ConflictDetector';
import { ShortcutDispatcher } from './ShortcutDispatcher';
import { GlobalAdapter } from './GlobalAdapter';
import { LocalAdapter } from './LocalAdapter';
import { BUILT_IN_ACTIONS } from './shortcutActions';
import { createAppLogger } from 'lib/logger';

const logger = createAppLogger('main');

export class ShortcutManager {
  private store: ShortcutStore;
  private registry: ShortcutRegistry;
  private resolver: ShortcutResolver;
  private contextManager: ShortcutContextManager;
  private conflictDetector: ConflictDetector;
  private dispatcher: ShortcutDispatcher;
  private globalAdapter: GlobalAdapter;
  private localAdapter: LocalAdapter | null = null;

  private actions: ShortcutAction[] = BUILT_IN_ACTIONS;
  private config: ShortcutConfig | null = null;
  private initialized = false;

  constructor(
    private electronModules: {
      globalShortcut: Electron.GlobalShortcut;
    },
    private ipcSend: (channel: string, ...args: unknown[]) => void
  ) {
    this.store = new ShortcutStore();
    this.resolver = new ShortcutResolver(process.platform as any);
    this.registry = new ShortcutRegistry(this.resolver);
    this.contextManager = new ShortcutContextManager();
    this.conflictDetector = new ConflictDetector();
    this.dispatcher = new ShortcutDispatcher(ipcSend);
    this.globalAdapter = new GlobalAdapter(
      electronModules.globalShortcut,
      this.resolver,
      process.platform as any
    );
  }

  async init(actions: ShortcutAction[]): Promise<void> {
    if (this.initialized) return;
    this.actions = actions;

    this.registry.registerActions(actions);

    const config = this.store.load(actions);
    this.config = config;

    this.registry.setBindings(config.bindings);

    await this.registerAdapters(config.bindings);

    this.initialized = true;
    logger.info(`ShortcutManager initialized: ${config.bindings.length} bindings loaded`);
  }

  private async registerAdapters(bindings: ShortcutBinding[]): Promise<void> {
    const globalBindings = bindings.filter(
      (b) => b.scope === 'global' && b.enabled
    );

    const results = this.globalAdapter.registerAll(globalBindings, (binding) => {
      this.handleTrigger(binding, 'global');
    });

    for (const result of results) {
      if (!result.ok) {
        this.ipcSend(SHORTCUT_IPC_CHANNELS.registerFailed, {
          bindingId: result.bindingId,
          accelerator:
            globalBindings.find((b) => b.id === result.bindingId)?.accelerator ?? '',
        });
        logger.warn(
          `Global shortcut registration failed: ${result.bindingId}, reason: ${result.reason}`
        );
      }
    }
  }

  attachLocal(webContents: WebContents): void {
    this.localAdapter = new LocalAdapter(webContents, this.resolver, process.platform as any);
    this.localAdapter.attach((combo) => {
      if (this.contextManager.getContext().isRecordingShortcut) return;
      this.handleTriggerFromCombo(combo.accelerator, combo.modifiers, combo.key, 'local');
    });
  }

  private handleTriggerFromCombo(
    accelerator: string,
    modifiers: string[],
    key: string,
    scope: 'global' | 'local'
  ): void {
    const candidates = this.registry.match({ accelerator, modifiers, key }, scope);
    if (candidates.length === 0) return;

    const context = this.contextManager.getContext();

    // Filter by when condition
    const matched = candidates.filter((b) => {
      const result = this.contextManager.evaluateWhen(b.when);
      return result.matched;
    });

    if (matched.length === 0) return;

    // Sort by priority desc
    matched.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));

    // If same priority, treat as conflict (use first)
    const selected = matched[0];
    const action = this.registry.getAction(selected.actionId);
    if (!action) {
      logger.warn(`Action not found for binding: ${selected.actionId}`);
      return;
    }

    logger.debug(`Shortcut triggered: ${accelerator} → ${action.id} (binding: ${selected.id})`);

    this.dispatcher.dispatch({ action, binding: selected, context });
  }

  private handleTrigger(binding: ShortcutBinding, scope: 'global' | 'local'): void {
    const parsed = this.resolver.parse(binding.accelerator);
    this.handleTriggerFromCombo(binding.accelerator, parsed.modifiers, parsed.key, scope);
  }

  handleContextUpdate(partial: Partial<ShortcutContext>): void {
    this.contextManager.updateContext(partial);
  }

  async handleConfigUpdate(newConfig: ShortcutConfig): Promise<{
    saved: boolean;
    conflicts: ShortcutConflict[];
    config?: ShortcutConfig;
  }> {
    const conflicts = this.conflictDetector.checkAll(
      newConfig.bindings,
      this.actions,
      process.platform as any
    );

    // L1 / schema / validation errors → block save
    const hasErrors = conflicts.some((c) => c.level === 'error');
    if (hasErrors) {
      return { saved: false, conflicts };
    }

    // Staged register: try globalShortcut.register before persisting
    const globalBindings = newConfig.bindings.filter(
      (b) => b.scope === 'global' && b.enabled
    );

    // Save current registrations; roll back on failure
    const previousRegistrations = [...this.globalAdapter['registrations'].entries()];
    this.globalAdapter.unregisterAll();

    const results = this.globalAdapter.registerAll(globalBindings, (b) => {
      this.handleTrigger(b, 'global');
    });

    const registerFailures = results.filter((r) => !r.ok);
    if (registerFailures.length > 0) {
      // Roll back: re-register previous bindings
      this.globalAdapter.unregisterAll();
      for (const [id, cleanup] of previousRegistrations) {
        const binding = this.config?.bindings.find((b) => b.id === id);
        if (binding) {
          this.globalAdapter.register(binding, () => this.handleTrigger(binding, 'global'));
        }
      }

      const osConflicts: ShortcutConflict[] = registerFailures.map((r) => ({
        level: 'warning',
        source: 'os' as const,
        message: `Shortcut is currently occupied by the OS or another application`,
        affectedBindings: [r.bindingId],
      }));

      return {
        saved: false,
        conflicts: [...conflicts, ...osConflicts],
      };
    }

    // All registrations succeeded → persist
    await this.store.save(newConfig);
    this.config = newConfig;
    this.registry.setBindings(newConfig.bindings);

    this.ipcSend(SHORTCUT_IPC_CHANNELS.configChanged, newConfig);

    return { saved: true, conflicts, config: newConfig };
  }

  getConfig(): ShortcutConfig {
    if (!this.config) throw new Error('ShortcutManager not initialized');
    return this.config;
  }

  getDefaults(): ShortcutConfig {
    return this.store.getDefaults(this.actions);
  }

  validateBinding(binding: ShortcutBinding): ShortcutConflict[] {
    return this.conflictDetector.check(
      binding,
      this.config?.bindings ?? [],
      this.actions,
      process.platform as any
    );
  }

  registerMainHandler(actionId: string, handler: Parameters<typeof this.dispatcher.registerMainHandler>[1]): void {
    this.dispatcher.registerMainHandler(actionId as any, handler);
  }

  destroy(): void {
    this.globalAdapter.unregisterAll();
    if (this.localAdapter) {
      this.localAdapter.detach();
      this.localAdapter = null;
    }
    this.initialized = false;
    logger.info('ShortcutManager destroyed');
  }
}
```

- [ ] **Step 3: Run tests**

Run: `pnpm vitest src/main/shortcut/__test__/ShortcutManager.test.ts`
Expected: PASS

- [ ] **Step 4: Verify typecheck and lint**

```bash
pnpm typecheck && pnpm lint
```

- [ ] **Step 5: Commit**

```bash
git add src/main/shortcut/ShortcutManager.ts src/main/shortcut/__test__/ShortcutManager.test.ts
git commit -m "feat(shortcut): implement ShortcutManager orchestrator"
```

---

### Task 12: IPC + Preload Bridge

**Files:**
- Create: `src/main/shortcut/registerShortcutIpc.ts`
- Create: `src/preload/shortcut/shortcutApi.ts`
- Modify: `src/preload/api.ts`
- Modify: `src/main/index.ts`

- [ ] **Step 1: Create IPC handler registration**

Create `src/main/shortcut/registerShortcutIpc.ts`:

```ts
// Registers IPC handlers for shortcut management.
import { ipcMain } from 'electron';

import { SHORTCUT_IPC_CHANNELS } from 'shared/shortcut/ipc';
import type { ShortcutBinding, ShortcutConfig } from 'shared/shortcut/types';
import { createAppLogger } from 'lib/logger';
import type { ShortcutManager } from './ShortcutManager';

const logger = createAppLogger('main');

export function registerShortcutIpc(manager: ShortcutManager): void {
  // Queries
  ipcMain.handle(SHORTCUT_IPC_CHANNELS.getConfig, () => {
    try {
      return manager.getConfig();
    } catch (err) {
      logger.error('getConfig failed', err);
      return manager.getDefaults();
    }
  });

  ipcMain.handle(SHORTCUT_IPC_CHANNELS.getDefaults, () => {
    return manager.getDefaults();
  });

  ipcMain.handle(SHORTCUT_IPC_CHANNELS.validateBinding, (_event, binding: ShortcutBinding) => {
    const conflicts = manager.validateBinding(binding);
    return {
      valid: !conflicts.some((c) => c.level === 'error'),
      conflicts,
    };
  });

  // Commands
  ipcMain.handle(SHORTCUT_IPC_CHANNELS.updateBinding, async (_event, binding: ShortcutBinding) => {
    const config = manager.getConfig();
    const existingIndex = config.bindings.findIndex((b) => b.id === binding.id);
    if (existingIndex >= 0) {
      config.bindings[existingIndex] = binding;
    } else {
      config.bindings.push(binding);
    }
    return manager.handleConfigUpdate(config);
  });

  ipcMain.handle(SHORTCUT_IPC_CHANNELS.removeBinding, async (_event, { bindingId }: { bindingId: string }) => {
    const config = manager.getConfig();
    const binding = config.bindings.find((b) => b.id === bindingId);
    if (binding) {
      binding.enabled = false;
    }
    const result = await manager.handleConfigUpdate(config);
    return { config: result.config ?? config };
  });

  ipcMain.handle(SHORTCUT_IPC_CHANNELS.resetDefaults, async (_event, { actionId }: { actionId?: string }) => {
    const defaults = manager.getDefaults();
    const currentConfig = manager.getConfig();

    if (actionId) {
      // Reset only bindings for a specific action
      const defaultBindings = defaults.bindings.filter((b) => b.actionId === actionId);
      const otherBindings = currentConfig.bindings.filter((b) => b.actionId !== actionId);
      const newBindings = [...otherBindings, ...defaultBindings];
      const newConfig: ShortcutConfig = {
        ...currentConfig,
        bindings: newBindings,
        lastModified: Date.now(),
      };
      await manager.handleConfigUpdate(newConfig);
      return newConfig;
    }

    // Full reset
    await manager.handleConfigUpdate(defaults);
    return defaults;
  });

  ipcMain.handle(SHORTCUT_IPC_CHANNELS.setContext, (_event, partial: Record<string, unknown>) => {
    manager.handleContextUpdate(partial as any);
  });
}
```

- [ ] **Step 2: Create preload shortcut API**

Create `src/preload/shortcut/shortcutApi.ts`:

```ts
// Preload shortcut API for renderer consumption.
import { ipcRenderer } from 'electron';

import { SHORTCUT_IPC_CHANNELS } from 'shared/shortcut/ipc';
import type { ShortcutBinding, ShortcutConfig, ShortcutConflict } from 'shared/shortcut/types';

export const createShortcutAPI = () => ({
  // Queries
  getConfig: (): Promise<ShortcutConfig> =>
    ipcRenderer.invoke(SHORTCUT_IPC_CHANNELS.getConfig),

  getDefaults: (): Promise<ShortcutConfig> =>
    ipcRenderer.invoke(SHORTCUT_IPC_CHANNELS.getDefaults),

  validateBinding: (binding: ShortcutBinding): Promise<{
    valid: boolean;
    conflicts: ShortcutConflict[];
  }> =>
    ipcRenderer.invoke(SHORTCUT_IPC_CHANNELS.validateBinding, binding),

  // Commands
  updateBinding: (binding: ShortcutBinding): Promise<{
    saved: boolean;
    conflicts: ShortcutConflict[];
    config?: ShortcutConfig;
  }> =>
    ipcRenderer.invoke(SHORTCUT_IPC_CHANNELS.updateBinding, binding),

  removeBinding: (bindingId: string): Promise<{ config: ShortcutConfig }> =>
    ipcRenderer.invoke(SHORTCUT_IPC_CHANNELS.removeBinding, { bindingId }),

  resetDefaults: (actionId?: string): Promise<ShortcutConfig> =>
    ipcRenderer.invoke(SHORTCUT_IPC_CHANNELS.resetDefaults, { actionId }),

  setContext: (partial: Record<string, unknown>): Promise<void> =>
    ipcRenderer.invoke(SHORTCUT_IPC_CHANNELS.setContext, partial),

  // Events
  onConfigChanged: (callback: (config: ShortcutConfig) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, config: ShortcutConfig) => callback(config);
    ipcRenderer.on(SHORTCUT_IPC_CHANNELS.configChanged, handler);
    return () => ipcRenderer.removeListener(SHORTCUT_IPC_CHANNELS.configChanged, handler);
  },

  onActionTriggered: (callback: (data: { actionId: string; bindingId: string }) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, data: { actionId: string; bindingId: string }) => callback(data);
    ipcRenderer.on(SHORTCUT_IPC_CHANNELS.actionTriggered, handler);
    return () => ipcRenderer.removeListener(SHORTCUT_IPC_CHANNELS.actionTriggered, handler);
  },

  onRegisterFailed: (callback: (data: { bindingId: string; accelerator: string }) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, data: { bindingId: string; accelerator: string }) => callback(data);
    ipcRenderer.on(SHORTCUT_IPC_CHANNELS.registerFailed, handler);
    return () => ipcRenderer.removeListener(SHORTCUT_IPC_CHANNELS.registerFailed, handler);
  },
});

export type ShortcutAPI = ReturnType<typeof createShortcutAPI>;
```

- [ ] **Step 3: Integrate into preload API**

Edit `src/preload/api.ts`:

Add imports:
```ts
import { createShortcutAPI } from './shortcut/shortcutApi';
```

Add to API object (inside `createPreloadAPI()` return):
```ts
shortcut: createShortcutAPI(),
```

Add to `PreloadAPI` type (will be automatically inferred).

- [ ] **Step 4: Integrate into main process bootstrap**

Edit `src/main/index.ts`:

Add imports:
```ts
import { ShortcutManager } from './shortcut/ShortcutManager';
import { registerShortcutIpc } from './shortcut/registerShortcutIpc';
import { BUILT_IN_ACTIONS } from './shortcut/shortcutActions';
```

In `app.whenReady()` handler, after window creation:
```ts
const shortcutManager = new ShortcutManager(
  { globalShortcut },
  (channel, ...args) => {
    mainWindow?.webContents.send(channel, ...args);
  }
);

await shortcutManager.init(BUILT_IN_ACTIONS);
shortcutManager.attachLocal(mainWindow!.webContents);
registerShortcutIpc(shortcutManager);
```

In the app quit handler — follow the existing project pattern of `registerAppCleanup()` from `src/main/lifecycle/registerAppCleanup.ts`, or register a second `before-quit` listener:
```ts
app.on('before-quit', () => {
  shortcutManager.destroy();
});
```

- [ ] **Step 5: Verify type integration**

The `window.App` type is auto-inferred from `PreloadAPI = ReturnType<typeof createPreloadAPI>` in `src/preload/api.ts`. Once `shortcut` is added to the `createPreloadAPI` return object, the type will propagate automatically — no separate `index.d.ts` change needed. Verify by checking that `window.App.shortcut.*` autocompletes in the renderer.

- [ ] **Step 6: Verify typecheck and lint**

```bash
pnpm typecheck && pnpm lint
```

Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add src/main/shortcut/registerShortcutIpc.ts \
  src/preload/shortcut/shortcutApi.ts \
  src/preload/api.ts src/main/index.ts index.d.ts
git commit -m "feat(shortcut): wire IPC handlers, preload bridge, and main bootstrap integration"
```

---

### Task 13: Renderer Zustand Cache + Settings UI + Recorder

**Files:**
- Create: `src/renderer/store/shortcut/shortcutCacheStore.ts`
- Create: `src/renderer/features/settings/ui/shortcutSettings/ShortcutSettingsView.tsx`
- Create: `src/renderer/features/settings/ui/shortcutSettings/ShortcutRecorder.tsx`
- Create: `src/renderer/features/settings/ui/shortcutSettings/useShortcutConfig.ts`
- Create: `src/renderer/features/settings/ui/shortcutSettings/useShortcutRecorder.ts`
- Create: `src/renderer/features/settings/ui/shortcutSettings/__test__/ShortcutRecorder.test.tsx`
- Create: `src/renderer/features/settings/ui/shortcutSettings/__storybooks__/ShortcutRecorder.stories.tsx`
- Create: `src/renderer/features/settings/ui/shortcutSettings/__storybooks__/ShortcutSettingsView.stories.tsx`
- Modify: `src/renderer/features/settings/ui/SettingsPage.tsx`

- [ ] **Step 1: Create Zustand cache store**

Create `src/renderer/store/shortcut/shortcutCacheStore.ts`:

```ts
// Zustand UI cache for shortcut config. Source of truth is main process (electron-store).
import { create } from 'zustand';
import type { ShortcutConfig } from 'shared/shortcut/types';

interface ShortcutCacheState {
  config: ShortcutConfig | null;
  isLoading: boolean;
  setConfig: (config: ShortcutConfig) => void;
  setIsLoading: (loading: boolean) => void;
}

export const useShortcutCacheStore = create<ShortcutCacheState>((set) => ({
  config: null,
  isLoading: true,
  setConfig: (config) => set({ config, isLoading: false }),
  setIsLoading: (isLoading) => set({ isLoading }),
}));
```

- [ ] **Step 2: Create useShortcutConfig hook**

Create `src/renderer/features/settings/ui/shortcutSettings/useShortcutConfig.ts`:

```ts
// Hook: loads shortcut config via IPC, caches in Zustand.
import { useEffect, useCallback } from 'react';
import { useShortcutCacheStore } from '@/renderer/store/shortcut/shortcutCacheStore';
import type { ShortcutBinding, ShortcutConflict, ShortcutConfig } from 'shared/shortcut/types';

export function useShortcutConfig() {
  const { config, isLoading, setConfig, setIsLoading } = useShortcutCacheStore();

  const loadConfig = useCallback(async () => {
    setIsLoading(true);
    try {
      const cfg = await window.App.shortcut.getConfig();
      setConfig(cfg);
    } catch {
      // Fallback: load defaults
      const defaults = await window.App.shortcut.getDefaults();
      setConfig(defaults);
    }
  }, [setConfig, setIsLoading]);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const updateBinding = useCallback(
    async (binding: ShortcutBinding): Promise<{
      saved: boolean;
      conflicts: ShortcutConflict[];
      config?: ShortcutConfig;
    }> => {
      const result = await window.App.shortcut.updateBinding(binding);
      if (result.config) {
        setConfig(result.config);
      }
      return result;
    },
    [setConfig]
  );

  const removeBinding = useCallback(
    async (bindingId: string) => {
      const result = await window.App.shortcut.removeBinding(bindingId);
      setConfig(result.config);
    },
    [setConfig]
  );

  const resetDefaults = useCallback(
    async (actionId?: string) => {
      const cfg = await window.App.shortcut.resetDefaults(actionId);
      setConfig(cfg);
    },
    [setConfig]
  );

  return {
    config,
    isLoading,
    loadConfig,
    updateBinding,
    removeBinding,
    resetDefaults,
  };
}
```

- [ ] **Step 3: Create ShortcutRecorder component**

Create `src/renderer/features/settings/ui/shortcutSettings/ShortcutRecorder.tsx`:

```tsx
// Keyboard shortcut recorder input — captures keystrokes and produces accelerator strings.
import React, { useState, useCallback, useRef, useEffect } from 'react';

interface ShortcutRecorderProps {
  value: string;
  onChange: (accelerator: string) => void;
  onRecordingChange?: (isRecording: boolean) => void;
  disabled?: boolean;
}

export const ShortcutRecorder: React.FC<ShortcutRecorderProps> = ({
  value,
  onChange,
  onRecordingChange,
  disabled = false,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const recorderRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    onRecordingChange?.(isRecording);
  }, [isRecording, onRecordingChange]);

  const startRecording = useCallback(() => {
    setIsRecording(true);
    // Notify main process via shortcut:set-context
    window.App.shortcut.setContext({ isRecordingShortcut: true });
  }, []);

  const stopRecording = useCallback(() => {
    setIsRecording(false);
    window.App.shortcut.setContext({ isRecordingShortcut: false });
  }, []);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === 'Escape') {
        stopRecording();
        return;
      }

      if (['Control', 'Shift', 'Alt', 'Meta', 'Tab', 'CapsLock'].includes(e.key)) {
        return; // Wait for a non-modifier key
      }

      const modifiers: string[] = [];
      if (e.metaKey || e.ctrlKey) modifiers.push('Mod');
      if (e.altKey) modifiers.push('Alt');
      if (e.shiftKey && e.key !== 'Shift') modifiers.push('Shift');

      const accelerator = modifiers.length > 0
        ? `${modifiers.join('+')}+${e.key}`
        : e.key;

      // Use Mod for both Cmd and Ctrl — resolver handles platform
      onChange(accelerator);
      stopRecording();
    },
    [onChange, stopRecording]
  );

  const handleClick = useCallback(() => {
    if (!disabled && !isRecording) {
      startRecording();
    }
  }, [disabled, isRecording, startRecording]);

  const handleBlur = useCallback(() => {
    if (isRecording) {
      stopRecording();
    }
  }, [isRecording, stopRecording]);

  return (
    <div
      ref={recorderRef}
      tabIndex={0}
      onClick={handleClick}
      onKeyDown={isRecording ? handleKeyDown : undefined}
      onBlur={handleBlur}
      className={`inline-flex items-center h-8 px-3 rounded border cursor-pointer select-none ${
        isRecording
          ? 'border-blue-500 bg-blue-500/10 text-blue-400'
          : 'border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-neutral-600'
      } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
    >
      {isRecording ? (
        <span className="text-sm animate-pulse">Recording...</span>
      ) : (
        <span className="text-sm font-mono">{value || 'Click to record'}</span>
      )}
    </div>
  );
};
```

- [ ] **Step 4: Create ShortcutSettingsView**

Create `src/renderer/features/settings/ui/shortcutSettings/ShortcutSettingsView.tsx`:

```tsx
// Settings section for shortcut configuration — list, edit, reset.
import React, { useState } from 'react';
import { useShortcutConfig } from './useShortcutConfig';
import { ShortcutRecorder } from './ShortcutRecorder';
import type { ShortcutBinding, ShortcutAction } from 'shared/shortcut/types';

export const ShortcutSettingsView: React.FC = () => {
  const { config, isLoading, updateBinding, removeBinding, resetDefaults } = useShortcutConfig();
  const [editingBindingId, setEditingBindingId] = useState<string | null>(null);

  if (isLoading || !config) {
    return <div className="text-neutral-400 text-sm">Loading shortcuts...</div>;
  }

  const handleAcceleratorChange = async (binding: ShortcutBinding, newAccelerator: string) => {
    const updated = { ...binding, accelerator: newAccelerator };
    await updateBinding(updated);
    setEditingBindingId(null);
  };

  const handleToggleEnabled = async (binding: ShortcutBinding) => {
    const updated = { ...binding, enabled: !binding.enabled };
    await updateBinding(updated);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-neutral-200">Keyboard Shortcuts</h3>
        <button
          className="text-xs text-neutral-400 hover:text-neutral-200"
          onClick={() => resetDefaults()}
        >
          Restore Defaults
        </button>
      </div>

      <div className="space-y-2">
        {config.bindings
          .filter((b) => b.source === 'user' || b.enabled)
          .map((binding) => (
            <div
              key={binding.id}
              className="flex items-center justify-between p-2 rounded bg-neutral-800/50 border border-neutral-700/50"
            >
              <div className="flex-1 min-w-0">
                <div className="text-sm text-neutral-200">
                  {binding.actionId}
                </div>
                <div className="text-xs text-neutral-500">
                  {binding.scope} {binding.when ? `· when: ${binding.when}` : ''}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <ShortcutRecorder
                  value={binding.accelerator}
                  onChange={(acc) => handleAcceleratorChange(binding, acc)}
                  onRecordingChange={(recording) => {
                    if (recording) setEditingBindingId(binding.id);
                    else setEditingBindingId(null);
                  }}
                />

                <button
                  className={`p-1 rounded text-xs ${
                    binding.enabled
                      ? 'text-green-400 hover:text-green-300'
                      : 'text-neutral-600 hover:text-neutral-400'
                  }`}
                  onClick={() => handleToggleEnabled(binding)}
                >
                  {binding.enabled ? 'On' : 'Off'}
                </button>

                {binding.source === 'user' && (
                  <button
                    className="p-1 text-neutral-600 hover:text-red-400 text-xs"
                    onClick={() => removeBinding(binding.id)}
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          ))}
      </div>
    </div>
  );
};
```

- [ ] **Step 5: Integrate into SettingsPage**

Edit `src/renderer/features/settings/ui/SettingsPage.tsx`:

Add import and insert `<ShortcutSettingsView />` in the appropriate settings section.

- [ ] **Step 6: Verify typecheck and lint**

```bash
pnpm typecheck && pnpm lint
```

Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add src/renderer/store/shortcut/ \
  src/renderer/features/settings/ui/shortcutSettings/ \
  src/renderer/features/settings/ui/SettingsPage.tsx
git commit -m "feat(shortcut): add renderer Zustand cache, settings UI, and recorder component"
```

---

### Task 14: E2E Tests + Platform Smoke Validation

**Files:**
- Modify/add integration tests in main process
- Create basic E2E smoke for settings page

- [ ] **Step 1: Add platform-specific resolver test**

Ensure tests run on the actual platform to validate Mod → Cmd/Ctrl resolution:

```bash
pnpm vitest src/main/shortcut/__test__/
```

Expected: All tests PASS on current platform.

- [ ] **Step 2: Manual smoke test list**

Before finalizing, manually verify on each platform:

1. App launches without errors
2. Settings page shows shortcut list
3. Recording a new shortcut produces correct accelerator
4. Global shortcut (e.g., Mod+Shift+O) registers successfully
5. Shortcut fires and triggers the expected action
6. Conflict warning appears when binding duplicates existing
7. Restore defaults brings back original bindings

- [ ] **Step 3: Commit any final fixes**

```bash
git add . && git commit -m "test(shortcut): add E2E smoke notes and final integration fixes"
```

---

## Implementation Summary

| # | Task | Key Deliverable | Dependencies |
|---|------|----------------|-------------|
| 1 | Dependencies + Shared Types | `shared/shortcut/types.ts`, `ipc.ts`, `electron-store` | None |
| 2 | ShortcutResolver | Resolver + tests | Task 1 |
| 3 | ShortcutStore | Store + tests | Task 1 |
| 4 | ShortcutRegistry | Registry + tests | Task 1 |
| 5 | WhenEvaluator + ContextManager | DSL evaluator, context manager + tests | Task 1 |
| 6 | ConflictDetector | Detector + known conflicts + tests | Task 1 |
| 7 | ShortcutDispatcher | Dispatcher + tests | Task 1 |
| 8 | GlobalAdapter | Adapter + tests | Task 2 |
| 9 | LocalAdapter | Adapter + tests | Task 2 |
| 10 | ShortcutActions | Built-in action definitions | Task 1 |
| 11 | ShortcutManager | Orchestrator + tests | Tasks 2-9 |
| 12 | IPC + Preload Bridge | IPC handlers, preload API, main integration | Task 11 |
| 13 | Renderer UI | Zustand cache, settings view, recorder | Task 12 |
| 14 | E2E + Smoke | Integration tests, manual smoke checklist | Task 13 |

Each task follows strict TDD: write failing tests → implement → pass → commit. After all tasks complete, the shortcut management module is ready for production use.
