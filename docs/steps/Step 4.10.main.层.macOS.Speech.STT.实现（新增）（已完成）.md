### Step 4.10 — main 层 macOS Speech STT 实现（新增）（已完成）

#### Overview
实现 macOS Speech.framework 的流式识别。

#### Goal
支持 partial/final、权限与设备切换。

#### Implementation Plan
- main/native 实现识别与 IPC 事件推送
- 权限拒绝映射为产品级错误
- dev-only 兜底授权流程说明

#### Test Acceptance
- 手动集成测试：partial/final 输出与权限路径
- 半集成测试（可选）：mock bridge 事件顺序

#### 约束与假设
- renderer 侧不感知 macOS 类型

---
