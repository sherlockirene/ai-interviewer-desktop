# S01E02 镜头/滚动/叙事收口 实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 superpowers:subagent-driven-development
> （推荐）或 superpowers:executing-plans 逐任务实现此计划。步骤使用复选框
> （`- [ ]`）语法跟踪进度；本计划刻意不写实现代码，只记录任务边界、验证命令与
> 提交点——实现细节以规格为准（见同目录 specs/2026-08-01-*.md），避免文档与代码
> 双份实现。

**目标：** 按已批准规格把 S01E02 收口为 11 态叙事（过程蒙太奇 + 最后一张自动
返回），补齐镜头/滚动/锚点能力并全部由合同测试锁定。

**架构：** 主仓 videoStories 扩状态与 fixture；promo-video 引擎加 panYTo 与
aria-label 锚点能力，camera/scroll/帧驱动按新时间线重排；金表与 SCRIPT 同步。

**技术栈：** TypeScript、Remotion、tsx node 测试（promo-video）、vitest（主仓）。

**前置状态：**
- 工作目录：`ai-interviewer/.worktrees/replay-review`（分支 `video-tmp`）。
- 现有未提交改动（camera/scroll/SCRIPT/两个测试）为工作基线，Task 1 先提交成
  检查点。
- 规格：`docs/superpowers/specs/2026-08-01-s01e02-review-plan-camera-rework-design.md`。
- 续跑方式：任何时候从第一个未勾选的任务开始；每个任务完成即提交，git log 可回查。

---

### 任务 1：基线检查点提交

**文件：** 现有未提交的 `tools/promo-video/src/productions/s01e02-review-plan/direction/camera.ts`、
`direction/scroll.ts`、`src/series/s01e02-review-plan/SCRIPT.md`、
`tests/reviewPlanDirection.test.ts`、`tests/reviewPlanScroll.test.ts`

- [x] **步骤 1：确认基线测试全绿**

运行：`cd tools/promo-video && pnpm exec tsx --test --test-concurrency=1 tests/reviewPlanBeats.test.ts tests/reviewPlanDirection.test.ts tests/reviewPlanScroll.test.ts`
预期：全 PASS

- [x] **步骤 2：提交检查点**

```bash
git add tools/promo-video/src/productions/s01e02-review-plan/direction/camera.ts \
  tools/promo-video/src/productions/s01e02-review-plan/direction/scroll.ts \
  tools/promo-video/src/series/s01e02-review-plan/SCRIPT.md \
  tools/promo-video/tests/reviewPlanDirection.test.ts \
  tools/promo-video/tests/reviewPlanScroll.test.ts
git commit -m "chore(E02): 暂存镜头滚动基线检查点"
```

---

### 任务 2：状态机 9 → 11 态（主仓 videoStories）

**文件：**
- 修改：`src/renderer/videoStories/review-plan/workspace-v1/reviewPlanWorkspaceStates.ts`
  （插入 `practice-progress`、`practice-final`）
- 修改：`src/renderer/videoStories/review-plan/workspace-v1/ReviewPlanWorkspaceInteractive.tsx`
  （阶段条两新态）
- 修改：`src/renderer/videoStories/review-plan/workspace-v1/ReviewPlanWorkspaceBaseline.tsx`
  （新态渲染映射）
- 修改：`src/renderer/videoStories/review-plan/workspace-v1/manifest.ts`（anchors 补
  `progress-counter`）
- 修改：`src/renderer/videoStories/review-plan/workspace-v1/fixtures/practiceCardFixtures.ts`
  （新增 progress/final 两 fixture 的最小可用版）
- 测试：`src/renderer/videoStories/review-plan/workspace-v1/__test__/`

- [x] **步骤 1：先改测试（红）**——Baseline/交互 story 断言 11 态可渲染、两新态
  阶段条存在、fixture 字段齐全
- [x] **步骤 2：运行确认失败**——`pnpm test:video-stories` 预期 FAIL
- [x] **步骤 3：实现**——状态列表、标签、渲染映射、最小 fixture
- [x] **步骤 4：运行确认通过**——`pnpm test:video-stories` 预期 PASS
- [x] **步骤 5：提交**——`feat(review-plan): 状态机扩 11 态，新增过程与收尾两态`

---

### 任务 3：Recipe 11 态拍数 + 金表重冻结 + 镜头 pose 骨架（promo-video）

**文件：**
- 修改：`tools/promo-video/src/productions/s01e02-review-plan/recipe.ts`
  （11 场景拍数：16/20/6/34/22/18/8/28/8/10/20）
- 修改：`tools/promo-video/src/series/s01e02-review-plan/reviewPlanBeats.ts`
  （动作表 14 击，含新增 5 击、删 back-to-overview；如动作定义文件不变则跳过）
- 修改：`tools/promo-video/src/productions/s01e02-review-plan/direction/camera.ts`
  （CAMERA_POSE_BY_STATE 补齐两新态最小 pose，保持 typecheck 绿）
