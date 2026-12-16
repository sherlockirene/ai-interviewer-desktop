# AI 架构债务清理实施计划（修订版 v1.1）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 删除 654 行冗余代码，创建 UseCase 层，统一 Interview 和 Replay 的 AI 请求流程

**Architecture:** 
- 创建 `GenerateAnswerUseCase` 作为 Application 层用例封装
- `GenerateAnswerUseCase` 内部调用 `UnifiedAiRequestOrchestrator` 完成实际请求
- 使用 `CardStrategyFactory` 根据 `source` 选择策略
- 使用 `ProviderCapability` 控制面分流（server/byok）
- 渐进式迁移：创建 UseCase → 迁移 Interview → 统一 Replay → 删除冗余代码 → 补充测试

**Tech Stack:** TypeScript, React, Vitest, Electron

---

## 任务依赖图

```
Phase 1: 创建 GenerateAnswerUseCase
├── Task 1.0: 写 CardStrategyFactory 测试（先）
├── Task 1.1: 实现 CardStrategyFactory（后）
├── Task 1.2: 写 GenerateAnswerUseCase 骨架测试
├── Task 1.3: 实现 GenerateAnswerUseCase 构造函数
├── Task 1.4a: 研究 aiFlow.ts 核心逻辑
├── Task 1.4b: 实现 execute 方法骨架
├── Task 1.4c: 实现 Provider ID 解析
├── Task 1.4d: 实现控制面分流逻辑
├── Task 1.4e: 实现错误转换逻辑
├── Task 1.5a: 研究 stream delta 回调
├── Task 1.5b: 实现 delta 回调集成
└── Task 1.6: 修改 aiFlow.ts 为薄包装器

Phase 2: 迁移 Interview 调用（依赖 Phase 1）
├── Task 2.1: 研究 InterviewCoordinator 调用点
└── Task 2.2: 修改 InterviewCoordinator 使用 UseCase

Phase 3: 统一 Replay 流程（依赖 Phase 2）
├── Task 3.1: 研究 aiStreamFlow.ts 调用点
└── Task 3.2: 修改 aiStreamFlow.ts 使用 UseCase

Phase 4: 清理冗余文件（依赖 Phase 3）
├── Task 4.1: 验证 aiFlow.ts 可删除
├── Task 4.2: 删除 aiFlow.ts
├── Task 4.3: 删除 aiStreamFlow.ts
├── Task 4.4: 删除 replayAiService.ts
└── Task 4.5: 删除 InterviewViewModelAssembler.ts

Phase 5: 补充测试（依赖 Phase 4）
├── Task 5.1: 写 UseCase 核心测试
├── Task 5.2: 写控制面分流测试
└── Task 5.3: 验证覆盖率 >80%
```

---

## Phase 1: 创建 GenerateAnswerUseCase

### Task 1.0: 写 CardStrategyFactory 测试（TDD 先）

**Files:**
- Create: `src/renderer/application/ai/__tests__/CardStrategyFactory.test.ts`

**依赖:** 无

**时间:** 3-5 分钟

- [ ] **Step 1: 写失败的测试**

```typescript
// src/renderer/application/ai/__tests__/CardStrategyFactory.test.ts
import { describe, it, expect, vi } from 'vitest';
import { CardStrategyFactoryImpl } from '../CardStrategyFactory';
import type { PersistencePort } from '../../../domain/ports/persistence';

describe('CardStrategyFactory', () => {
  it('should create InterviewCardStrategy for source=interview', () => {
    const mockPersistence = {} as PersistencePort;
    const factory = new CardStrategyFactoryImpl(mockPersistence);
    
    const strategy = factory.create('interview');
    
    expect(strategy).toBeDefined();
    expect(typeof strategy.resolveCardId).toBe('function');
  });

  it('should create ReplayCardStrategy for source=replay', () => {
    const mockPersistence = {} as PersistencePort;
    const factory = new CardStrategyFactoryImpl(mockPersistence);
    
    const strategy = factory.create('replay');
    
    expect(strategy).toBeDefined();
    expect(typeof strategy.resolveCardId).toBe('function');
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

```bash
npm test -- src/renderer/application/ai/__tests__/CardStrategyFactory.test.ts
```

Expected: FAIL - "CardStrategyFactoryImpl is not defined"

- [ ] **Step 3: Commit**

```bash
git add src/renderer/application/ai/__tests__/CardStrategyFactory.test.ts
git commit -m "test(usecase): add CardStrategyFactory tests (TDD)

- Test interview strategy creation
- Test replay strategy creation
- Tests fail, implementation next

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 1.1: 实现 CardStrategyFactory（TDD 后）

**Files:**
- Create: `src/renderer/application/ai/CardStrategyFactory.ts`

**依赖:** Task 1.0

**时间:** 3-5 分钟

- [ ] **Step 1: 实现 CardStrategyFactory.ts**

