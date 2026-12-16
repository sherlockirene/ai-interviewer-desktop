# 通用增量 Tokenizer 基础设施实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 superpowers:subagent-driven-development（推荐）或 superpowers:executing-plans 逐任务实现此计划。步骤使用复选框（`- [ ]`）语法来跟踪进度。

**目标：** 抽取可复用的增量 token counter，并让所有 AI 流式 telemetry 通过该基础设施计算 token。

**架构：** `estimateTextTokens` 保持完整文本精算原语；新增 `IncrementalTextTokenCounter` 负责流式状态和复杂度控制；`TokenTelemetryCalculator` 只组合内容、reasoning 和 provider usage 优先级。

**技术栈：** TypeScript、js-tiktoken、Vitest、pnpm

---

### 任务 1：增量 Token Counter

**文件：**
- 创建：`src/lib/ai/incrementalTextTokenCounter.ts`
- 创建：`src/lib/ai/__test__/incrementalTextTokenCounter.test.ts`

- [x] **步骤 1：编写失败测试**

测试以下接口：

```ts
const counter = createIncrementalTextTokenCounter({ estimateTokens });
counter.appendChunk('Answer');
counter.observeState('Answer text');
counter.finalize();
expect(counter.snapshot()).toEqual({ text: 'Answer text', tokens: 11 });
```

同时断言重复状态不调用 estimator，非单调替换不重新编码完整文本。

- [x] **步骤 2：运行红灯测试**

运行：

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/lib/ai/__test__/incrementalTextTokenCounter.test.ts
```

预期：FAIL，模块或工厂函数尚不存在。

- [x] **步骤 3：实现最小基础设施**

实现 `appendChunk`、`observeState`、`replaceFinal`、`finalize`、`snapshot` 和 `reset`；关键状态与参数使用中文注释。

- [x] **步骤 4：运行绿灯测试**

运行同一步骤 2，预期全部 PASS。

### 任务 2：迁移 Token Telemetry

**文件：**
- 修改：`src/lib/ai/tokenTelemetryCalculator.ts`
- 创建：`src/lib/ai/__test__/tokenTelemetryCalculator.infrastructure.test.ts`

- [x] **步骤 1：先修改测试要求 calculator 使用 counter 工厂**

通过注入 counter 工厂验证内容与 reasoning 各自拥有独立 counter，最终精算只发生一次。

- [x] **步骤 2：运行红灯测试**

运行：

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/lib/ai/__test__/tokenTelemetryCalculator.test.ts
```

预期：FAIL，calculator 尚未组合通用 counter。

- [x] **步骤 3：移除 calculator 内重复增量算法**

让 `observeTextChunk`、`observeTextState`、`observeReasoningState` 和 `observeStructuredOutput` 委托通用 counter；保持公开返回结构不变。

- [x] **步骤 4：运行 telemetry 绿灯测试**

运行：

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/lib/ai/__test__/tokenTelemetryCalculator.test.ts src/preload/ai/request/__test__/aiStreamTelemetryProcessor.test.ts src/preload/ai/request/__test__/aiStreamTelemetryProcessor.finalize.test.ts
```

预期：全部 PASS。

### 任务 3：统一回归验证

**文件：**
- 验证：`src/preload/ai/request/aiGenerateAnswerExecutionTelemetry.ts`
- 验证：`src/preload/ai/aiAPI.ts`

- [x] **步骤 1：串行运行 AI 流式回归**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/lib/ai/__test__/incrementalTextTokenCounter.test.ts src/lib/ai/__test__/tokenTelemetryCalculator.test.ts src/preload/ai/request/__test__/aiStreamTelemetryProcessor.test.ts src/preload/ai/request/__test__/aiStreamTelemetryProcessor.finalize.test.ts src/preload/ai/request/__test__/aiGenerateAnswerExecutionTelemetry.test.ts src/preload/ai/__test__/aiAPI.test.ts src/preload/ai/__test__/aiAPI.stream.test.ts
```

预期：全部 PASS。

- [x] **步骤 2：运行静态验证**

```bash
pnpm typecheck
git diff --check
```

预期：两条命令退出码均为 0。
