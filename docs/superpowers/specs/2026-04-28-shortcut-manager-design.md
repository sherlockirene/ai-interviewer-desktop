# ShortcutManager — Unified Shortcut Management Module

## Summary

构建统一的快捷键管理模块，集中配置和分发置顶、截图、STT、隐藏/显示、AI 发送、重新生成答案、提词器模式切换等动作。支持全局快捷键和局部快捷键，具备用户自定义、冲突检测、启用/禁用、恢复默认和跨平台兼容能力。

## 1. Current State

当前快捷键实现完全分散，9 个快捷键硬编码在各个组件中，2 个快捷键提示（`Ctrl+Shift+V` 提词器模式切换、`Shift+Cmd+O` 显示/隐藏）展示给用户但无实际功能代码。无 hotkey 库依赖，无 Electron `globalShortcut` 使用，无 `Menu` accelerator，无冲突检测，无配置 UI。`hotkeyHint` 设置项存储但从未用于注册。

## 2. Design Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| All actions support global shortcuts | Yes | Interview overlay needs control without focus switch |
| Data model | 1:N (one action, multiple bindings) | Per-platform variants, global+local variants |
| Registration model | Centralized registry | Single source of truth, easier conflict detection |
| Cross-platform keys | Symbolic `Mod` → Cmd/Ctrl | Electron convention, simpler config |
| Local shortcut mechanism | `webContents.before-input-event` | Main-process interception, avoids React lifecycle scattering |
| Menu accelerator | Supplementary only | For native menu display, not primary local mechanism |
| Persistence | electron-store (main process) as source of truth | Zustand in renderer for UI cache only |
| Architecture | Layered abstraction + adapter pattern | Clean separation, testable, extensible |

## 3. Architecture

### 3.1 Module Overview

**Main Process — 8 Core Modules + 1 Orchestrator (9 total):**

| Module | Responsibility |
|--------|---------------|
| ShortcutStore | electron-store persistence, schema migration, defaults expansion |
| ShortcutRegistry | Action definition registry + binding index. Match only, no dispatch. |
| ShortcutResolver | `Mod` → `Cmd`/`Ctrl` resolution, accelerator parsing & validation |
| ShortcutContextManager | Receives UI state from renderer, evaluates `when` conditions |
| ConflictDetector | L1 internal + L2 OS registration + L3 known app conflicts |
| GlobalAdapter | `globalShortcut.register` / `unregister` |
| LocalAdapter | `webContents.before-input-event` interception |
| ShortcutDispatcher | Routes action to main handler or emits IPC event to renderer |
| ShortcutManager | *(Orchestrator)* Coordinates init, re-registration, destroy across all modules |

**Preload / Bridge:**

- Typed Query APIs: `shortcut:get-config`, `shortcut:get-defaults`, `shortcut:validate-binding`
- Typed Command APIs: `shortcut:update-binding`, `shortcut:remove-binding`, `shortcut:reset-defaults`, `shortcut:set-context`
- Typed Event subscriptions: `shortcut:config-changed`, `shortcut:action-triggered`, `shortcut:register-failed`

**Renderer Process — 4 Modules:**

| Module | Responsibility |
|--------|---------------|
| ShortcutSettings UI | Binding list, enable/disable toggle, restore defaults button |
| ShortcutRecorder | Captures keystrokes → accelerator string. Suppresses LocalAdapter during recording. |
| Zustand Cache | UI-only cache of shortcut config. Not the source of truth. |
| Action Handlers | Feature modules listen to `shortcut:action-triggered` events |

### 3.2 Data Flow

1. **Init:** `ShortcutRegistry.registerActions(actions)` → `ShortcutStore.load()` → `ShortcutRegistry.setBindings(config.bindings)` → adapters register via `registerAll()`
2. **Trigger:** Adapter catches key combo → `ShortcutResolver.normalize()` → `ShortcutRegistry.match()` returns candidates → `ShortcutContextManager.evaluateWhen()` filters → sort by priority desc → `ShortcutDispatcher.dispatch({ action, binding, context })`
3. **Config:** `ShortcutRecorder` captures keys → `validate-binding` IPC → user confirms → `update-binding` IPC → `ConflictDetector.checkAll()` → staged global adapter register → if OS registration fails, roll back previous bindings and return `{ saved: false, conflicts: [warning] }` → if success, `ShortcutStore.save()` → `ShortcutRegistry.setBindings()` → `config-changed` event emitted

