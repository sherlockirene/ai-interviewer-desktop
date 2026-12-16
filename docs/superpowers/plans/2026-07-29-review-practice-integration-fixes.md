# 复习工作区交互接线修复实现计划

> **面向 AI 代理的工作者：** 在当前 worktree 中逐项严格执行 TDD；禁止并行测试。

**目标：** 修复复习设置、语音回答可用性、成长详情滚动和只读详情返回语义。

**架构：** 只复用和扩展现有 Modal、Settings、Practice、CardViewport 与路由状态，不创建第二套页面或数据结构。每项修复形成独立提交。

**技术栈：** React、React Router、TypeScript、Vitest、Testing Library、Biome。

---

### 任务 1：复用设置模态框

**文件：**
- 修改 `src/renderer/features/settings/Settings.container.tsx`
- 修改 `src/renderer/pages/ReviewPlanWorkspace.container.tsx`
- 测试 `src/renderer/pages/__test__/ReviewPlanWorkspace.container.test.tsx`

- [x] 红测证明设置不改变路由、可关闭且使用嵌入设置内容。
- [x] 最小实现本地模态状态并删除 `/settings` 跳转。
- [x] 串行绿测、类型检查并提交。

### 任务 2：同步语音回答的 AI 复盘可用性

**文件：**
- 修改 `src/renderer/features/reviewPlan/ReviewPracticeSession.container.tsx`
- 测试 `src/renderer/features/reviewPlan/__test__/ReviewPracticeSession.container.test.tsx`

- [x] 红测证明 STT final 写入后无需手工编辑即可勾选 AI 复盘。
- [x] 在 Attempt 保存成功的统一边界同步回答可用性。
- [x] 串行绿测、语音回归并提交。

### 任务 3：成长详情使用单一外层滚动

**文件：**
- 修改 `src/renderer/features/interview/ui/interviewOverlay/CardViewport.tsx`
- 修改 `src/renderer/features/reviewPlan/ui/practice/PracticeCard.tsx`
- 测试对应 `__test__` 文件。

- [x] 红测锁定揭晓后的 Practice 使用页面滚动，普通面试卡保持内部滚动。
- [x] 增加显式滚动模式并仅由成长详情启用。
- [x] 串行绿测并提交。

### 任务 4：只读成长详情保持唯一返回语义

**文件：**
- 修改 `src/renderer/features/reviewPlan/ReviewPracticeSession.container.tsx`
- 修改 `src/renderer/pages/ReviewPlanOverview.container.tsx`
- 测试对应页面与组件测试。

- [x] 红测复现重复返回按钮及详情返回误推进队列。
- [x] 详情隐藏内部会话栏，外层返回只清除详情路由状态。
- [x] 串行绿测、纵向回归、类型与格式检查并提交。

### 最终验收

- [x] 串行覆盖工作区、设置、Practice、语音、成长详情和路由回归。
- [x] 交付手测路径：设置可关闭且不离开计划；STT 文本立即允许 AI 复盘；成长详情仅一个滚动区和一个返回入口；返回始终回到原计划总览。

验证证据：150 个测试文件、648 个测试以单 worker 串行通过；typecheck、变更范围 Biome 与 diff check 通过。全仓 lint 仍仅被 `tools/promo-video` 的既有 1 个错误和 3 个警告阻断，本修复未越界修改。
