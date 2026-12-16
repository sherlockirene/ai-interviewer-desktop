## Milestone 6 — 集成日志系统（基于 Pino）

---

### 1) 功能概述

构建一个跨进程、可测试、可 mock、与业务逻辑解耦的日志系统。  
统一使用成熟库 **Pino** 作为底层实现，满足开发模式（dev）和生成模式（prod）不同日志级别要求。

---

### 2) Stage Goals（阶段目标）

- Step 6.1 — Logger 接口定义（已完成）    
- Step 6.2 — Pino 实现与环境切换（已完成）    
- Step 6.3 — 主进程日志接入（已完成）    
- Step 6.4 — Preload / Renderer 日志接入（已完成）  
- Step 6.5 — 单元测试与 Logger Mock  （已完成）
- Step 6.6 — 日志策略自动校验（已完成）  
- Step 6.7 — 敏感信息过滤 已完成） 
- Step 6.8 — 文档与使用示例（已完成）

---

### 3) 验收标准 Check List

- 所有日志调用均通过统一 Logger 接口执行
- dev 环境输出 `debug/info/warn/error`，prod 环境只输出 `info/warn/error`
- 不允许直接使用 `console.log / console.error`
- 单元测试中能断言日志行为
- 主进程与 Renderer 侧均接入 Logger
- 日志中无敏感数据输出
- 文档包含 Logger 使用示例

---

### 4) 约束与假设

- Logger 必须可 mock 与可被自动测试
- Logger 不影响业务逻辑流程
- 不引入第三方远程日志收集服务
- 日志库选型固定为 Pino
- 不在本 Milestone 引入监控/Tracing/Metrics

---

### Step 6.1 — Logger 接口定义（已完成）  

#### Overview

定义一个与日志库无关的统一 Logger 接口，使业务模块只依赖抽象，不依赖具体实现细节。

#### Goal

- 规范所有日志调用
- 阻止业务层直接依赖底层日志库
- Logger 可在测试中 mock

#### Implementation Plan

- 创建文件 `src/lib/logger/Logger.ts`
- 定义 `Logger` 接口，包含 `debug`, `info`, `warn`, `error`
- 每个方法接受 `(msg: string, meta?: object)`

#### Test Acceptance

- 单元测试能 import Logger 接口
- 能 mock Logger 并断言方法被调用
- 检查代码中无 `console.log` 或 Pino API 直接调用

#### 约束与假设

- Logger 仅定义接口，不含实现
- 不依赖具体日志库

---