### 3.3 Lifecycle

```
app.whenReady
  → createWindow
  → ShortcutManager.init(actions)
  → LocalAdapter.attach(webContents)
  → GlobalAdapter.registerAll(bindings)

before-quit / will-quit
  → ShortcutManager.destroy()
  → GlobalAdapter.unregisterAll()
  → LocalAdapter.detach()
```

## 4. Data Model

### 4.1 Core Types

```ts
type ShortcutScope = 'global' | 'local'
type ShortcutPlatform = 'all' | 'darwin' | 'win32' | 'linux'
type ShortcutTarget = 'main' | 'renderer'
type ShortcutCategory = 'window' | 'capture' | 'stt' | 'ai' | 'prompter'

type ShortcutActionId =
  | 'window.toggleAlwaysOnTop'
  | 'window.toggleVisibility'
  | 'capture.screenshot'
  | 'stt.toggleRecording'
  | 'ai.send'
  | 'ai.regenerate'
  | 'prompter.toggleMode'
```

### 4.2 Action Definition

```ts
type ShortcutBindingPreset = {
  accelerator: string
  scope: ShortcutScope
  when?: string
  platform?: ShortcutPlatform
  enabled?: boolean
}

type ShortcutAction = {
  id: ShortcutActionId
  label: string              // i18n key
  description: string        // i18n key
  category: ShortcutCategory
  target: ShortcutTarget     // where the handler lives
  allowScopes: ShortcutScope[]  // which scopes this action permits
  defaultBindings: ShortcutBindingPreset[]  // expanded by Store at init
}
```

`allowScopes` controls which scopes settings UI offers. Example: `ai.send` → `['local']`, `stt.toggleRecording` → `['global', 'local']`.

### 4.3 Binding

```ts
type ShortcutBinding = {
  id: string
  actionId: ShortcutActionId
  accelerator: string        // 'Mod+Shift+O'
  scope: ShortcutScope
  enabled: boolean
  when?: string             // optional — undefined = "always" for local; must be absent for global
  platform: ShortcutPlatform
  priority?: number          // default 0; higher wins when multiple bindings match
  source: 'default' | 'user' // track provenance for reset / diff display
}
```

Rules:
- `scope: global` → `when` must be `undefined` (no context when app is unfocused)
- `scope: local` → `when` optional, `undefined` means "always"
- User "deletes" → set `enabled: false` (preserve `source` for upgrade detection)
- Global shortcuts registered via `globalShortcut`; local via `before-input-event`

### 4.4 Context

```ts
type ShortcutFocusedArea =
  | 'chatInput'
  | 'promptEditor'
  | 'questionPanel'
  | 'settings'
  | 'sttPanel'
  | 'none'

type ShortcutContext = {
  route: string
  focusedArea: ShortcutFocusedArea
  modalOpen: boolean
  isRecordingShortcut: boolean
  prompterVisible: boolean
  hasLastAnswer: boolean
}
```

Renderer pushes context changes via `shortcut:set-context` IPC command. ContextManager evaluates `when` expressions against this state.

### 4.5 When Condition DSL

- Operators: `==` `!=` `&&` `||` `!` `()`
- Values: string literals (`'chatInput'`), `true` / `false` / `null`
- Fields: must be keys of `ShortcutContext`
- Implementation: tokenize → parse AST → evaluate(context) — **no `eval()`**
- Future: reserve `ShortcutWhenExpression = string | { all?, any?, not?, eq? }` for AST migration

```
Examples:
  "focusedArea == 'chatInput' && !modalOpen"
  "prompterVisible == true"
  "hasLastAnswer && !modalOpen"
```

### 4.6 Persistence

```ts
type ShortcutConfig = {
  version: number            // schema version for migrations
  bindings: ShortcutBinding[]
  lastModified: number       // unix timestamp
}
```

- Source of truth: electron-store (main process)
- First run: expand `ShortcutBindingPreset[]` → full `ShortcutBinding[]`
- Reset: re-expand presets, mark all `source: 'default'`, save
- New version adds defaults: check by `(actionId + source: 'default')` to avoid duplication
- User "deletes" binding: set `enabled: false`, preserve `source`
- Renderer caches via Zustand, reads via IPC, never writes directly

## 5. Module Interfaces

### 5.1 ShortcutManager (Orchestrator)

