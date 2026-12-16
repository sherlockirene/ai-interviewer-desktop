
## Milestone 1 — 工程底座与基础设施

#### 1) 功能概述
建立稳定、可运行、可测试的 Electron + React 工程骨架（不含业务功能）。

#### 2) Stage Goals（阶段目标）
- Step 1.1：完成项目初始化与目录结构固定
- Step 1.2：完成基础工具链与样式/格式化配置
- Step 1.3：完成测试/Storybook基础设施

#### 3) 验收标准 Check List
- `pnpm dev` 可启动并加载 renderer
- `pnpm lint` / `pnpm format` 可执行无阻塞
- `pnpm vitest` 通过基础示例测试
- `pnpm storybook` 能启动且至少渲染 1 个示例 story
- 不破坏 Milestone 1 之前的任何约束（无业务逻辑引入）

#### 约束与假设
- 仅搭建工程结构，不引入任何业务/领域逻辑
- 主进程与 renderer 分层清晰
- 不新增跨层耦合

### Step 1.1 — 项目初始化与目录结构确认（已完成）

#### Overview
初始化 Electron + React + TypeScript 并固定目录结构。

#### Goal
交付可启动的基础工程与清晰目录组织。

#### Implementation Plan
- 初始化 Electron + React + TypeScript 工程
- 固定 main/preload/renderer 分层结构
- 确保基础启动流程稳定

#### Test Acceptance
- 运行 `pnpm dev` 成功启动
- 主进程与 renderer 各自入口可定位并可运行

#### 约束与假设
- 不加入业务逻辑与功能模块

---
