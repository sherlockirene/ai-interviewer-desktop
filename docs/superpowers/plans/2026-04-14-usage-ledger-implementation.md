# UsageLedger 请求级 Token 结算 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 token 消耗的唯一真相收敛为 preload 层的 `UsageLedger`，确保 UI 显示、落卡、记账读取同一份冻结数据。

**Architecture:** 在 preload/ai/usage/ 下新建 UsageLedger 实体、UsageLedgerStore 内存存储、ledgerFreeze 冻结规则函数。修改 execution 和 finalize 链路用 Ledger 替代 `normalizeFinalUsage`。清理 reserve/egress/embedding 中的 `quantity` 字段。

**Tech Stack:** TypeScript, better-sqlite3, Vitest, Electron preload

---

## File Structure

### New Files

| File | Responsibility |
|------|---------------|
| `src/preload/ai/usage/UsageLedger.ts` | Ledger 实体，freeze 守卫，settlePayload 预计算 |
| `src/preload/ai/usage/UsageLedgerStore.ts` | 双索引内存存储（requestKey + usageIntentId），单例 |
| `src/preload/ai/usage/ledgerFreeze.ts` | resolveAndFreeze 函数，freeze 规则 + telemetry 通知 |

### New Test Files

| File | Responsibility |
|------|---------------|
| `src/preload/ai/usage/__test__/UsageLedger.test.ts` | Ledger freeze 守卫、幂等、settlePayload |
| `src/preload/ai/usage/__test__/UsageLedgerStore.test.ts` | 双索引创建/查找/隔离 |
| `src/preload/ai/usage/__test__/ledgerFreeze.test.ts` | 三种优先级路径 + telemetry 通知 |

### Modified Files

| File | Line Range | Responsibility |
|------|-----------|---------------|
| `src/preload/ai/request/aiGenerateAnswerExecution.ts` | Full file | 创建 Ledger，成功后 freeze，删除 normalizeFinalUsage |
| `src/preload/ai/request/aiGenerateAnswerExecutionCore.ts` | Lines 117-132 | finalizeGenerateAnswerSuccess 不再传 usage |
| `src/preload/ai/request/aiGenerateAnswerFinalize.ts` | Lines 106-285 | 失败路径改为 resolveAndFreeze，从 Ledger 读取 |
| `src/preload/ai/request/aiTokenTelemetryStore.ts` | Lines 183-212 | 删除 normalizeFinalUsage |
| `src/preload/ai/request/aiGenerateAnswerExecutionTelemetry.ts` | Lines 55-65 | 确保 complete 前已 freeze（Ledger 感知） |
| `src/preload/ai/request/aiGenerateAnswerRequestContext.ts` | ~requestKey section | 注入 Ledger 创建 |
| `src/preload/ai/controlPlane/controlPlanePayloadBuilder.ts` | Lines 41, 74 | 删除 reserve/egress 中的 quantity |
| `src/preload/ai/request/aiGenerateEmbedding.ts` | Lines 276-279 | 删除 embedding egress 中的 quantity |
| `src/lib/ai/types.ts` | Line ~199 | AiUsage.quantity 加 @deprecated |

### Test Fix Files (前次 review 遗漏)

| File | Change |
|------|--------|
| `src/renderer/__test__/ai-concurrency-scenarios.test.ts` | 删除 quantity 断言 |
| `src/renderer/__test__/ai-concurrent-display-issues.test.tsx` | 删除 quantity 断言 |
| `src/renderer/__test__/ai-concurrency-integration.test.tsx` | 删除 quantity 断言 |
| `src/renderer/features/replay/hooks/__tests__/useReplayOverlayAiState.strictModeSync.test.tsx` | 删除 quantity 断言 |
| `src/main/interviewReplay/__test__/replayDbInit.migration.test.ts` | 新增 migrateFinalTokenUsageWithoutTotal 测试 |

---

## Task 1: UsageLedger 实体（TDD）

