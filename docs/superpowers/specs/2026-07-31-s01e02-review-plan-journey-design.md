# S01E02 复习计划完整旅程 · 宣传片设计

## 产品简报

- 用途：一支对标 E01 的**完整互动剧集**，讲清「软件帮你**制定计划 → 管理计划 → 执行复习 → 每次数据可视化、有迹可循**」的复习计划 / FSRS 闭环。
- 承接点：E01 结尾"查看整轮复盘结果"之后，浮现复习方向建议，自然进入本集。
- 受众：需要反复准备技术面试的中文用户。
- 硬约束：不截图、不重画 UI、不改业务逻辑、不展示真实用户数据；所有画面由真实产品组件/页面壳逐帧渲染。

## 系列硬约束（本集遵循，并作为全系列不变量）

1. **真实页面组装**：所有系列视频画面必须由真实产品组件或页面壳渲染，不得截图或重画 UI。改了产品页面布局，只需重新渲染视频即可生效，无需改视频代码。
2. **双 story 结构**：每支系列视频严格两条 story——
   - `Baseline`：供视频帧驱动，基于 `stateId` 的静态定格，无定时器、无交互；
   - `Interactive`：供人工点击预览，顶部集成阶段导航按钮，接真实状态机与回调，可走完完整操作流程。
3. **videoStory 边界**：`videoStories` 与 `tools/promo-video/src` 均禁止导入 `__storybooks__` 或任何 mock UI；渲染路径必须指向 `src/renderer/features/...` 真实组件。由 `tests/videoStoryBoundary.test.ts` 锁定。
4. **横竖屏 + 多画质**：所有系列视频支持 `landscape` / `vertical` 两种画幅与多档画质编译。
5. **SCRIPT.md 先行**：每个剧集目录必须含 SCRIPT.md，作为分镜设计基准与人类可读事实视图；代码为唯一事实来源，两者必须同步。

## 一、videoStories 基线结构

### E01 恢复交互（interview.journey.v1，不新增基线）

现有 `JourneyBaseline`（静态定格 + NOOP actions）**原样保留**给视频用。新增一条 `Interactive` story：接现成的 `usePrototypeJourney`（12 阶段真实回调 + 定时器动画），顶部加阶段按钮条，人点进去可走完 E01 全流程——修复"点什么都没反应"。E01 最终为 `Baseline` + `Interactive` 两条 story。

### E02 新建基线（review-plan.workspace.v1）

在 `src/renderer/videoStories/review-plan/workspace-v1/` 新建版本化基线（对标 journey-v1）。用**真实页面壳**组装：`ReviewPlanWorkspaceShell`（侧栏计划库 + `ReviewPlanOverview`）+ `ReviewPracticePageShell`（`CardGrowthDetail` + `PracticeCard`）+ `MemoryRouter` 模拟路由。同样只出 `Baseline` + `Interactive` 两条 story。

### E02 状态模型（页面 × 状态/操作，非线性步骤，9 态）

`REVIEW_PLAN_WORKSPACE_STATES`（抽到 `reviewPlanWorkspaceStates.ts`，供 manifest / Baseline / stories 共用）：

| # | stateId | 页面 | 状态/操作与可视化 |
| - | --- | --- | --- |
| 1 | `directions` | 复盘末尾·方向 | 选择方向 |
| 2 | `destination` | 「放到哪里？」弹框 | 增删本轮卡片 + 新建/并入已有 + 训练设置 |
| 3 | `generating` | 生成遮罩 | 计划生成中 |
| 4 | `overview-initial` | 复习总览（初始） | 侧栏计划库(增删查改/归档) + 今日队列 + 图表/阶段/诊断 |
| 5 | `practice-answering` | 复习执行·答题 | STT 实时语音答题 |
| 6 | `practice-revealed` | 揭晓参考答案 | 上方成长概览 + 趋势曲线，下方单题复盘内容 |
| 7 | `practice-history` | 历史答题对比 | 切换历史 Attempt、听上次录音、对比进步 |
| 8 | `practice-rated` | 选择掌握度 | 评级提交 |
| 9 | `overview-updated` | 复习总览（复习后） | 回总览看变化：图表变化、卡片复习倒计时、队列迁移 |

核心叙事支点：`overview-initial` ↔ `overview-updated` 同一页面的**前/后数据对照**。

## 二、Interactive 原型操作流程与接线

### 路由与阶段按钮

顶部阶段按钮条（对应 9 态可跳转），主体用 `MemoryRouter` 承载：
- `/review/plans/:planId` → `ReviewPlanWorkspaceShell`（侧栏 + `ReviewPlanOverview`）
- `/review/practice/:sessionId` → `ReviewPracticePageShell`（`CardGrowthDetail` + `PracticeCard`）

