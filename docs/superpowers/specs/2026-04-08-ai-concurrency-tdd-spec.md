# AI请求并发与生命周期管理 - TDD测试规范

**日期**: 2026-04-08
**方案**: B2 - 严格按架构重构
**开发方式**: TDD（测试先行）

---

## 文档变更记录

| 版本 | 日期 | 变更内容 |
|------|------|----------|
| 1.0 | 2026-04-08 | 初始TDD测试规范 |
| 2.0 | 2026-04-08 | 添加工业化架构设计、详细架构图、重构实施计划 |

---

## 1. 架构设计（核心）

### 1.1 重构后架构图

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              UI Layer (React)                               │
│                                                                             │
│   ┌─────────────────────────────────────────────────────────────────────┐   │
│   │                    useInterviewReplayState                         │   │
│   │  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────────┐ │   │
│   │  │ orchestratorMap │  │  useCase        │  │ activeCardId state  │ │   │
│   │  │ (cardId → orch) │  │  (无状态单例)    │  │                     │ │   │
│   │  └────────┬────────┘  └────────┬────────┘  └──────────┬──────────┘ │   │
│   │           │                    │                       │            │   │
│   │           │ getOrchestratorForCard(cardId)             │            │   │
│   │           │                    │                       │            │   │
│   │           ▼                    ▼                       ▼            │   │
│   │   ┌──────────────────────────────────────────────────────────┐      │   │
│   │   │              onOverlayAction (callback)                  │      │   │
│   │   │  1. 创建/获取卡片A的orchestrator                          │      │   │
│   │   │  2. 调用useCase.execute({ cardId: 'A', orchestrator })   │      │   │
│   │   └──────────────────────────────────────────────────────────┘      │   │
│   └─────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────┬───────────────────────────────────────────┘
                                  │ execute(input)
                                  ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                         Application Layer                                   │
│                                                                             │
│   ┌─────────────────────────────────────────────────────────────────────┐   │
│   │                     GenerateAnswerUseCase                          │   │
│   │                         (无状态单例)                                │   │
│   │                                                                     │   │
│   │  ┌─────────────────┐                                                │   │
│   │  │ requestIdCounter│  每次execute递增                                │   │
│   │  │ (实例级别)      │                                                │   │
│   │  └─────────────────┘                                                │   │
│   │                                                                     │   │
│   │  execute(input: {                                                   │   │
│   │    cardId: string,          ← 从input传入                          │   │
│   │    orchestrator,            ← 从input传入（卡片级别）               │   │
│   │    question,                                                        │   │
│   │    ...                                                              │   │
│   │  })                                                                 │   │
│   │                                                                     │   │
│   │  ┌─────────────────────────────────────────────────────────────┐   │   │
│   │  │ 1. orchestrator.startRequest() → { generation }            │   │   │
│   │  │ 2. orchestrator.beginStreaming(generation)                 │   │   │
│   │  │ 3. unifiedOrchestrator.execute({                           │   │   │
│   │  │      callbacks: {                                          │   │   │
│   │  │        onDelta: (delta, gen) => {                          │   │   │
│   │  │          // 通过generation路由到正确orchestrator           │   │   │
│   │  │          orchestrator.applyStreamDelta(delta, gen)         │   │   │
│   │  │        }                                                   │   │   │
│   │  │      }                                                     │   │   │
│   │  │    })                                                      │   │   │
│   │  └─────────────────────────────────────────────────────────────┘   │   │
│   └─────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
                                  │
                    ┌─────────────┴─────────────┐
                    ▼                           ▼
