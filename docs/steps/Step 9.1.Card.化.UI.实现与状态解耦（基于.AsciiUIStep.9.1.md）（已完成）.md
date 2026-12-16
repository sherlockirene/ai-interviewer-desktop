## Milestone 9 — MVP 功能闭环（从框架到可用）

#### 1) 功能概述
以现有工程能力为基础，闭合从 UI → 意图 → 流程 → 记忆 → AI → 结果 → 日志 的
完整 MVP 链路，确保可执行、可验收、可回滚。

#### 2) Stage Goals（阶段目标）
- Step 9.1：UI 区域与状态提示闭环
- Step 9.2：意图分发与流程编排闭环
- Step 9.3：短期/长期记忆检索与拼接闭环
- Step 9.4：AI 调用与结果契约闭环
- Step 9.5：日志与可观测闭环
- Step 9.6：回归与发布准备

#### 3) 验收标准 Check List
- UI 在各状态均有明确内容与样式（文本/按钮/区块）
- Intent → 状态转移有完整规则与重复处理
- 记忆检索失败不阻塞主流程
- AI 输出结构稳定且可渲染
- 日志覆盖关键边界且不含敏感信息
- MVP 回归测试通过

#### 约束与假设
- 不新增跨层耦合
- UI 仅消费 `InterviewViewState`
- Facade 不返回/变更领域状态

---

### Step 9.1 — Card 化 UI 实现与状态解耦（基于 AsciiUIStep.9.1.md）（已完成）

#### Overview
在保持现有工程分层不变的前提下，实现基于 InterviewCard 的 UI 重构，
完成内容结构与 STT / AI 状态的解耦，并支持多卡片切换与动画。

本 Step 的 UI 结构、区域划分、按钮位置与交互示意，
以 AsciiUIStep.9.1.md 作为唯一视觉与结构参考来源。

---

#### Goal
- 引入 InterviewCard 作为 UI 核心内容单元
- QuestionEditor 始终可编辑，不依赖 STT 状态
- AnswerViewer 仅依赖 Card.answer
- 支持多 Card 切换（鼠标 / 键盘）与平滑动画
- StatusBar 仅展示过程状态，不参与内容渲染判断
- 不破坏 Step 9.2 中定义的 Intent / 状态模型

---

#### Implementation Plan

##### 9.1.1 页面结构重构（Layout Skeleton）（已完成）

- 重构页面为固定四区域：
  - HeaderBar
  - CardViewport
  - InterviewCard（active）
  - StatusBar
- CardViewport 内仅渲染当前 active Card
- HeaderBar / StatusBar 独立于 Card 生命周期

参考设计：
- AsciiUIStep.9.1.md
  - “UI Layout（完整页面结构）”
  - “HeaderBar 功能结构汇总”

---

##### 9.1.2 InterviewCard 引入与数据绑定（已完成）

- 在 UI 层引入 InterviewCard 概念
- 每个 Card 包含：
  - questionText
  - answer（可为空）
- Card 为 UI 内容结构，不进入 Domain 层
- UI 维护 cards[] 与 activeCardIndex

参考设计：
- AsciiUIStep.9.1.md
  - “InterviewCard（内容单元结构）”

---

##### 9.1.3 QuestionEditor 行为解耦（已完成）

- QuestionEditor 始终渲染并保持可编辑
- 不再通过 stt.status 控制是否显示或可编辑
- STT 行为调整为：
  - partialText 仅作为 overlay 提示
  - finalText 仅在应用层显式写入 Card.questionText

参考设计：
- AsciiUIStep.9.1.md
  - “QuestionEditor（问题编辑与 STT 实时转写）”

---

##### 9.1.4 AnswerViewer 渲染逻辑调整（已完成）

- AnswerViewer 始终存在
- 渲染逻辑仅依赖：
  - 当前 Card.answer
  - ai.status（仅用于 loading / error 显示）
- 不因 Card 切换重置 AI 状态

参考设计：
- AsciiUIStep.9.1.md
  - “AnswerViewer（状态不影响结构）”

---

##### 9.1.5 Card 切换与动画实现（已完成）

- 支持通过以下方式切换 Card：
  - 鼠标点击（左右）
  - 键盘 ArrowLeft / ArrowRight
- 切换 Card 不触发 Intent
- 切换 Card 不改变 STT / AI 状态
- 使用 transform / opacity 实现水平滑动动画

参考设计：
- AsciiUIStep.9.1.md
  - “Card 切换视口（动画语义）”

---

##### 9.1.6 HeaderBar 功能补齐（已完成）

- 在 HeaderBar 中实现：
  - 音频输入源切换（system / mic）
  - 透明度快捷调整
  - 一键置顶（Always On Top）
- HeaderBar 不依赖 InterviewCard 状态

参考设计：
- AsciiUIStep.9.1.md
  - “HeaderBar 功能结构汇总”

---

##### 9.1.7 StatusBar 职责收敛（已完成）

- StatusBar 仅显示：
  - STT 状态（Idle / Listening）
  - AI 状态（Idle / Generating / Done / Error）
- StatusBar 不影响 Card 渲染
- StatusBar 不引入业务逻辑

参考设计：
- AsciiUIStep.9.1.md
  - “StatusBar（过程状态，仅提示）”

---

#### Test Acceptance

- Storybook 覆盖：
  - 单 Card（空问题 / 手动编辑 / STT 写入）
  - 多 Card 切换（鼠标 / 键盘）
  - AI generating / error 时切换 Card
- 验证：
  - QuestionEditor 始终可编辑
  - STT overlay 不覆盖用户输入
  - 切换 Card 不触发 STT / AI Intent
  - UI 无 layout shift

---

#### 约束与假设

- UI 仅消费 InterviewViewState 与 Card 数据
- Card index 不进入状态机
- UI 不通过 stt.status / ai.status 判断是否渲染内容
- 所有视觉与结构实现必须对齐 AsciiUIStep.9.1.md
- Step 9.1.x 必须按顺序完成并分别提交。未完成前一子步骤，不得开始下一子步骤。

---

#### 与 Step 9.2 的对齐约定

- Intent 仅作用于 Application 层
- Card 切换不产生 Intent
- STT / AI Intent 仅影响：
  - StatusBar 提示
  - 当前 Card 的内容更新

---

#### Test Acceptance

Storybook 覆盖：
- 单 Card：
  - 空问题 + 无答案
  - 手动输入问题
  - STT 填充问题
- 多 Card：
  - 左右切换
  - 键盘切换
  - 切换动画
- 状态解耦：
  - AI generating 时切换 Card
  - STT listening 时编辑问题

行为验证：
- QuestionEditor 始终可编辑
- 切换 Card 不触发 STT / AI
- STT 不覆盖用户手动编辑内容

---

#### 约束与假设

- Card 为 UI 层结构，不进入 Domain
- 状态机不得依赖 Card index
- UI 不通过状态判断是否渲染内容
- 不引入新的全局状态

---
