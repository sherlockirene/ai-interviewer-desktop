# AI请求并发与生命周期管理 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 重构AI请求架构，实现卡片级并发隔离和生命周期管理

**Architecture:** 
- GenerateAnswerUseCase 改为无状态单例模式，orchestrator通过execute参数传入
- useInterviewReplayState 使用Map管理每个卡片的orchestrator实例
- AiAnswerOrchestrator 使用generation机制确保回调路由正确

**Tech Stack:** TypeScript, React Hooks, Vitest, TDD

---

## Phase 1: GenerateAnswerUseCase重构（TDD）

**目标：** 重构UseCase为无状态单例，orchestrator从execute传入，添加requestIdCounter

### Task 1.1: 创建架构测试文件

**Files:**
- Create: `src/renderer/application/ai/__tests__/GenerateAnswerUseCase.architecture.test.ts`

**Steps:**

- [ ] **Step 1: 创建架构测试骨架**

```typescript
// src/renderer/application/ai/__tests__/GenerateAnswerUseCase.architecture.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GenerateAnswerUseCase } from '../GenerateAnswerUseCase';
import type { AiAnswerOrchestrator } from '../../../domain/ai/AiAnswerOrchestrator';
import type { UnifiedAiRequestOrchestrator } from '../../flows/ai/aiRequestExecution';
import type { LoggerPort } from '../../../domain/ports/logger';
import type { NotificationPort } from '../../../domain/ports/notification';
import type { ConfigPort } from '../../../domain/ports/config';
import type { PromptBuilder } from '../promptBuilder';
import type { CardStrategyFactory, CardStrategy } from '../CardStrategyFactory';

describe('GenerateAnswerUseCase Architecture Refactor - Phase 1', () => {
  // Mock dependencies
  const createMockDeps = () => ({
    unifiedOrchestrator: { execute: vi.fn().mockResolvedValue(undefined) },
    logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
    notifier: { showError: vi.fn(), showWarning: vi.fn(), showInfo: vi.fn() },
    config: { getProviderCapability: vi.fn().mockResolvedValue({ providerId: 'test', executionMode: 'byok', supportsStreaming: true }) },
    promptBuilder: { build: vi.fn().mockReturnValue({ prompt: 'test', context: {} }) },
    cardStrategyFactory: { create: vi.fn().mockReturnValue({ resolveCardId: vi.fn().mockResolvedValue('card-1'), saveAnswer: vi.fn().mockResolvedValue(undefined) }) },
  });

  let mockDeps: ReturnType<typeof createMockDeps>;

  beforeEach(() => {
    mockDeps = createMockDeps();
    vi.clearAllMocks();
  });

  describe('Constructor Architecture', () => {
    it('should have correct constructor signature without orchestrator', () => {
      // After refactor, constructor should NOT accept orchestrator
      expect(() => {
        new GenerateAnswerUseCase(
          mockDeps.unifiedOrchestrator,
          mockDeps.logger,
          mockDeps.notifier,
          mockDeps.config,
          mockDeps.promptBuilder,
          mockDeps.cardStrategyFactory
        );
      }).not.toThrow();
    });
  });
});
```

- [ ] **Step 2: 运行测试确保当前失败**

Run: `pnpm test --run -- "GenerateAnswerUseCase.architecture"`
Expected: FAIL - "Cannot read properties of undefined"

- [ ] **Step 3: Commit测试文件**

```bash
git add src/renderer/application/ai/__tests__/GenerateAnswerUseCase.architecture.test.ts
git commit -m "test: add Phase 1 architecture tests (failing)"
```

### Task 1.2: 重构GenerateAnswerUseCase构造函数

**Files:**
- Modify: `src/renderer/application/ai/GenerateAnswerUseCase.ts:43-52`

**Steps:**

- [ ] **Step 1: 修改构造函数签名**

