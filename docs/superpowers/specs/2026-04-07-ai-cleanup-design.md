# AI 架构债务清理设计文档

**版本**: 1.1  
**日期**: 2026-04-07  
**状态**: 已修订  
**关联文档**:
- `docs/superpowers/specs/2025-04-04-ai-answer-orchestration-design.md`
- `docs/superpowers/specs/2026-04-05-ai-request-unification-supplement-design.md`

---

## 1. 背景与目标

### 1.1 当前问题

根据架构审查，发现以下架构债务：

1. **654 行冗余代码仍然存在**：
   - `aiStreamFlow.ts` (332 行) - 应被 `GenerateAnswerUseCase` 替代
   - `replayAiService.ts` (154 行) - 应统一为单一 UseCase
   - `InterviewViewModelAssembler.ts` (168 行) - 应直接删除，用 `AnswerMapper` 替代

2. **UseCase 层缺失**：
   - 只有 flow 文件，没有正式的 UseCase 类
   - Interview 和 Replay 仍为双轨制，未统一

3. **测试缺口**：
   - UseCase 层无测试（因层不存在）
   - 覆盖率目标未达成

### 1.2 清理目标

1. 删除 654 行冗余代码
2. 创建正式的 UseCase 层（`GenerateAnswerUseCase`, `StopAnswerUseCase`, `ResetAnswerUseCase`）
3. 统一 Interview 和 Replay 的 AI 请求流程
4. 达到 UseCase 层测试覆盖率 > 80%

---

## 2. 设计方案

### 2.1 迁移策略：渐进式封装（从外到内）

**步骤：**
1. 创建 `GenerateAnswerUseCase` 类，将 `aiFlow.ts` 的核心逻辑封装进去
2. 让 `aiFlow.ts` 变成薄包装器，直接委托给 `GenerateAnswerUseCase`
3. 修改 `aiStreamFlow.ts`，让它也调用 `GenerateAnswerUseCase`
4. 逐步将 `aiFlow.ts` 的测试迁移为 `GenerateAnswerUseCase` 的单元测试
5. 验证 Interview 和 Replay 功能正常后，删除冗余文件

### 2.2 文件结构变更

```
src/renderer/
├── application/
│   └── ai/                          # UseCase 层（新建）
│       ├── GenerateAnswerUseCase.ts # 核心 UseCase
│       ├── StopAnswerUseCase.ts     # 停止用例
│       ├── ResetAnswerUseCase.ts    # 重置用例
│       └── __tests__/               # UseCase 测试
│           └── GenerateAnswerUseCase.test.ts
│
│   # 旧文件（删除）
│   ├── flows/ai/aiFlow.ts           ❌ 删除
│   ├── domain/replay/ai/            ❌ 删除整个目录
│   │   ├── replayAiService.ts
│   │   └── ...
│   └── mapping/
│       └── InterviewViewModelAssembler.ts ❌ 删除
│
└── features/replay/stream/
    └── aiStreamFlow.ts              ❌ 删除
```

### 2.3 `GenerateAnswerUseCase` 类设计

**与 `UnifiedAiRequestOrchestrator` 的关系：**

根据补充文档（2026-04-05），`UnifiedAiRequestOrchestrator` 是系统层面的唯一公开入口。本清理工作将：
1. 保留 `UnifiedAiRequestOrchestrator` 作为底层执行引擎
2. `GenerateAnswerUseCase` 作为 Application 层的用例封装，协调 Domain 层（`AiAnswerOrchestrator`）和 Port 层
3. `GenerateAnswerUseCase` 内部调用 `UnifiedAiRequestOrchestrator.execute()` 完成实际请求

