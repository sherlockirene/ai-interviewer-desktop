# 统一请求主干收口设计（control-plane + lifecycle + legacy下线）

**版本**: 1.0  
**日期**: 2026-04-09  
**状态**: 已实现（2026-04-09）

---

## 1. 子项目范围与完成定义（DoD）

### 1.1 子项目目标

本轮只完成以下三项：

1. 所有 `qa/extraction` 请求统一走 `GenerateAnswerUseCase -> UnifiedAiRequestOrchestrator`。
2. `server/byok` 不再停留在日志桩，接入真实 control-plane port：
   - prepare: `reserve/authorize`
   - finalize: `report/settle/cancel`
3. 下线 replay 旧 AI 桥接主路径，避免新旧语义并存。

### 1.2 非目标

1. 不重写 provider 请求发送栈（含 openai-compatible runner）。
2. 不改 UI 视觉风格。
3. 不新增 provider capability 维度字段。

### 1.3 DoD（必须同时满足）

1. 运行时主路径入口唯一（结构脚本 + 引用扫描可验证）。
2. `executionMode=server` 必经 control-plane；`executionMode=byok` 严格跳过 control-plane。
3. 修复 extraction 流式会话生命周期问题（禁止提前 unsubscribe）。
4. replay 旧桥接路径不再被 UI action 调用。
5. 并发回归通过：多卡并发、取消隔离、错误隔离、token/performance 不串卡。

---

## 2. 架构与模块边界

### 2.1 唯一入口与分层角色

1. 对应用层公开唯一入口：`GenerateAnswerUseCase.execute(input)`。
2. `UnifiedAiRequestOrchestrator` 为内部执行器，不允许 feature/hook 直接构造与调用。
3. `mode=qa` 与 `mode=extraction` 共用同一 usecase 入口，仅 mode 语义不同。

### 2.2 固定三阶段生命周期

1. `prepare`
   - 读取 provider capability。
   - `server`: `reserve -> authorize`。
   - `byok`: 跳过 control-plane。
2. `execute`
   - 调用 `UnifiedAiRequestOrchestrator.execute`。
   - 统一流式回调、generation 过滤、实时 token/performance 累积。
3. `finalize`
   - 成功：`server -> report + settle`，`byok -> skip`。
   - 失败/取消：`server -> cancel`，`byok -> skip`。

### 2.3 端口边界

新增 `ControlPlanePort`（domain port）：

- `reserve`
- `authorize`
- `report`
- `settle`
- `cancel`

约束：

1. `ConfigPort.getProviderCapability(providerId)` 仅提供分流信息，不承载业务流程。
2. Prompt 组装由 usecase 统一触发（system/context/RAG/多轮），不允许分散在 feature 层重复实现。

### 2.4 并发模型

1. 每卡一个 `AiAnswerOrchestrator`，状态与 generation 独立。
2. `GenerateAnswerUseCase` 保持无状态（除 request id 计数器）。
3. 仅允许当前 generation 写入回调状态，过期回调全部丢弃。

### 2.5 旧路径处理策略

1. `InterviewReplayService -> replayAiOrchestrator/replayAiBridge` 退出主路径。
2. 允许短期保留“兼容壳”用于过渡测试，但必须被 lint 规则禁止新增引用。

---

## 3. 数据流与错误处理

### 3.1 统一请求数据流

输入字段：

- `mode/source/question/cardId/providerId/model/evidence/aiInput/orchestrator`

执行流程：

1. `startRequest -> beginStreaming`
2. `prepare`（按 capability）
3. `execute`（qa/extraction）
4. `onDelta` 更新 partial 与实时 telemetry
5. `onComplete/onError`
6. `finalize`（server 执行结算链）
7. `persist`（`saveAnswer/savePartial`）

### 3.2 Extraction 流式生命周期约束

1. `streamUnifiedAiRequest` 的 session 生命周期必须与 Promise settle 绑定。
2. 禁止“创建后立即 unsubscribe”。
3. timeout 采用 `first_token` 与 `total` 双阶段策略，取消路径必须可中断并回收。

### 3.3 错误模型统一

统一错误分类：

- `timeout(first_token|total)`
- `cancelled`
- `provider`
- `network`
- `validation`

策略：

1. `shouldPreservePartial(error)` 作为唯一 partial 保留入口。
2. 仅在不可保留 partial 时进入 `orchestrator.fail` 终态。

### 3.4 Control-plane 失败策略

1. `prepare` 失败：直接 fail，禁止 provider 调用（hard block）。
2. `finalize` 失败：
   - `report/settle` 失败：进入可重试补报队列。
   - `cancel` 失败：记录待对账状态并上报告警。

### 3.5 可观测字段统一

统一日志字段最小集合：

- `requestId`, `cardId`, `scopeKey`, `mode`, `source`, `providerId`, `executionMode`, `generation`
- `firstTokenLatencyMs`, `streamDeltaCount`, `fallbackOccurred`, `totalDurationMs`
- `controlPlanePhase`, `controlPlaneOutcome`, `errorType`, `errorCode`