方向页 / 生成遮罩作为总览前置态挂在同一 harness（参照现成 `ReviewPlanJourneyHarness` 的协调方式，骨架换真实壳）。

### 可点击主链路（真实回调驱动）

| 步 | 操作 | 真实回调 | 结果态 |
| --- | --- | --- | --- |
| 1 | 「选择这个方向」 | `onSelectDirection(id)` | `destination` |
| 2 | 勾/去勾本轮卡片、调训练设置 | `onCardSelectionChange` / `onUserOverridesChange` | 弹框实时更新 |
| 3 | 「确认并继续」 | `onConfirm({kind:'new_plan'})` | `generating` → 进 `/review/plans/:planId` |
| 4 | 浏览总览各模块 + 侧栏计划库 | — | `overview-initial` |
| 5 | 今日队列「开始复习」 | `onStartReview` | 进 `/review/practice/:sessionId` |
| 6 | 语音答题 | `onToggleCapture` / `onSubmitBufferedAudio` | `practice-answering` |
| 7 | 揭晓参考答案 | `onRevealReference` | `practice-revealed` |
| 8 | 切历史 Attempt / 听录音 | `onSelectAttempt` / `onAudioAction` | `practice-history` |
| 9 | 选掌握度 | `onSelectRating` → `onSubmitAndAdvance` | `practice-rated` |
| 10 | 返回复习总览 | `onPausePractice` / 路由回退 | `overview-updated` |

### 前/后对照的实现

`overview-initial` 与 `overview-updated` 为**同一页面壳、两份 fixture**。Interactive 里第 9 步评级后，harness 从"复习前"派生模型切到"复习后"派生模型再回总览，人可见"卡片排到未来某天、今日队列减一、趋势多一个点"。data-* 锚点全部沿用真实组件既有属性，不新造。

## 三、manifest 契约与注册

### 新建 `review-plan/workspace-v1/manifest.ts`

```
id:       'review-plan.workspace.v1'
version:  1
title:    '复习计划完整旅程'
stateIds: REVIEW_PLAN_WORKSPACE_STATES   // 上表 9 态
anchors:  ['review-directions', 'plan-destination', 'plan-sidebar',
           'today-schedule', 'practice-card', 'card-growth']
formats:  ['landscape', 'vertical']
canvas:   { width: 1680, height: 980 }   // 与 E01 同画布
```

### 双注册表

- `manifestRegistry.ts`：`VIDEO_STORY_MANIFESTS` 追加 `reviewPlanWorkspaceV1Manifest`。
- `runtimeRegistry.tsx`：`VIDEO_STORY_RUNTIME` 追加 `'review-plan.workspace.v1': { component: ReviewPlanWorkspaceBaseline }`。

### 删除旧基线 `review-plan.overview.v1`

彻底删除，连带清理：
- 两个注册表移除该项；
- 删 `src/renderer/videoStories/review-plan/overview-v1/`；
- 删 `tools/promo-video/src` 内对应 `review-plan-overview-v1` production；
- 更新引用它的测试（productionRegistry / boundary 等），使套件转绿。

## 四、Baseline 组装与 fixtures（工程实现，已核实正确）

### `ReviewPlanWorkspaceBaseline` 按 9 态定格

props 仅 `{ stateId }`，全 NOOP actions，每态映射"真实壳 + 固定 fixture"静态渲染：

| stateId | 渲染 | 叠加态 |
| --- | --- | --- |
| `directions` | `ReviewDirectionSection` | — |
| `destination` | 方向页 + `PlanDestinationDialog(isOpen)` | 已勾选卡片 + 训练设置 |
| `generating` | `ReviewPlanGenerationOverlay` | 生成中定格 |
| `overview-initial` | `ReviewPlanWorkspaceShell` + `ReviewPlanOverview` | 侧栏 + 各模块 |
| `practice-answering` | `ReviewPracticePageShell` + `PracticeCard` | 捕获中定格 |
| `practice-revealed` | `CardGrowthDetail(revealed)` | 上概览+趋势，下单题复盘 |
| `practice-history` | `CardGrowthDetail` + Attempt 历史选中 | 历史对比定格 |
| `practice-rated` | `PracticeCard` 评级选中 | — |
| `overview-updated` | 同 `overview-initial` 壳 + "复习后" fixture | 变化后数据 |

### fixtures：两份领域快照 + 真实 mapper 生成