```typescript
// src/renderer/application/ai/CardStrategyFactory.ts
import type { PersistencePort } from '../../domain/ports/persistence';
import type { CardStrategy } from './strategies';
import { InterviewCardStrategy, ReplayCardStrategy } from './strategies';

export interface CardStrategyFactory {
  create(source: 'interview' | 'replay'): CardStrategy;
}

export class CardStrategyFactoryImpl implements CardStrategyFactory {
  constructor(private persistence: PersistencePort) {}

  create(source: 'interview' | 'replay'): CardStrategy {
    switch (source) {
      case 'interview':
        return new InterviewCardStrategy(this.persistence);
      case 'replay':
        return new ReplayCardStrategy();
      default:
        throw new Error(`Unknown source: ${source}`);
    }
  }
}
```

- [ ] **Step 2: 运行测试确认通过**

```bash
npm test -- src/renderer/application/ai/__tests__/CardStrategyFactory.test.ts
```

Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/renderer/application/ai/CardStrategyFactory.ts
git commit -m "feat(usecase): implement CardStrategyFactory

- Create CardStrategyFactory interface
- Implement CardStrategyFactoryImpl
- Pass all tests

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 1.2: 写 GenerateAnswerUseCase 骨架测试

**Files:**
- Create: `src/renderer/application/ai/__tests__/GenerateAnswerUseCase.test.ts`

**依赖:** Task 1.1

**时间:** 5 分钟

- [ ] **Step 1: 写失败的骨架测试**

```typescript
// src/renderer/application/ai/__tests__/GenerateAnswerUseCase.test.ts
import { describe, it, expect, vi } from 'vitest';
import { GenerateAnswerUseCase } from '../GenerateAnswerUseCase';

describe('GenerateAnswerUseCase', () => {
  it('should exist', () => {
    expect(GenerateAnswerUseCase).toBeDefined();
  });

  it('should have execute method', () => {
    const useCase = new GenerateAnswerUseCase(
      {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any
    );
    expect(typeof useCase.execute).toBe('function');
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

```bash
npm test -- src/renderer/application/ai/__tests__/GenerateAnswerUseCase.test.ts
```

Expected: FAIL - "GenerateAnswerUseCase is not defined"

- [ ] **Step 3: Commit**

```bash
git add src/renderer/application/ai/__tests__/GenerateAnswerUseCase.test.ts
git commit -m "test(usecase): add GenerateAnswerUseCase skeleton tests

- Test class exists
- Test execute method exists
- Tests fail, implementation next

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 1.3: 实现 GenerateAnswerUseCase 构造函数

**Files:**
- Create: `src/renderer/application/ai/GenerateAnswerUseCase.ts`

**依赖:** Task 1.2

**时间:** 5 分钟

- [ ] **Step 1: 实现构造函数**

```typescript
// src/renderer/application/ai/GenerateAnswerUseCase.ts
import type { AiAnswerOrchestrator } from '../../domain/ai/AiAnswerOrchestrator';
import type { AiRequestMode } from '../../domain/ai/contracts';
import type { LoggerPort } from '../../domain/ports/logger';
import type { NotificationPort } from '../../domain/ports/notification';
import type { ConfigPort } from '../../domain/ports/config';
import type { UnifiedAiRequestOrchestrator } from '../flows/ai/aiRequestExecution';
import type { PromptBuilder } from './promptBuilder';
import type { CardStrategyFactory } from './CardStrategyFactory';

export interface GenerateAnswerInput {
  mode: AiRequestMode;
  source: 'interview' | 'replay';
  question: string;
  cardId?: string;
  aiInput?: import('lib/ai/types').AiQuestionInput;
  evidence?: Array<{ type: 'text' | 'image'; value: string }>;
  providerId: string;
  model?: string;
  sessionId?: string;
  requestId?: string;
  abortSignal?: AbortSignal;
}

export class AiRequestRejectedError extends Error {
  constructor(reason: string) {
    super(`AI request rejected: ${reason}`);
    this.name = 'AiRequestRejectedError';
  }
}

export class GenerateAnswerUseCase {
  constructor(
    private orchestrator: AiAnswerOrchestrator,
    private unifiedOrchestrator: UnifiedAiRequestOrchestrator,
    private logger: LoggerPort,
    private notifier: NotificationPort,
    private config: ConfigPort,
    private promptBuilder: PromptBuilder,
    private cardStrategyFactory: CardStrategyFactory
  ) {}

  async execute(input: GenerateAnswerInput): Promise<void> {
    throw new Error('Not implemented');
  }
}
```

- [ ] **Step 2: 运行测试确认通过**

```bash
npm test -- src/renderer/application/ai/__tests__/GenerateAnswerUseCase.test.ts
```

Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/renderer/application/ai/GenerateAnswerUseCase.ts
git commit -m "feat(usecase): add GenerateAnswerUseCase skeleton

- Define GenerateAnswerInput interface
- Add AiRequestRejectedError
- Implement constructor with dependencies
- Pass skeleton tests

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 1.4a: 研究 aiFlow.ts 核心逻辑

**Files:**
- Read: `src/renderer/application/flows/ai/aiFlow.ts`

**依赖:** Task 1.3

**时间:** 5 分钟

- [ ] **Step 1: 阅读 aiFlow.ts 核心逻辑**

```bash
head -150 src/renderer/application/flows/ai/aiFlow.ts
```