```ts
interface ShortcutManager {
  init(actions: ShortcutAction[]): Promise<void>
  handleConfigUpdate(config: ShortcutConfig): Promise<void>
  handleContextUpdate(partial: Partial<ShortcutContext>): void
  getConfig(): ShortcutConfig
  getDefaults(): ShortcutConfig
  validateBinding(binding: ShortcutBinding): ShortcutConflict[]
  destroy(): void
}
```

Manager does NOT expose internal modules — external consumers only use the above methods.

### 5.2 ShortcutResolver

```ts
interface ShortcutResolver {
  resolve(accelerator: string): NormalizedKeyCombo
  parse(accelerator: string): ParsedAccelerator
  validate(accelerator: string): { valid: boolean; error?: string }
}
```

`Mod` → `Cmd` on darwin, `Ctrl` on win32/linux.

### 5.3 ShortcutRegistry

```ts
interface ShortcutRegistry {
  registerActions(actions: ShortcutAction[]): void
  setBindings(bindings: ShortcutBinding[]): void
  match(combo: NormalizedKeyCombo, scope: ShortcutScope): ShortcutBinding[]
  getAction(id: ShortcutActionId): ShortcutAction | undefined
  getAllActions(): ShortcutAction[]
  getBindingsForAction(actionId: ShortcutActionId): ShortcutBinding[]
}
```

`match()` returns an array — same combo may have multiple bindings with different `when` conditions. Registry does NOT decide which binding wins; that is the Manager's job.

### 5.4 ConflictDetector

```ts
type ConflictLevel = 'error' | 'warning' | 'info'

type ShortcutConflict = {
  level: ConflictLevel
  source: 'internal' | 'os' | 'known-app' | 'validation'
  message: string
  affectedBindings: string[]
}

interface ConflictDetector {
  check(
    candidate: ShortcutBinding,
    existingBindings: ShortcutBinding[],
    actions: ShortcutAction[],
    platform: ShortcutPlatform
  ): ShortcutConflict[]

  checkAll(
    bindings: ShortcutBinding[],
    actions: ShortcutAction[],
    platform: ShortcutPlatform
  ): ShortcutConflict[]

  registerKnownConflicts(conflicts: KnownShortcutEntry[]): void
}
```

| Level | Source | Rule |
|-------|--------|------|
| `error` | `internal` | Same scope + same combo → blocks save |
| `error` | `validation` | Invalid accelerator format, scope not in allowScopes, global with `when`, unknown actionId |
| `warning` | `os` | `globalShortcut.register` returns false → blocks this save attempt (shortcut cannot be activated, but the config is valid) |
| `warning` | `os` | Known OS reserved shortcut (L3 knowledge base) → warns, allows save |
| `warning` | `known-app` | Zoom / Tencent Meeting / browser common shortcut → warns, allows save |
| `info` | `internal` | One action with multiple bindings, global & local same accelerator different scope |

### 5.5 ShortcutContextManager

```ts
interface ShortcutContextManager {
  updateContext(partial: Partial<ShortcutContext>): void
  getContext(): ShortcutContext
  evaluateWhen(expression: string | undefined): { matched: boolean; error?: string }
}
```

- `undefined` expression → `{ matched: true }`
- Parse error → `{ matched: false, error: '...' }` (block save in config mode, log in runtime)

### 5.6 Shortcut Adapters

```ts
type AdapterRegisterResult = {
  bindingId: string
  ok: boolean
  reason?: 'os-conflict' | 'invalid' | 'unsupported'
}

interface ShortcutAdapter {
  register(binding: ShortcutBinding, callback: () => void): boolean
  registerAll(
    bindings: ShortcutBinding[],
    callback: (binding: ShortcutBinding) => void
  ): AdapterRegisterResult[]
  unregister(binding: ShortcutBinding): void
  unregisterAll(): void
  isRegistered(accelerator: string): boolean
}
```

**GlobalAdapter:** wraps `globalShortcut`. Register failure → `ok: false, reason: 'os-conflict'`.

**LocalAdapter:** wraps `webContents.before-input-event`. Intercepts, normalizes combo, passes to Manager for matching. Suppresses when `isRecordingShortcut === true`.

### 5.7 ShortcutDispatcher

