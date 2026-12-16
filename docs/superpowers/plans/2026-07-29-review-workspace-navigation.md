# 复习工作区与专注复习导航实现计划

> **面向 AI 代理的工作者：** 在当前 `codex/replay-review` worktree 内使用 `superpowers-zh:test-driven-development` 串行实现；禁止并行运行测试。完成或提交前使用 `superpowers-zh:verification-before-completion`。

**目标：** 将复习功能重构为带计划管理侧栏的工作区和不可切换计划的独立专注复习页，并补齐可恢复会话与 macOS 窗口拖拽。

**架构：** 管理工作区只负责计划目录和总览，专注页通过持久化 `ReviewPracticeSession` 锁定计划版本、稳定队列和当前草稿。现有 `ReviewPlanPage.container.tsx` 按工作区加载、工作区页面和专注页面拆分，UI 继续只消费 DisplayModel 与回调。

**技术栈：** TypeScript、React、React Router、Storybook、Vitest、SQLite、现有 Facade/Preload/Main、现有 QA/STT/音频组件。

**设计规格：** [复习工作区与专注复习导航设计](../specs/2026-07-29-review-workspace-navigation-design.md)

---

## 执行与验收规则

- 所有关键数据结构、公共 API 及参数必须有中文注释。
- 每项逻辑先写红测并串行确认失败，再写最小实现并串行转绿。
- 先完成全部 UI 的 Storybook 验收，再接真实持久化和页面业务。
- 不私自启动 Electron、Storybook、打开页面或截图；视觉验收只提供 Story 路径。
- 自动化测试由执行者完成。只有 Storybook 视觉可验收或真实业务链路可手测时才停止。
- 每个独立功能通过后立即提交，不积压为大提交。

## 文件拆分决策

- `src/renderer/pages/ReviewPlanPage.container.tsx` 已超过 500 行，不再增加新职责；拆为路由入口、工作区容器、专注页容器和共享加载 hook。
- `src/renderer/features/reviewPlan/ReviewPracticeSession.container.tsx` 保留单卡业务组合职责；页面导航和会话持久化移出。
- 新建 `src/renderer/features/reviewPlan/ui/workspace/` 承载侧栏与工作区壳；不把计划目录逻辑塞入现有总览组件。
- 新建 `src/renderer/features/reviewPlan/ui/practicePage/` 承载独立专注页壳；内部继续复用现有 Practice/Growth 组件。
- 新建 `src/main/reviewPlan/reviewPracticeSessionStore.ts` 隔离会话持久化，`ReviewPlanStore.ts` 只扩展公开入口。

## 阶段一：契约与正常态 UI

### 任务 1：冻结专注会话与计划目录契约

**文件：**
- 创建 `src/shared/review-plan/practiceSessionTypes.ts`
- 修改 `src/shared/review-plan/types.ts`
- 创建 `src/renderer/features/reviewPlan/model/display/reviewPlanLibraryDisplayModel.ts`
- 修改 `src/renderer/features/reviewPlan/model/reviewPlanDisplayModels.ts`
- 测试 sibling `__test__`

- [x] 红测锁定 `ReviewPracticeSession`、四组计划目录、分页、搜索、批量动作与中文注释边界。
- [x] 串行确认红测失败。
- [x] 实现最小类型和纯映射契约，不接持久化与页面。
- [x] 串行转绿、typecheck、Biome，并提交。

### 任务 2：计划工作区正常态 Story

**文件：**
- 创建 `src/renderer/features/reviewPlan/ui/workspace/ReviewPlanWorkspaceShell.tsx`
- 创建 `src/renderer/features/reviewPlan/ui/workspace/ReviewPlanSidebar.tsx`
- 创建 `src/renderer/features/reviewPlan/ui/workspace/ReviewPlanSidebarGroup.tsx`
- 创建对应 `__test__`、`__storybooks__` 与生产级 fixture

- [x] 红测锁定可折叠侧栏、独占搜索行、创建/批量操作、四组零数量隐藏、每组最近五份、“查看全部”分页和底部设置。
- [x] 串行确认红测失败。
- [x] 实现正常态 Story；主内容复用现有 `ReviewPlanOverview`，仅用展示模型和回调。
- [x] 串行转绿、typecheck、Biome，并提交。

**视觉验收门 1：** 用户在 Storybook 确认展开与折叠工作区正常态后再继续。

视觉修正采用既有面试页分栏行为：复用共享 `ResizableSplitter`，顶部左侧常驻侧栏切换按钮，默认隐藏批量复选框，四周保留安全边距，并移除重复的工作区标题。修正继续执行任务 2 的红—绿循环和独立提交。

第二轮视觉修正分两次提交：先锁定完整工作区测量下的线性拖拽、原生标题栏安全区和侧栏标题图标操作；再锁定 Hover 归档/恢复/删除、显式批量全选/分类选择、跨分类仅删除与复用全局二次确认。