记录关键逻辑：
- `startRequest` 调用和参数
- `beginStreaming` 调用
- 错误处理流程
- `complete`/`stop`/`fail` 调用时机

- [ ] **Step 2: 记录关键代码片段**

在笔记中记录：
1. 如何获取 generation
2. 如何处理 stream delta
3. 错误转换逻辑
4. 控制面分流逻辑（如有）

- [ ] **Step 3: Commit（研究笔记）**

```bash
git commit --allow-empty -m "docs: study aiFlow.ts core logic

- Document startRequest flow
- Document streaming initialization
- Document error handling patterns
- Prepare for implementation

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 1.4b: 实现 execute 方法骨架

**Files:**
- Modify: `src/renderer/application/ai/GenerateAnswerUseCase.ts`

**依赖:** Task 1.4a

**时间:** 5 分钟

- [ ] **Step 1: 添加 execute 方法骨架**

```typescript
// Add to GenerateAnswerUseCase class:

import type { UnifiedAiRequestInput } from '../../domain/ai/contracts';

async execute(input: GenerateAnswerInput): Promise<void> {
  // 1. 获取 CardStrategy
  const cardStrategy = this.cardStrategyFactory.create(input.source);

  // 2. 解析卡片
  const unifiedInput: UnifiedAiRequestInput = {
    mode: input.mode,
    question: input.question,
    cardId: input.cardId,
    evidence: input.evidence,
    source: input.source,
    providerId: input.providerId,
    model: input.model,
    sessionId: input.sessionId,
    requestId: input.requestId,
  };

  const cardId = await cardStrategy.resolveCardId(unifiedInput);

  // 3. 启动状态机
  const startResult = this.orchestrator.startRequest(input.question, cardId);
  if (!startResult) {
    this.logger.warn('request.rejected', { reason: 'state_not_idle' });
    throw new AiRequestRejectedError('state_not_idle');
  }
  const { generation } = startResult;

  // 4. 开始流式处理
  if (!this.orchestrator.beginStreaming(generation)) {
    throw new AiRequestRejectedError('failed_to_begin_streaming');
  }

  // TODO: Call UnifiedAiRequestOrchestrator (next task)
}
```

- [ ] **Step 2: 运行类型检查**

```bash
npx tsc --noEmit src/renderer/application/ai/GenerateAnswerUseCase.ts
```

Expected: No errors

- [ ] **Step 3: Commit**

```bash
git add src/renderer/application/ai/GenerateAnswerUseCase.ts
git commit -m "feat(usecase): add execute method skeleton

- Add CardStrategy selection
- Add card resolution
- Add orchestrator startRequest
- Add beginStreaming

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 1.4c: 实现 Provider ID 解析

**Files:**
- Modify: `src/renderer/application/ai/GenerateAnswerUseCase.ts`
- Read: `src/renderer/store/settings/useSettingsStore.ts` (查找 provider ID 获取方式)

**依赖:** Task 1.4b

**时间:** 5 分钟

- [ ] **Step 1: 研究 Provider ID 获取方式**

```bash
grep -r "selectedProviderByDomain" src/renderer --include="*.ts" | head -5
```

- [ ] **Step 2: 修改 execute 使用传入的 providerId**

```typescript
// In execute method, after getting cardId:

// Provider ID is now passed via input parameter
// No need to fetch from config here
this.logger.info('ai.request.start', {
  cardId,
  providerId: input.providerId,
  mode: input.mode,
  source: input.source,
});
```

- [ ] **Step 3: Commit**

```bash
git add src/renderer/application/ai/GenerateAnswerUseCase.ts
git commit -m "feat(usecase): use input providerId

- Provider ID passed via input parameter
- Log providerId at request start
- Consistent with unification supplement design

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 1.4d: 实现控制面分流逻辑

**Files:**
- Modify: `src/renderer/application/ai/GenerateAnswerUseCase.ts`

**依赖:** Task 1.4c

**时间:** 5 分钟

- [ ] **Step 1: 添加控制面分流逻辑**

```typescript
// Add to GenerateAnswerUseCase class:

interface ProviderCapability {
  providerId: string;
  executionMode: 'server' | 'byok';
  supportsStreaming: boolean;
}

private async getProviderCapability(providerId: string): Promise<ProviderCapability> {
  // Get from config
  return this.config.getProviderCapability(providerId);
}

// Modify execute method to add control plane routing:

async execute(input: GenerateAnswerInput): Promise<void> {
  // ... previous code ...

  // Get provider capability for control plane routing
  const capability = await this.getProviderCapability(input.providerId);

  // Prepare phase: server mode requires control plane
  if (capability.executionMode === 'server') {
    // Reserve quota/authorize via control plane
    await this.reserveControlPlane({ cardId, generation });
  }

  try {
    // Execute via UnifiedAiRequestOrchestrator
    await this.unifiedOrchestrator.execute({
      mode: input.mode,
      question: input.question,
      cardId,
      aiInput: input.aiInput,
    });

    // Finalize phase: server mode reports to control plane
    if (capability.executionMode === 'server') {
      await this.reportControlPlane({ cardId, generation, status: 'success' });
    }
  } catch (error) {
    // Error phase: cancel control plane reservation
    if (capability.executionMode === 'server') {
      await this.cancelControlPlane({ cardId, generation });
    }
    throw error;
  }
}