┌─────────────────────────────┐   ┌─────────────────────────────────────────┐
│       Domain Layer          │   │         Infrastructure Layer            │
│                             │   │                                         │
│   ┌─────────────────────┐   │   │   ┌─────────────────────────────────┐   │
│   │ AiAnswerOrchestrator│   │   │   │ UnifiedAiRequestOrchestrator    │   │
│   │   (卡片级别实例)     │   │   │   │   (基础设施单例)                 │   │
│   │                     │   │   │   │                                 │   │
│   │ ┌─────────────────┐ │   │   │   │ - 实际AI调用                    │   │
│   │ │ generation      │ │   │   │   │ - 流式处理                      │   │
│   │ │ (实例级别计数)   │ │   │   │   │ - 网络错误处理                  │   │
│   │ └─────────────────┘ │   │   │   └─────────────────────────────────┘   │
│   │                     │   │   │                                         │
│   │ ┌─────────────────┐ │   │   │   ┌─────────────────────────────────┐   │
│   │ │ state           │ │   │   │   │ PersistencePort (replayService) │   │
│   │ │ - idle          │ │   │   │   │                                 │   │
│   │ │ - requesting    │ │   │   │   │ - saveAnswer(cardId, answer)    │   │
│   │ │ - streaming     │ │   │   │   │ - updateCard(...)               │   │
│   │ │ - stopped       │ │   │   │   └─────────────────────────────────┘   │
│   │ │ - completed     │ │   │   │                                         │
│   │ │ - failed        │ │   │   └─────────────────────────────────────────┘
│   │ └─────────────────┘ │   │
│   │                     │   │
│   │ subscribe(listener) │   │
│   │ notify()            │   │
│   └─────────────────────┘   │
└─────────────────────────────┘
```

### 1.2 关键设计决策

| 设计点 | 决策 | 理由 |
|--------|------|------|
| **AiAnswerOrchestrator粒度** | 每个卡片一个实例 | 隔离性、单一职责、故障不扩散 |
| **GenerateAnswerUseCase状态** | 无状态（构造函数无orchestrator） | UseCase可复用、orchestrator按请求传入 |
| **requestId生成** | UseCase实例级别计数器 | Application层职责、与UseCase生命周期一致 |
| **generation生成** | AiAnswerOrchestrator实例级别计数器 | Domain层职责、支持同一orchestrator多次请求 |
| **UseCase创建** | 组件级别单例 | 资源复用、依赖共享 |

### 1.3 并发隔离机制

```
并发场景：卡片A和卡片B同时流式

┌─────────────────────────────────────────────────────────┐
│                    卡片A流式                              │
│  ┌─────────────────┐      ┌─────────────────────────┐  │
│  │ AiAnswerOrchestrator-A │  UnifiedAiRequestOrchestrator │  │
│  │ - generation: 1       │  │ (共享实例，无状态)          │  │
│  │ - status: streaming   │  │                          │  │
│  │ - callbacks路由到A    │  │ 流式请求A ───────────────▶ │  │
│  └─────────────────┘      │       ▲                   │  │
│           ▲               │       │ delta A           │  │
│           │ subscribe     │       │                   │  │
│           │               └───────┼───────────────────┘  │
│           │                       │                      │
│  ┌────────┴────────┐              │                      │
│  │  useInterviewReplayState       │                      │
│  │  orchestratorMap['card-A'] ────┘                      │
│  └─────────────────┘                                     │
└─────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────┐
│                    卡片B流式                              │
│  ┌─────────────────┐      ┌─────────────────────────┐  │
│  │ AiAnswerOrchestrator-B │  UnifiedAiRequestOrchestrator │  │
│  │ - generation: 1       │  │ (共享实例，无状态)          │  │
│  │ - status: streaming   │  │                          │  │
│  │ - callbacks路由到B    │  │ 流式请求B ───────────────▶ │  │
│  └─────────────────┘      │       ▲                   │  │
│           ▲               │       │ delta B           │  │
│           │ subscribe     │       │                   │  │
│           │               └───────┼───────────────────┘  │
│           │                       │                      │
│  ┌────────┴────────┐              │                      │
│  │  useInterviewReplayState       │                      │
│  │  orchestratorMap['card-B'] ────┘                      │
│  └─────────────────┘                                     │
└─────────────────────────────────────────────────────────┘

关键保证：
1. orchestratorA和orchestratorB是不同的实例
2. 两者的generation独立计数（都是1）
3. UnifiedAiRequestOrchestrator是无状态的，通过回调中的generation路由到正确的orchestrator
4. 一个卡片的停止/失败不会触发另一个卡片的取消
```

### 1.4 数据流（正常流式→完成）

```
用户发送请求 → 创建卡片A → 获取orchestratorA
    │
    ▼
GenerateAnswerUseCase.execute({
  cardId: 'A',
  orchestrator: orchestratorA
})
    │
    ├──▶ orchestratorA.startRequest() → generation=1
    │
    ├──▶ orchestratorA.beginStreaming(1) → status='streaming'
    │
    ├──▶ unifiedOrchestrator.execute({
    │        callbacks: {
    │          onDelta: (delta, gen) => {
    │            if (gen === orchestratorA.currentGeneration) {
    │              orchestratorA.applyStreamDelta(delta, gen)
    │              // 触发UI更新
    │            }
    │          },
    │          onComplete: (answer, gen) => {
    │            if (gen === orchestratorA.currentGeneration) {
    │              orchestratorA.complete(answer, gen)
    │              persistence.saveAnswer('A', answer)
    │              // 触发UI更新为completed
    │            }
    │          }
    │        }
    │      })
    │
    ▼