- 修改：`tools/promo-video/src/series/s01e02-review-plan/SCRIPT.md`（11 态表 + 14 击）
- 修改：`tools/promo-video/src/factory/baseline/reviewPlanV1Baseline.ts`（金表重冻结）
- 测试：`tools/promo-video/tests/reviewPlanBeats.test.ts`

- [x] **步骤 1：先改测试（红）**——11 shots 顺序/零缝隙、14 击动作表、金表新帧值
- [x] **步骤 2：运行确认失败**——`cd tools/promo-video && pnpm exec tsx --test --test-concurrency=1 tests/reviewPlanBeats.test.ts` 预期 FAIL
- [x] **步骤 3：实现**——Recipe 拍数、动作表、pose 骨架、SCRIPT、金表
- [x] **步骤 4：运行确认通过 + typecheck**——上一条命令 PASS 后
  `pnpm exec tsc --noEmit`
- [x] **步骤 5：提交**——`feat(E02): 时间线扩 11 态并重冻结金表`

---

### 任务 4：产品锚点 data-review-progress-counter（主仓）

**文件：**
- 修改：`src/renderer/features/reviewPlan/ui/practicePage/ReviewPracticePageShell.tsx`
  （题号 strong 加属性）
- 测试：`src/renderer/features/reviewPlan/ui/practicePage/__test__/`

- [x] **步骤 1：先改测试（红）**——断言标题栏题号元素带
  `data-review-progress-counter`
- [x] **步骤 2：运行确认失败**——`pnpm vitest --run src/renderer/features/reviewPlan/ui/practicePage --maxWorkers=1 --no-file-parallelism` 预期 FAIL
- [x] **步骤 3：实现**——组件加 data 属性（不改行为）
- [x] **步骤 4：运行确认通过**
- [x] **步骤 5：提交**——`feat(review-plan): 标题栏题号加进度锚点属性`

---

### 任务 5：fixture 数据补齐（主仓 videoStories）

**文件：**
- 修改：`src/renderer/videoStories/review-plan/workspace-v1/fixtures/practiceCardFixtures.ts`
  - 卡 1 queueProgress 改 `{current: 1, total: 5}`
  - STT 模拟回答文本精简为一两句短句（含长度上限断言）
  - 历史尝试补 `audioBindings`（candidateAnswerSource 1–2 段）
  - progress/final fixture 补全数据（final 为 `{current: 5, total: 5}`）
- 测试：`src/renderer/videoStories/review-plan/workspace-v1/__test__/ReviewPlanWorkspaceBaseline.test.tsx`
- 测试：`src/renderer/videoStories/review-plan/workspace-v1/__test__/reviewPlanScrollContainers.test.tsx`
  （新状态锚点归属断言：progress-counter / submit-practice / audio-binding-slot）

- [x] **步骤 1：先改测试（红）**——题号 1/5 与 5/5、音频绑定存在、STT 文本长度上限
- [x] **步骤 2：运行确认失败**——`pnpm test:video-stories` 预期 FAIL
- [x] **步骤 3：实现**——fixture 数据
- [x] **步骤 4：运行确认通过**
- [x] **步骤 5：提交**——`feat(video-stories): E02 fixture 补音频绑定与题号进度`

---

### 任务 6：引擎 panYTo 垂直锚点（promo-video 模板）

**文件：**
- 修改：`tools/promo-video/src/templates/product-journey/direction/contracts.ts`
  （CameraPose 加 `panYTo`）
- 修改：`tools/promo-video/src/templates/product-journey/ProductStage.tsx`
  （焦点计算：x/zoom 取 target，y 取 panYTo）
- 修改：`tools/promo-video/src/templates/product-journey/stageGeometry.ts`
  （如需要，垂直中心纯函数）
- 测试：`tools/promo-video/tests/`（新增 panYTo 用例：blend 中 x/zoom 恒定、y 单调）

- [x] **步骤 1：先改测试（红）**
- [x] **步骤 2：运行确认失败**——`cd tools/promo-video && pnpm exec tsx --test --test-concurrency=1 tests/<新增测试>.test.ts` 预期 FAIL
- [x] **步骤 3：实现**
- [x] **步骤 4：运行确认通过 + typecheck + biome**
- [x] **步骤 5：提交**——`feat(video): 镜头 panYTo 垂直锚点能力`

---

### 任务 7：引擎 buttonText 锚点扩展 aria-label（promo-video 模板）

**文件：**
- 修改：`tools/promo-video/src/templates/product-journey/ProductStage.tsx`
  （resolveAnchorElement 同时匹配 aria-label）
- 测试：`tools/promo-video/tests/`（icon-only 按钮 + aria-label 用例）

- [x] **步骤 1：先改测试（红）**
- [x] **步骤 2：运行确认失败**
- [x] **步骤 3：实现**
- [x] **步骤 4：运行确认通过 + typecheck + biome**
- [x] **步骤 5：提交**——`feat(video): 光标锚点支持 aria-label 图标按钮`

---

### 任务 8：camera.ts 关键帧重排（promo-video）