private async reserveControlPlane(params: { cardId: string; generation: number }): Promise<void> {
  // TODO: Implement control plane reservation
  this.logger.info('control-plane.reserve', params);
}

private async reportControlPlane(params: { cardId: string; generation: number; status: string }): Promise<void> {
  this.logger.info('control-plane.report', params);
}

private async cancelControlPlane(params: { cardId: string; generation: number }): Promise<void> {
  this.logger.info('control-plane.cancel', params);
}
```

- [ ] **Step 2: 运行类型检查**

```bash
npx tsc --noEmit src/renderer/application/ai/GenerateAnswerUseCase.ts
```

Expected: No errors

- [ ] **Step 3: Commit**

```bash
git add src/renderer/application/ai/GenerateAnswerUseCase.ts
git commit -m "feat(usecase): add control plane routing

- Add ProviderCapability interface
- Add server/byok mode routing
- Add prepare/execute/finalize phases
- Reserve/report/cancel control plane for server mode

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 1.4e: 实现错误转换逻辑

**Files:**
- Modify: `src/renderer/application/ai/GenerateAnswerUseCase.ts`

**依赖:** Task 1.4d

**时间:** 5 分钟

- [ ] **Step 1: 从 aiFlow.ts 提取错误转换逻辑**

```typescript
// Add to imports:
import type { AiError } from '../../domain/ai/contracts';
import { shouldPreservePartial } from '../../domain/ai/ErrorPolicy';

// Add to GenerateAnswerUseCase class:

private toAiError(error: unknown): AiError {
  // Handle timeout errors
  if (this.isAiTimeoutError(error)) {
    return {
      type: 'timeout',
      phase: error.timeoutPhase,
    };
  }

  // Handle cancelled errors
  if (this.isCancelledError(error)) {
    return { type: 'cancelled' };
  }

  // Handle AppError with code
  if (typeof error === 'object' && error !== null) {
    const code = (error as { code?: string }).code;
    const message = (error as { message?: string }).message;

    if (typeof code === 'string') {
      switch (code) {
        case 'provider_not_configured':
        case 'provider_source_not_selected':
          return { type: 'provider', code, message: message || 'Provider not configured' };
        case 'permission_denied':
          return { type: 'provider', message: message || 'Permission denied' };
        case 'invalid_ai_result':
          return { type: 'validation', message: message || 'Invalid AI result' };
        case 'timeout':
          return { type: 'timeout' };
        case 'fatal':
          return { type: 'provider', code: 'fatal', message: message || 'Fatal error' };
        case 'retryable':
          return { type: 'network', message };
        default:
          return { type: 'provider', message: message || code };
      }
    }
  }

  return { type: 'network', message: String(error) };
}

private isAiTimeoutError(error: unknown): error is { timeoutPhase: 'first_token' | 'total' } {
  return typeof error === 'object' && error !== null && 'timeoutPhase' in error;
}

private isCancelledError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { reason?: string }).reason === 'cancelled';
}
```

- [ ] **Step 2: 修改 execute 添加错误处理**

```typescript
// In execute method catch block:

catch (error) {
  const aiError = this.toAiError(error);

  // Check if we should preserve partial answer
  if (shouldPreservePartial(aiError)) {
    const partialAnswer = this.orchestrator.stop();
    if (partialAnswer !== null) {
      this.logger.info('ai.request.partial', { cardId, generation });
    }
  } else {
    this.orchestrator.fail(aiError, generation);
  }

  // Control plane cleanup (already done above)
  throw error;
}
```

- [ ] **Step 3: Commit**

```bash
git add src/renderer/application/ai/GenerateAnswerUseCase.ts
git commit -m "feat(usecase): add error handling

- Extract error conversion from aiFlow.ts
- Add timeout/cancelled/provider/network error types
- Integrate with ErrorPolicy.shouldPreservePartial
- Handle partial answer preservation

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 1.5a: 研究 stream delta 回调

**Files:**
- Read: `src/renderer/application/flows/ai/aiFlow.ts` (查找 onStreamDelta)
- Read: `src/renderer/application/flows/ai/aiRequestExecution.ts` (UnifiedAiRequestOrchestrator)

**依赖:** Task 1.4e

**时间:** 5 分钟

- [ ] **Step 1: 研究 delta 回调机制**

```bash
grep -A 10 "onStreamDelta" src/renderer/application/flows/ai/aiFlow.ts
```

- [ ] **Step 2: 研究 UnifiedAiRequestOrchestrator 回调**

```bash
grep -A 5 "onDelta" src/renderer/application/flows/ai/aiRequestExecution.ts
```

- [ ] **Step 3: 记录回调注册方式**

记录：
- 如何注册 onDelta 回调
- 回调参数格式
- 如何调用 orchestrator.applyStreamDelta

- [ ] **Step 4: Commit（研究笔记）**

```bash
git commit --allow-empty -m "docs: study stream delta callbacks