流式过程中 → delta到达 → orchestratorA状态更新 → UI实时更新
    │
    ▼
流式完成 → onComplete → orchestratorA状态completed → 持久化 → UI显示结果
```

### 1.5 数据流（流式→停止→重新生成）

```
流式过程中 → 用户点击停止
    │
    ├──▶ orchestratorA.stop() → status='stopped', 保留partial
    │
    ├──▶ persistence.savePartial('A', partial) → 保存到卡片
    │
    └──▶ UI显示stopped状态，展示partial answer
    │
用户点击重新生成
    │
    ├──▶ GenerateAnswerUseCase.execute({
    │        cardId: 'A',
    │        orchestrator: orchestratorA  // 同一个实例
    │      })
    │
    ├──▶ orchestratorA.startRequest() → generation=2
    │
    ├──▶ orchestratorA.beginStreaming(2) → status='streaming'
    │                                  （旧generation=1的回调将被忽略）
    │
    └──▶ 新流式开始，UI实时更新
```

---

## 2. 组件职责定义

### 2.1 useInterviewReplayState

**职责**：管理replay状态，协调Domain和Application层

```typescript
// 重构后实现要点
export const useInterviewReplayState = (props: Props) => {
  // 1. 管理orchestrator实例Map（按cardId）
  const orchestratorsRef = useRef<Map<string, AiAnswerOrchestrator>>(new Map());
  
  // 2. 组件级别创建UseCase（无状态单例）
  const generateAnswerUseCase = useMemo(() => {
    return createGenerateAnswerUseCase({ /* 依赖 */ });
  }, []);
  
  // 3. 获取指定卡片的orchestrator
  const getOrchestratorForCard = useCallback((cardId: string) => {
    if (!orchestratorsRef.current.has(cardId)) {
      orchestratorsRef.current.set(cardId, new AiAnswerOrchestrator());
    }
    return orchestratorsRef.current.get(cardId)!;
  }, []);
  
  // 4. 处理用户action
  const onOverlayAction = useCallback((action: InterviewUserAction) => {
    // 获取目标卡片的orchestrator
    const targetCardId = action.cardId || activeCardId;
    const orchestrator = getOrchestratorForCard(targetCardId);
    
    // 调用UseCase，传入orchestrator
    generateAnswerUseCase.execute({
      ...action,
      cardId: targetCardId,
      orchestrator, // 从外部传入
    });
  }, [activeCardId, generateAnswerUseCase, getOrchestratorForCard]);
  
  // ...
};
```

### 2.2 GenerateAnswerUseCase（重构后）

**职责**：编排AI请求流程，生成requestId，协调各端口

```typescript
// 重构前（有问题）
class GenerateAnswerUseCase {
  constructor(
    private orchestrator: AiAnswerOrchestrator, // ❌ 构造函数传入
    private unifiedOrchestrator: UnifiedAiRequestOrchestrator,
    // ...其他依赖
  ) {}
  
  async execute(input: GenerateAnswerInput) {
    // orchestrator来自构造函数
    this.orchestrator.startRequest();
  }
}

// 重构后（正确）
class GenerateAnswerUseCase {
  private requestIdCounter = 0; // 实例级别
  
  constructor(
    // ❌ 移除：private orchestrator
    private unifiedOrchestrator: UnifiedAiRequestOrchestrator, // ✅ 基础设施
    private persistencePort: PersistencePort,
    private loggerPort: LoggerPort,
    private cardStrategyFactory: CardStrategyFactory,
    // ...其他端口
  ) {}
  