```ts
interface ShortcutDispatcher {
  dispatch(input: {
    action: ShortcutAction
    binding: ShortcutBinding
    context: ShortcutContext
  }): void
  registerMainHandler(
    actionId: ShortcutActionId,
    handler: (input: { binding: ShortcutBinding; context: ShortcutContext }) => void
  ): void
}
```

- `target: 'main'` → calls registered handler directly
- `target: 'renderer'` → emits `shortcut:action-triggered` IPC event with `{ actionId, bindingId }`

### 5.8 ShortcutStore

```ts
interface ShortcutStore {
  load(actions: ShortcutAction[]): ShortcutConfig
  save(config: ShortcutConfig): Promise<void>
  expandDefaults(actions: ShortcutAction[]): ShortcutBinding[]
  getDefaults(actions: ShortcutAction[]): ShortcutConfig
  migrate(config: ShortcutConfig, actions: ShortcutAction[]): ShortcutConfig
}
```

## 6. IPC Contracts

### Query (Renderer → Main, expect response)

| Channel | Payload | Response |
|---------|---------|----------|
| `shortcut:get-config` | — | `ShortcutConfig` |
| `shortcut:get-defaults` | — | `ShortcutConfig` |
| `shortcut:validate-binding` | `ShortcutBinding` | `{ valid: boolean; conflicts: ShortcutConflict[]; normalized?: string }` |

### Command (Renderer → Main, expect response)

| Channel | Payload | Response |
|---------|---------|----------|
| `shortcut:update-binding` | `ShortcutBinding` | `{ saved: boolean; conflicts: ShortcutConflict[]; config?: ShortcutConfig }` |
| `shortcut:remove-binding` | `{ bindingId: string }` | `{ config: ShortcutConfig }` |
> Note: "remove" sets `enabled: false` on the binding rather than deleting it from the array. This preserves `source` provenance for upgrade detection and reset operations.
| `shortcut:reset-defaults` | `{ actionId?: string }` | `ShortcutConfig` |
| `shortcut:set-context` | `Partial<ShortcutContext>` | `void` |

`saved` semantics:
- Has `error` conflicts (validation, internal L1) → `saved: false`
- Has OS registration failure (L2 runtime, level `warning`) → `saved: false` (config is valid but shortcut cannot be activated now)
- Only L3 knowledge-base `warning` / `info` conflicts → `saved: true`
- No conflicts → `saved: true`

> Note: `saved` and conflict `level` are independent axes. L2 registration failure produces `level: warning` (the config itself is legal) but `saved: false` (the OS refused, so persisting a non-working shortcut would be misleading).

### Event (Main → Renderer, push)

| Channel | Payload |
|---------|---------|
| `shortcut:config-changed` | `ShortcutConfig` |
| `shortcut:action-triggered` | `{ actionId: ShortcutActionId; bindingId: string }` |
| `shortcut:register-failed` | `{ bindingId: string; accelerator: string }` |

## 7. Error Handling

### Configuration Errors (block save, `level: error`)
- Invalid accelerator format
- Scope not in `action.allowScopes`
- Internal same-scope same-combo conflict (L1)
- `when` expression parse failure
- Global binding has `when` set
- Unknown `actionId`

### OS Registration Failures (block this save attempt, `level: warning`)
- `globalShortcut.register` returns false
- Produces conflict: `{ level: 'warning', source: 'os' }`
- Returns `saved: false` — config is valid but shortcut cannot be activated
- Does not persist config
- Rolls back to previously registered bindings

### Warnings (allow save)
- Known OS shortcut hit (L3 knowledge base)
- Zoom / Tencent Meeting / browser common shortcut conflict (L3)

### Runtime Errors (non-blocking)
- Adapter fails to unregister old binding → log warn, continue
- IPC event delivery failure → log error, no crash
- `when` expression eval failure at runtime → log error, shortcut not triggered
- Schema migration failure → log error, use defaults

### Init & Recovery
- Corrupted config file → `migrate()` fails → use defaults, log warn
- `adapter.registerAll` partial failure → register what works, emit `register-failed` for failures
- ContextManager has no context update for >5s → log warn (possible renderer disconnect)

## 8. Security Boundaries

- Preload exposes only `shortcutApi` whitelist — no raw `ipcRenderer` to renderer
- Main process validates all IPC payloads with schema checks before processing
- `shortcut:update-binding` and `shortcut:set-context` entries must pass runtime validation
- Accelerator strings sanitized — no code execution path through them
- `when` expressions parsed and evaluated in a sandboxed DSL evaluator — no `eval()`, no `Function()`

