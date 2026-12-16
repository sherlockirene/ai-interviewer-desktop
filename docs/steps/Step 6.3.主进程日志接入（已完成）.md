### Step 6.3 — 主进程日志接入（已完成）

#### Overview

在 Electron 主进程初始化并使用 Logger，替换所有原始控制台输出。

#### Goal

- 统一所有主进程日志输出
- 避免直接 console 调用

#### Implementation Plan

- 在 `main.ts` 初始化 Logger
- 用 Logger 替换所有主进程日志调用
- 错误使用 `logger.error`

#### Test Acceptance

- 代码库中无 `console.log / console.error` 在主进程文件中出现
- 主进程错误路径均调用 `logger.error`

#### 约束与假设

- 主进程无直接访问浏览器端

---
