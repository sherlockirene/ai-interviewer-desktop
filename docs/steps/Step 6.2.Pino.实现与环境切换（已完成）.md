### Step 6.2 — Pino 实现与环境切换（已完成）  

#### Overview

基于 Pino 实现 Logger，并根据环境变量切换不同日志级别和输出格式。

#### Goal

- 实现 PinoLogger
- 支持 dev/prod 两种日志策略

#### Implementation Plan

- 编写 `src/lib/logger/pinoLogger.ts`
- dev: level=debug；支持 pretty print
- prod: level=info；只输出 info/warn/error；JSON 结构化
- Logger 实例通过抽象接口对外暴露

#### Test Acceptance

- 切换 `NODE_ENV=development` 时输出 includes debug log
- 切换 `NODE_ENV=production` 时 debug 不输出
- 日志格式符合 dev/prod 规则

#### 约束与假设

- 不允许在日志实现中输出敏感字段
- 不引入其他日志库

---