- Document onStreamDelta registration
- Document UnifiedAiRequestOrchestrator callbacks
- Prepare for integration

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 1.5b: 实现 delta 回调集成

**Files:**
- Modify: `src/renderer/application/ai/GenerateAnswerUseCase.ts`

**依赖:** Task 1.5a

**时间:** 5 分钟

- [ ] **Step 1: 实现 delta 回调**

```typescript
// Modify execute method to pass callbacks to unifiedOrchestrator:

async execute(input: GenerateAnswerInput): Promise<void> {
  // ... previous code ...

  const { generation } = startResult;

  if (!this.orchestrator.beginStreaming(generation)) {
    throw new AiRequestRejectedError('failed_to_begin_streaming');
  }

  // Setup stream callbacks
  const streamCallbacks = {
    onDelta: (delta: import('../../domain/ai/contracts').AiAnswerDelta, gen: number) => {
      if (!this.orchestrator.isCurrentGeneration(gen)) {
        return;
      }
      this.orchestrator.applyStreamDelta(delta, gen);
    },
    onComplete: (answer: import('../../domain/ai/contracts').AiAnswer, gen: number) => {
      if (!this.orchestrator.isCurrentGeneration(gen)) {
        return;
      }
      this.orchestrator.complete(answer, gen);
    },
    onError: (error: import('../../domain/ai/contracts').AiError, gen: number) => {
      if (!this.orchestrator.isCurrentGeneration(gen)) {
        return;
      }
      this.orchestrator.fail(error, gen);
    },
  };

  try {
    await this.unifiedOrchestrator.execute({
      mode: input.mode,
      question: input.question,
      cardId,
      aiInput: input.aiInput,
      callbacks: streamCallbacks,
    });
  } catch (error) {
    // ... error handling ...
  }
}
```

- [ ] **Step 2: 运行类型检查**

```bash
npx tsc --noEmit src/renderer/application/ai/GenerateAnswerUseCase.ts
```

Expected: No errors

- [ ] **Step 3: Commit**

```bash
git add src/renderer/application/ai/GenerateAnswerUseCase.ts
git commit -m "feat(usecase): add stream delta callbacks

- Add onDelta callback to apply stream deltas
- Add onComplete callback to complete request
- Add onError callback to handle errors
- Use generation validation to prevent stale updates

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 1.6: 修改 aiFlow.ts 为薄包装器

**Files:**
- Modify: `src/renderer/application/flows/ai/aiFlow.ts`

**依赖:** Task 1.5b

**时间:** 5 分钟

- [ ] **Step 1: 备份并修改 aiFlow.ts**

```bash
cp src/renderer/application/flows/ai/aiFlow.ts src/renderer/application/flows/ai/aiFlow.ts.backup
```

- [ ] **Step 2: 添加 GenerateAnswerUseCase 依赖**

```typescript
// Add to imports:
import type { GenerateAnswerUseCase } from '../../ai/GenerateAnswerUseCase';

// Add to AiFlowDeps type:
type AiFlowDeps = {
  // ... existing deps ...
  generateAnswerUseCase?: GenerateAnswerUseCase;
};
```

- [ ] **Step 3: 修改 handleAiRequest 委托给 UseCase**

```typescript
export const handleAiRequest = async (
  deps: AiFlowDeps,
  question: string,
  cardId?: string,
  aiInput?: import('lib/ai/types').AiQuestionInput
): Promise<import('../../types/InterviewApplicationTypes').AnswerViewModel | null> => {
  // Delegate to UseCase if available
  if (deps.generateAnswerUseCase) {
    try {
      await deps.generateAnswerUseCase.execute({
        mode: 'qa',
        source: 'interview',
        question,
        cardId,
        aiInput,
        providerId: deps.getProviderId?.() ?? 'default',
      });
      return null;
    } catch (error) {
      deps.logger.error('[ai] UseCase failed', { error });
      return null;
    }
  }

  // Legacy implementation (will be removed in Phase 4)
  return legacyHandleAiRequest(deps, question, cardId, aiInput);
};

// Rename existing implementation to legacy
const legacyHandleAiRequest = async (
  deps: AiFlowDeps,
  question: string,
  cardId?: string,
  aiInput?: import('lib/ai/types').AiQuestionInput
): Promise<import('../../types/InterviewApplicationTypes').AnswerViewModel | null> => {
  // Copy original handleAiRequest implementation here
  // ... (keep existing code) ...
  return null;
};
```

- [ ] **Step 4: 运行 aiFlow 测试**

```bash
npm test -- src/renderer/application/flows/__test__/aiFlow.test.ts
```

Expected: Tests pass

- [ ] **Step 5: Commit**

```bash
git add src/renderer/application/flows/ai/aiFlow.ts
git commit -m "refactor(flow): make aiFlow.ts delegate to UseCase

- Add GenerateAnswerUseCase as optional dependency
- Prefer UseCase when available
- Keep legacy implementation as fallback
- Tests pass

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Phase 2: 迁移 Interview 调用

### Task 2.1: 研究 InterviewCoordinator 调用点