**Files:**
- Create: `src/preload/ai/usage/UsageLedger.ts`
- Create: `src/preload/ai/usage/__test__/UsageLedger.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// src/preload/ai/usage/__test__/UsageLedger.test.ts
import { describe, it, expect } from 'vitest';
import { UsageLedger } from '../UsageLedger';

describe('UsageLedger', () => {
  it('creates a ledger with requestKey and optional usageIntentId', () => {
    const ledger = new UsageLedger('req-1', 'intent-1');
    expect(ledger.toJSON().requestKey).toBe('req-1');
    expect(ledger.toJSON().usageIntentId).toBe('intent-1');
  });

  it('creates a ledger without usageIntentId (BYOK)', () => {
    const ledger = new UsageLedger('req-2');
    expect(ledger.toJSON().requestKey).toBe('req-2');
    expect(ledger.toJSON().usageIntentId).toBeUndefined();
  });

  it('freezes finalUsage and records source', () => {
    const ledger = new UsageLedger('req-1');
    ledger.freeze(
      { unit: 'token', inputQuantity: 100, outputQuantity: 50 },
      'provider'
    );
    const entry = ledger.toJSON();
    expect(entry.finalUsage).toEqual({ unit: 'token', inputQuantity: 100, outputQuantity: 50 });
    expect(entry.finalUsageSource).toBe('provider');
    expect(entry.frozenAt).toBeDefined();
    expect(typeof entry.frozenAt).toBe('number');
  });

  it('is idempotent: second freeze is silently ignored', () => {
    const ledger = new UsageLedger('req-1');
    ledger.freeze(
      { unit: 'token', inputQuantity: 100, outputQuantity: 50 },
      'provider'
    );
    // Second freeze should be ignored
    ledger.freeze(
      { unit: 'token', inputQuantity: 999, outputQuantity: 999 },
      'telemetry_fallback'
    );
    const entry = ledger.toJSON();
    expect(entry.finalUsage).toEqual({ unit: 'token', inputQuantity: 100, outputQuantity: 50 });
    expect(entry.finalUsageSource).toBe('provider');
  });

  it('getSettlePayload returns frozen usage copy', () => {
    const ledger = new UsageLedger('req-1');
    ledger.freeze(
      { unit: 'token', inputQuantity: 100, outputQuantity: 50 },
      'provider'
    );
    const payload = ledger.getSettlePayload();
    expect(payload).toEqual({ unit: 'token', inputQuantity: 100, outputQuantity: 50 });
    // Should be a copy
    payload.inputQuantity = 999;
    expect(ledger.getSettlePayload().inputQuantity).toBe(100);
  });

  it('getSettlePayload throws if not frozen', () => {
    const ledger = new UsageLedger('req-1');
    expect(() => ledger.getSettlePayload()).toThrow('Ledger not frozen');
  });

  it('markSettled updates settleStatus', () => {
    const ledger = new UsageLedger('req-1');
    ledger.freeze(
      { unit: 'token', inputQuantity: 0, outputQuantity: 0 },
      'zero'
    );
    ledger.markSettled('settle_ok');
    expect(ledger.toJSON().settleStatus).toBe('settle_ok');
  });

  it('markEstimated records estimatedUsage', () => {
    const ledger = new UsageLedger('req-1');
    ledger.markEstimated({ unit: 'token', inputQuantity: 500, outputQuantity: 100 });
    expect(ledger.toJSON().estimatedUsage).toEqual({ unit: 'token', inputQuantity: 500, outputQuantity: 100 });
  });

  it('settlePayload is precomputed on freeze', () => {
    const ledger = new UsageLedger('req-1');
    ledger.freeze(
      { unit: 'token', inputQuantity: 100, outputQuantity: 50, textInputTokens: 80, imageInputTokens: 20 },
      'provider'
    );
    const payload = ledger.toJSON().settlePayload as Record<string, unknown>;
    expect(payload).toEqual({
      input: 100,
      output: 50,
      textInputTokens: 80,
      imageInputTokens: 20,
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test --run src/preload/ai/usage/__test__/UsageLedger.test.ts`
Expected: FAIL with "Cannot find module '../UsageLedger'"

- [ ] **Step 3: Write minimal implementation**

```typescript
// src/preload/ai/usage/UsageLedger.ts
import type { AiUsage } from 'lib/ai/types';
import { preloadLogger } from '../../logger';

export type FinalUsageSource = 'provider' | 'telemetry_fallback' | 'zero';
export type SettleStatus =
  | 'pending'
  | 'settle_requested'
  | 'settle_ok'
  | 'settle_failed'
  | 'cancel_ok';

export interface UsageLedgerEntry {
  requestKey: string;
  usageIntentId?: string;
  estimatedUsage?: AiUsage;
  finalUsage?: AiUsage;
  finalUsageSource?: FinalUsageSource;
  settleStatus: SettleStatus;
  settlePayload?: Record<string, unknown>;
  frozenAt?: number;
}

export class UsageLedger {
  private entry: UsageLedgerEntry;

  constructor(requestKey: string, usageIntentId?: string) {
    this.entry = {
      requestKey,
      usageIntentId,
      settleStatus: 'pending',
    };
  }

  freeze(usage: AiUsage, source: FinalUsageSource): void {
    if (this.entry.frozenAt !== undefined) {
      preloadLogger.warn('[ai] ledger.freeze called again, ignoring', {
        requestKey: this.entry.requestKey,
        existingSource: this.entry.finalUsageSource,
        attemptedSource: source,
      });
      return;
    }
    this.entry.finalUsage = { ...usage };
    this.entry.finalUsageSource = source;
    this.entry.frozenAt = Date.now();
    this.entry.settlePayload = {
      input: usage.inputQuantity,
      output: usage.outputQuantity,
      ...(usage.textInputTokens ? { textInputTokens: usage.textInputTokens } : {}),
      ...(usage.imageInputTokens ? { imageInputTokens: usage.imageInputTokens } : {}),
      ...(usage.audioInputTokens ? { audioInputTokens: usage.audioInputTokens } : {}),
      ...(usage.videoInputTokens ? { videoInputTokens: usage.videoInputTokens } : {}),
      ...(usage.cachedInputTokens ? { cachedInputTokens: usage.cachedInputTokens } : {}),
    };
  }

  getSettlePayload(): AiUsage {
    if (this.entry.frozenAt === undefined) {
      throw new Error('Ledger not frozen');
    }
    return { ...this.entry.finalUsage! };
  }

  markSettled(status: SettleStatus): void {
    this.entry.settleStatus = status;
  }

  markEstimated(usage: AiUsage): void {
    this.entry.estimatedUsage = { ...usage };
  }

  toJSON(): UsageLedgerEntry {
    return { ...this.entry };
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test --run src/preload/ai/usage/__test__/UsageLedger.test.ts`
Expected: All 9 tests PASS