### 任务 3：独立专注页正常态 Story

**文件：**
- 创建 `src/renderer/features/reviewPlan/ui/practicePage/ReviewPracticePageShell.tsx`
- 创建对应 `__test__`、`__storybooks__`
- 复用 `PracticeCard`、成长态与历史回答 Dock

- [x] 红测锁定无侧栏、无返回面试、无暂停按钮，仅保留返回总览、计划名、队列进度和历史回答。
- [x] 红测锁定管理壳与专注壳顶部拖拽安全带及全部交互区 `app-no-drag`。
- [x] 实现未揭晓和揭晓后成长态正常 Story。
- [x] 串行转绿、typecheck、Biome，并提交。

**视觉验收门 2：** 用户确认专注页正常态与成长态后再补异常状态。

## 阶段二：UI 非正常态

### 任务 4：工作区与专注页状态补齐

**文件：**
- 扩展 workspace/practicePage 的 `__test__` 与 `__storybooks__`
- 创建 `workspace/ReviewPlanWorkspaceState.tsx` 和 `practicePage/ReviewPracticePageState.tsx`，只承载原位状态提示

- [x] 工作区覆盖无计划、加载失败、搜索无结果、单组全部列表、批量选择、批量部分失败和生成失败。
- [x] 专注页覆盖恢复中、草稿保存中、保存失败、会话不可恢复和 STT 停止失败。
- [x] 所有状态从正常布局原位演化，并提供明确恢复动作。
- [x] 串行验证并提交。

**视觉验收门 3：** 用户确认全部 UI 状态后进入真实业务接入。

## 阶段三：持久化与业务接入

### 任务 5：持久化 ReviewPracticeSession

**文件：**
- 创建 `src/main/reviewPlan/reviewPracticeSessionStore.ts`
- 修改 `src/main/reviewPlan/reviewPlanDbInit.ts`、`ReviewPlanStore.ts`、IPC 注册
- 修改 preload API、Renderer Facade 与共享 IPC
- 测试各层 sibling `__test__`

- [x] 红测锁定创建、幂等保存、恢复、推进、完成、归档保留和删除计划清理未完成会话。
- [x] 实现 SQLite、Main、Preload、Facade 薄链路。
- [x] 串行验证并提交。

### 任务 6：接入计划目录和工作区路由

**文件：**
- 创建 `src/renderer/pages/ReviewPlanWorkspace.container.tsx`
- 创建 `src/renderer/pages/hooks/useReviewPlanWorkspaceLoad.ts`
- 收缩 `src/renderer/pages/ReviewPlanPage.container.tsx`
- 修改 `src/renderer/app/routes.tsx`
- 更新页面与路由测试

- [x] 红测锁定 `/review` 默认选择、`/review/plans/:planId` 切换、空态、创建成功选中、删除后选择下一计划和返回面试仅在总览出现。
- [x] 接入本地搜索、四组分页、折叠宽度持久化和批量动作矩阵。
- [x] 旧 query 地址只做一次性兼容跳转。
- [x] 串行验证并提交。

### 任务 7：接入独立专注复习路由

**文件：**
- 创建 `src/renderer/pages/ReviewPracticePage.container.tsx`
- 创建 `src/renderer/application/domain/reviewPlan/ReviewPracticeSessionService.ts`
- 扩展现有 Practice 容器的保存/推进回调，不复制 QA、STT 或音频逻辑
- 更新路由、服务和页面测试

- [x] 红测锁定开始/继续创建或恢复 session、计划版本锁定、返回总览自动停止 STT 并保存草稿、保存失败不离页。
- [x] 红测锁定完成一张后去重追加新到期卡但不打乱现有顺序，最后一张完成后回到来源总览。
- [x] 实现应用服务和页面编排；专注页不得暴露计划切换或返回面试。
- [x] 串行验证并提交。

## 阶段四：闭环验证

### 任务 8：纵向回归与真实手测入口

- [x] 串行运行计划 Store/IPC、路由、工作区、Practice、音频、STT、FSRS 与总览聚合回归。
- [x] 运行 typecheck、变更范围 Biome 和 `git diff --check`；记录全仓 lint 的既有阻塞但不越界修改。
- [x] 确认工作区干净、提交边界清晰。
- [x] 交付实际手测路径：状态栏进入复习 → 切换/搜索计划 → 开始复习 → 返回自动保存 → 继续恢复 → 完成本轮回到总览并看到变化。

验证证据：76 个测试文件、322 个测试以单 worker 串行通过；typecheck、变更范围 Biome 与 diff check 通过。全仓 lint 仅被 `tools/promo-video` 中既有的 1 个错误和 3 个警告阻断，本阶段未越界修改。

**最终验收门：** 只有以上真实流程可在程序中操作时停止，请用户验收；自动化步骤中不得无成果停下。
