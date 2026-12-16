### Step 7.2 — 扩展能力准备（已完成）

#### Overview
为插件/Skill 扩展预留接口。

#### Goal
保证核心模块可独立接入新能力。

#### Implementation Plan
- 抽象扩展点接口
- 明确依赖边界与生命周期

#### Test Acceptance
- 新能力可通过 mock 接入验证
- 核心模块无需修改即可扩展

#### 约束与假设
- 扩展不得破坏既有层次与契约

---