  async execute(input: GenerateAnswerInput) {
    // ✅ orchestrator从input传入（卡片级别）
    const { orchestrator, cardId, question } = input;
    
    // ✅ 生成requestId
    this.requestIdCounter += 1;
    const requestId = this.requestIdCounter;
    
    // ✅ 启动请求
    const startResult = orchestrator.startRequest(question, cardId);
    if (!startResult) {
      this.loggerPort.warn('request.rejected', { reason: 'state_not_idle' });
      return;
    }
    const { generation } = startResult;
    
    // ✅ 开始流式
    orchestrator.beginStreaming(generation);
    
    // ✅ 调用基础设施层
    await this.unifiedOrchestrator.execute({
      mode: 'qa',
      question,
      cardId,
      generation,
      callbacks: {
        onDelta: (delta, gen) => {
          // ✅ 使用传入的orchestrator
          if (!orchestrator.isCurrentGeneration(gen)) return;
          orchestrator.applyStreamDelta(delta, gen);
        },
        onComplete: async (answer, gen) => {
          if (!orchestrator.isCurrentGeneration(gen)) return;
          orchestrator.complete(answer, gen);
          await this.persistencePort.saveAnswer(cardId, answer);
        },
        onError: (error, gen) => {
          if (!orchestrator.isCurrentGeneration(gen)) return;
          orchestrator.fail(error, gen);
        },
      },
    });
  }
}
```

### 2.3 AiAnswerOrchestrator

**职责**：管理单个卡片的AI请求状态机

**状态机**：
```
                    startRequest()
    ┌───────────────────────────────────────┐
    │                                       ▼
┌───┴───┐                            ┌───────────┐
│  idle │◄───────────────────────────│ requesting│
└───┬───┘                            └─────┬─────┘
    │                                       │
    │ reset()                               │ beginStreaming()
    │                                       ▼
    │                                  ┌───────────┐     applyStreamDelta()
    │                                  │ streaming │◄────────────────┐
    │                                  └─────┬─────┘                 │
    │                                        │                       │
    │           ┌────────────────────────────┼──────────────────┐   │
    │           │                            │                  │   │
    │           ▼                            ▼                  │   │
    │    ┌────────────┐               ┌────────────┐           │   │
    └────│ completed  │               │   stopped  │           │   │
         └────────────┘               └────────────┘           │   │
           complete()                    stop()                │   │
                                                                └───┘
```

**关键方法**：
- `startRequest()`: 生成新generation，状态→requesting
- `beginStreaming()`: 状态→streaming
- `applyStreamDelta()`: 应用delta，更新partial answer
- `complete()`: 状态→completed
- `stop()`: 状态→stopped，返回partial
- `fail()`: 状态→failed
- `isCurrentGeneration()`: 检查generation是否匹配
- `subscribe()`: 订阅状态变化

### 2.4 UnifiedAiRequestOrchestrator

**职责**：基础设施层，实际执行AI调用，无状态

```typescript
class UnifiedAiRequestOrchestrator {
  constructor(private deps: AiRequestDeps) {}
  
  async execute(input: UnifiedAiQaFlowRequestInput): Promise<AiAnswer> {
    // 使用deps.aiFacade.streamUnifiedAiRequest执行
    // 将流式事件路由到input.callbacks
    // 无状态，不保存任何实例变量
  }
}
```

---

## 3. 重构实施计划（TDD）

### Phase 1: GenerateAnswerUseCase重构（1天）

**测试先行**：
```typescript
// src/renderer/application/ai/__test__/GenerateAnswerUseCase.architecture.test.ts

describe('GenerateAnswerUseCase 架构重构', () => {
  it('构造函数不应接受orchestrator', () => {
    // UseCase应无状态，orchestrator从execute传入
  });
  
  it('execute应接受orchestrator作为input', () => {
    const orchestrator = new AiAnswerOrchestrator();
    const useCase = createUseCase();
    
    useCase.execute({
      cardId: 'card-1',
      orchestrator, // ✅ 从input传入
      // ...
    });
  });
  
  it('每次execute应生成递增的requestId', () => {
    const useCase = createUseCase();
    
    // 第一次
    useCase.execute({ cardId: 'A', orchestrator: orchA });
    // requestId = 1
    
    // 第二次
    useCase.execute({ cardId: 'B', orchestrator: orchB });
    // requestId = 2
  });
  
  it('不同卡片应使用各自的orchestrator', () => {
    const orchA = new AiAnswerOrchestrator();
    const orchB = new AiAnswerOrchestrator();
    const useCase = createUseCase();
    
    // 启动卡片A
    useCase.execute({ cardId: 'A', orchestrator: orchA });
    
    // 启动卡片B
    useCase.execute({ cardId: 'B', orchestrator: orchB });
    
    // 两者状态应独立
    expect(orchA.getState().status).toBe('streaming');
    expect(orchB.getState().status).toBe('streaming');
  });
});
```

**实现步骤**：
1. 修改 `GenerateAnswerUseCase` 构造函数，移除 `orchestrator` 参数
2. 修改 `GenerateAnswerInput` 类型，添加 `orchestrator: AiAnswerOrchestrator` 字段
3. 在 `execute` 方法中使用 `input.orchestrator`
4. 添加 `requestIdCounter` 实例变量
5. 运行测试，确保通过

### Phase 2: useInterviewReplayState适配（1天）

**测试先行**：
```typescript
// src/renderer/features/replay/hooks/__test__/useInterviewReplayState.concurrent.test.tsx

