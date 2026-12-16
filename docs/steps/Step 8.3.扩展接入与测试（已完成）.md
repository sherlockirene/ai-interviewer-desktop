### Step 8.3 — 扩展接入与测试（已完成）

#### Overview
通过 ExtensionRegistry 完成接入并测试。

#### Goal
确保扩展可插拔且不影响现有行为，并覆盖成功/失败路径。

#### Implementation Plan
- 注册扩展到 `ExtensionRegistry`
- 通过 mock 扩展验证执行路径
- 失败路径不影响核心流程与状态

#### Test Acceptance
- mock 扩展可执行
- 成功/失败路径均有测试覆盖
- 失败路径可控且不影响核心状态

#### 约束与假设
- 扩展失败不改变应用状态
- 不引入 UI 直接调用扩展

---