- [ ] **Step 5: Commit**

```bash
git add src/preload/ai/usage/UsageLedger.ts src/preload/ai/usage/__test__/UsageLedger.test.ts
git commit -m "feat: add UsageLedger entity with freeze guard and idempotency"
```

---

## Task 2: UsageLedgerStore（TDD）

**Files:**
- Create: `src/preload/ai/usage/UsageLedgerStore.ts`
- Create: `src/preload/ai/usage/__test__/UsageLedgerStore.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// src/preload/ai/usage/__test__/UsageLedgerStore.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { UsageLedgerStore } from '../UsageLedgerStore';

describe('UsageLedgerStore', () => {
  let store: UsageLedgerStore;

  beforeEach(() => {
    store = new UsageLedgerStore();
  });

  it('creates and retrieves by requestKey', () => {
    const ledger = store.create('req-1');
    expect(store.get('req-1')).toBe(ledger);
    expect(store.get('nonexistent')).toBeUndefined();
  });

  it('creates with usageIntentId and retrieves by both keys', () => {
    const ledger = store.create('req-1', 'intent-1');
    expect(store.get('req-1')).toBe(ledger);
    expect(store.getByUsageIntentId('intent-1')).toBe(ledger);
    expect(store.getByUsageIntentId('nonexistent')).toBeUndefined();
  });

  it('isolates different requestKeys', () => {
    const ledger1 = store.create('req-1');
    const ledger2 = store.create('req-2');
    expect(store.get('req-1')).not.toBe(store.get('req-2'));
  });

  it('getAll returns all ledgers', () => {
    store.create('req-1');
    store.create('req-2');
    expect(store.getAll().size).toBe(2);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test --run src/preload/ai/usage/__test__/UsageLedgerStore.test.ts`
Expected: FAIL with "Cannot find module '../UsageLedgerStore'"

- [ ] **Step 3: Write implementation**

```typescript
// src/preload/ai/usage/UsageLedgerStore.ts
import { UsageLedger } from './UsageLedger';

export class UsageLedgerStore {
  private readonly byRequestKey = new Map<string, UsageLedger>();
  private readonly byUsageIntentId = new Map<string, string>();

  create(requestKey: string, usageIntentId?: string): UsageLedger {
    const ledger = new UsageLedger(requestKey, usageIntentId);
    this.byRequestKey.set(requestKey, ledger);
    if (usageIntentId) {
      this.byUsageIntentId.set(usageIntentId, requestKey);
    }
    return ledger;
  }

  get(requestKey: string): UsageLedger | undefined {
    return this.byRequestKey.get(requestKey);
  }

  getByUsageIntentId(usageIntentId: string): UsageLedger | undefined {
    const rk = this.byUsageIntentId.get(usageIntentId);
    return rk ? this.byRequestKey.get(rk) : undefined;
  }

  getAll(): ReadonlyMap<string, UsageLedger> {
    return this.byRequestKey;
  }
}

// Singleton instance for preload global context
let singletonInstance: UsageLedgerStore | null = null;

export const getUsageLedgerStore = (): UsageLedgerStore => {
  if (!singletonInstance) {
    singletonInstance = new UsageLedgerStore();
  }
  return singletonInstance;
};
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test --run src/preload/ai/usage/__test__/UsageLedgerStore.test.ts`
Expected: All 4 tests PASS

- [ ] **Step 5: Commit**

```bash
git add src/preload/ai/usage/UsageLedgerStore.ts src/preload/ai/usage/__test__/UsageLedgerStore.test.ts
git commit -m "feat: add UsageLedgerStore with dual-index and singleton"
```

---

## Task 3: ledgerFreeze 函数（TDD）

**Files:**
- Create: `src/preload/ai/usage/ledgerFreeze.ts`
- Create: `src/preload/ai/usage/__test__/ledgerFreeze.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// src/preload/ai/usage/__test__/ledgerFreeze.test.ts
import { describe, it, expect, vi } from 'vitest';
import { resolveAndFreeze } from '../ledgerFreeze';
import { UsageLedger } from '../UsageLedger';

describe('resolveAndFreeze', () => {
  it('freezes provider usage when available', () => {
    const ledger = new UsageLedger('req-1');
    const onUpdate = vi.fn();
    resolveAndFreeze(
      ledger,
      { unit: 'token', inputQuantity: 100, outputQuantity: 50 },
      null,
      { requestKey: 'req-1', onUpdate }
    );
    expect(ledger.toJSON().finalUsageSource).toBe('provider');
    expect(ledger.toJSON().finalUsage).toEqual({ unit: 'token', inputQuantity: 100, outputQuantity: 50 });
  });

  it('freezes telemetry fallback when no provider usage', () => {
    const ledger = new UsageLedger('req-1');
    const onUpdate = vi.fn();
    resolveAndFreeze(
      ledger,
      undefined,
      { actualInputTokens: 80, actualOutputTokens: 40, estimatedInputTokens: 100, estimatedOutputTokens: 50, source: 'estimated' },
      { requestKey: 'req-1', onUpdate }
    );
    expect(ledger.toJSON().finalUsageSource).toBe('telemetry_fallback');
    expect(ledger.toJSON().finalUsage).toEqual({ unit: 'token', inputQuantity: 80, outputQuantity: 40 });
  });

  it('falls back to estimated when no actual tokens', () => {
    const ledger = new UsageLedger('req-1');
    const onUpdate = vi.fn();
    resolveAndFreeze(
      ledger,
      undefined,
      { estimatedInputTokens: 100, estimatedOutputTokens: 50, source: 'estimated' },
      { requestKey: 'req-1', onUpdate }
    );
    expect(ledger.toJSON().finalUsage).toEqual({ unit: 'token', inputQuantity: 100, outputQuantity: 50 });
  });

  it('freezes zero when both are absent', () => {
    const ledger = new UsageLedger('req-1');
    const onUpdate = vi.fn();
    resolveAndFreeze(ledger, undefined, null, { requestKey: 'req-1', onUpdate });
    expect(ledger.toJSON().finalUsageSource).toBe('zero');
    expect(ledger.toJSON().finalUsage).toEqual({ unit: 'token', inputQuantity: 0, outputQuantity: 0 });
  });

  it('emits completed telemetry event with frozen values', () => {
    const ledger = new UsageLedger('req-1');
    const onUpdate = vi.fn();
    resolveAndFreeze(
      ledger,
      { unit: 'token', inputQuantity: 100, outputQuantity: 50 },
      null,
      { requestKey: 'req-1', groupId: 'group-1', onUpdate }
    );
    expect(onUpdate).toHaveBeenCalledWith({
      requestKey: 'req-1',
      groupId: 'group-1',
      lifecycle: 'completed',
      snapshot: expect.objectContaining({
        actualInputTokens: 100,
        actualOutputTokens: 50,
      }),
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test --run src/preload/ai/usage/__test__/ledgerFreeze.test.ts`
Expected: FAIL with "Cannot find module '../ledgerFreeze'"