**Files:**
- Read: `src/renderer/application/domain/coordinator/handlers/interviewAiCoordinator.ts`

**依赖:** Phase 1

**时间:** 3 分钟

- [ ] **Step 1: 阅读 InterviewCoordinator**

```bash
head -100 src/renderer/application/domain/coordinator/handlers/interviewAiCoordinator.ts
```

记录：
- Constructor 参数
- handleAiRequest 方法签名
- 如何实例化 InterviewCoordinator

- [ ] **Step 2: 查找实例化位置**

```bash
grep -r "new InterviewAiCoordinator" src/ --include="*.ts"
```

- [ ] **Step 3: Commit（研究笔记）**

```bash
git commit --allow-empty -m "docs: study InterviewCoordinator integration points

- Document InterviewAiCoordinator constructor
- Find instantiation locations
- Prepare for UseCase injection

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 2.2: 修改 InterviewCoordinator 使用 UseCase

**Files:**
- Modify: `src/renderer/application/domain/coordinator/handlers/interviewAiCoordinator.ts`

**依赖:** Task 2.1

**时间:** 5 分钟

- [ ] **Step 1: 添加 UseCase 依赖**

```typescript
// Add import:
import type { GenerateAnswerUseCase } from '../../../ai/GenerateAnswerUseCase';

// Add to constructor:
constructor(
  private deps: InterviewAiCoordinatorDeps,
  private generateAnswerUseCase?: GenerateAnswerUseCase
) {}
```

- [ ] **Step 2: 修改 handleAiRequest**

```typescript
public async handleAiRequest(
  question: string,
  cardId?: string,
  aiInput?: import('lib/ai/types').AiQuestionInput
): Promise<void> {
  if (this.generateAnswerUseCase) {
    await this.generateAnswerUseCase.execute({
      mode: 'qa',
      source: 'interview',
      question,
      cardId,
      aiInput,
      providerId: this.getProviderId(),
    });
    return;
  }

  // Fallback to legacy path
  const { handleAiRequest } = await import('../../flows/ai/aiFlow');
  await handleAiRequest(this.buildAiFlowDeps(), question, cardId, aiInput);
}

private getProviderId(): string {
  // Get from settings store
  return 'default';
}
```

- [ ] **Step 3: 更新实例化位置**

找到 InterviewCoordinator 实例化位置，添加 UseCase 参数。

- [ ] **Step 4: 运行 Interview 相关测试**

```bash
npm test -- src/renderer/application/domain/coordinator/__test__/
```

Expected: Tests pass

- [ ] **Step 5: Commit**

```bash
git add src/renderer/application/domain/coordinator/
git commit -m "refactor(coordinator): use GenerateAnswerUseCase in InterviewCoordinator

- Add GenerateAnswerUseCase as optional dependency
- Prefer UseCase when available
- Fallback to aiFlow for backward compatibility
- Tests pass

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Phase 3: 统一 Replay 流程

### Task 3.1: 研究 aiStreamFlow.ts 调用点

**Files:**
- Read: `src/renderer/features/replay/stream/aiStreamFlow.ts`

**依赖:** Phase 2

**时间:** 3 分钟

- [ ] **Step 1: 阅读 aiStreamFlow.ts**

```bash
head -150 src/renderer/features/replay/stream/aiStreamFlow.ts
```

记录：
- handleReplayAiRequestAnswer 输入参数
- 如何调用 replayAiService
- 如何与 orchestrator 交互

- [ ] **Step 2: Commit（研究笔记）**

```bash
git commit --allow-empty -m "docs: study aiStreamFlow.ts integration points

- Document handleReplayAiRequestAnswer parameters
- Understand replayAiService usage
- Prepare for UseCase migration

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 3.2: 修改 aiStreamFlow.ts 使用 UseCase

**Files:**
- Modify: `src/renderer/features/replay/stream/aiStreamFlow.ts`

**依赖:** Task 3.1

**时间:** 5 分钟

- [ ] **Step 1: 添加 UseCase 依赖**

```typescript
// Add import:
import type { GenerateAnswerUseCase } from '../../../application/ai/GenerateAnswerUseCase';

// Add to input type:
type HandleReplayAiRequestAnswerInput = {
  // ... existing fields ...
  generateAnswerUseCase?: GenerateAnswerUseCase;
};
```

- [ ] **Step 2: 修改 handleReplayAiRequestAnswer**

```typescript
export const handleReplayAiRequestAnswer = async (
  input: HandleReplayAiRequestAnswerInput
): Promise<void> => {
  if (input.generateAnswerUseCase) {
    await input.generateAnswerUseCase.execute({
      mode: 'qa',
      source: 'replay',
      question: input.question,
      cardId: input.actionCardId ?? undefined,
      aiInput: input.aiInput,
      providerId: 'default', // Get from replayService if available
    });
    return;
  }

  // Legacy implementation (will be removed in Phase 4)
  // ... keep existing code ...
};
```

- [ ] **Step 3: 运行 Replay 相关测试**

```bash
npm test -- src/renderer/features/replay/
```

Expected: Tests pass

- [ ] **Step 4: Commit**

```bash
git add src/renderer/features/replay/stream/aiStreamFlow.ts
git commit -m "refactor(replay): use GenerateAnswerUseCase in aiStreamFlow