```typescript
// 重构前
export class GenerateAnswerUseCase {
  constructor(
    private orchestrator: AiAnswerOrchestrator | null,
    private unifiedOrchestrator: UnifiedAiRequestOrchestrator,
    private logger: LoggerPort,
    private notifier: NotificationPort,
    private config: ConfigPort,
    private promptBuilder: PromptBuilder,
    private cardStrategyFactory: CardStrategyFactory
  ) {}
}

// 重构后
export class GenerateAnswerUseCase {
  private requestIdCounter = 0;

  constructor(
    private unifiedOrchestrator: UnifiedAiRequestOrchestrator,
    private logger: LoggerPort,
    private notifier: NotificationPort,
    private config: ConfigPort,
    private promptBuilder: PromptBuilder,
    private cardStrategyFactory: CardStrategyFactory
  ) {}
```

- [ ] **Step 2: 运行架构测试**

Run: `pnpm test --run -- "GenerateAnswerUseCase.architecture"`
Expected: PASS - 构造函数测试通过

- [ ] **Step 3: Commit构造函数重构**

```bash
git add src/renderer/application/ai/GenerateAnswerUseCase.ts
git commit -m "refactor: remove orchestrator from GenerateAnswerUseCase constructor, add requestIdCounter"
```

### Task 1.3: 添加execute输入参数测试

**Files:**
- Modify: `src/renderer/application/ai/__tests__/GenerateAnswerUseCase.architecture.test.ts`

**Steps:**

- [ ] **Step 1: 添加execute输入参数测试**

```typescript
// 在describe('Constructor Architecture', ...)之后添加

describe('execute() Input Architecture', () => {
  it('should accept orchestrator as execute input parameter', async () => {
    const useCase = new GenerateAnswerUseCase(
      mockDeps.unifiedOrchestrator,
      mockDeps.logger,
      mockDeps.notifier,
      mockDeps.config,
      mockDeps.promptBuilder,
      mockDeps.cardStrategyFactory
    );

    const mockOrchestrator = {
      startRequest: vi.fn().mockReturnValue({ generation: 1 }),
      beginStreaming: vi.fn().mockReturnValue(true),
      getState: vi.fn().mockReturnValue({ status: 'completed', generation: 1 }),
      isCurrentGeneration: vi.fn().mockReturnValue(true),
      complete: vi.fn().mockReturnValue(true),
    } as unknown as AiAnswerOrchestrator;

    await useCase.execute({
      mode: 'qa',
      source: 'replay',
      question: 'test question',
      cardId: 'card-1',
      providerId: 'test-provider',
      orchestrator: mockOrchestrator,
    });

    expect(mockOrchestrator.startRequest).toHaveBeenCalledWith('test question', 'card-1');
  });

  it('should fail if orchestrator not provided in execute input', async () => {
    const useCase = new GenerateAnswerUseCase(
      mockDeps.unifiedOrchestrator,
      mockDeps.logger,
      mockDeps.notifier,
      mockDeps.config,
      mockDeps.promptBuilder,
      mockDeps.cardStrategyFactory
    );

    await expect(useCase.execute({
      mode: 'qa',
      source: 'replay',
      question: 'test',
      providerId: 'test',
      // orchestrator: NOT PROVIDED
    })).rejects.toThrow('orchestrator is required in execute input');
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm test --run -- "execute\\(\\) Input"`
Expected: FAIL - "orchestrator is required in execute input" not thrown

- [ ] **Step 3: Commit测试**

```bash
git add src/renderer/application/ai/__tests__/GenerateAnswerUseCase.architecture.test.ts
git commit -m "test: add execute input parameter tests (failing)"
```

### Task 1.4: 实现execute方法使用input.orchestrator

**Files:**
- Modify: `src/renderer/application/ai/GenerateAnswerUseCase.ts:122-128`
- Modify: `src/renderer/application/ai/GenerateAnswerUseCase.ts:11-28` (GenerateAnswerInput类型)

**Steps:**

- [ ] **Step 1: 修改GenerateAnswerInput类型，使orchestrator为required**

```typescript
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
  orchestrator: AiAnswerOrchestrator; // ✅ Required: orchestrator from input
}
```

- [ ] **Step 2: 修改execute方法**

