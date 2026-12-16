### Step 4.9 — macOS Speech STT 接口契约与错误模型（已完成）

#### Overview
统一 STT IPC 契约与错误模型。

#### Goal
renderer 不感知 macOS 类型，错误统一为产品级状态。

#### Implementation Plan
- 定义 preload STT API
- 约定错误码：permission_denied/provider_not_configured/retryable/fatal

#### Test Acceptance
- 单元测试：错误映射函数与契约稳定
- 半集成测试：preload + mock main 事件订阅

#### 约束与假设
- renderer 仅通过 Facade 访问 STT

---