```typescript
interface GenerateAnswerInput {
  // 业务语义（提取/问答），由补充文档定义
  mode: 'extraction' | 'qa';
  // 来源区分（面试主界面/回放界面）
  source: 'interview' | 'replay';
  question: string;
  cardId?: string;  // replay 场景必填
  aiInput?: AiQuestionInput;
  evidence?: Array<{ type: 'text' | 'image'; value: string }>;
  providerId: string;
  model?: string;
  sessionId?: string;
  requestId?: string;
  abortSignal?: AbortSignal;
}

interface ProviderCapability {
  providerId: string;
  executionMode: 'server' | 'byok';
  supportsStreaming: boolean;
}

export class GenerateAnswerUseCase {
  constructor(
    private orchestrator: AiAnswerOrchestrator,
    private unifiedOrchestrator: UnifiedAiRequestOrchestrator,
    private provider: AiProviderPort,
    private persistence: PersistencePort,
    private notifier: NotificationPort,
    private logger: LoggerPort,
    private config: ConfigPort,
    private promptBuilder: PromptBuilder,
    private cardStrategyFactory: CardStrategyFactory
  ) {}

  async execute(input: GenerateAnswerInput): Promise<void> {
    // 1. 获取 Provider Capability 用于控制面分流
    const capability = await this.getProviderCapability(input.providerId);
    
    // 2. 根据 source 选择 CardStrategy
    const cardStrategy = this.cardStrategyFactory.create(input.source);
    
    // 3. 解析卡片
    const cardId = await cardStrategy.resolveCardId(input);
    
    // 4. 启动状态机
    const startResult = this.orchestrator.startRequest(input.question, cardId);
    if (!startResult) {
      this.logger.warn('request.rejected', { reason: 'state_not_idle' });
      throw new AiRequestRejectedError('state_not_idle');
    }
    const { generation } = startResult;
    
    // 5. 准备阶段：server 模式需经过控制面
    if (capability.executionMode === 'server') {
      await this.controlPlane.reserve({ cardId, generation });
    }
    
    // 6. 执行阶段：调用 UnifiedAiRequestOrchestrator
    try {
      await this.unifiedOrchestrator.execute({
        mode: input.mode,
        question: input.question,
        cardId,
        aiInput: input.aiInput,
        // 流式回调通过 orchestrator 处理
      });
      
      // 7. 完成阶段：server 模式需报告控制面
      if (capability.executionMode === 'server') {
        await this.controlPlane.report({ cardId, generation, status: 'success' });
      }
    } catch (error) {
      // 8. 错误处理：server 模式需取消控制面
      if (capability.executionMode === 'server') {
        await this.controlPlane.cancel({ cardId, generation });
      }
      throw error;
    }
  }
  
  private async getProviderCapability(providerId: string): Promise<ProviderCapability> {
    // 从 provider 配置中读取 capability
    return this.config.getProviderCapability(providerId);
  }
}

// CardStrategy 工厂
interface CardStrategyFactory {
  create(source: 'interview' | 'replay'): CardStrategy;
}

export class CardStrategyFactoryImpl implements CardStrategyFactory {
  constructor(
    private persistence: PersistencePort
  ) {}
  
  create(source: 'interview' | 'replay'): CardStrategy {
    switch (source) {
      case 'interview':
        return new InterviewCardStrategy(this.persistence);
      case 'replay':
        return new ReplayCardStrategy();
    }
  }
}
```

**关键设计决策：**
- `mode: 'extraction' | 'qa'` 用于业务语义（与补充文档对齐）
- `source: 'interview' | 'replay'` 用于来源区分，决定使用哪种 `CardStrategy`
- `ProviderCapability.executionMode` 决定控制面是否参与（server 必经控制面，byok 跳过）
- `GenerateAnswerUseCase` 协调 Domain 层（`AiAnswerOrchestrator`）和底层执行（`UnifiedAiRequestOrchestrator`）
- 流式回调通过 `orchestrator.applyStreamDelta` 处理
- 错误处理使用 `ErrorPolicy`，与 `aiFlow.ts` 保持一致

### 2.4 调用点变更

**当前调用链：**

```
Interview:
InterviewIntentHandlers → InterviewCoordinator.handleAiRequest → aiFlow.handleAiRequest → UnifiedAiRequestOrchestrator

Replay:
replayOverlayActions.ts → handleReplayAiRequestAnswer (aiStreamFlow.ts) → replayAiService → UnifiedAiRequestOrchestrator
```

**新调用链：**

```
Interview:
InterviewIntentHandlers → InterviewCoordinator → GenerateAnswerUseCase.execute(mode='qa', source='interview')
                                                    ↓
                                            UnifiedAiRequestOrchestrator.execute()

Replay:
replayOverlayActions.ts → GenerateAnswerUseCase.execute(mode='qa', source='replay')
                              ↓
                      UnifiedAiRequestOrchestrator.execute()
```

**关键变化：**
- `InterviewCoordinator` 不再通过 `aiFlow.ts`，直接调用 `GenerateAnswerUseCase`
- `replayOverlayActions.ts` 不再通过 `aiStreamFlow.ts`，直接调用 `GenerateAnswerUseCase`
- `source` 参数区分 Interview 和 Replay，决定使用哪种 `CardStrategy`
- `mode` 参数区分业务语义（`qa` 或 `extraction`）
- `GenerateAnswerUseCase` 内部处理控制面分流（server/byok）

---

## 3. 迁移步骤

### Phase 1: 创建 `GenerateAnswerUseCase`（1-2 小时）

**任务：**
- 创建 `src/renderer/application/ai/GenerateAnswerUseCase.ts`
- 从 `aiFlow.ts` 提取核心逻辑（约 200 行）
- 保持 `aiFlow.ts` 作为兼容层，内部委托给新 UseCase
- 运行所有现有测试，确保通过

