# HOW TO WORK WITH AI Agent.md
## 使用 Codex 按 plan.md 推进项目的操作说明书

> 本文档用于指导人类开发者如何与 Agent（以Codex为例）协作，
> 以确保项目严格按照 plan.md 推进，
> 避免一次性生成过多代码、上下文失控或工程结构被破坏。

---

## 一、文档分工说明

| 文件 | 作用 |
|------|------|
| README.md | 项目背景与目标说明（给人看） |
| plan.md | 项目阶段、里程碑、Step（做什么、什么时候做） |
| AGENTS.md | 工程规则与 AI 行为约束（不能怎么做，必须做什么） |
| HOW_TO_WORK_WITH_CODEX.md | 如何与 Codex 协作（怎么说话、怎么推进） |

说明：
- Codex 不会自动执行 plan.md
- 必须通过 Prompt 显式引用 plan.md

---

## 二、与 Codex 协作的三大原则

### 原则 1：一次只做一个 Step
- 每次对话只对应 plan.md 中的一个 Step
- 不允许跨 Milestone 或合并多个 Step

### 原则 2：先计划，后实现
- 核心模块必须先让 Codex 输出执行计划
- 人类确认后，才允许生成代码

### 原则 3：不依赖对话记忆
- 每个关键会话都假设 Codex 会“失忆”
- 状态以 plan.md + 当前代码为准

---

## 三、标准工作流

1. 选定一个 Milestone / Step
2. 使用对应的标准 Codex Prompt
3. 审查 Codex 给出的执行计划
4. 确认后允许生成代码
5. 人类 Review
6. Git Commit
7. 更新 plan.md 中的完成状态
8. 结束当前会话

---

## 四、统一的会话初始化 Prompt（每次必用）

```text
请先完整阅读并遵守以下文件：
- plan.md
- AGENTS.md

当前项目状态：
- 已完成：<已完成的 Milestone / Step>
- 当前目标：<Milestone X / Step Y>

如果你发现 plan.md 或 AGENTS.md 与当前代码不一致，
请先指出问题，不要直接修改代码。
```

---

## 五、Milestone 标准 Codex Prompt

以下 Prompt 为模板，
每次只填写当前 Step，不可一次执行整个 Milestone。

---

### Milestone 1：工程底座与基础设施

目标：
- 建立稳定、可运行、可测试的工程骨架
- 不实现任何业务功能

```text
请先阅读 plan.md 和 AGENTS.md。

当前任务：
- Milestone 1：工程底座与基础设施
- Step：<例如 1.1 / 1.2 / 1.3>

目标：
- 完成当前 Step 的工程基础能力
- 不实现任何业务功能

约束：
- 不引入未经确认的新依赖
- 不修改 AGENTS.md
- 不进入后续 Milestone

执行方式：
1. 先给出你将进行的修改计划（文件级别）
2. 等我确认后再生成代码
3. 完成后停下来
```

---

### Milestone 2：感知能力构建（音频 / OCR）

目标：
- 构建系统输入能力
- 不涉及 AI 推理或记忆

```text
请先阅读 plan.md 和 AGENTS.md。

当前任务：
- Milestone 2：感知能力构建
- Step：<2.1 / 2.2 / 2.3>

目标：
- 实现音频、STT 或 OCR 输入模块
- 输出统一、可复用的数据结构

约束：
- 不实现 AI 推理逻辑
- 不实现 UI 展示
- 业务逻辑放在非 UI 层
- 必须可被单元测试覆盖

请先输出执行计划，不要生成代码。
```

---

### Milestone 3：智能与记忆系统

目标：
- 实现 AI 推理与上下文管理
- 属于高风险核心模块

```text
请先阅读 plan.md 和 AGENTS.md。

当前任务：
- Milestone 3：智能与记忆系统
- Step：<3.1 / 3.2 / 3.3>

目标：
- 实现 AI 问答或记忆能力
- 保持与 UI 解耦

约束：
- 必须通过参数化接口支持多 AI Provider
- 不允许复制粘贴实现多 Provider
- 所有核心逻辑必须可单元测试

执行方式：
1. 只输出详细执行计划
2. 标注关键设计点与潜在风险
3. 等我确认后再进入实现阶段
```

---

### Milestone 4：UI 集成与可用性

目标：
- 将已有能力整合为用户可用界面

```text
请先阅读 plan.md 和 AGENTS.md。

当前任务：
- Milestone 4：UI 集成与可用性
- Step：<4.1 / 4.2 / 4.3>

目标：
- 实现用户可见 UI 功能
- 不改变底层业务逻辑

约束：
- UI 代码仅限 src/renderer
- 不直接访问系统或业务逻辑
- 用户可见 UI 必须提供 Storybook story

完成后停下来。
```

## 六、什么时候应该中断 Codex

立即中断当前执行，如果出现以下情况：

- 实现了 plan.md 中未描述的功能
- 同时推进多个 Step
- 修改 AGENTS.md 或核心目录结构
- 引入未经确认的新依赖

中断是正常操作，不是失败。

---

## 七、核心理念

Codex 是执行者，而不是项目负责人。
项目节奏、边界和完成标准，永远由人来控制。

---

## 结束说明

当项目出现失控、混乱或不可追踪风险时，
请回到本说明书，从单一 Step 重新开始。