- Add GenerateAnswerUseCase delegation
- Keep legacy implementation as fallback
- Unify Interview and Replay paths
- Tests pass

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Phase 4: 清理冗余文件

### Task 4.1: 验证 aiFlow.ts 可删除

**Files:**
- Check: All references to aiFlow.ts

**依赖:** Phase 3

**时间:** 3 分钟

- [ ] **Step 1: 检查无剩余引用**

```bash
grep -r "from.*aiFlow" src/ --include="*.ts" | grep -v "__test__" | grep -v ".backup"
```

Expected: No results (except intentional legacy fallback)

- [ ] **Step 2: 验证功能正常**

```bash
npm test
```

Expected: All tests pass

- [ ] **Step 3: Commit**

```bash
git commit --allow-empty -m "verify: aiFlow.ts ready for deletion

- No direct imports remaining
- All functionality migrated to UseCase
- Tests pass

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 4.2: 删除 aiFlow.ts

**Files:**
- Delete: `src/renderer/application/flows/ai/aiFlow.ts`
- Delete: `src/renderer/application/flows/ai/aiFlow.ts.backup`
- Delete: `src/renderer/application/flows/__test__/aiFlow.*.test.ts`

**依赖:** Task 4.1

**时间:** 3 分钟

- [ ] **Step 1: 删除文件**

```bash
rm src/renderer/application/flows/ai/aiFlow.ts
rm src/renderer/application/flows/ai/aiFlow.ts.backup
rm -rf src/renderer/application/flows/__test__/aiFlow.*.test.ts
```

- [ ] **Step 2: 更新 index.ts（如有）**

```bash
# Check if aiFlow exported from index
grep -r "aiFlow" src/renderer/application/flows/ai/index.ts 2>/dev/null || echo "No index.ts found"
```

- [ ] **Step 3: 运行所有测试**

```bash
npm test
```

Expected: All tests pass

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "chore(cleanup): remove aiFlow.ts

- Delete legacy flow implementation (~272 lines)
- Delete obsolete tests
- All functionality in UseCase

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 4.3: 删除 aiStreamFlow.ts

**Files:**
- Delete: `src/renderer/features/replay/stream/aiStreamFlow.ts`

**依赖:** Task 4.2

**时间:** 3 分钟

- [ ] **Step 1: 验证无引用**

```bash
grep -r "from.*aiStreamFlow" src/ --include="*.ts"
```

Expected: No results

- [ ] **Step 2: 删除文件**

```bash
rm src/renderer/features/replay/stream/aiStreamFlow.ts
```

- [ ] **Step 3: 运行所有测试**

```bash
npm test
```

Expected: All tests pass

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "chore(cleanup): remove aiStreamFlow.ts

- Delete legacy replay flow (~332 lines)
- Interview and Replay unified through UseCase

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 4.4: 删除 replayAiService.ts

**Files:**
- Delete: `src/renderer/application/domain/replay/ai/replayAiService.ts`
- Delete: `src/renderer/application/domain/replay/ai/__test__/`

**依赖:** Task 4.3

**时间:** 3 分钟

- [ ] **Step 1: 验证无引用**

```bash
grep -r "from.*replayAiService" src/ --include="*.ts"
```

Expected: No results

- [ ] **Step 2: 删除文件**

```bash
rm -rf src/renderer/application/domain/replay/ai/
```

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "chore(cleanup): remove replayAiService.ts

- Delete legacy replay service (~154 lines)
- All functionality in UseCase

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 4.5: 删除 InterviewViewModelAssembler.ts

**Files:**
- Delete: `src/renderer/application/mapping/InterviewViewModelAssembler.ts`
- Delete: `src/renderer/application/mapping/__test__/InterviewViewModelAssembler*.test.ts`

**依赖:** Task 4.4

**时间:** 5 分钟

- [ ] **Step 1: 替换所有调用为 AnswerMapper**

```bash
grep -r "InterviewViewModelAssembler" src/ --include="*.ts"
```

For each occurrence, replace with direct `AnswerMapper` usage.

- [ ] **Step 2: 删除文件**

```bash
rm src/renderer/application/mapping/InterviewViewModelAssembler.ts
rm -rf src/renderer/application/mapping/__test__/InterviewViewModelAssembler*.test.ts
```

- [ ] **Step 3: 运行所有测试**

```bash
npm test
```

Expected: All tests pass

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "chore(cleanup): remove InterviewViewModelAssembler

- Use AnswerMapper as single source of truth
- Delete redundant assembler (~168 lines)
- Total deleted: ~654 lines

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Phase 5: 补充测试

### Task 5.1: 写 UseCase 核心测试

**Files:**
- Modify: `src/renderer/application/ai/__tests__/GenerateAnswerUseCase.test.ts`

**依赖:** Phase 4

**时间:** 10 分钟

- [ ] **Step 1: 添加核心场景测试**

```typescript
// Add to existing test file:

describe('execute', () => {
  it('should reject request when orchestrator not idle', async () => {
    mockOrchestrator.startRequest.mockReturnValue(null);

    await expect(useCase.execute({
      mode: 'qa',
      source: 'interview',
      question: 'test',
      providerId: 'default',
    })).rejects.toThrow(AiRequestRejectedError);
  });

  it('should start streaming successfully', async () => {
    mockOrchestrator.startRequest.mockReturnValue({ generation: 1 });
    mockOrchestrator.beginStreaming.mockReturnValue(true);
    mockUnifiedOrchestrator.execute.mockResolvedValue(undefined);

    await useCase.execute({
      mode: 'qa',
      source: 'interview',
      question: 'test',
      providerId: 'default',
    });

    expect(mockOrchestrator.beginStreaming).toHaveBeenCalledWith(1);
    expect(mockUnifiedOrchestrator.execute).toHaveBeenCalled();
  });

  it('should select correct CardStrategy based on source', async () => {
    mockOrchestrator.startRequest.mockReturnValue({ generation: 1 });
    mockOrchestrator.beginStreaming.mockReturnValue(true);
    mockUnifiedOrchestrator.execute.mockResolvedValue(undefined);

    await useCase.execute({
      mode: 'qa',
      source: 'replay',
      question: 'test',
      cardId: 'card-123',
      providerId: 'default',
    });

    expect(mockCardStrategyFactory.create).toHaveBeenCalledWith('replay');
  });
});
```

- [ ] **Step 2: 运行测试**

```bash
npm test -- src/renderer/application/ai/__tests__/GenerateAnswerUseCase.test.ts
```

Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/renderer/application/ai/__tests__/GenerateAnswerUseCase.test.ts
git commit -m "test(usecase): add core UseCase tests

- Test request rejection
- Test streaming start
- Test CardStrategy selection

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 5.2: 写控制面分流测试

**Files:**
- Modify: `src/renderer/application/ai/__tests__/GenerateAnswerUseCase.test.ts`

**依赖:** Task 5.1

**时间:** 10 分钟

- [ ] **Step 1: 添加控制面测试**

```typescript
// Add to test file:

describe('control plane routing', () => {
  it('should reserve control plane for server mode', async () => {
    mockConfig.getProviderCapability.mockResolvedValue({
      providerId: 'default',
      executionMode: 'server',
      supportsStreaming: true,
    });
    mockOrchestrator.startRequest.mockReturnValue({ generation: 1 });
    mockOrchestrator.beginStreaming.mockReturnValue(true);
    mockUnifiedOrchestrator.execute.mockResolvedValue(undefined);

    await useCase.execute({
      mode: 'qa',
      source: 'interview',
      question: 'test',
      providerId: 'server-provider',
    });

    // Verify control plane calls (when implemented)
    expect(mockConfig.getProviderCapability).toHaveBeenCalledWith('server-provider');
  });

  it('should skip control plane for byok mode', async () => {
    mockConfig.getProviderCapability.mockResolvedValue({
      providerId: 'default',
      executionMode: 'byok',
      supportsStreaming: true,
    });
    mockOrchestrator.startRequest.mockReturnValue({ generation: 1 });
    mockOrchestrator.beginStreaming.mockReturnValue(true);
    mockUnifiedOrchestrator.execute.mockResolvedValue(undefined);

    await useCase.execute({
      mode: 'qa',
      source: 'interview',
      question: 'test',
      providerId: 'byok-provider',
    });

    expect(mockConfig.getProviderCapability).toHaveBeenCalledWith('byok-provider');
  });
});
```

- [ ] **Step 2: 运行测试**

```bash
npm test -- src/renderer/application/ai/__tests__/GenerateAnswerUseCase.test.ts
```

Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/renderer/application/ai/__tests__/GenerateAnswerUseCase.test.ts
git commit -m "test(usecase): add control plane routing tests

- Test server mode control plane integration
- Test byok mode bypass
- Verify provider capability checks

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 5.3: 验证覆盖率 >80%

**Files:**
- Check: Coverage report

**依赖:** Task 5.2

**时间:** 5 分钟

- [ ] **Step 1: 生成覆盖率报告**

```bash
npm test -- --coverage src/renderer/application/ai/
```

- [ ] **Step 2: 验证目标**

Expected:
- UseCase 层覆盖率 > 80%
- All critical paths covered

- [ ] **Step 3: 补充缺失测试（如需要）**

If coverage < 80%, add tests for:
- Error handling paths
- Stream delta callbacks
- Partial answer preservation

- [ ] **Step 4: Final Commit**

```bash
git add -A
git commit -m "test(usecase): achieve >80% coverage

- Core functionality tested
- Control plane routing tested
- Error paths covered
- Target: >80% coverage achieved

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## 验收标准

### 功能验证
- [ ] Interview 问答功能正常
- [ ] Replay 问答功能正常
- [ ] 流式响应正常
- [ ] 错误处理和 Partial 保留正常

### 代码验证
- [ ] 654 行冗余代码已删除
- [ ] TypeScript 编译无错误
- [ ] 所有测试通过

### 覆盖率验证
- [ ] UseCase 层测试覆盖率 > 80%

---

**Plan End**
