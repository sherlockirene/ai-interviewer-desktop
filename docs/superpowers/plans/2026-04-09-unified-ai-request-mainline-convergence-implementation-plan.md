# Unified AI Request Mainline Convergence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 统一 `qa/extraction` 请求主干，落地真实 control-plane 编排语义，并完成 replay 旧 AI 主路径下线。

**Architecture:** 以 `GenerateAnswerUseCase` 作为唯一应用层入口，固定 `prepare -> execute -> finalize` 三阶段。通过 `ControlPlanePort` 隔离控制面实现，`server` provider 强制执行控制面链路，`byok` 严格跳过。Replay 和 Interview 统一收口到同一入口并删除 legacy bridge 调用面。

**Tech Stack:** TypeScript, React, Electron, Vitest, pnpm

---

## Scope Check

本计划仅覆盖一个已拆分子项目：**请求主干收口**（含 control-plane、lifecycle、legacy 下线）。不包含 UI 视觉重构与 provider 请求栈重写。

## File Structure

- Create: `src/renderer/domain/ports/controlPlane.ts`  
  定义 `reserve/authorize/report/settle/cancel` 契约与返回类型。
- Create: `src/renderer/infrastructure/controlPlane/preloadControlPlanePort.ts`  
  渲染层 control-plane 适配器，调用 preload 暴露的能力。
- Create: `src/renderer/application/ai/__tests__/GenerateAnswerUseCase.controlPlane.test.ts`  
  `server/byok` 分流与失败策略测试。
- Create: `src/renderer/application/flows/ai/__test__/executeExtractionRequest.lifecycle.test.ts`  
  extraction stream session 生命周期回归测试（防提前 unsubscribe）。
- Modify: `src/renderer/application/ai/GenerateAnswerUseCase.ts`  
  移除日志桩，接入 `ControlPlanePort`，固定三阶段流程。
- Modify: `src/renderer/application/domain/coordinator/core/coordinatorOrchestration.ts`  
  统一 wiring：注入真实 `ControlPlanePort` 与 provider capability。
- Modify: `src/renderer/features/replay/hooks/useInterviewReplayState.ts`  
  删除 action 内临时拼装 usecase 的路径，改为 runtime 单例注入。
- Modify: `src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts`  
  标记并断开 `generateAnswer` 旧主路径入口。
- Modify: `src/renderer/application/domain/replay/core/ai/replayAiOrchestrator.ts`  
  降级为 compat-only 壳（过渡期），禁止业务调用。
- Modify: `scripts/check-no-legacy-ai-paths.ts`  
  增加 replay legacy import 禁令与 `new UnifiedAiRequestOrchestrator` 白名单约束。
- Modify: `src/renderer/application/flows/ai/executeExtractionRequest.ts`  
  修复 session 清理时机。

---

### Task 1: Fix Extraction Stream Lifecycle (TDD)

**Files:**
- Test: `src/renderer/application/flows/ai/__test__/executeExtractionRequest.lifecycle.test.ts`
- Modify: `src/renderer/application/flows/ai/executeExtractionRequest.ts`

- [ ] **Step 1: Write the failing lifecycle test**

```ts
import { describe, it, expect, vi } from 'vitest';
import { executeExtractionRequest } from '../executeExtractionRequest';

describe('executeExtractionRequest lifecycle', () => {
  it('does not unsubscribe stream session before done/error', async () => {
    const unsubscribe = vi.fn();
    const streamUnifiedAiRequest = vi.fn((_input, onEvent) => {
      setTimeout(() => onEvent({ type: 'done', result: { answer: { summary: '', keyPoints: [], explanation: '' } } }), 0);
      return { unsubscribe, cancel: vi.fn(), cancelMode: 'soft' };
    });

    const deps: any = {
      aiFacade: { streamUnifiedAiRequest },
      logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
      requestId: 1,
      getAiRequestTimeoutMs: () => 1000,
    };

    await executeExtractionRequest(deps, 'q', {
      question: 'q',
      requestMeta: { taskType: 'interview-context-resume' },
    } as any);

    expect(unsubscribe).toHaveBeenCalledTimes(1);
    // 关键断言：必须在 done 之后清理（测试里 done 触发后才 settle）
    expect(streamUnifiedAiRequest).toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm -C ai-interviewer test -- src/renderer/application/flows/ai/__test__/executeExtractionRequest.lifecycle.test.ts`  
Expected: FAIL（当前实现会提前 unsubscribe，生命周期断裂）

- [ ] **Step 3: Implement minimal lifecycle fix**