- [ ] **Step 3: Write implementation**

```typescript
// src/preload/ai/usage/ledgerFreeze.ts
import type { AiTokenTelemetrySnapshot, AiTokenTelemetryUpdate, AiUsage } from 'lib/ai/types';
import type { UsageLedger } from './UsageLedger';
import type { FinalUsageSource } from './UsageLedger';

type ResolveAndFreezeContext = {
  requestKey: string;
  groupId?: string;
  onUpdate: (update: AiTokenTelemetryUpdate) => void;
};

export function resolveAndFreeze(
  ledger: UsageLedger,
  providerUsage: AiUsage | undefined,
  telemetrySnapshot: AiTokenTelemetrySnapshot | null,
  context: ResolveAndFreezeContext
): void {
  // 1. Calculate final usage by priority
  let finalUsage: AiUsage;
  let source: FinalUsageSource;

  if (providerUsage) {
    finalUsage = providerUsage;
    source = 'provider';
  } else if (telemetrySnapshot) {
    const inputQuantity =
      (telemetrySnapshot as { actualInputTokens?: number }).actualInputTokens ??
      telemetrySnapshot.estimatedInputTokens ??
      0;
    const outputQuantity =
      (telemetrySnapshot as { actualOutputTokens?: number }).actualOutputTokens ??
      telemetrySnapshot.estimatedOutputTokens ??
      0;
    finalUsage = { unit: 'token', inputQuantity, outputQuantity };
    source = 'telemetry_fallback';
  } else {
    finalUsage = { unit: 'token', inputQuantity: 0, outputQuantity: 0 };
    source = 'zero';
  }

  // 2. Freeze to Ledger
  ledger.freeze(finalUsage, source);

  // 3. Emit completed event through telemetry channel
  const completedSnapshot: AiTokenTelemetrySnapshot = {
    ...telemetrySnapshot,
    actualInputTokens: finalUsage.inputQuantity,
    actualOutputTokens: finalUsage.outputQuantity,
  };

  context.onUpdate({
    requestKey: context.requestKey,
    groupId: context.groupId,
    lifecycle: 'completed',
    snapshot: completedSnapshot,
  });
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test --run src/preload/ai/usage/__test__/ledgerFreeze.test.ts`
Expected: All 5 tests PASS

- [ ] **Step 5: Commit**

```bash
git add src/preload/ai/usage/ledgerFreeze.ts src/preload/ai/usage/__test__/ledgerFreeze.test.ts
git commit -m "feat: add resolveAndFreeze with priority rules and telemetry notification"
```

---

## Task 4: Execution 成功路径改造（TDD）

**Files:**
- Modify: `src/preload/ai/request/aiGenerateAnswerExecutionTelemetry.ts`
- Modify: `src/preload/ai/request/aiGenerateAnswerExecutionCore.ts`
- Modify: `src/preload/ai/request/aiGenerateAnswerExecution.ts`
- Test: `src/preload/ai/request/__test__/aiGenerateAnswerExecutionCore.test.ts`

- [ ] **Step 1: Modify aiGenerateAnswerExecutionTelemetry.ts to accept Ledger**

In `aiGenerateAnswerExecutionTelemetry.ts`, add Ledger parameter and freeze-before-complete:

Add import:
```typescript
import type { UsageLedger } from '../usage/UsageLedger';
```

Modify the `createGenerateAnswerExecutionTelemetry` function signature:
```typescript
export const createGenerateAnswerExecutionTelemetry = (input: {
  requestKey: string;
  groupId?: string;
  tokenTelemetry: AiTokenTelemetry;
  onTokenTelemetryChange?: (update: AiTokenTelemetryUpdate) => void;
  onStreamEvent?: (
    event: AiAnswerStreamEvent | AiProviderResultStreamEvent
  ) => void;
  ledger?: UsageLedger;  // NEW: optional, for freeze-before-complete
}) => {
```

