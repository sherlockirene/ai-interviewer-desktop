# UsageLedger 请求级 Token 结算设计

## 目标

将 token 消耗的唯一真相收敛为 preload 层的 `UsageLedger`，确保 **UI 显示 / 落卡 / 记账** 三者读取的是同一份冻结数据。

## 背景与问题

### 当前架构

- 流式展示：`AiTokenTelemetryStore` 聚合 snapshot（实时）
- 终态结算：`normalizeFinalUsage(providerUsage, telemetrySnapshot)` 临时计算（无守卫）
- 失败路径：同上，但在 finalize 分支中独立调用
- 两种路径可产出不同结果，存在语义漂移

### 核心缺口

1. `normalizeFinalUsage` 每次调用重新计算，无幂等守卫
2. settle payload 的来源与 UI 显示的来源不一致
3. 中断路径下，settle API 覆盖但 UI 和落卡不覆盖（catch 直接 throw，不暴露 usage）
4. reserve/egress 路径仍携带 `quantity` 字段，与 settle 路径不一致

## 设计决策

### 请求级 vs 轮次级 Ledger

选择 **请求级（per-request）**。理由：

- 服务端 reserve/settle API 已是请求级契约
- `usageIntentId` 是请求级的账单 ID
- 轮次级是 UI 读时聚合的概念，不是写入时的真相源
- YAGNI：只有服务端有账单聚合需求时才需要轮次级模型

### BYOK vs Server 统一

Ledger 对两种模式统一创建，差异仅在 settle 阶段：

| | BYOK | Server |
|---|---|---|
| `requestKey` | ✓ | ✓ |
| `usageIntentId` | 无 | 有 |
| reserve API | 跳过 | 调用 |
| freeze | ✓ 始终执行 | ✓ 始终执行 |
| settle API | 跳过 | 调用 |
| UI 显示 | 从 Ledger 读 | 从 Ledger 读 |
| 落卡 | 从 Ledger 读 | 从 Ledger 读 |

### 中断后 token 暴露

选择通过 `onTokenTelemetryChange` 通道（而非 error 对象）：
- 错误处理不应携带业务数据
- renderer 已有订阅该通道，无需新增接口
- 两条线各自独立：错误归错误，用量归用量

## Architecture

### UsageLedger 实体

```
src/preload/ai/usage/UsageLedger.ts
```

```typescript
type FinalUsageSource = 'provider' | 'telemetry_fallback' | 'zero';
type SettleStatus =
  | 'pending'
  | 'settle_requested'
  | 'settle_ok'
  | 'settle_failed'
  | 'cancel_ok';

interface UsageLedgerEntry {
  requestKey: string;
  usageIntentId?: string;
  estimatedUsage?: AiUsage;
  finalUsage?: AiUsage;
  finalUsageSource?: FinalUsageSource;
  settleStatus: SettleStatus;
  settlePayload?: Record<string, unknown>;
  frozenAt?: number;
}
```

### 状态机

```
[created] → [estimated] → [frozen] → [settled]
                ↑             ↑          ↑
              reserve     freeze()    settle()
                           (一次)
```

- `freeze()` 只能调用一次，调用后 `finalUsage` 和 `finalUsageSource` 不可变
- `settle()` 不改变 `finalUsage`，只改变 `settleStatus`
- `settlePayload` 在 freeze 时预计算，outbox 重放时直接取出

### UsageLedgerStore

```
src/preload/ai/usage/UsageLedgerStore.ts
```

双索引内存存储：
- 主索引：`requestKey → UsageLedger`
- 反向索引：`usageIntentId → requestKey`

单例挂载到 preload 全局上下文。

### Freeze 规则

```
src/preload/ai/usage/ledgerFreeze.ts
```

优先级与当前 `normalizeFinalUsage` 一一对应：
1. `provider` — provider 返回了 usage
2. `telemetry_fallback` — provider 无 usage，用 telemetry snapshot 推算
3. `zero` — 两者都无（请求在 provider 调用之前就失败了，如 selection 阶段错误。**不是数据丢失，而是确实没有 token 消耗**）

区别：直接写入 Ledger 并冻结，不返回计算值。

### resolveAndFreeze 函数规范