```typescript
async execute(input: GenerateAnswerInput): Promise<void> {
  // orchestrator MUST be provided via input (no fallback to constructor)
  const orchestrator = input.orchestrator;
  if (!orchestrator) {
    this.logger.warn('execute.failed', { reason: 'no_orchestrator_provided_in_input' });
    throw new Error('orchestrator is required in execute input');
  }

  // Generate requestId (simple incrementing counter per spec section 2.2)
  this.requestIdCounter += 1;
  const requestId = String(this.requestIdCounter);

  // ... rest of the method
}
```

- [ ] **Step 3: 更新unifiedInput使用requestId**

```typescript
const unifiedInput: UnifiedAiRequestInput = {
  // ... other fields
  requestId: requestId, // ✅ Use generated requestId
};
```

- [ ] **Step 4: 运行测试**

Run: `pnpm test --run -- "execute\\(\\) Input"`
Expected: PASS

- [ ] **Step 5: Commit实现**

```bash
git add src/renderer/application/ai/GenerateAnswerUseCase.ts
git commit -m "refactor: use orchestrator from execute input, add requestId generation"
```

### Task 1.5: 添加requestIdCounter测试

**Files:**
- Modify: `src/renderer/application/ai/__tests__/GenerateAnswerUseCase.architecture.test.ts`

**Steps:**

- [ ] **Step 1: 添加requestId递增测试**

```typescript
describe('requestIdCounter Architecture', () => {
  it('should auto-generate incrementing requestId for each execute call', async () => {
    const capturedRequestIds: string[] = [];
    mockDeps.cardStrategyFactory.create = vi.fn().mockReturnValue({
      resolveCardId: vi.fn().mockImplementation((unifiedInput: { requestId?: string }) => {
        if (unifiedInput.requestId) capturedRequestIds.push(unifiedInput.requestId);
        return Promise.resolve('card-1');
      }),
      saveAnswer: vi.fn().mockResolvedValue(undefined),
    });

    const useCase = new GenerateAnswerUseCase(
      mockDeps.unifiedOrchestrator,
      mockDeps.logger,
      mockDeps.notifier,
      mockDeps.config,
      mockDeps.promptBuilder,
      mockDeps.cardStrategyFactory
    );

    const mockOrchestrator = {
      startRequest: vi.fn().mockReturnValue({ generation: 1 }),
      beginStreaming: vi.fn().mockReturnValue(true),
      getState: vi.fn().mockReturnValue({ status: 'completed', generation: 1 }),
      isCurrentGeneration: vi.fn().mockReturnValue(true),
      complete: vi.fn().mockReturnValue(true),
    } as unknown as AiAnswerOrchestrator;

    // Execute 3 times
    await useCase.execute({ mode: 'qa', source: 'replay', question: 'q1', providerId: 'test', orchestrator: mockOrchestrator });
    await useCase.execute({ mode: 'qa', source: 'replay', question: 'q2', providerId: 'test', orchestrator: mockOrchestrator });
    await useCase.execute({ mode: 'qa', source: 'replay', question: 'q3', providerId: 'test', orchestrator: mockOrchestrator });

    // Verify incrementing (simple counter format: "1", "2", "3")
    expect(capturedRequestIds.length).toBe(3);
    expect(capturedRequestIds[0]).toBe('1');
    expect(capturedRequestIds[1]).toBe('2');
    expect(capturedRequestIds[2]).toBe('3');
  });
});
```

- [ ] **Step 2: 运行测试**