Modify the `complete` handler (lines 55-65):
```typescript
complete: (
  usage?: AiUsage,
  answer?: {
    summary: string;
    keyPoints: string[];
    explanation: string;
    provider?: { id: string; displayName: string };
  }
) => {
  // NEW: freeze ledger BEFORE processor.onComplete
  if (input.ledger && usage && input.ledger.toJSON().frozenAt === undefined) {
    input.ledger.freeze(usage, 'provider');
  }
  processor.onComplete(usage, answer?.provider);
},
```

This ensures the Ledger is frozen with provider values BEFORE the telemetry channel emits `completed`.

- [ ] **Step 2: Write the failing test**

In `aiGenerateAnswerExecutionCore.test.ts`, add:

```typescript
it('freezes ledger with provider usage on success', async () => {
  // Arrange: mock provider to return usage
  mockProviderAnswer({
    answer: { summary: 'test', keyPoints: [], explanation: 'test' },
    usage: { unit: 'token' as const, inputQuantity: 100, outputQuantity: 50 },
  });

  // Act: run execution core
  const result = await executeGenerateAnswerExecutionCore({
    // ... existing setup from other tests in this file
  });

  // Assert: ledger is frozen
  const ledger = getUsageLedgerStore().get(telemetryRequestKey);
  expect(ledger?.toJSON().finalUsageSource).toBe('provider');
  expect(ledger?.toJSON().finalUsage).toEqual({
    unit: 'token',
    inputQuantity: 100,
    outputQuantity: 50,
  });

  // Assert: result usage matches ledger
  expect(result.providerCall.usage).toEqual({
    unit: 'token',
    inputQuantity: 100,
    outputQuantity: 50,
  });
});
```

Run: `pnpm test --run src/preload/ai/request/__test__/aiGenerateAnswerExecutionCore.test.ts -t 'freezes ledger'`
Expected: FAIL (Ledger not integrated yet)

- [ ] **Step 3: Modify aiGenerateAnswerExecutionCore.ts**

In `aiGenerateAnswerExecutionCore.ts`:

1. Add imports:
```typescript
import { getUsageLedgerStore } from '../usage/UsageLedgerStore';
```

2. After `requestContext` is built and before `executionTelemetry` is created (around line 108-116 in the original file), add Ledger creation:
```typescript
const ledgerStore = getUsageLedgerStore();
const ledger = ledgerStore.create(
  input.requestContext.requestKey,
  input.requestMeta.groupId ? undefined : undefined // usageIntentId unknown until reserve
);
```

Actually, `usageIntentId` becomes available only AFTER `acquireGenerateAnswerControlPlane` (in server mode). So we update the ledger's `usageIntentId` reference later. For now, just create with `requestKey`:

```typescript
const ledger = getUsageLedgerStore().create(input.requestContext.requestKey);
```

3. Modify `input.executionOptions` to pass `onStreamEvent` with ledger — this is already handled via `executionTelemetry`. The key change is in `executionTelemetry` creation.

4. Modify `createGenerateAnswerExecutionTelemetry` call (line 116-122 area) to pass ledger:
```typescript
executionTelemetry = createGenerateAnswerExecutionTelemetry({
  requestKey: telemetryRequestKey,
  groupId: requestMeta.groupId,
  tokenTelemetry: requestContext.tokenTelemetry,
  onTokenTelemetryChange: options.onTokenTelemetryChange,
  onStreamEvent: executionOptions.onStreamEvent,
  ledger,  // NEW
});
```