不手写 DisplayModel。写两份 FSRS 领域快照 `snapshot-before` / `snapshot-after`（同一卡评级后：队列 -1、该卡排未来、trend +1 点），分别过真实 `reviewPlanOverviewMapper` / `cardGrowthMapper` 生成两个 DisplayModel。差异由真实调度逻辑算出；改 mapper 逻辑，fixture 重跑即同步。fixtures 置于 `workspace-v1/fixtures/`。Baseline 与 Interactive 共用同一批 fixtures。

## 五、SCRIPT.md 初稿（人类可读事实视图）

> 节拍/BPM/fps/镜头 pose 待进入 video-shotcraft 阶段后按 E01 范式（60fps 节拍系统）补齐并回填帧列。本稿聚焦分镜叙事与动作锚点。

### 分镜表（12 幕）

| # | stateId | 画面内容 | 叙事目的 |
| - | --- | --- | --- |
| 1 | directions | 整轮复盘结束，浮现"建议优先从这些方向开始" | 承接 E01，抛出"接下来怎么练" |
| 2 | directions | 光标点方向卡「选择这个方向」 | 用户做出选择 |
| 3 | destination | 弹框：勾选/去勾本轮卡片、调训练强度、选"创建新计划" | 展示"制定"计划可定制 |
| 4 | generating | 「确认并继续」→ 计划生成遮罩 | 计划在真实生成 |
| 5 | overview-initial | 复习总览：左侧计划库(增删查改/归档)、今日队列、进度图表、阶段、诊断 | 展示"管理"计划全貌 |
| 6 | overview-initial | 今日队列点「开始复习」 | 从管理进入执行 |
| 7 | practice-answering | 复习执行页：语音实时答题（STT 上屏） | 展示"执行"复习 |
| 8 | practice-revealed | 揭晓参考答案：上方成长概览+趋势曲线，下方单题复盘内容 | 对照标准答案，量化成长 |
| 9 | practice-history | 切换历史回答、听上一次录音、对比进步 | "有迹可循"：每次都留痕 |
| 10 | practice-rated | 选择掌握度（评级） | 用户反馈掌握程度 |
| 11 | overview-updated | 返回总览，图表变化、该卡复习倒计时、队列迁移 | 点睛：数据可视化，计划自动重排 |
| 12 | — | UI 收拢成品牌符号，字标定版 | 收尾（沿用 E01 结尾语言） |

### 动作表（真实锚点）

| id | 幕 | 锚点 | 备注 |
| --- | --- | --- | --- |
| select-direction | 2 | `data-select-review-direction` | 选方向 |
| toggle-round-card | 3 | `PlanCardSelection` 卡片勾选 | 增删本轮卡片 |
| confirm-destination | 4 | `data-confirm-plan-destination` | 确认创建 |
| open-plan | 5 | `data-open-plan` / 侧栏计划库 | 管理入口 |
| start-review | 6 | `data-start-plan-review` | 开始复习 |
| toggle-capture | 7 | `PracticeCard` 语音按钮 | STT 答题 |
| reveal-reference | 8 | `data-card-growth-detail` / 揭晓按钮 | 揭晓答案 |
| select-attempt | 9 | Attempt 历史切换 + 录音回放 | 对比进步 |
| select-rating | 10 | 掌握度评级 | 评级提交 |
| back-to-overview | 11 | `data-return-to-review-overview` | 回总览看变化 |

### 特殊编排注记

- **第 11 幕为全片高潮**：`overview-initial` ↔ `overview-updated` 前/后对照，镜头停留强调图表/倒计时/队列差异。
- 语音答题、生成遮罩、趋势曲线生长等动效统一取自 `shared/motion.ts`。
- 节拍/镜头 pose 进入 video-shotcraft 阶段按 E01 范式补齐，回填本表帧列。

### 维护规则（沿用 E01）

1. 改动作/节拍先改代码事实源（beats/direction）+ 合同测试红→绿，再同步本表。
2. 调阶段时长只改拍数，帧值自动重算后回填本表帧列。

## 实现顺序与验收

1. **E01 先行**：新增 E01 `Interactive` story（接 `usePrototypeJourney` + 阶段按钮），在 `storybook:video`(6007) 里可点走完整流程。
2. **E02 story 原型**：新建 `workspace-v1` 基线（manifest + `REVIEW_PLAN_WORKSPACE_STATES` + fixtures + `Baseline` + `Interactive`），双注册表登记；删除旧 `overview.v1` 并清理连带引用。
3. **理顺原型操作逻辑**后，进入 video-shotcraft 阶段决定视频做法，补齐 SCRIPT.md 帧/镜头列与节拍。
4. TDD 红→绿：manifest 合同测试、boundary 测试、mapper 驱动的 fixture 一致性测试先失败再转绿。
5. 渲染由用户执行（横竖屏 + 多画质），Agent 不渲染、不看图。