```typescript
// src/preload/ai/usage/ledgerFreeze.ts

/**
 * 根据优先级计算 finalUsage 并冻结到 Ledger。
 * 同时通过 telemetry 通道发出 completed 事件。
 *
 * @param ledger - 已创建的 UsageLedger 实例
 * @param providerUsage - provider 返回的 usage（可能为 undefined）
 * @param telemetrySnapshot - 最新的 telemetry snapshot（可能为 null）
 * @param telemetryContext - telemetry 上下文（requestKey, groupId, onUpdate 回调）
 */
export function resolveAndFreeze(
  ledger: UsageLedger,
  providerUsage: AiUsage | undefined,
  telemetrySnapshot: AiTokenTelemetrySnapshot | null,
  telemetryContext: {
    requestKey: string;
    groupId?: string;
    onUpdate: (update: AiTokenTelemetryUpdate) => void;
  }
): void {
  // 1. 计算 finalUsage（与当前 normalizeFinalUsage 逻辑一致）
  let finalUsage: AiUsage;
  let source: FinalUsageSource;
  if (providerUsage) {
    finalUsage = providerUsage;
    source = 'provider';
  } else if (telemetrySnapshot) {
    const input = telemetrySnapshot.actualInputTokens ?? telemetrySnapshot.estimatedInputTokens ?? 0;
    const output = telemetrySnapshot.actualOutputTokens ?? telemetrySnapshot.estimatedOutputTokens ?? 0;
    finalUsage = { unit: 'token', inputQuantity: input, outputQuantity: output };
    source = 'telemetry_fallback';
  } else {
    finalUsage = { unit: 'token', inputQuantity: 0, outputQuantity: 0 };
    source = 'zero';
  }

  // 2. 冻结到 Ledger（幂等守卫）
  ledger.freeze(finalUsage, source);

  // 3. 通过 telemetry 通道发出 completed 事件（供 renderer 消费）
  telemetryContext.onUpdate({
    requestKey: telemetryContext.requestKey,
    groupId: telemetryContext.groupId,
    lifecycle: 'completed',
    snapshot: {
      ...telemetrySnapshot,
      // 将 freeze 后的值写入 snapshot，确保 renderer 拿到的是权威数据
      actualInputTokens: finalUsage.inputQuantity,
      actualOutputTokens: finalUsage.outputQuantity,
    },
  });
}
```

### getSettlePayload 函数规范

```typescript
// src/preload/ai/usage/UsageLedger.ts

/**
 * 返回已冻结的 usage，用于构建 settle API payload。
 * 必须在 freeze() 之后调用，否则抛错。
 *
 * 返回的 AiUsage 是 Ledger 内部的 finalUsage 副本，不会被后续修改。
 * 调用方应将其传入 buildUsageSettlePayload（controlPlanePayloadBuilder.ts）。
 */
getSettlePayload(): AiUsage {
  if (this.entry.frozenAt === undefined) {
    throw new Error('Ledger not frozen');
  }
  return { ...this.entry.finalUsage };
}
```

## Data Flow

### 成功路径

```
当前:
  aiGenerateAnswerExecutionCore
    → providerCall.usage
    → finalizeGenerateAnswerSuccess({ usage: providerCall.usage })
      → finalizeUsageSettle({ usage })

新（**顺序不变**，先 finalize 再 telemetry.complete）:
  aiGenerateAnswerExecutionCore
    → providerCall.usage
    → ledger.freeze(providerCall.usage, 'provider')  // 先冻结
    → finalizeGenerateAnswerSuccess()  // 不再传 usage，从 Ledger 读取
      → ledger.getSettlePayload()
      → finalizeUsageSettle({ usage: payload })
    → executionTelemetry.complete()  // 再发出 telemetry completed 事件
    // 注意：顺序与当前代码一致（finalize 在前，complete 在后），只是 finalize 现在从 Ledger 读
```

### 失败/中断路径

```
当前:
  finalizeGenerateAnswerFailure
    → normalizeFinalUsage(undefined, telemetrySnapshot)
    → finalizeUsageSettle({ usage: normalizedUsage })

新:
  finalizeGenerateAnswerFailure
    → resolveAndFreeze(ledger, undefined, telemetrySnapshot)
      // 内部通过 onTokenTelemetryChange 发出 completed 事件
    → finalizeUsageSettle({ usage: ledger.getSettlePayload() })
      // BYOK 时 activeRequestContext 为 null → 跳过 settle API
      // 但 renderer 已通过 telemetry 通道收到 token 数据
```

### BYOK 路径

```
  Ledger.create(requestKey)  // 无 usageIntentId
  → reserve 跳过（useServerControlPlane = false → acquireGenerateAnswerControlPlane 中 activeRequestContext = null）
  → providerCall
  → ledger.freeze(providerUsage, 'provider')
  → executionTelemetry.complete() → renderer 收到 completed
  → finalizeGenerateAnswerSuccess → activeRequestContext 为 null → 跳过 settle API（finalizeGenerateAnswerSuccess:62 已有 early-return 守卫）
  → renderer 从 telemetry 拿到 finalUsage → UI 显示 ✓ + 落卡 ✓
```

**settle 跳过条件**：`!activeRequestContext`（BYOK 时为 true，因为 reserve API 未被调用）。这**不是** BYOK 标志判断，而是 control-plane 上下文的缺失。

## Error Handling

### Freeze 重复调用

幂等：第二次 freeze 静默忽略，记录 warn 日志。避免成功/失败路径竞态导致崩溃。

