### Step 6.5 — 单元测试与 Logger Mock（已完成）

#### Overview

保证所有日志行为可在单元测试层验证，并能 mock 断言日志调用。

#### Goal

- Logger 可被 mock
- 单测能校验日志输出边界

#### Implementation Plan

- 编写 Logger mock 实现
- 在测试中断言 logger 调用

#### Test Acceptance

- 某模块执行时正确调用 `logger.debug/info/warn/error`
- 测试不输出实际日志

#### 约束与假设

- 测试不能依赖输出到控制台

---
