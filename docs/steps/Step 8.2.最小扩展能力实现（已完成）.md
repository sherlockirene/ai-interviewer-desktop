### Step 8.2 — 最小扩展能力实现（已完成）

#### Overview
实现一个可运行的最小扩展能力。

#### Goal
验证扩展接口能承载真实功能，并产出可被测试验证的结果。

#### Implementation Plan
- 基于 `ExtensionCapability` 实现“回答快照格式化导出”
- 输入仅来自 `ExtensionContext.getViewState()`
- 输出为结构化 Markdown（标题、摘要、要点、解释、元信息）
- 失败路径返回 `execution_failed`，不影响核心流程

#### Test Acceptance
- 单元测试覆盖输入→输出结构
- 空/缺失字段有可预测的降级输出

#### 约束与假设
- 不修改核心应用流程
- 不新增 Facade/IPC 依赖

---
