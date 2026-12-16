# S01E02 复习计划完整旅程 实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 superpowers:subagent-driven-development（推荐）或 superpowers:executing-plans 逐任务实现此计划。步骤使用复选框（`- [x]`）跟踪进度。
>
> **精简计划约定（用户要求）：** 本计划只记录每个任务的「目标 / 文件 / 红→绿信号 / 验收 / commit」，**不预置完整代码**——代码在执行时按 TDD 现写。所有画面/交互/状态细节以设计文档为准，不在此重复：
> 📄 `docs/superpowers/specs/2026-07-31-s01e02-review-plan-journey-design.md`
> 任何时刻按未勾选的第一个步骤即可恢复进度。

**目标：** 在 `storybook:video`(6007) 里让 E01 可交互走完整流程，并新建 E02「复习计划完整旅程」版本化 videoStories 基线（Baseline + Interactive），删除过期的 `review-plan.overview.v1`。

**架构：** 双 story 结构（Baseline 定格供视频 / Interactive 供人点击）+ 真实页面壳组装 + fixtures 由真实 mapper 从领域快照生成 + manifest 双注册表。严禁导入 `__storybooks__`。

**技术栈：** React + Storybook（`.storybook-video`，6007）+ vitest + Remotion（视频阶段）+ 项目现有 reviewPlan 真实组件与 mapper。

---

## 阶段 A：E01 恢复交互（先行）

参考实现：`videoStories/interview/journey-v1/usePrototypeJourney.ts`（现成状态机）、现有 `JourneyBaseline.stories.tsx`。**不改** `JourneyBaseline.tsx`。

### 任务 A1：E01 Interactive story（接 usePrototypeJourney + 顶部阶段按钮）

**文件：**
- 创建：`src/renderer/videoStories/interview/journey-v1/JourneyInteractive.tsx`（阶段按钮条 + `usePrototypeJourney` 接线）
- 修改：`src/renderer/videoStories/interview/journey-v1/JourneyBaseline.stories.tsx`（新增 `Interactive` story，或就近新建 stories 文件）
- 测试：`src/renderer/videoStories/interview/journey-v1/__test__/JourneyInteractive.test.tsx`

- [x] 步骤 1：写失败测试——渲染 Interactive，断言顶部阶段按钮数=`JOURNEY_PHASES.length`，点击按钮切换到对应阶段的可见锚点。
- [x] 步骤 2：运行确认失败（组件未定义）。`pnpm vitest run <path>`
- [x] 步骤 3：实现 `JourneyInteractive`（复用 `usePrototypeJourney`，顶部按钮跳阶段）。
- [x] 步骤 4：运行确认通过。
- [x] 步骤 5：`pnpm storybook:video` 自查 6007 里 E01 可点击（渲染由用户执行，Agent 不看图）。
- [x] 步骤 6：commit `feat(video): E01 可交互 story 恢复完整流程`

**验收：** 6007 面板 E01 出现 `Baseline`(视频用) + `Interactive`(可点)，Interactive 能点走 12 阶段。

---

## 阶段 B：E02 状态模型与 manifest 契约

参考：`videoStories/interview/journey-v1/{journeyPhases.ts,manifest.ts}`、`videoStories/{manifestRegistry.ts,runtimeRegistry.tsx}`、`contracts/VideoStoryManifest.ts`。

### 任务 B1：状态常量 + manifest

**文件：**
- 创建：`src/renderer/videoStories/review-plan/workspace-v1/reviewPlanWorkspaceStates.ts`（导出 `REVIEW_PLAN_WORKSPACE_STATES`，9 态见设计文档一节）
- 创建：`src/renderer/videoStories/review-plan/workspace-v1/manifest.ts`（`review-plan.workspace.v1`，字段见设计文档三节）
- 测试：`src/renderer/videoStories/review-plan/workspace-v1/__test__/manifest.test.ts`

- [x] 步骤 1：写失败测试——manifest `id/version/stateIds/anchors/formats/canvas` 符合契约；`stateIds` 等于 9 态常量。
- [x] 步骤 2：运行确认失败。
- [x] 步骤 3：实现常量 + manifest。
- [x] 步骤 4：运行确认通过。
- [x] 步骤 5：commit `feat(video): E02 workspace 状态与 manifest`

### 任务 B2：双注册表登记

**文件：**
- 修改：`src/renderer/videoStories/manifestRegistry.ts`（追加 `reviewPlanWorkspaceV1Manifest`）
- 修改：`src/renderer/videoStories/runtimeRegistry.tsx`（追加 `'review-plan.workspace.v1'` → `ReviewPlanWorkspaceBaseline`）
- 测试：现有 registry 测试（若无则在 `__test__` 补一条注册存在性断言）

- [x] 步骤 1：写/改失败测试——`getVideoStoryManifest('review-plan.workspace.v1')` 非空且运行时有组件。
- [x] 步骤 2：运行确认失败（此时 Baseline 组件尚未建，可先用占位再于任务 C2 替换，或调整任务顺序）。
- [x] 步骤 3：登记两个注册表。
- [x] 步骤 4：运行确认通过。
- [x] 步骤 5：commit `feat(video): 注册 E02 workspace 基线`

---

## 阶段 C：E02 fixtures 与 Baseline / Interactive

参考：真实组件 `reviewPlan/ui/{directions,overview,practice,growth,workspace,practicePage}`、真实 mapper `reviewPlan/model/{reviewPlanOverviewMapper,cardGrowthMapper}`、协调范式 `journey/__storybooks__/ReviewPlanJourneyHarness.tsx`（仅参考，不导入）。

### 任务 C1：fixtures（两份领域快照 → 真实 mapper 生成 DisplayModel）