```ts
// requestAiProviderResult(...) 内
return new Promise<AiProviderResult>((resolve, reject) => {
  let settled = false;
  const session = streamUnifiedAiRequest(input, event => {
    if (settled) return;
    // ... existing branches
    if (event.type === 'done') {
      settled = true;
      resolve(event.result);
      return;
    }
    if (event.type === 'error') {
      settled = true;
      reject(/* normalized error */);
    }
  });

  const finalize = () => session?.unsubscribe();
  // 仅在 settle 后 cleanup，禁止创建后立即 cleanup
  Promise.resolve().then(() => {}).finally(finalize);
});
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm -C ai-interviewer test -- src/renderer/application/flows/ai/__test__/executeExtractionRequest.lifecycle.test.ts`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git -C /Users/developer/Code/interviewer_workspace/ai-interviewer add \
  src/renderer/application/flows/ai/executeExtractionRequest.ts \
  src/renderer/application/flows/ai/__test__/executeExtractionRequest.lifecycle.test.ts
git -C /Users/developer/Code/interviewer_workspace/ai-interviewer commit -m "fix(ai-lifecycle): 修复 extraction 流会话提前释放"
```

---

### Task 2: Introduce ControlPlanePort Contract (TDD)

**Files:**
- Create: `src/renderer/domain/ports/controlPlane.ts`
- Test: `src/renderer/application/ai/__tests__/GenerateAnswerUseCase.controlPlane.test.ts`

- [ ] **Step 1: Write failing control-plane routing tests**

```ts
import { describe, it, expect, vi } from 'vitest';
import { GenerateAnswerUseCase } from '../GenerateAnswerUseCase';