## 9. Multi-Window Strategy

First version supports single main window. Architecture reserves multi-window capability:

- `LocalAdapter` registers per `BrowserWindow` / `webContents` id
- `ShortcutContext` maintained per `webContentsId`
- `Dispatcher` routes renderer actions to the focused window or a specified window
- Global shortcuts remain process-wide regardless of window count

## 10. Debug Logging

Debug mode logs for shortcut lifecycle:

```
[shortcut:debug] key combo received: Cmd+Shift+O (scope: global)
[shortcut:debug] normalized: Cmd+Shift+O
[shortcut:debug] matched 1 binding: id=bind-001, action=window.toggleVisibility
[shortcut:debug] context check: when=undefined → always
[shortcut:debug] dispatched: action=window.toggleVisibility, target=main
[shortcut:warn] register failed: Mod+Shift+X, reason: os-conflict (macOS)
[shortcut:debug] when eval: "focusedArea == 'chatInput' && !modalOpen" → true
[shortcut:debug] binding suppressed: isRecordingShortcut=true
```

All logs via project Logger (`src/lib/logger`). Debug level for dev, info/warn/error for production.

## 11. Platform Compatibility

- Global shortcut registration subject to Electron `globalShortcut.register` result — OS may reject
- `Mod` → `Cmd` on darwin, `Ctrl` on win32, `Ctrl` on linux
- L3 known conflicts are advisory knowledge base — not authoritative
- Platform-specific bindings use `process.platform` values: `'darwin' | 'win32' | 'linux'`
- Shortcut hints in UI display platform-appropriate key names

## 12. Testing Strategy

| Module | Test Type | Key Scenarios |
|--------|-----------|---------------|
| ShortcutResolver | Unit (pure) | `Mod` → `Cmd`/`Ctrl`, invalid accelerator, deterministic output |
| ShortcutRegistry | Unit (pure) | `match` returns multiple candidates, `setBindings` atomic, filtering |
| ConflictDetector | Unit (pure) | L1 same scope → error, diff scope → info, allowScopes check, known OS → warning |
| ContextManager | Unit (pure) | Valid `when` → matched, invalid syntax → error, `undefined` → true, partial merge |
| Dispatcher | Unit (pure) | Main target → handler called, renderer → IPC emitted, unregistered → log + no crash |
| ShortcutStore | Unit (mock fs) | First run → expandDefaults, corrupt file → fallback, version migration |
| GlobalAdapter | Integration (mock globalShortcut) | Register failure → `ok: false`, batch reports, unregisterAll |
| LocalAdapter | Integration (mock webContents) | `before-input-event` intercept, recording suppress, non-matching pass-through |
| ShortcutManager | Integration | Init chain, config update chain, partial failure doesn't crash |
| IPC | E2E (Playwright) | Settings page loads config, record → validate → save → display, conflict warning, restore defaults |
| ShortcutRecorder | Component (Storybook) | Records Mod+Enter, recording suppress, invalid rejection, ESC cancel |

**TDD Gate:** All modules follow red → green → refactor. Tests written first.

**Coverage Target:** Resolver / Registry / ConflictDetector / ContextManager: 100% branch coverage (pure logic). Adapters: key paths covered.

**Regression:** Each bug fix adds a test case before the code fix.

## 13. Default Shortcut Bindings (Proposed)

| Action | Default Binding | Scope |
|--------|-----------------|-------|
| `window.toggleVisibility` | `Mod+Shift+O` | global |
| `window.toggleAlwaysOnTop` | `Mod+Shift+P` | global |
| `capture.screenshot` | `Mod+Shift+S` | global |
| `stt.toggleRecording` | `Mod+Shift+T` | global |
| `ai.send` | `Mod+Enter` | local, `when: "focusedArea == 'chatInput' && !modalOpen"` |
| `ai.regenerate` | `Mod+Shift+R` | local, `when: "hasLastAnswer && !modalOpen"` |
| `prompter.toggleMode` | `Ctrl+Shift+V` | local, `when: "prompterVisible == true"` |

> Default bindings are subject to adjustment based on conflict testing on each platform.
>
> Global shortcuts marked with `scope: global` (Mod+Shift+O, Mod+Shift+P, Mod+Shift+S, Mod+Shift+T) must pass per-platform smoke test before release to verify they register successfully on macOS, Windows, and Linux.