Run: `pnpm test --run -- "requestIdCounter"`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/renderer/application/ai/__tests__/GenerateAnswerUseCase.architecture.test.ts
git commit -m "test: add requestIdCounter architecture tests"
```

### Task 1.6: 更新现有测试以使用新架构

**Files:**
- Modify: `src/renderer/application/ai/__tests__/GenerateAnswerUseCase.test.ts:91-99` (beforeEach)

**Steps:**

- [ ] **Step 1: 更新构造函数调用**

```typescript
beforeEach(() => {
  mockOrchestrator = createMockOrchestrator();
  mockUnifiedOrchestrator = createMockUnifiedOrchestrator();
  mockLogger = createMockLogger();
  mockConfig = createMockConfig();
  mockCardStrategy = createMockCardStrategy();
  mockCardStrategyFactory = createMockCardStrategyFactory(mockCardStrategy);

  // New constructor signature: no orchestrator in constructor
  useCase = new GenerateAnswerUseCase(
    mockUnifiedOrchestrator,
    mockLogger,
    {} as NotificationPort,
    mockConfig,
    {} as PromptBuilder,
    mockCardStrategyFactory
  );
});
```

- [ ] **Step 2: 更新所有execute调用添加orchestrator**

Update all input objects in tests to include:
```typescript
const input: GenerateAnswerInput = {
  mode: 'qa',
  source: 'interview',
  question: 'Test',
  providerId: 'test-provider',
  orchestrator: mockOrchestrator, // Add this line to all execute calls
};
```

- [ ] **Step 3: 运行所有UseCase测试**

Run: `pnpm test --run -- "GenerateAnswerUseCase"`
Expected: ALL PASS

- [ ] **Step 4: Commit**

```bash
git add src/renderer/application/ai/__tests__/GenerateAnswerUseCase.test.ts
git commit -m "test: update existing tests for new constructor signature"
```

### Task 1.7: Phase 1完成检查

- [ ] **Step 1: 运行Phase 1所有测试**

Run: `pnpm test --run -- "GenerateAnswerUseCase"`
Expected: ALL PASS (31 tests)

- [ ] **Step 2: 验证TypeScript编译**

Run: `pnpm run typecheck`
Expected: No errors

- [ ] **Step 3: Phase 1总结Commit**

```bash
git commit -m "feat: Phase 1 complete - GenerateAnswerUseCase architecture refactor

- Remove orchestrator from constructor
- Add orchestrator as required execute input parameter
- Add requestIdCounter instance variable
- Generate incrementing requestId per execute call
- All tests passing"
```

---

## Phase 2: useInterviewReplayState适配（TDD）

**目标：** 在Hook层实现orchestrator Map管理，确保每个卡片有独立orchestrator

### Task 2.1: 创建Hook并发测试文件

**Files:**
- Create: `src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.concurrent.test.tsx`

**Steps:**

- [ ] **Step 1: 创建并发测试骨架**

```typescript
import { describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useInterviewReplayState } from '../useInterviewReplayState';
import { AiAnswerOrchestrator } from '../../../../domain/ai/AiAnswerOrchestrator';