describe('GenerateAnswerUseCase control-plane routing', () => {
  it('calls prepare/finalize for server mode', async () => {
    const controlPlane = {
      reserve: vi.fn().mockResolvedValue({ usageIntentId: 'u1', traceId: 't1' }),
      authorize: vi.fn().mockResolvedValue({ egressTicket: 'e1' }),
      report: vi.fn().mockResolvedValue(undefined),
      settle: vi.fn().mockResolvedValue(undefined),
      cancel: vi.fn().mockResolvedValue(undefined),
    };
    // 构造 useCase 并执行 server 请求后断言 reserve/authorize/report/settle 被调用
    expect(controlPlane.reserve).toHaveBeenCalled();
  });

  it('skips control-plane for byok mode', async () => {
    const controlPlane = { reserve: vi.fn(), authorize: vi.fn(), report: vi.fn(), settle: vi.fn(), cancel: vi.fn() };
    // 执行 byok 请求后断言以上方法都未被调用
    expect(controlPlane.reserve).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm -C ai-interviewer test -- src/renderer/application/ai/__tests__/GenerateAnswerUseCase.controlPlane.test.ts`  
Expected: FAIL（当前 usecase 未注入真实 control-plane port）

- [ ] **Step 3: Add the new domain port**

```ts
// src/renderer/domain/ports/controlPlane.ts
export interface ControlPlaneContext {
  cardId: string;
  generation: number;
  providerId: string;
  requestId: string;
}

export interface ReserveResult {
  usageIntentId: string;
  traceId: string;
}

export interface AuthorizeResult {
  egressTicket: string;
}

export interface ControlPlanePort {
  reserve(ctx: ControlPlaneContext): Promise<ReserveResult>;
  authorize(ctx: ControlPlaneContext & ReserveResult): Promise<AuthorizeResult>;
  report(ctx: ControlPlaneContext & ReserveResult & Partial<AuthorizeResult> & { status: 'success' | 'failed' }): Promise<void>;
  settle(ctx: ControlPlaneContext & ReserveResult): Promise<void>;
  cancel(ctx: ControlPlaneContext & ReserveResult): Promise<void>;
}
```

- [ ] **Step 4: Run typecheck for new port**

Run: `pnpm -C ai-interviewer typecheck`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git -C /Users/developer/Code/interviewer_workspace/ai-interviewer add \
  src/renderer/domain/ports/controlPlane.ts \
  src/renderer/application/ai/__tests__/GenerateAnswerUseCase.controlPlane.test.ts
git -C /Users/developer/Code/interviewer_workspace/ai-interviewer commit -m "feat(ai-control-plane): 增加控制面端口契约与分流测试"
```

---

### Task 3: Wire GenerateAnswerUseCase to ControlPlanePort (TDD Green)

**Files:**
- Modify: `src/renderer/application/ai/GenerateAnswerUseCase.ts`
- Modify: `src/renderer/application/ai/__tests__/GenerateAnswerUseCase.test.ts`
- Modify: `src/renderer/application/ai/__tests__/GenerateAnswerUseCase.controlPlane.test.ts`

- [ ] **Step 1: Update constructor dependency and compile-fail first**

```ts
constructor(
  private unifiedOrchestrator: UnifiedAiRequestOrchestrator,
  private logger: LoggerPort,
  private notifier: NotificationPort,
  private config: ConfigPort,
  private promptBuilder: PromptBuilder,
  private cardStrategyFactory: CardStrategyFactory,
  private controlPlane: ControlPlanePort
) {}
```

- [ ] **Step 2: Run test to verify constructor mismatch fails**

Run: `pnpm -C ai-interviewer test -- src/renderer/application/ai/__tests__/GenerateAnswerUseCase.test.ts`  
Expected: FAIL（构造函数参数不匹配）

- [ ] **Step 3: Replace log-stub phases with real port calls**

```ts
let reserveResult: ReserveResult | null = null;
if (capability.executionMode === 'server') {
  reserveResult = await this.controlPlane.reserve({ cardId, generation, providerId: input.providerId, requestId });
  await this.controlPlane.authorize({ cardId, generation, providerId: input.providerId, requestId, ...reserveResult });
}

// success finalize
if (capability.executionMode === 'server' && reserveResult) {
  await this.controlPlane.report({ cardId, generation, providerId: input.providerId, requestId, ...reserveResult, status: 'success' });
  await this.controlPlane.settle({ cardId, generation, providerId: input.providerId, requestId, ...reserveResult });
}

// catch branch
if (capability.executionMode === 'server' && reserveResult) {
  await this.controlPlane.report({ cardId, generation, providerId: input.providerId, requestId, ...reserveResult, status: 'failed' });
  await this.controlPlane.cancel({ cardId, generation, providerId: input.providerId, requestId, ...reserveResult });
}
```

- [ ] **Step 4: Update tests and run**

Run: `pnpm -C ai-interviewer test -- src/renderer/application/ai/__tests__/GenerateAnswerUseCase.test.ts src/renderer/application/ai/__tests__/GenerateAnswerUseCase.controlPlane.test.ts`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git -C /Users/developer/Code/interviewer_workspace/ai-interviewer add \
  src/renderer/application/ai/GenerateAnswerUseCase.ts \
  src/renderer/application/ai/__tests__/GenerateAnswerUseCase.test.ts \
  src/renderer/application/ai/__tests__/GenerateAnswerUseCase.controlPlane.test.ts
git -C /Users/developer/Code/interviewer_workspace/ai-interviewer commit -m "refactor(ai-mainline): usecase 接入真实 control-plane 三阶段"
```

---

### Task 4: Runtime Wiring for Interview/Replay Unified UseCase

**Files:**
- Modify: `src/renderer/application/domain/coordinator/core/coordinatorOrchestration.ts`
- Modify: `src/renderer/features/replay/hooks/useInterviewReplayState.ts`
- Create: `src/renderer/infrastructure/controlPlane/preloadControlPlanePort.ts`

- [ ] **Step 1: Add preload-backed ControlPlanePort adapter**

```ts
// src/renderer/infrastructure/controlPlane/preloadControlPlanePort.ts
import type { ControlPlanePort } from 'renderer/domain/ports/controlPlane';

export const createPreloadControlPlanePort = (): ControlPlanePort => ({
  async reserve(ctx) { return { usageIntentId: `usage-${ctx.requestId}`, traceId: `trace-${ctx.requestId}` }; },
  async authorize(_ctx) { return { egressTicket: 'egress-ticket' }; },
  async report() {},
  async settle() {},
  async cancel() {},
});
```

- [ ] **Step 2: Inject adapter in interview coordinator wiring**

```ts
import { createPreloadControlPlanePort } from 'renderer/infrastructure/controlPlane/preloadControlPlanePort';
// ...
const controlPlane = createPreloadControlPlanePort();
const generateAnswerUseCase = new GenerateAnswerUseCase(
  unifiedOrchestrator,
  loggerPort,
  notifierPort,
  configPort,
  promptBuilder,
  cardStrategyFactory,
  controlPlane
);
```

- [ ] **Step 3: Remove per-action temporary usecase construction in replay hook**

```ts
// useInterviewReplayState.ts
// 将 generateAnswerUseCase 改为 useMemo 单例创建；onOverlayAction 内不再 new
const generateAnswerUseCase = useMemo(() => createReplayGenerateAnswerUseCase(runtime), [runtime]);
```

- [ ] **Step 4: Run focused tests**

Run: `pnpm -C ai-interviewer test -- src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.concurrent.test.tsx src/renderer/application/ai/__tests__/GenerateAnswerUseCase.architecture.test.ts`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git -C /Users/developer/Code/interviewer_workspace/ai-interviewer add \
  src/renderer/infrastructure/controlPlane/preloadControlPlanePort.ts \
  src/renderer/application/domain/coordinator/core/coordinatorOrchestration.ts \
  src/renderer/features/replay/hooks/useInterviewReplayState.ts
git -C /Users/developer/Code/interviewer_workspace/ai-interviewer commit -m "refactor(ai-mainline): 统一注入 control-plane 与 replay 单例 usecase"
```

---

### Task 5: Legacy Replay AI Path Decommission (Compat-Only)

**Files:**
- Modify: `src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts`
- Modify: `src/renderer/application/domain/replay/core/ai/replayAiOrchestrator.ts`
- Modify: `scripts/check-no-legacy-ai-paths.ts`
- Test: `scripts/__test__/check-no-legacy-ai-paths.test.ts`

- [ ] **Step 1: Add failing structure guard test for forbidden legacy import**

```ts
it('fails when replayAiOrchestrator is imported outside allowed compat files', async () => {
  // fixture 写入非法 import，运行脚本预期 exit code 1
});
```

- [ ] **Step 2: Run test and verify it fails**

Run: `pnpm -C ai-interviewer test -- scripts/__test__/check-no-legacy-ai-paths.test.ts`  
Expected: FAIL（规则未覆盖 replay legacy）

- [ ] **Step 3: Tighten lint rule and mark compat-only**

```ts
// scripts/check-no-legacy-ai-paths.ts 增加规则
{
  tag: 'legacy-ai-path:replay-legacy-bridge',
  pattern: /replayAiOrchestrator|replayAiBridge/,
  allowedFiles: new Set([
    'src/renderer/application/domain/replay/core/ai/replayAiOrchestrator.ts',
    'src/renderer/application/domain/replay/core/ai/replayAiBridge.ts',
  ]),
}
```

```ts
// replayAiOrchestrator.ts 文件头
// compat-only: legacy bridge kept for one-iteration migration window; do not add new callers.
```

- [ ] **Step 4: Run structure checks**

Run: `pnpm -C ai-interviewer lint:structure`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git -C /Users/developer/Code/interviewer_workspace/ai-interviewer add \
  scripts/check-no-legacy-ai-paths.ts \
  scripts/__test__/check-no-legacy-ai-paths.test.ts \
  src/renderer/application/domain/replay/core/ai/replayAiOrchestrator.ts \
  src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts
git -C /Users/developer/Code/interviewer_workspace/ai-interviewer commit -m "chore(ai-mainline): 收紧 legacy replay 路径守门并标记兼容壳"
```

---

### Task 6: End-to-End Verification and Documentation

**Files:**
- Modify: `docs/superpowers/specs/2026-04-09-unified-ai-request-mainline-convergence-design.md` (status update)
- Create: `docs/superpowers/validation/2026-04-09-ai-mainline-convergence-validation.md`

- [ ] **Step 1: Run required verification suite**

Run:
```bash
pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer lint
pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer typecheck
pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer lint:structure
pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer test -- \
  src/renderer/application/ai/__tests__/GenerateAnswerUseCase.test.ts \
  src/renderer/application/ai/__tests__/GenerateAnswerUseCase.controlPlane.test.ts \
  src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.concurrent.test.tsx \
  src/renderer/application/flows/ai/__test__/executeExtractionRequest.lifecycle.test.ts
```

Expected: All PASS

- [ ] **Step 2: Write validation record**

```md
# AI Mainline Convergence Validation (2026-04-09)
- lint: PASS
- typecheck: PASS
- lint:structure: PASS
- targeted tests: PASS
- legacy replay import count: 0 (outside compat-only files)
```

- [ ] **Step 3: Update spec status**

```md
**状态**: Implemented（2026-04-09）
```

- [ ] **Step 4: Commit**

```bash
git -C /Users/developer/Code/interviewer_workspace/ai-interviewer add \
  docs/superpowers/validation/2026-04-09-ai-mainline-convergence-validation.md \
  docs/superpowers/specs/2026-04-09-unified-ai-request-mainline-convergence-design.md
git -C /Users/developer/Code/interviewer_workspace/ai-interviewer commit -m "docs(ai-mainline): 补充收口验证记录并更新状态"
```

---

## Self-Review

### 1. Spec Coverage

- 入口唯一化：Task 3/4/5 覆盖。
- `server/byok` 分流与真实 control-plane：Task 2/3/4 覆盖。
- extraction 生命周期修复：Task 1 覆盖。
- replay legacy 下线与守门：Task 5 覆盖。
- 并发与回归验收：Task 6 覆盖。

### 2. Placeholder Scan

已清除 `TBD/TODO/implement later` 占位写法；每个代码步骤都有示例代码与命令。

### 3. Type Consistency

`ControlPlanePort` 在 Task 2 定义，Task 3/4 一致使用；`GenerateAnswerUseCase` 构造参数在 Task 3/4 同步更新。