describe('useInterviewReplayState 并发场景', () => {
  it('应为每个卡片维护独立的orchestrator', () => {
    const { result } = renderHook(() => useInterviewReplayState({...}));
    
    const orchA = result.current.getOrchestratorForCard('card-A');
    const orchB = result.current.getOrchestratorForCard('card-B');
    
    expect(orchA).not.toBe(orchB);
  });
  
  it('多次获取同一卡片应返回相同orchestrator', () => {
    const { result } = renderHook(() => useInterviewReplayState({...}));
    
    const orch1 = result.current.getOrchestratorForCard('card-A');
    const orch2 = result.current.getOrchestratorForCard('card-A');
    
    expect(orch1).toBe(orch2);
  });
  
  it('onOverlayAction应使用对应卡片的orchestrator', () => {
    // 验证调用链路正确
  });
});
```

**实现步骤**：
1. 修改 `onOverlayAction`，使用 `getOrchestratorForCard` 获取orchestrator
2. 修改 `generateAnswerUseCase.execute` 调用，传入 `orchestrator`
3. 确保 `generateAnswerUseCase` 在组件级别创建（useMemo）
4. 运行测试，确保通过

### Phase 3: AiAnswerOrchestrator回调路由（0.5天）

**测试先行**：
```typescript
// src/renderer/domain/ai/__test__/AiAnswerOrchestrator.callback-routing.test.ts

describe('AiAnswerOrchestrator 回调路由', () => {
  it('subscribe应接收状态变化通知', () => {
    const orch = new AiAnswerOrchestrator();
    const listener = vi.fn();
    
    orch.subscribe(listener);
    orch.startRequest('q1', 'card-1');
    
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({
      status: 'requesting'
    }));
  });
  
  it('旧generation的applyStreamDelta应被忽略', () => {
    const orch = new AiAnswerOrchestrator();
    
    orch.startRequest('q1', 'card-1'); // gen=1
    orch.beginStreaming(1);
    orch.stop(); // gen=1 stopped
    
    orch.startRequest('q2', 'card-1'); // gen=2
    orch.beginStreaming(2);
    
    // 尝试用gen=1应用delta
    const result = orch.applyStreamDelta({ summary: 'old' }, 1);
    
    expect(result).toBe(false);
    expect(orch.getState().partialAnswer?.summary).not.toBe('old');
  });
});
```

**实现步骤**：
1. 验证当前 `AiAnswerOrchestrator` 的 `isCurrentGeneration` 逻辑正确
2. 确保 `applyStreamDelta` 等方法的generation检查严格
3. 运行测试，确保通过

### Phase 4: 集成测试（0.5天）

**测试先行**：
```typescript
// E2E场景测试

describe('E2E 并发场景', () => {
  it('卡片A流式时创建卡片B，两者互不干扰', async () => {
    // 完整场景测试
  });
  
  it('停止后重新生成，卡片正常更新', async () => {
    // 完整场景测试
  });
});
```

**实施步骤**：
1. 编写E2E测试
2. 运行所有测试
3. 修复发现的问题

---

## 4. 测试架构（保留原内容）

### 4.1 测试分层

```
┌─────────────────────────────────────────────────────────────┐
│  E2E Tests (关键路径)                                        │
│  - 完整用户场景验证                                          │
│  - 只覆盖核心场景                                            │
├─────────────────────────────────────────────────────────────┤
│  Integration Tests (UseCase层)                               │
│  - GenerateAnswerUseCase 完整流程                            │
│  - 多卡片并发场景                                            │
│  - 停止/重新生成流程                                         │
├─────────────────────────────────────────────────────────────┤
│  Unit Tests (Domain层)                                       │
│  - AiAnswerOrchestrator 状态机                               │
│  - 世代号隔离                                                │
│  - 回调路由                                                  │
└─────────────────────────────────────────────────────────────┘
```

### 4.2 测试文件结构

```
src/renderer/
├── domain/ai/__test__/
│   ├── AiAnswerOrchestrator.concurrency.test.ts
│   ├── AiAnswerOrchestrator.lifecycle.test.ts
│   ├── AiAnswerOrchestrator.callback-routing.test.ts
│   └── AnswerAggregator.test.ts
├── application/ai/__test__/
│   ├── GenerateAnswerUseCase.architecture.test.ts     # 新增：架构重构测试
│   ├── GenerateAnswerUseCase.concurrent.test.ts
│   ├── GenerateAnswerUseCase.stop-regenerate.test.ts
│   └── GenerateAnswerUseCase.token-usage.test.ts
└── features/replay/hooks/__test__/
    └── useInterviewReplayState.concurrent.test.tsx
