## Milestone 5 — 实时语音与交互增强

#### 1) 功能概述
在不破坏 batch 路径的前提下引入 streaming 能力。

#### 2) Stage Goals（阶段目标）
- Step 5.1：Streaming 抽象与 mock
- Step 5.2：应用层消费 streaming
- Step 5.3：实时 UX 展示
- Step 5.4：真实 provider 接入
- Step 5.5：Streaming UX + 自动触发策略

#### 3) 验收标准 Check List
- streaming 可选增强、不破坏 batch
- Application 层处理 partial/final/error
- UI 只消费 ViewState
- 单元测试覆盖 streaming 与 batch 并存
- 手动验证：启停/回退/权限/事件时序

#### 约束与假设
- streaming 不影响默认 batch 路径
- UI 不维护 streaming 状态机

---

### Step 5.1 — Streaming STT Provider 接口（已完成）

#### Overview
提供 streaming 抽象接口与 mock。

#### Goal
为实时转写建立稳定能力边界。

#### Implementation Plan
- 新增 streaming 类型（chunk/partial/final）
- provider 支持 batch/streaming 可选实现
- 服务层新增 streaming 入口与 mock provider

#### Test Acceptance
- 单元测试：mock provider 的 chunk→partial/final
- 半集成测试：service + mock 订阅/取消

#### 约束与假设
- 不修改既有 batch 类型/路径

---