5. After `providerCall` succeeds and BEFORE `executionTelemetry.complete()` (line 132), add ledger freeze (now handled by Step 1's telemetry change). But we need to ensure `providerCall.usage` reaches the `complete()` call.

Current code at line 132:
```typescript
input.executionTelemetry.complete(providerCall.usage, providerCall.answer);
```

This is correct — `providerCall.usage` is passed to `complete()`, which now freezes the Ledger before publishing.

6. After `finalizeGenerateAnswerSuccess` (line 123), verify it reads from Ledger. Modify `finalizeGenerateAnswerSuccess` call:

In `aiGenerateAnswerFinalize.ts`, `finalizeGenerateAnswerSuccess` no longer takes `usage` parameter. It reads from Ledger directly:

```typescript
// Change finalizeGenerateAnswerSuccess signature
await finalizeGenerateAnswerSuccess({
  baseUrl: input.reserveApiBaseUrl,
  authStore: input.options.authStore,
  selection: input.selection,
  activeRequestContext: controlPlane.activeRequestContext,
  requestKey: input.requestContext.requestKey,  // NEW: for Ledger lookup
});
```

And in `finalizeGenerateAnswerSuccess`:
```typescript
export const finalizeGenerateAnswerSuccess = async (
  input: FinalizeBaseInput & { requestKey: string }  // removed usage
): Promise<void> => {
  // ... existing code ...
  const ledger = getUsageLedgerStore().get(input.requestKey);
  const usage = ledger?.getSettlePayload() ?? { unit: 'token' as const, inputQuantity: 0, outputQuantity: 0 };
  
  await finalizeUsageSettle({
    // ... existing params ...
    usage,
  });
  // ...
};
```

- [ ] **Step 4: Modify aiGenerateAnswerExecution.ts**

In `aiGenerateAnswerExecution.ts`:

1. Add import:
```typescript
import { getUsageLedgerStore } from '../usage/UsageLedgerStore';
```

2. In the executor body, after `executionTelemetry` is created, the Ledger is already created by `aiGenerateAnswerExecutionCore` (Step 3). No additional creation needed here.

3. Remove `normalizeFinalUsage` import (will be done in Task 6). For now, keep it but the Ledger path should be primary.

- [ ] **Step 5: Run tests**

Run: `pnpm test --run src/preload/ai/request/__test__/aiGenerateAnswerExecutionCore.test.ts`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/preload/ai/request/aiGenerateAnswerExecutionTelemetry.ts src/preload/ai/request/aiGenerateAnswerExecutionCore.ts src/preload/ai/request/aiGenerateAnswerFinalize.ts src/preload/ai/request/aiGenerateAnswerExecution.ts
git commit -m "refactor: integrate Ledger freeze in success path (freeze-before-complete)"
```

---

## Task 5: Finalize 失败路径改造（TDD）

**Files:**
- Modify: `src/preload/ai/request/aiGenerateAnswerFinalize.ts`
- Modify: `src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts`
- Test: `src/preload/ai/request/__test__/aiGenerateAnswerFinalize.test.ts`

- [ ] **Step 1: Write the failing test**

In `aiGenerateAnswerFinalize.test.ts`, add:

```typescript
it('freezes ledger from telemetry fallback on failure', async () => {
  const ledger = getUsageLedgerStore().create('req-fail-1');

  await expect(
    finalizeGenerateAnswerFailure({
      baseUrl: 'https://test.example.com',
      selection: createMockSelection(),
      activeRequestContext: createMockActiveRequestContext(),
      error: new Error('provider timeout'),
      failurePhase: 'provider_call',
      streamOutputObserved: true,
      requestUrl: 'https://api.example.com/chat',
      requestModel: 'gpt-4o-mini',
      reserveContext: { usageIntentId: 'intent-1', traceId: 'trace-1' },
      finalTelemetrySnapshot: {
        actualInputTokens: 80,
        actualOutputTokens: 40,
        estimatedInputTokens: 100,
        estimatedOutputTokens: 50,
        source: 'estimated',
      },
    })
  ).rejects.toThrow();

  // Ledger should be frozen with telemetry fallback
  expect(ledger.toJSON().finalUsageSource).toBe('telemetry_fallback');
  expect(ledger.toJSON().finalUsage).toEqual({
    unit: 'token',
    inputQuantity: 80,
    outputQuantity: 40,
  });
});
```

Run: `pnpm test --run src/preload/ai/request/__test__/aiGenerateAnswerFinalize.test.ts -t 'freezes ledger'`
Expected: FAIL (no Ledger integration yet)

- [ ] **Step 2: Modify aiGenerateAnswerExecutionFailureHandling.ts**

Pass `requestKey` through to `finalizeGenerateAnswerFailure`:

In `handleGenerateAnswerExecutionFailure`, add `requestKey` extraction:

```typescript
const requestKey = input.requestMeta.scopeKey ?? '';
if (requestKey) {
  const ledger = getUsageLedgerStore().get(requestKey);
  // Pre-freeze from telemetry before calling finalize
  if (ledger && ledger.toJSON().frozenAt === undefined) {
    resolveAndFreeze(
      ledger,
      undefined, // no provider usage in failure path
      input.finalTelemetrySnapshot ?? null,
      {
        requestKey,
        groupId: input.requestMeta.groupId,
        onUpdate: () => {}, // already emitted via executionTelemetry
      }
    );
  }
}
```

Add imports:
```typescript
import { getUsageLedgerStore } from '../usage/UsageLedgerStore';
import { resolveAndFreeze } from '../usage/ledgerFreeze';
```

- [ ] **Step 3: Modify aiGenerateAnswerFinalize.ts**

In `finalizeGenerateAnswerFailure`, replace the `normalizedUsage` computation at line 125:

```typescript
// OLD:
const normalizedUsage = normalizeFinalUsage(
  undefined,
  input.finalTelemetrySnapshot ?? null
);

// NEW: read from Ledger (already frozen by Step 2)
const usageForSettle = getUsageForSettle(input.requestMeta.scopeKey, input.finalTelemetrySnapshot);
```

Add helper function at the top of the file:

```typescript
import { getUsageLedgerStore } from '../usage/UsageLedgerStore';

const getUsageForSettle = (
  requestKey: string | undefined,
  fallbackSnapshot: import('lib/ai/types').AiTokenTelemetrySnapshot | null
): AiUsage => {
  if (requestKey) {
    const ledger = getUsageLedgerStore().get(requestKey);
    if (ledger?.toJSON().frozenAt !== undefined) {
      return ledger.getSettlePayload();
    }
  }
  // Fallback: telemetry snapshot directly (edge case: requestKey unavailable)
  if (fallbackSnapshot) {
    return {
      unit: 'token',
      inputQuantity: fallbackSnapshot.estimatedInputTokens ?? 0,
      outputQuantity: fallbackSnapshot.estimatedOutputTokens ?? 0,
    };
  }
  return { unit: 'token', inputQuantity: 0, outputQuantity: 0 };
};
```

Then replace all `normalizedUsage` references with `usageForSettle`.

Remove `normalizeFinalUsage` import.

- [ ] **Step 4: Run tests**

Run: `pnpm test --run src/preload/ai/request/__test__/aiGenerateAnswerFinalize.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts src/preload/ai/request/aiGenerateAnswerFinalize.ts src/preload/ai/request/__test__/aiGenerateAnswerFinalize.test.ts
git commit -m "refactor: integrate Ledger freeze in failure path via resolveAndFreeze"
```

---

## Task 6: 删除 normalizeFinalUsage

**Files:**
- Modify: `src/preload/ai/request/aiTokenTelemetryStore.ts`
- Test: `src/preload/ai/request/__test__/aiTokenTelemetryStore.test.ts`

- [ ] **Step 1: Remove normalizeFinalUsage**

In `aiTokenTelemetryStore.ts`, delete lines 178-212 (the `normalizeFinalUsage` function).

- [ ] **Step 2: Verify no remaining imports**

Run: `grep -r "normalizeFinalUsage" src/ --include="*.ts" --include="*.tsx"`
Expected: No results (or only in test files that will be fixed)

- [ ] **Step 3: Run full preload test suite**

Run: `pnpm test --run src/preload/ai/request/__test__`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/preload/ai/request/aiTokenTelemetryStore.ts
git commit -m "refactor: delete normalizeFinalUsage from aiTokenTelemetryStore"
```

---

## Task 7: 清理 quantity 字段（controlPlane + embedding）

**Files:**
- Modify: `src/preload/ai/controlPlane/controlPlanePayloadBuilder.ts`
- Modify: `src/preload/ai/controlPlane/__test__/controlPlanePayloadBuilder.test.ts`
- Modify: `src/preload/ai/request/aiGenerateEmbedding.ts`
- Modify: `src/preload/ai/request/__test__/aiGenerateEmbedding.test.ts`

- [ ] **Step 1: Delete quantity from controlPlanePayloadBuilder**

In `controlPlanePayloadBuilder.ts`:
- Line 41: Remove `usageQuantity: input.usage?.quantity,`
- Lines 69-75: Remove the entire `usage: { unit: ..., quantity: ... }` block from `buildEgressReportPayload`

- [ ] **Step 2: Update controlPlanePayloadBuilder tests**

In `controlPlanePayloadBuilder.test.ts`, remove any assertions on `usageQuantity` or `quantity` fields.

- [ ] **Step 3: Delete quantity from embedding egress**

In `aiGenerateEmbedding.ts`, lines 276-279:
```typescript
// OLD:
usage: {
  unit: parsed.usage?.unit,
  quantity: parsed.usage?.quantity,
},
// NEW:
usage: parsed.usage ? {
  unit: parsed.usage.unit,
  inputQuantity: parsed.usage.inputQuantity,
  outputQuantity: parsed.usage.outputQuantity,
} : undefined,
```

- [ ] **Step 4: Update embedding tests**

In `aiGenerateEmbedding.test.ts`, remove `quantity` assertions.

- [ ] **Step 5: Run tests**

Run: `pnpm test --run src/preload/ai/__test__/controlPlanePayloadBuilder.test.ts`
Run: `pnpm test --run src/preload/ai/request/__test__/aiGenerateEmbedding.test.ts`
Expected: Both PASS

- [ ] **Step 6: Commit**

```bash
git add src/preload/ai/controlPlane/controlPlanePayloadBuilder.ts src/preload/ai/request/aiGenerateEmbedding.ts
git commit -m "refactor: delete quantity field from reserve/egress/embedding paths"
```

---

## Task 8: 添加 @deprecated 到 AiUsage.quantity

**Files:**
- Modify: `src/lib/ai/types.ts`

- [ ] **Step 1: Add deprecation comment**

In `types.ts`, find `AiUsage.quantity` and add JSDoc:
```typescript
export interface AiUsage {
  unit: 'token';
  /** @deprecated Use inputQuantity + outputQuantity. Kept for providers that only report total. */
  quantity: number;
  inputQuantity?: number;
  outputQuantity?: number;
  // ... multimodal fields
}
```

Note: `quantity` is kept as required because it's the external provider contract. It will be removed in a future version when all providers support split billing.

- [ ] **Step 2: Verify no compile errors**

Run: `pnpm exec tsc --noEmit`
Expected: No new errors

- [ ] **Step 3: Commit**

```bash
git add src/lib/ai/types.ts
git commit -m "chore: mark AiUsage.quantity as @deprecated"
```

---

## Task 9: 修复前次 review 遗漏的测试

**Files:**
- Modify: `src/renderer/__test__/ai-concurrency-scenarios.test.ts`
- Modify: `src/renderer/__test__/ai-concurrent-display-issues.test.tsx`
- Modify: `src/renderer/__test__/ai-concurrency-integration.test.tsx`
- Modify: `src/renderer/features/replay/hooks/__tests__/useReplayOverlayAiState.strictModeSync.test.tsx`
- Modify: `src/main/interviewReplay/__test__/replayDbInit.migration.test.ts`

- [ ] **Step 1: Remove quantity assertions from concurrency tests**

In `ai-concurrency-scenarios.test.ts` (lines 210-211), remove:
```typescript
expect(stateA.answer.usage?.quantity).toBe(100);
expect(stateB.answer.usage?.quantity).toBe(80);
```

In `ai-concurrent-display-issues.test.tsx` (lines 340, 370), remove `expect(...usage?.quantity)...` lines.

In `ai-concurrency-integration.test.tsx` (lines 470, 479), remove `expect(...usage?.quantity)...` lines.

In `useReplayOverlayAiState.strictModeSync.test.tsx` (lines 93, 110), remove `expect(...usage?.quantity)...` lines.

- [ ] **Step 2: Add migration test for migrateFinalTokenUsageWithoutTotal**

In `replayDbInit.migration.test.ts`, add:

```typescript
it('should strip total from historical finalTokenUsage', () => {
  // Setup: Cards table with historical data containing total
  db.exec(`
    CREATE TABLE InterviewSessions (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, startedAt INTEGER NOT NULL
    );
    CREATE TABLE Cards (
      cardId TEXT PRIMARY KEY, interviewId TEXT NOT NULL,
      questionText TEXT NOT NULL, createdAt INTEGER NOT NULL,
      finalTokenUsage TEXT
    );
  `);
  db.prepare("INSERT INTO InterviewSessions (id, title, startedAt) VALUES (?, ?, ?)").run('s1', 'Test', Date.now());

  // Insert row with old-style finalTokenUsage (has total)
  db.prepare(`INSERT INTO Cards (cardId, interviewId, questionText, createdAt, finalTokenUsage)
    VALUES (?, ?, ?, ?, ?)`).run(
    'card-1', 's1', 'Q?', Date.now(),
    JSON.stringify({ input: 100, output: 50, total: 150 })
  );

  // Insert row with only total
  db.prepare(`INSERT INTO Cards (cardId, interviewId, questionText, createdAt, finalTokenUsage)
    VALUES (?, ?, ?, ?, ?)`).run(
    'card-2', 's1', 'Q?', Date.now(),
    JSON.stringify({ total: 200 })
  );

  // Insert row with malformed JSON
  db.prepare(`INSERT INTO Cards (cardId, interviewId, questionText, createdAt, finalTokenUsage)
    VALUES (?, ?, ?, ?, ?)`).run(
    'card-3', 's1', 'Q?', Date.now(),
    'not-json'
  );

  // Run migration
  initializeReplayDatabase(db, mockLogger);

  // Verify: card-1 should have {input: 100, output: 50}
  const row1 = db.prepare('SELECT finalTokenUsage FROM Cards WHERE cardId = ?').get('card-1') as { finalTokenUsage: string };
  expect(JSON.parse(row1.finalTokenUsage)).toEqual({ input: 100, output: 50 });

  // Verify: card-2 should have {input: 0, output: 0} (no input/output in old data)
  const row2 = db.prepare('SELECT finalTokenUsage FROM Cards WHERE cardId = ?').get('card-2') as { finalTokenUsage: string };
  expect(JSON.parse(row2.finalTokenUsage)).toEqual({ input: 0, output: 0 });

  // Verify: card-3 should be unchanged (malformed, migration skips it)
  const row3 = db.prepare('SELECT finalTokenUsage FROM Cards WHERE cardId = ?').get('card-3') as { finalTokenUsage: string };
  expect(row3.finalTokenUsage).toBe('not-json');
});
```

- [ ] **Step 3: Run all affected tests**

Run: `pnpm test --run src/renderer/__test__/ai-concurrency-scenarios.test.ts`
Run: `pnpm test --run src/renderer/__test__/ai-concurrent-display-issues.test.tsx`
Run: `pnpm test --run src/renderer/__test__/ai-concurrency-integration.test.tsx`
Run: `pnpm test --run src/renderer/features/replay/hooks/__tests__/useReplayOverlayAiState.strictModeSync.test.tsx`
Run: `pnpm test --run src/main/interviewReplay/__test__/replayDbInit.migration.test.ts`
Expected: All PASS

- [ ] **Step 4: Commit**

```bash
git add src/renderer/__test__/ai-concurrency-scenarios.test.ts src/renderer/__test__/ai-concurrent-display-issues.test.tsx src/renderer/__test__/ai-concurrency-integration.test.tsx src/renderer/features/replay/hooks/__tests__/useReplayOverlayAiState.strictModeSync.test.tsx src/main/interviewReplay/__test__/replayDbInit.migration.test.ts
git commit -m "test: remove quantity assertions and add migration test"
```

---

## Task 10: 回归验证

- [ ] **Step 1: Run full test suite**

Run: `pnpm test --run`
Expected: All green

- [ ] **Step 2: Verify no remaining normalizeFinalUsage references**

Run: `grep -r "normalizeFinalUsage" src/ --include="*.ts" --include="*.tsx"`
Expected: No results

- [ ] **Step 3: Verify no remaining quantity usage in settle path**

Run: `grep -r "\.quantity" src/preload/ai/ --include="*.ts"`
Expected: Only in `types.ts` (the deprecated field definition) and test files that verify backward compatibility

- [ ] **Step 4: Manual verification checklist**

- [ ] Same request shows consistent input/output in UI, card persistence, and settle payload
- [ ] BYOK mode: UI displays tokens, card persists tokens, no settle API call
- [ ] Server mode: UI displays tokens, card persists tokens, settle API called with correct payload
- [ ] Cancel/interrupt: telemetry channel emits completed event with frozen values
- [ ] No TypeScript compilation errors: `pnpm exec tsc --noEmit`

- [ ] **Step 5: Final commit**

```bash
git add -A
git commit -m "chore: final cleanup and regression verification"
```