describe('useInterviewReplayState Concurrent - Phase 2', () => {
  it('should maintain independent orchestrators for different cards', () => {
    const { result } = renderHook(() => useInterviewReplayState({
      replayService: {} as any,
      initialViewState: { selectedSessionId: 'session-1', cards: [] },
    }));

    const orchA = result.current.getOrchestratorForCard('card-A');
    const orchB = result.current.getOrchestratorForCard('card-B');

    expect(orchA).not.toBe(orchB);
    expect(orchA).toBeInstanceOf(AiAnswerOrchestrator);
    expect(orchB).toBeInstanceOf(AiAnswerOrchestrator);
  });

  it('should return same orchestrator for same cardId', () => {
    const { result } = renderHook(() => useInterviewReplayState({
      replayService: {} as any,
      initialViewState: { selectedSessionId: 'session-1', cards: [] },
    }));

    const orch1 = result.current.getOrchestratorForCard('card-A');
    const orch2 = result.current.getOrchestratorForCard('card-A');

    expect(orch1).toBe(orch2);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm test --run -- "useInterviewReplayState Concurrent"`
Expected: FAIL - "getOrchestratorForCard is not a function"

- [ ] **Step 3: Commit**

```bash
git add src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.concurrent.test.tsx
git commit -m "test: add Phase 2 concurrent tests (failing)"
```

### Task 2.2: 实现getOrchestratorForCard

**Files:**
- Modify: `src/renderer/features/replay/hooks/useInterviewReplayState.ts`

**Steps:**

- [ ] **Step 1: 添加orchestrator Map和getOrchestratorForCard**

```typescript
// Add to imports at top of file
import { useRef, useCallback, useMemo } from 'react';
import { AiAnswerOrchestrator } from '../../../domain/ai/AiAnswerOrchestrator';

// In useInterviewReplayState hook, add:

// Store orchestrators in a ref to maintain instance stability
const orchestratorsRef = useRef<Map<string, AiAnswerOrchestrator>>(new Map());

// Get or create orchestrator for a card
const getOrchestratorForCard = useCallback((cardId: string): AiAnswerOrchestrator => {
  const existing = orchestratorsRef.current.get(cardId);
  if (existing) {
    return existing;
  }
  const orchestrator = new AiAnswerOrchestrator();
  orchestratorsRef.current.set(cardId, orchestrator);
  return orchestrator;
}, []);

// Return in hook result
return {
  // ... other returns
  getOrchestratorForCard,
};
```

**Note:** This Map will accumulate orchestrators for deleted cards. Consider cleanup when cards are removed (future enhancement).

- [ ] **Step 2: 运行测试**

Run: `pnpm test --run -- "useInterviewReplayState Concurrent"`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/renderer/features/replay/hooks/useInterviewReplayState.ts
git commit -m "feat: add orchestrator Map and getOrchestratorForCard"
```

### Task 2.3: 修改UseCase创建位置（组件级别单例）

**Files:**
- Modify: `src/renderer/features/replay/hooks/useInterviewReplayState.ts:352-364`

**Context:** The `unifiedOrchestrator` is created earlier in the hook from the `aiFacade` dependency. It's passed to `onOverlayAction` callback and used for creating the UseCase.

**Steps:**

- [ ] **Step 1: 将UseCase创建移到useMemo**

```typescript
// Move from onOverlayAction to component level useMemo
const generateAnswerUseCase = useMemo(() => {
  if (!unifiedOrchestrator) return undefined;
  
  return new GenerateAnswerUseCase(
    unifiedOrchestrator,
    loggerPort,
    notifierPort,
    configPort,
    promptBuilder,
    cardStrategyFactory
  );
}, [unifiedOrchestrator, loggerPort, notifierPort, configPort, promptBuilder, cardStrategyFactory]);
```

- [ ] **Step 2: 更新onOverlayAction使用组件级别的useCase**

Remove the local useCase creation in onOverlayAction, use the one from useMemo.

- [ ] **Step 3: 运行Hook测试**

Run: `pnpm test --run -- "useInterviewReplayState"`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/renderer/features/replay/hooks/useInterviewReplayState.ts
git commit -m "refactor: move UseCase creation to component level (singleton)"
```

### Task 2.4: 修改onOverlayAction传递orchestrator

**Files:**
- Modify: `src/renderer/features/replay/hooks/useInterviewReplayState.ts` (onOverlayAction)

**Steps:**

- [ ] **Step 1: 在onOverlayAction中获取orchestrator并传递**

```typescript
const onOverlayAction = useCallback((action: InterviewUserAction) => {
  // ... existing code ...
  
  // For AI_REQUEST_ANSWER action
  if (action.type === 'AI_REQUEST_ANSWER') {
    const targetCardId = action.cardId || activeCardId;
    if (!targetCardId) return;
    
    // Get orchestrator for this specific card
    const orchestrator = getOrchestratorForCard(targetCardId);
    
    // Call UseCase with orchestrator in input
    generateAnswerUseCase?.execute({
      mode: 'qa',
      source: 'replay',
      question: action.question,
      cardId: targetCardId,
      providerId: 'default',
      orchestrator, // ✅ Pass orchestrator here
      aiInput: action.aiInput,
    });
  }
  
  // ... rest of handler
}, [activeCardId, generateAnswerUseCase, getOrchestratorForCard, /* other deps */]);
```

- [ ] **Step 2: 运行所有Hook测试**

Run: `pnpm test --run -- "useInterviewReplayState"`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/renderer/features/replay/hooks/useInterviewReplayState.ts
git commit -m "feat: pass orchestrator via execute input in onOverlayAction"
```

### Task 2.5: Phase 2完成检查

- [ ] **Step 1: 运行Phase 2所有测试**

Run: `pnpm test --run -- "useInterviewReplayState.concurrent"`
Expected: ALL PASS

- [ ] **Step 2: TypeScript检查**

Run: `pnpm run typecheck`
Expected: No errors

- [ ] **Step 3: Commit**

```bash
git commit -m "feat: Phase 2 complete - useInterviewReplayState concurrent support

- Add orchestrator Map keyed by cardId
- Implement getOrchestratorForCard helper
- Move UseCase creation to component level
- Pass orchestrator via execute input parameter"
```

---

## Phase 3: Interview层调用适配

**目标：** 更新Interview层UseCase调用以使用新架构

### Task 3.1: 更新coordinatorOrchestration

**Files:**
- Modify: `src/renderer/application/domain/coordinator/core/coordinatorOrchestration.ts:197-205`

**Steps:**

- [ ] **Step 1: 修改UseCase构造函数调用**

```typescript
// Before (old signature)
const generateAnswerUseCase = new GenerateAnswerUseCase(
  aiAnswerOrchestrator,
  unifiedOrchestrator,
  loggerPort,
  notifierPort,
  configPort,
  promptBuilder,
  cardStrategyFactory
);

// After (new signature)
const generateAnswerUseCase = new GenerateAnswerUseCase(
  unifiedOrchestrator,
  loggerPort,
  notifierPort,
  configPort,
  promptBuilder,
  cardStrategyFactory
);
```

- [ ] **Step 2: Commit**

```bash
git add src/renderer/application/domain/coordinator/core/coordinatorOrchestration.ts
git commit -m "refactor: update Interview layer UseCase constructor call"
```

### Task 3.2: 更新interviewAiCoordinator传递orchestrator

**Files:**
- Modify: `src/renderer/application/domain/coordinator/handlers/interviewAiCoordinator.ts:156-169`

**Context:** The `interviewAiCoordinator` class receives `orchestrator` via constructor injection from `AiCoordinatorDeps` interface. This is a single orchestrator instance used for the Interview feature (single active card mode), different from Replay's Map-based approach.

```typescript
// From AiCoordinatorDeps (constructor parameter)
export type AiCoordinatorDeps = {
  // ... other deps
  orchestrator: AiAnswerOrchestrator; // Injected via constructor
  generateAnswerUseCase: GenerateAnswerUseCase;
};
```

**Steps:**

- [ ] **Step 1: 修改execute调用添加orchestrator**

```typescript
public async handleAiRequest(
  question: string,
  cardId?: string,
  aiInput?: AiQuestionInput
): Promise<void> {
  await this.generateAnswerUseCase.execute({
    mode: 'qa',
    source: 'interview',
    question,
    cardId,
    aiInput,
    providerId: this.getProviderId(),
    orchestrator: this.orchestrator, // ✅ Pass orchestrator here (from class property)
  });
}
```

- [ ] **Step 2: 运行Interview相关测试**

Run: `pnpm test --run -- "interviewAiCoordinator"`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/renderer/application/domain/coordinator/handlers/interviewAiCoordinator.ts
git commit -m "feat: pass orchestrator via execute input in Interview layer"
```

### Task 3.3: 更新Interview层测试

**Files:**
- Check/Create: Tests for `interviewAiCoordinator`

**Context:** If `interviewAiCoordinator.test.ts` exists, update mock expectations. If not, this task can be skipped (no existing tests to break).

**Steps:**

- [ ] **Step 1: 检查测试文件是否存在**

Check if file exists: `src/renderer/application/domain/coordinator/handlers/__tests__/interviewAiCoordinator.test.ts`

- [ ] **Step 2: 如果存在，更新测试文件**

Update mock expectations for `generateAnswerUseCase.execute`:

```typescript
// Verify execute was called with orchestrator parameter
expect(mockGenerateAnswerUseCase.execute).toHaveBeenCalledWith(
  expect.objectContaining({
    mode: 'qa',
    source: 'interview',
    orchestrator: expect.any(Object),
  })
);
```

- [ ] **Step 3: 运行Interview层测试**

Run: `pnpm test --run -- "interviewAiCoordinator|InterviewAiCoordinator"`
Expected: ALL PASS (or skip if no tests exist)

- [ ] **Step 4: Commit (if tests were updated)**

```bash
git add <test-file-path>
git commit -m "test: update Interview layer tests for new execute signature"
```

### Task 3.4: Phase 3完成检查

- [ ] **Step 1: TypeScript检查**

Run: `pnpm run typecheck`
Expected: No errors

- [ ] **Step 2: 运行所有相关测试**

Run: `pnpm test --run -- "GenerateAnswerUseCase|AiAnswerOrchestrator"`
Expected: ALL PASS

- [ ] **Step 3: Commit**

```bash
git commit -m "feat: Phase 3 complete - Interview layer migration

- Update coordinatorOrchestration to use new constructor
- Update interviewAiCoordinator to pass orchestrator via execute"
```

---

## Phase 4: 集成测试与验证

**目标：** 确保所有组件协同工作，并发场景正确

### Task 4.1: 运行完整测试套件

**Steps:**

- [ ] **Step 1: 运行所有AI相关测试**

Run: `pnpm test --run -- "GenerateAnswerUseCase|AiAnswerOrchestrator|useInterviewReplayState"`
Expected: ALL PASS

- [ ] **Step 2: TypeScript编译检查**

Run: `pnpm run typecheck`
Expected: No errors

- [ ] **Step 3: 如果有失败，修复问题**

Debug any failing tests and fix issues.

- [ ] **Step 4: Commit**

```bash
git commit -m "test: all tests passing after architecture refactor"
```

### Task 4.2: 最终验证

- [ ] **Step 1: 确认架构符合规范**

Verify:
- [ ] GenerateAnswerUseCase constructor has no orchestrator parameter
- [ ] GenerateAnswerUseCase has requestIdCounter instance variable
- [ ] orchestrator is passed via execute input parameter
- [ ] useInterviewReplayState has orchestrator Map
- [ ] Each card gets its own orchestrator instance

**Note on Memory Management:** The orchestrator Map will accumulate entries as cards are created. For long-running sessions, consider adding cleanup when cards are deleted. This is not strictly required for the current scope but is a known limitation.

- [ ] **Step 2: 最终Commit**

```bash
git commit -m "feat: complete AI concurrency architecture refactor (B2)

Phase 1: GenerateAnswerUseCase重构
- Remove orchestrator from constructor
- Add requestIdCounter for auto-generating request IDs
- orchestrator passed via execute input parameter

Phase 2: useInterviewReplayState适配  
- Add orchestrator Map keyed by cardId
- Implement getOrchestratorForCard helper
- Move UseCase creation to component level (singleton)

Phase 3: Interview层迁移
- Update coordinatorOrchestration
- Update interviewAiCoordinator

Architecture guarantees:
- Card-level concurrency isolation
- Independent generation counters per card
- Stateless UseCase enables reuse across cards"
```

---

## Summary

### Files Modified

1. `src/renderer/application/ai/GenerateAnswerUseCase.ts` - Core refactoring
2. `src/renderer/application/ai/__tests__/GenerateAnswerUseCase.test.ts` - Test updates
3. `src/renderer/features/replay/hooks/useInterviewReplayState.ts` - Hook adaptation
4. `src/renderer/application/domain/coordinator/core/coordinatorOrchestration.ts` - Interview constructor update
5. `src/renderer/application/domain/coordinator/handlers/interviewAiCoordinator.ts` - Interview execute update

### Files Created

1. `src/renderer/application/ai/__tests__/GenerateAnswerUseCase.architecture.test.ts` - New architecture tests
2. `src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.concurrent.test.tsx` - New concurrent tests

### Success Criteria Verification

| Criteria | Verification Method |
|----------|---------------------|
| Card-level concurrency | Multi-card orchestrator tests pass |
| Independent generations | Generation counter tests pass |
| Stateless UseCase | Constructor architecture tests pass |
| requestId generation | requestIdCounter tests pass |