### Ledger 未创建

请求在 selection 阶段前失败时，Ledger 不存在。回退到直接读取 telemetry snapshot，保持向后兼容。

### 渲染器不直接读 Ledger

Renderer 通过已有接口消费：
```
preload → createGenerateAnswerInternal → 返回 AiAnswer (含 usage)
renderer → InterviewAiSnapshotService → 从 state.answer.usage 取数 → 落卡
```

Ledger 确保的是：preload 返回的 `usage` **只来自** Ledger 的 freeze 值。

### 并发请求隔离

每个 `requestKey` 独立 Ledger 条目，天然隔离。`nextTelemetryRequestKey()` 机制保证唯一性。

### 中断后 token 暴露（通过 telemetry 通道）

```
中断触发:
  1. ledger.freeze(telemetry_usage, 'telemetry_fallback')  // 先冻结
  2. executionTelemetry.complete() → lifecycle = 'completed'  // 再发出 completed 事件
  3. renderer 通过 onTokenTelemetryChange 收到 completed snapshot（包含 freeze 后的 finalUsage）
  4. renderer 已有逻辑处理 completed snapshot → UI 显示 + 落卡 ✓
  5. finalize 从 Ledger 读取 → settle API（Server 模式）✓

**关键顺序**：freeze 必须在 complete 之前。否则 renderer 收到的 snapshot 不会包含冻结后的值。
```

### frozenAt 字段

用于审计和调试，记录 "何时冻结的 token 数据"。不参与任何数据流决策。

## 审计与回滚

### 回滚策略

**本重构为一次性替换，不做兼容双写。** 如果部署后发现 bug，回滚方案为：

1. 恢复上一个 git commit（Ledger 代码全部删除，`normalizeFinalUsage` 仍保留在 `aiTokenTelemetryStore.ts`）
2. 不需要数据库回滚（Ledger 是内存态，无持久化）
3. 不需要数据迁移（finalTokenUsage 结构未变，仍是 `{ input, output }`）

### 风险降级建议

- 先在开发环境完整跑一轮测试套件
- Server 模式额外验证：使用 mock server 确认 reserve + settle 链路中 Ledger 数据与服务端账单一致
- BYOK 模式验证：使用 Ollama 本地 provider 确认 UI 显示、落卡、freeze 数据一致

## 文件清单

### 新建

| 文件 | 职责 |
|------|------|
| `src/preload/ai/usage/UsageLedger.ts` | Ledger 实体，freeze 守卫 |
| `src/preload/ai/usage/UsageLedgerStore.ts` | 双索引内存存储，单例 |
| `src/preload/ai/usage/ledgerFreeze.ts` | freeze 规则函数 |

### 修改

| 文件 | 改动 |
|------|------|
| `src/preload/ai/request/aiGenerateAnswerExecution.ts` | 创建 Ledger，freeze，删除 `normalizeFinalUsage` |
| `src/preload/ai/request/aiGenerateAnswerFinalize.ts` | 失败路径改为 `resolveAndFreeze`，从 Ledger 读取 |
| `src/preload/ai/request/aiGenerateAnswerExecutionCore.ts` | `finalizeGenerateAnswerSuccess` 不再传 usage |
| `src/preload/ai/request/aiTokenTelemetryStore.ts` | 删除 `normalizeFinalUsage` |
| `src/preload/ai/request/aiGenerateAnswerExecutionTelemetry.ts` | 中断时发出 completed 事件 + freeze Ledger |
| `src/preload/ai/controlPlane/controlPlanePayloadBuilder.ts` | 删除 reserve/egress 中的 `quantity` |
| `src/preload/ai/request/aiGenerateEmbedding.ts` | 删除 embedding egress 中的 `quantity` |
| `src/lib/ai/types.ts` | `AiUsage.quantity` 加 `@deprecated` |

### 测试修复（review 发现的前次遗漏）

| 文件 | 改动 |
|------|------|
| `src/renderer/__test__/ai-concurrency-scenarios.test.ts` | 删除 `quantity` 断言 |
| `src/renderer/__test__/ai-concurrent-display-issues.test.tsx` | 删除 `quantity` 断言 |
| `src/renderer/__test__/ai-concurrency-integration.test.tsx` | 删除 `quantity` 断言 |
| `src/renderer/features/replay/hooks/__tests__/useReplayOverlayAiState.strictModeSync.test.tsx` | 删除 `quantity` 断言 |
| `src/main/interviewReplay/__test__/replayDbInit.migration.test.ts` | 新增迁移测试 |

## 实施原则

1. 不做兼容双写，不保留旧路径
2. 发现 `normalizeFinalUsage` 调用即替换为 `resolveAndFreeze`
3. 每一阶段先红测、再实现、再绿测
4. reserve/egress/egress embedding 的 `quantity` 一并清理