**验收标准：**
- `GenerateAnswerUseCase` 类可编译通过
- `aiFlow.ts` 的测试全部通过
- 现有 Interview 功能正常

### Phase 2: 迁移 Interview 调用（1-2 小时）

**任务：**
- 修改 `InterviewCoordinator`，直接调用 `GenerateAnswerUseCase`
- 迁移 `aiFlow.ts` 的测试到 `GenerateAnswerUseCase.test.ts`
- 运行 Interview 功能验证

**验收标准：**
- `aiFlow.ts` 变为薄包装器（< 50 行）
- Interview 问答功能正常
- 新增测试覆盖率 > 50%

### Phase 3: 统一 Replay 流程（2-3 小时）

**任务：**
- 修改 `aiStreamFlow.ts`，调用 `GenerateAnswerUseCase` 而非 `replayAiService`
- 添加 `CardStrategyFactory` 实现
- 添加 `InterviewCardStrategy` 和 `ReplayCardStrategy` 具体实现
- 运行 Replay 功能验证

**验收标准：**
- Replay 问答功能正常
- `aiStreamFlow.ts` 变为薄包装器（< 50 行）
- `replayAiService.ts` 不再被调用

### Phase 4: 清理冗余文件（1 小时）

**任务：**
- 删除 `aiFlow.ts`、`aiStreamFlow.ts`、`replayAiService.ts`
- 删除 `InterviewViewModelAssembler.ts`
- 删除相关测试文件（已迁移到新位置）
- 最终回归测试

**验收标准：**
- 654 行冗余代码已删除
- 所有功能正常
- 无编译错误

### Phase 5: 补充 UseCase 测试（2-3 小时）

**任务：**
- 完善 `GenerateAnswerUseCase` 单元测试
- 添加 `StopAnswerUseCase` 和 `ResetAnswerUseCase` 测试
- 验证覆盖率目标（>80% UseCase）

**关键测试场景：**
1. **世代号隔离测试** - 验证并发请求时旧 generation 回调被正确忽略
2. **控制面分流测试** - 验证 server 模式必经控制面，byok 模式跳过
3. **CardStrategy 选择测试** - 验证 source='interview' 和 source='replay' 选择正确策略
4. **Partial Answer 保留测试** - 验证 timeout/network/cancelled 错误保留 partial
5. **Stream Fallback 测试** - 验证流式回退到批处理模式
6. **错误策略测试** - 验证 provider/validation 错误不保留 partial

**验收标准：**
- UseCase 层测试覆盖率 > 80%
- 所有测试通过
- 关键场景（错误处理、Partial 保留、Stream Fallback）有测试覆盖

---

## 4. 风险与回退

### 4.1 风险

| 风险 | 影响 | 缓解措施 |
|------|------|----------|
| 功能回退 | 高 | 每阶段完成后进行完整功能验证 |
| 测试覆盖不足 | 中 | 边重构边迁移测试，不跳过测试 |
| 依赖注入问题 | 中 | 使用现有 DI 模式，不引入新概念 |
| **类型定义不一致** | **高** | **已与补充文档对齐 mode/source 定义** |
| **控制面分流错误** | **高** | **server/byok 模式通过 ProviderCapability 判断，配置异常时拒绝请求** |
| **状态共享竞争** | **中** | **多个 UseCase 共享 AiAnswerOrchestrator 状态，需确保串行执行** |

### 4.2 回退策略

- **Phase 1-3**：保留旧代码作为兼容层，可随时回退
- **Phase 4**：通过 git 回滚，可在 5 分钟内恢复
- **Phase 5**：测试补充是增量操作，无需回退

---

## 5. 成功标准

1. **架构指标**
   - 654 行冗余代码已删除
   - 只有一处 `GenerateAnswerUseCase` 实现
   - Interview 和 Replay 使用同一数据流
   - **类型定义与补充文档一致**（`mode: 'extraction' | 'qa'`，`source: 'interview' | 'replay'`）
   - **控制面分流正确**（server 模式必经控制面，byok 模式跳过）

2. **测试指标**
   - UseCase 层测试覆盖率 > 80%
   - 所有现有测试通过
   - 关键场景有测试覆盖

3. **功能指标**
   - Interview 问答功能正常
   - Replay 问答功能正常
   - 流式响应正常
   - 错误处理和 Partial 保留正常

---

## 6. 任务列表

- [ ] Phase 1: 创建 GenerateAnswerUseCase
- [ ] Phase 2: 迁移 Interview 调用
- [ ] Phase 3: 统一 Replay 流程
- [ ] Phase 4: 清理冗余文件
- [ ] Phase 5: 补充 UseCase 测试

---

**文档结束**