```

### 4.3 Domain层测试规范（保留原内容）

```typescript
describe('AiAnswerOrchestrator 并发隔离', () => {
  it('每个orchestrator应有独立的generation计数', () => {
    const orchestratorA = new AiAnswerOrchestrator();
    const orchestratorB = new AiAnswerOrchestrator();
    
    const resultA = orchestratorA.startRequest('question A', 'card-A');
    const resultB = orchestratorB.startRequest('question B', 'card-B');
    
    expect(resultA?.generation).toBe(1);
    expect(resultB?.generation).toBe(1);
  });

  it('orchestrator A的状态变化不应影响orchestrator B', () => {
    const orchA = new AiAnswerOrchestrator();
    const orchB = new AiAnswerOrchestrator();
    
    orchA.startRequest('qA', 'card-A');
    orchA.beginStreaming(1);
    orchB.startRequest('qB', 'card-B');
    orchB.beginStreaming(1);
    
    orchA.stop();
    
    expect(orchA.getState().status).toBe('stopped');
    expect(orchB.getState().status).toBe('streaming');
  });
});
```

### 4.4 UseCase层测试规范（保留原内容）

```typescript
describe('GenerateAnswerUseCase 停止重新生成', () => {
  it('停止后应保留partial answer到状态', async () => {
    // 测试实现
  });

  it('停止后重新生成应有新的generation', async () => {
    const orch = new AiAnswerOrchestrator();
    const useCase = createUseCase();
    
    // 第一次请求并停止
    orch.startRequest('q1', 'card-1');
    orch.beginStreaming(1);
    orch.applyStreamDelta({ summary: 'partial' }, 1);
    orch.stop();
    
    // 重新生成
    const startResult = orch.startRequest('q1', 'card-1');
    expect(startResult?.generation).toBe(2);
  });
});
```

---

## 5. 成功标准

### 5.1 功能标准

| 场景 | 验收标准 |
|------|----------|
| **并发请求** | 卡片A和B同时流式，互不干扰，各自有独立的结果 |
| **并发Token** | 各卡片显示独立的实时token和final token |
| **停止保留** | 流式中停止，保留partial answer，显示正确的token用量 |
| **重新生成** | 停止后重新生成，清空旧状态，新流式正常，UI实时更新 |
| **快速操作** | 流式→停止→重新生成→停止→重新生成，系统稳定 |

### 5.2 架构标准

| 标准 | 验收标准 |
|------|----------|
| **无状态UseCase** | GenerateAnswerUseCase构造后，多次execute互不干扰 |
| **requestId递增** | 每个execute生成唯一的递增requestId |
| **generation隔离** | 不同卡片的generation独立计数 |
| **回调路由** | 旧generation的delta被正确忽略，不触发UI更新 |

### 5.3 测试标准

| 层级 | 覆盖率目标 |
|------|-----------|
| Domain层 | >90% |
| UseCase层 | >85% |
| Hook层 | >80% |
| E2E | 4个核心场景全部通过 |

---

## 6. 附录

### 6.1 相关文档

- [原架构设计文档](./2025-04-04-ai-answer-orchestration-design.md)
- [TDD测试规范](./2026-04-08-ai-concurrency-tdd-spec.md)（本文档）

### 6.2 术语表

| 术语 | 定义 |
|------|------|
| **AiAnswerOrchestrator** | Domain层状态机，管理单个卡片的AI请求生命周期 |
| **GenerateAnswerUseCase** | Application层用例，编排AI请求流程 |
| **UnifiedAiRequestOrchestrator** | Infrastructure层，实际执行AI调用 |
| **generation** | AiAnswerOrchestrator实例级别的请求计数器 |
| **requestId** | GenerateAnswerUseCase实例级别的请求计数器 |

---

**文档审批**: 待用户确认
**最后更新**: 2026-04-08
