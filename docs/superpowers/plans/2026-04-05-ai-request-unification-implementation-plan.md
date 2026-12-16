# AI 请求统一化实施计划

**日期**: 2026-04-05  
**范围**: 提取链 + 问答链统一请求编排；provider 解析收敛  
**依据**: `docs/superpowers/specs/2026-04-05-ai-request-unification-supplement-design.md`

---

## 0. 目标与约束

目标：
1. 仅保留一个请求主入口：`UnifiedAiRequestOrchestrator.execute(input)`。
2. 提取链与问答链通过 `mode: extraction | qa` 共享同一生命周期。
3. `server/byok` 分流由 capability 决定，控制面逻辑不分叉。
4. provider 解析复用 `RobustJsonParser`，不新增并行解析内核。

约束：
1. 仅做架构收敛，不改变业务数据结构。
2. 不替换现有 `openai-compatible runner`。
3. 可兼容迁移，但禁止新增平行入口。

---

## 1. Phase A：统一入口与输入契约

### A1. 新增统一请求输入类型
- 新增 `UnifiedAiRequestInput`（包含 `mode/source/question/cardId/providerId/model/evidence`）。
- 保留旧输入类型的兼容映射层。

### A2. 建立统一入口接口
- 新增 `UnifiedAiRequestOrchestrator.execute(input)`。
- 将旧入口改为薄代理（内部调用统一入口），并加 `@deprecated`。

### A3. 编译期守卫
- 添加类型/导出约束，避免在 application 层暴露第二入口。

验收：
- 全量 typecheck 通过。
- 检索仅存在一个“主入口实现”。

---

## 2. Phase B：提取链/问答链 use case 收敛

### B1. UseCase 参数化
- 将提取链与问答链统一到一个 use case，`mode` 驱动 prompt 和结果处理语义。

### B2. 卡片与持久化策略统一
- 保持卡片策略差异（interview 新建卡、replay 复用卡）但走同一生命周期。

### B3. 停止/错误/partial 统一
- 提取链和问答链统一 `stop`, `timeout`, `fallback`, `partial` 行为。

验收：
- 提取和问答用同一个 use case 实现文件。
- interview/replay 回归测试通过。

---

## 3. Phase C：控制面 capability 分流统一

### C1. capability 解析标准化
- 统一使用 provider capability 决定执行模式：`server` / `byok`。

### C2. lifecycle 对齐
- 在同一生命周期中执行：
  - `server`: `reserve -> authorize -> provider -> report -> settle/cancel`
  - `byok`: `skip control-plane prepare/finalize`，但流程阶段不变。

### C3. 负面路径与日志一致化
- 分流日志字段统一（providerId, executionMode, generation, cardId）。

验收：
- server provider 必经控制面链路测试通过。
- byok provider 不触发控制面测试通过。

---

## 4. Phase D：provider 解析收敛（复用 RobustJsonParser）

### D1. 新增 provider 薄适配入口
- 新增 `src/lib/ai/providers/parsing/parseStructuredAnswerContent.ts`。
- 内部复用：
  - `RobustJsonParser`
  - `openAiCompatibleRunner.shared` payload 提取基础

### D2. 替换重复解析点
- 迁移：`aliyun/dashscope/volcengine/anthropic`。
- 保留 provider 特有请求与错误语义，不保留重复解析实现。

### D3. fallback 与 reasoning 统一规则
- 固化 JSON / 嵌入 JSON / 文本 fallback / reasoning 合并行为。

验收：
- 四个 provider 不再包含完整重复解析流程。
- provider 解析测试与现有 runner 测试通过。

---

## 5. Phase E：旧路径收口与清理

### E1. 旧入口清理
- 删除迁移完成后的旧 flow 主路径调用。

### E2. 旧解析调用清理
- 从主路径移除旧解析模块调用（仅保留短期兼容壳或直接删除）。

### E3. 文档与注释同步
- 更新迁移说明与 deprecation 注释，确保删除时间和替代方案一致。

验收：
- 主路径不再引用旧 flow / 旧解析实现。
- deprecation 列表可审计。

---

## 6. 测试与验证清单

1. 类型与静态检查
- `pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer typecheck`

2. provider 解析相关
- 运行 provider 解析与 openai-compatible runner 相关测试集

3. interview/replay 相关
- 运行问答链 + replay 链关键测试集

4. extraction 相关
- 运行提取解析与结果解释链测试集

5. 回归烟测
- 验证提取链和问答链均可走统一入口并输出结构化结果

---

## 7. 交付标准

满足以下条件才可合入：
1. 统一入口达成：仅一个请求主入口。
2. 双链统一达成：提取/问答共享 use case 生命周期。
3. 分流规则达成：server/byok 行为由 capability 决定且测试覆盖。
4. 解析收敛达成：provider 重复解析逻辑移除，复用 `RobustJsonParser`。
5. 回归通过：关键测试全部通过。

---

## 8. 实施顺序建议

1. A（入口契约）
2. B（use case 收敛）
3. C（控制面分流统一）
4. D（provider 解析收敛）
5. E（清理收口）

理由：先锁接口，再收流程，再收解析，最后清理，回滚风险最小。

