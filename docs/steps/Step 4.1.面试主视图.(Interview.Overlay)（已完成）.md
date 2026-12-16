
## Milestone 4 — 用户界面与产品化

#### 1) 功能概述
将 AI 能力转化为可用、可测试的产品级 UI，保持架构边界。

#### 2) Stage Goals（阶段目标）
- Step 4.1：Interview Overlay 主视图
- Step 4.2：Settings 偏好页
- Step 4.3：About/诊断页
- Step 4.4–4.8：Application/Facade/状态模型/连接时机收敛
- Step 4.9–4.11：macOS STT 契约与接入
- Step 4.12：Milestone 4 完成判定与回归

#### 3) 验收标准 Check List
- UI 仅消费 ViewState，不含业务逻辑/异常对象
- Storybook 覆盖所有 UI 状态
- Application 层/Facade 层单元测试齐全
- `pnpm vitest`、`pnpm test:storybook` 通过
- 真实 STT/AI 失败仅表现为产品状态
- 不破坏 Milestone 1–3 的架构边界与可替换性

#### 约束与假设
- UI 文案必须可本地化替换
- UI 不直接依赖 IPC/Provider/AI SDK
- Application 层不依赖 UI

---

### Step 4.1 — 面试主视图 (Interview Overlay)（已完成）

#### Overview
构建统一面试视图，展示问题与答案并反馈状态。

#### Goal
交付单一 Overlay 页面与核心三大区域（Status/Question/Answer）。

#### Implementation Plan
- StatusBar：设备、Mic/STT/AI 状态、置顶/透明度
- QuestionArea：最终问题展示与“生成答案”
- AnswerArea：Summary/KeyPoints/Explanation/复制能力

#### Test Acceptance
- Storybook：空状态/识别中/等待/结果/错误均覆盖
- UI 组件渲染断言（如有）

#### 约束与假设
- UI 不含 AI 调用逻辑
- UI 不感知 STT 内部细节

---