---

## 4. 测试与验收矩阵 + 迁移步骤

### 4.1 回归测试矩阵

1. 主链路：
   - interview qa：成功/失败/取消/超时
   - replay qa：成功/失败/取消/超时
   - extraction：成功/失败/超时
2. 并发隔离：
   - 多卡并发流式互不覆盖
   - 单卡重入 generation 正确丢弃旧回调
3. control-plane：
   - server provider 触发完整 `prepare/finalize`
   - byok provider 全程不触发 control-plane
4. telemetry/performance：
   - 实时估算与最终 usage 合流正确
   - performance 字段在 completed/stopped 均完整

### 4.2 结构守门

1. lint 规则禁止：
   - 新增 legacy AI 入口调用
   - feature/hook 直接 new `UnifiedAiRequestOrchestrator`
   - replay 旧桥接模块新增消费
2. `lint:structure` 失败即阻断 CI。

### 4.3 迁移步骤（分阶段）

1. **阶段 A：稳定性修复**
   - 修 extraction stream session 生命周期。
   - 补齐 `ControlPlanePort` 基础实现与错误语义。
2. **阶段 B：主干统一**
   - 所有 qa/extraction 入口收敛到 `GenerateAnswerUseCase`。
   - replay UI action 不再走旧 bridge。
3. **阶段 C：旧路径下线**
   - 下线 replay legacy 主路径调用点。
   - 升级 lint 守门为“禁止新增 + 禁止运行时引用”。

### 4.4 完成判定

满足 1.3 DoD 全部条目，且回归矩阵全绿后，本子项目关闭。

---

## 5. “下线”执行定义与落地清单

### 5.1 下线定义（必须同时满足）

“下线”不是仅加 `@deprecated`，必须同时满足：

1. **调用下线**：运行时主路径不再调用旧模块。
2. **引用下线**：业务代码（非测试/迁移壳）不再 import 旧模块。
3. **守门下线**：lint/structure 脚本会阻止新增旧路径引用。
4. **物理下线**：过渡期结束后旧文件物理删除。

### 5.2 本轮下线对象（明确到模块）

1. replay 旧 AI 编排主路径：
   - `src/renderer/application/domain/replay/core/ai/replayAiOrchestrator.ts`
   - `src/renderer/application/domain/replay/core/ai/replayAiBridge.ts`
2. 兼容入口（仅允许短期壳）：
   - `executeAiRequest`（`aiRequestExecution.ts` 内兼容导出）
3. 旧状态语义映射（后续子项目）：
   - `idle/awaiting/generated/error` 到新状态的桥接逻辑。

### 5.3 下线实施动作（逐条可执行）

1. **先切流**
   - replay UI action 统一改为 `GenerateAnswerUseCase.execute(...)`。
   - `InterviewReplayService.generateAnswer` 不再作为主路径触发点。
2. **再封口**
   - 在结构脚本中把旧模块列为 forbidden import。
   - 对 `new UnifiedAiRequestOrchestrator(...)` 增加“仅允许 runtime factory/usecase wiring”白名单。
3. **最后删文件**
   - 先删除调用点，再删模块文件。
   - 删除后运行全量 typecheck + 目标回归，确保没有隐式动态 import 残留。

### 5.4 过渡期与删除时限

1. 过渡期最多 1 个迭代（建议 7 天内）。
2. 过渡期允许“兼容壳”存在，但必须：
   - 无业务入口调用；
   - 文件头注明 `compat-only` 与删除截止日期；
   - 在 lint 脚本中禁止新增消费方。
3. 超过时限未删除视为技术债违约，阻断后续 AI 架构扩展任务。

### 5.5 下线验收证据

每次下线 PR 必须附：

1. `rg` 引用计数：
   - 旧模块引用为 0（测试目录可单独说明）。
2. 结构守门输出：
   - `pnpm -C ai-interviewer lint:structure` 通过。
3. 功能回归：
   - 并发隔离、取消隔离、extraction 流式、control-plane 分流用例通过。

### 5.6 回滚边界

1. 允许按阶段回滚到“上一稳定提交”。
2. 不允许把旧主路径恢复为长期方案。
3. 如需临时回滚旧路径，必须同步附带：
   - 问题单号；
   - 回退截止日期；
   - 重新下线路线。

---

## 6. 风险与回滚

### 6.1 风险

1. 控制面真实接入后，历史 byok 假设路径可能暴露配置缺口。
2. 旧路径下线后，隐性调用点可能在低频场景暴露。

### 6.2 缓解

1. 在阶段 A 先补可观测字段与对账告警。
2. 迁移阶段保持 feature flag 或兼容壳，逐步切流。
3. 每阶段后运行最小验收集，不跨阶段堆叠风险。

### 6.3 回滚原则

1. 按阶段提交，按阶段回滚。
2. 不允许“恢复旧主路径”作为长期方案；仅用于临时止血，需带过期计划。
