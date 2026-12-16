### Step 6.6 — 日志策略自动校验（已完成）

#### Overview

提供脚本或测试自动判断 dev 与 prod 配置是否正确。

#### Goal

- 自动校验日志环境策略

#### Implementation Plan

- 编写小脚本测试 dev/prod 行为
- 集成到 CI

#### Test Acceptance

- dev 环境 `debug` 输出存在
- prod 环境 `debug` 输出不存在

#### 约束与假设

- Node 环境通过 `NODE_ENV` 控制

---
