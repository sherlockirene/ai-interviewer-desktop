### Step 4.11 — preload/renderer 接入与并发验证（已完成）

#### Overview
连接 STT 与 AI，确保并发互不阻断。

#### Goal
ViewState 仅接收产品级错误。

#### Implementation Plan
- preload 转发 main 事件
- renderer Facade + ApplicationService 处理 partial/final
- 设备选择从 UI store 传入

#### Test Acceptance
- 单元测试：Facade 事件转发与错误不泄漏
- 自动测试：STT 与 AI 并发互不污染
- 手动 STT smoke test

#### 约束与假设
- UI 不直接处理 STT/AI 事件

---
