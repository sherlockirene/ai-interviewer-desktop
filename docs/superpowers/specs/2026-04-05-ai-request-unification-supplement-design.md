# AI 请求统一化补充设计（提取链 / 问答链）

**版本**: 1.0  
**日期**: 2026-04-05  
**状态**: 待评审  
**关联文档**: `docs/superpowers/specs/2025-04-04-ai-answer-orchestration-design.md`

---

## 1. 目的与边界

本补充文档只定义“统一化 AI 请求”的增量约束，不重写原有问答架构文档。

目标：
1. 提取链与问答链共享同一请求入口与同一生命周期。
2. `server` / `byok` 控制面分流由 provider capability 决定，不允许业务层手动分叉。
3. provider 响应解析逻辑收敛到共享模块，避免重复造轮子。

非目标：
1. 不替换现有 `openai-compatible runner`。
2. 不重写 provider 请求发送栈。
3. 不改动业务数据结构（`summary/keyPoints/explanation/reasoning/provider/usage` 继续沿用）。

---

## 2. 单一入口契约

### 2.1 统一入口

```typescript
interface UnifiedAiRequestOrchestrator {
  execute(input: UnifiedAiRequestInput): Promise<void>;
}
```

系统层面只允许该一个公开入口。禁止新增平行入口（例如 `executeExtraction()` 和 `executeQa()`）。

### 2.2 `input` 定义

```typescript
type UnifiedAiRequestInput = {
  mode: 'extraction' | 'qa';
  source: 'interview' | 'replay';
  question: string;
  cardId?: string;
  evidence?: Array<{ type: 'text' | 'image'; value: string }>;
  providerId: string;
  model?: string;
  sessionId?: string;
  requestId?: string;
  abortSignal?: AbortSignal;
};
```

字段说明：
- `mode`: 业务语义（提取/问答），不是流程分叉入口。
- `providerId/model`: capability 解析与 provider 路由依据。
- `cardId`: replay 场景必填；interview 场景由策略层创建后回填。

---

## 3. 统一生命周期与控制面分流

### 3.1 生命周期（唯一）

所有请求固定执行三阶段：
1. `prepare`
2. `execute`
3. `finalize`

### 3.2 控制面参与规则（唯一）

控制面是否参与只由 provider capability 决定：

```typescript
type ProviderExecutionMode = 'server' | 'byok';

type ProviderCapability = {
  providerId: string;
  executionMode: ProviderExecutionMode;
  supportsStreaming: boolean;
};
```

执行矩阵：

| executionMode | prepare | execute | finalize |
|---|---|---|---|
| `server` | `reserve + authorize` | provider call | `report + settle/cancel` |
| `byok` | skip | provider call | skip control-plane settlement |

关键约束：
1. `server` provider 必须经过控制面，不允许绕过。
2. `byok` provider 不进入控制面，但仍必须走同一 `prepare/execute/finalize` 框架。
3. 不允许按“提取链/问答链”各做一套控制流程。

---

## 4. `mode: extraction | qa` 语义

### 4.1 extraction
- 目标产物：结构化提取结果（resume/job schema）
- 下游消费：提取展示链

### 4.2 qa
- 目标产物：回答结构（`summary/keyPoints/explanation/reasoning`）
- 下游消费：问答展示链

### 4.3 共用能力
- generation 隔离
- stop/partial 保留策略
- timeout/error policy
- replay 写入行为
- 日志与通知结构

即：`mode` 只影响业务语义与 prompt 组装，不影响主流程骨架。

---

## 5. provider 解析收敛（复用 RobustJsonParser，不重写请求栈）

### 5.1 问题
当前 `aliyun/dashscope/volcengine/anthropic` 存在重复的：
- JSON payload 提取
- 文本结构 fallback（summary/keyPoints/explanation）
- reasoning 合并

### 5.2 收敛方案
以 `RobustJsonParser` 为唯一解析内核，在 provider 侧仅增加“薄适配入口”（非新解析器），示意路径：

```text
src/lib/ai/providers/parsing/
  parseStructuredAnswerContent.ts  # provider 薄适配：调用 RobustJsonParser + 语义映射
```

并复用现有基础：
- `src/lib/ai/extraction/parser/RobustJsonParser.ts`
- `src/lib/ai/providers/openai-compatible/openAiCompatibleRunner.adapter.ts`
- `src/lib/ai/providers/openai-compatible/openAiCompatibleRunner.shared.ts`

迁移后职责：
1. `RobustJsonParser` 负责 JSON 清洗/修复/结构解析（唯一内核）。
2. provider 薄适配入口负责回答语义映射（`summary/keyPoints/explanation/reasoning`）与 fallback 组织。
3. provider 文件仅保留差异化适配（请求参数、错误语义、模型特例）。
4. 禁止在 provider 文件内复制粘贴完整解析流程，禁止新增并行解析内核。

### 5.3 是否“重新实现”
不是。是“复用 `RobustJsonParser` + 抽取 provider 薄适配逻辑 + 替换调用点”，属于收敛复用，不是推倒重写。

---

## 6. 增量迁移步骤

1. 引入 `UnifiedAiRequestInput` 与单一入口接口（保持旧入口兼容壳）。
2. 提取链与问答链改为调用同一个 use case（传不同 `mode`）。
3. 接入 capability 分流：`server` 强制控制面，`byok` 跳过控制面。
4. 抽取 provider 共享解析模块，替换 `aliyun/dashscope/volcengine/anthropic` 解析逻辑。
5. 增加守卫：禁止新增第二请求入口、禁止 provider 内新增重复解析实现。
6. 删除完成迁移后的旧路径。

---

## 7. 验收标准

1. 入口唯一：只允许 `UnifiedAiRequestOrchestrator.execute(input)` 作为主入口。
2. 双链统一：`mode=extraction` 与 `mode=qa` 通过同一生命周期执行。
3. 控制面分流正确：`server` 必经控制面；`byok` 不触发控制面。
4. 解析收敛：四个 provider 不再各自维护完整解析流程。
5. 回归通过：提取链、问答链、replay、provider 解析测试均通过。

---

## 8. 风险与回退

风险：
1. 历史 provider 的边缘响应格式可能在收敛后暴露差异。
2. 控制面与 provider capability 配置不一致会导致错误分流。

回退策略：
1. 共享解析模块保留 provider 级 fallback 钩子。
2. capability 分流引入运行时告警与熔断（配置异常时拒绝请求而非静默降级）。

---

**文档结束**