**文件：**
- 创建：`src/renderer/videoStories/review-plan/workspace-v1/fixtures/`（`snapshot-before`、`snapshot-after` 及导出的派生 DisplayModel）
- 测试：`.../workspace-v1/__test__/fixtures.test.ts`

- [x] 步骤 1：写失败测试——断言 after 相对 before 的可观察差异（今日队列数 -1、目标卡 `nextReview` 后移、trend 点数 +1）。差异来自真实 mapper，非手写数字。
- [x] 步骤 2：运行确认失败。
- [x] 步骤 3：写两份快照，用真实 mapper 生成并导出模型。
- [x] 步骤 4：运行确认通过。
- [x] 步骤 5：commit `feat(video): E02 前后对照 fixtures（真实 mapper 驱动）`

### 任务 C2：ReviewPlanWorkspaceBaseline（9 态定格，真实壳组装）

**文件：**
- 创建：`.../workspace-v1/ReviewPlanWorkspaceBaseline.tsx`（props `{ stateId }`，NOOP actions，9 态映射见设计文档四节）
- 测试：`.../workspace-v1/__test__/ReviewPlanWorkspaceBaseline.test.tsx`

- [x] 步骤 1：写失败测试——每个 `stateId` 渲染出对应真实组件的关键锚点（如 `destination` 出 `data-plan-destination-dialog`，`practice-revealed` 出 `data-growth-overview`，`overview-updated` 出变化后数值）。
- [x] 步骤 2：运行确认失败。
- [x] 步骤 3：实现 Baseline（真实壳 + fixtures，无定时器）。
- [x] 步骤 4：运行确认通过；回填任务 B2 的运行时组件引用。
- [x] 步骤 5：commit `feat(video): E02 Baseline 9 态定格`

### 任务 C3：ReviewPlanWorkspaceInteractive（真实壳 + MemoryRouter + 阶段按钮）

**文件：**
- 创建：`.../workspace-v1/ReviewPlanWorkspaceInteractive.tsx`（`MemoryRouter` 两路由 + 顶部阶段按钮 + 真实回调，10 步链路见设计文档二节）
- 创建：`.../workspace-v1/ReviewPlanWorkspace.stories.tsx`（`Baseline` + `Interactive` 两 story）
- 测试：`.../workspace-v1/__test__/ReviewPlanWorkspaceInteractive.test.tsx`

- [x] 步骤 1：写失败测试——点「选择这个方向」→ 弹框 →「确认并继续」→ 到总览；总览「开始复习」→ 复习页；揭晓→切历史→评级→返回总览显示变化后数据。
- [x] 步骤 2：运行确认失败。
- [x] 步骤 3：实现 Interactive（第 9 步后切 after 派生模型再回总览）。
- [x] 步骤 4：运行确认通过。
- [x] 步骤 5：`pnpm storybook:video` 自查（渲染由用户执行）。
- [x] 步骤 6：commit `feat(video): E02 Interactive 端到端可点原型`

---

## 阶段 D：删除过期 overview.v1 及连带清理

### 任务 D1：移除 overview.v1

**文件：**
- 修改：`manifestRegistry.ts`、`runtimeRegistry.tsx`（移除 `review-plan.overview.v1`）
- 删除：`src/renderer/videoStories/review-plan/overview-v1/`
- 删除：`tools/promo-video/src` 内对应 `review-plan-overview-v1` production 目录
- 修改：引用它的测试（如 `tools/promo-video/src/tests/productionRegistry.test.ts`、`videoStoryBoundary.test.ts` 等）

- [x] 步骤 1：全仓搜索 `review-plan.overview.v1` / `overview-v1` / `ReviewPlanOverviewBaseline` 引用，列清单。
- [x] 步骤 2：更新/删除引用测试并运行确认失败点已定位。
- [x] 步骤 3：删除注册项、基线目录、production 目录。
- [x] 步骤 4：`pnpm vitest run`（相关套件）+ `pnpm tsc --noEmit` 全绿；boundary 测试通过。
- [x] 步骤 5：commit `chore(video): 删除过期 review-plan.overview.v1`

**验收：** 无残留引用，类型检查与测试全绿。

> 执行修订：调研发现 `reviewPlanOverviewReadyFixture` 仍被 s01e00-pilot、`shared/LiveOverview` 及复习计划特性测试/Storybook 共 10 处引用，非孤立资产。经确认采用「退注册 + 删 production + 保留 fixture」方案：fixture 迁至 `src/renderer/videoStories/review-plan/shared/` 并建 barrel，全部消费者改指向 shared，不破坏其它剧集。

---

## 阶段 E：video-shotcraft（原型理顺后再进行，本计划仅占位）

E01/E02 原型（阶段 A–D）验收后，才进入视频制作，届时单开计划：
- [ ] 建 `tools/promo-video/src/series/s01e02-*/SCRIPT.md`（以设计文档五节初稿为基准，补节拍/BPM/fps/镜头 pose）
- [ ] beats/direction 代码事实源 + 合同测试红→绿，回填 SCRIPT.md 帧列
- [ ] 横竖屏 + 多画质编译；渲染由用户执行，Agent 不渲染不看图

---

## 自检

- **规格覆盖：** 设计一节(结构)→A/B/C；二节(接线)→C3；三节(manifest)→B1/B2；四节(Baseline/fixtures)→C1/C2；五节(SCRIPT.md)→E；删除 overview.v1→D。全覆盖。
- **占位符：** 阶段 E 明确标注为后续独立计划占位（用户已知视频阶段后置），非任务内 TODO。
- **类型一致：** `REVIEW_PLAN_WORKSPACE_STATES`、`review-plan.workspace.v1`、`ReviewPlanWorkspaceBaseline` 三处命名跨任务一致。