**文件：**
- 修改：`tools/promo-video/src/productions/s01e02-review-plan/direction/camera.ts`
  - destination：弹框即时 zoom 1.4 → panYTo 确认按钮
  - overview-initial：侧栏巡览锁定（zoom 1.35）→ 计划项 → 总览 fit-width
    （测试锁）→ 1.4 开始复习
  - practice-answering：复习卡 fit-width（测试锁）→ 1.4 STT 按钮（A 类）
    → 转写区
  - practice-revealed：拉远 zoom 1 停稳（A 类）→ 分段滚动
  - practice-history：时间轴 1.4 → 音频证据 → 回时间轴 → 提交按钮
  - practice-progress：题号特写（`data-review-progress-counter`）
  - practice-final：fit-width 卡 → 评分 → 提交
  - overview-updated：总览 → 数据变化特写 → 拉远收尾
- 测试：`tools/promo-video/tests/reviewPlanDirection.test.ts`

- [x] **步骤 1：先改测试（红）**——11 态起拍 pose、A 类断言（含 toggle-capture /
  reveal-reference 修正）、两个 fit-width 测试锁、panYTo blend 断言
- [x] **步骤 2：运行确认失败**——`cd tools/promo-video && pnpm exec tsx --test --test-concurrency=1 tests/reviewPlanDirection.test.ts` 预期 FAIL
- [x] **步骤 3：实现**——CAMERA_KEYS 重排
- [x] **步骤 4：运行确认通过 + typecheck**
- [x] **步骤 5：同步 SCRIPT.md 镜头列**（本任务内完成）
- [x] **步骤 6：提交**——`feat(E02): 11 态镜头关键帧与 A 类时序收口`

---

### 任务 9：scroll.ts 重排（promo-video）

**文件：**
- 修改：`tools/promo-video/src/productions/s01e02-review-plan/direction/scroll.ts`
  - overview-initial：侧栏巡览改到 open-plan 点击前
  - practice-revealed：三段停留巡览（summary-grid → score-panel →
    attempt-review-item）
  - practice-final：评分控件 → 提交按钮两段 reveal
  - overview-updated：today-schedule → recent-result 两段
  - practice-history：历史卡揭示（含音频证据）→ 切回当前后提交区 reveal
- 测试：`tools/promo-video/tests/reviewPlanScroll.test.ts`

- [x] **步骤 1：先改测试（红）**——巡览顺序/停留/帧位断言
- [x] **步骤 2：运行确认失败**——`cd tools/promo-video && pnpm exec tsx --test --test-concurrency=1 tests/reviewPlanScroll.test.ts` 预期 FAIL
- [x] **步骤 3：实现**
- [x] **步骤 4：运行确认通过 + typecheck**
- [x] **步骤 5：同步 SCRIPT.md 滚动注记**
- [x] **步骤 6：提交**——`feat(E02): 滚动巡览按 11 态重排`

---

### 任务 10：ReviewPlanStage 帧驱动（promo-video）

**文件：**
- 修改：`tools/promo-video/src/productions/s01e02-review-plan/direction/state.ts`
  （或同级新文件：`progressCounterAt` / `audioPlaybackAt` 纯函数）
- 修改：`tools/promo-video/src/series/s01e02-review-plan/ReviewPlanStage.tsx`
  （beforeMeasure 接入：题号跳动 + 播放态推进）
- 测试：`tools/promo-video/tests/reviewPlanDirection.test.ts`（或新增 state 测试）

- [x] **步骤 1：先改测试（红）**——题号 2/5→5/5 分片推进、播放进度分片推进、
  点击前不变
- [x] **步骤 2：运行确认失败**
- [x] **步骤 3：实现**
- [x] **步骤 4：运行确认通过 + typecheck + biome**
- [x] **步骤 5：提交**——`feat(E02): 题号跳动与音频播放态帧驱动`

---

### 任务 11：集成验证与收尾

**文件：** 全量回归（如发现问题则回对应任务修，不新增范围）

- [x] **步骤 1：promo-video 全量合同测试**

运行：`cd tools/promo-video && pnpm exec tsx --test --test-concurrency=1 tests/*.test.ts`
预期：全 PASS

- [x] **步骤 2：typecheck**

运行：`cd tools/promo-video && pnpm exec tsc --noEmit`

- [x] **步骤 3：biome 格式化**

运行：`cd .. && pnpm exec biome check --write tools/promo-video/<改动文件>`

- [x] **步骤 4：主仓回归**

运行：`pnpm test:video-stories` + practicePage 相关 vitest + 产品组件回归

- [x] **步骤 5：SCRIPT.md / 金表 / 规格三方核对**（帧值、动作表、pose 一致）
- [x] **步骤 6：提交收尾改动**

```bash
git add -u
git commit -m "chore(E02): 收口回归与文档同步"
```

- [ ] **步骤 7：告知用户可渲染验收**（`pnpm --filter` 或用 README 中的
  `pnpm video render product/review-plan-v1 --format landscape`，由用户执行）
