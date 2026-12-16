# S01E02 复习计划宣传片 · 镜头/滚动/叙事收口设计（2026-08-01）

## 背景与目标

`tools/promo-video` 的 S01E02（复习计划完整旅程）在 `video-tmp` 分支有一批未提交
改动（camera / scroll / SCRIPT.md / 两个合同测试），当前合同测试全绿，但按新的
验收行为标准仍有多处差距。本设计以现有未提交改动为基线，**整片九场统一收口**，
重点覆盖五个目标场景（destination / overview-initial / practice-revealed /
practice-history / overview-updated），并把三条总原则固化为测试：

1. **分清点击时序**：镜头到位才点击（A 类）还是点击后才动镜头（B 类）。
2. **页面先介绍**：每次页面跳转先全貌介绍，再分部分介绍。
3. **强调部分必可见**：每个要强调展示的部分必须在画幅内，不被视频边框遮挡。

## 一、叙事与状态机（9 态 → 11 态）

### 1.1 新增状态

`REVIEW_PLAN_WORKSPACE_STATES` 从 9 态扩为 11 态，顺序：

```
directions → destination → generating → overview-initial → practice-answering
→ practice-revealed → practice-rated → practice-history → practice-progress
→ practice-final → overview-updated
```

- `practice-progress`（过程蒙太奇）：卡 1 点「保存并下一张」后，镜头聚焦标题栏
  右上角题号，数字按帧跳动 2/5 → 3/5 → 4/5 → 5/5，交代中间卡片过程，不重复展示
  卡片内容。
- `practice-final`（最后一张）：5/5 卡评分 + 「保存并下一张」→ 程序自动返回总览
  （无手动点击返回）。

### 1.2 拍数预算（Recipe 为准，金表同步重冻结）

| # | 状态 | 拍数 | 内容 |
| - | --- | --- | --- |
| 1 | directions | 16 | 全貌介绍 → 镜头移方向卡 → 点击 |
| 2 | destination | 20 | 弹框 zoom 1.4 → 滚动揭示卡片 → toggle → 垂直下移对准确认 → 点击 |
| 3 | generating | 6 | 生成遮罩 |
| 4 | overview-initial | 34 | 全貌介绍 → 侧栏 1.35 巡览（先巡后点）→ 点击计划项 → 拉远右移 fit-width 总览 → 七分节巡览 → 开始复习 |
| 5 | practice-answering | 22 | 第 1 张卡 fit-width 介绍 → 聚焦 STT（到位后点击）→ 实时转写 |
| 6 | practice-revealed | 18 | 拉远停稳 → 揭晓 → 三段巡览（摘要 → 评分/趋势 → 参考答案） |
| 7 | practice-rated | 8 | 选「记得」 |
| 8 | practice-history | 28 | 回顶部 → 切历史 → 音频证据 + 点击播放 → 播放进度 → 切回当前 → 保存并下一张 |
| 9 | practice-progress | 8 | 题号 2/5 → 5/5 跳动蒙太奇 |
| 10 | practice-final | 10 | 最后一张 5/5 评分 → 保存并下一张 → 自动返回 |
| 11 | overview-updated | 20 | 总览介绍 → 数据变化特写（今日队列/最近结果）→ 拉远收尾 |

合计约 190 拍：演示段约 93 秒，含片头/片尾约 101 秒（当前 81.6 秒）。
拍数可在实现时按观感微调，改 Recipe 一处即可，金表与 SCRIPT 同步。

### 1.3 动作表（10 击 → 14 击）

保留原 9 击，新增 5 击、删除 1 击：

| id | 状态 | 锚点 | 时序类 |
| --- | --- | --- | --- |
| select-direction | destination +0 | 方向卡 | A 类（镜头先行） |
| toggle-round-card | destination +6 | 弹框内卡片 | A 类 |
| confirm-destination | generating +0 | data-confirm-plan-destination | A 类 |
| open-plan | overview-initial（巡览末尾） | data-open-plan="plan-backend" | A 类 |
| start-review | practice-answering +0 | data-start-plan-review | A 类 |
| toggle-capture | practice-answering +3 | data-toggle-practice-capture | A 类（改为镜头先聚焦 STT 按钮） |
| reveal-reference | practice-revealed +0 | data-reveal-practice-reference | A 类（改为拉远停稳后点击） |
| select-rating | practice-rated +0 | data-practice-rating="good" | A 类 |
| select-attempt | practice-history +0 | dock-timeline-marker（历史 Attempt） | A 类 |
| play-history-audio | practice-history | 播放按钮（aria-label「播放…」，见 4.4） | A 类（新增） |
| back-to-current | practice-history | dock-timeline-marker（当前 Attempt） | A 类（新增） |
| submit-card | practice-progress +0 | data-submit-practice | A 类（新增，卡 1 保存并下一张） |
| select-rating-final | practice-final | data-practice-rating="good" | A 类（新增） |
| submit-final | overview-updated +0 | data-submit-practice | A 类（新增，最后一张自动返回） |

删除 `back-to-overview`（手动返回）：最后一张卡「保存并下一张」后由程序自动返回
总览，符合产品真实逻辑。

## 二、镜头编排（camera.ts + 引擎能力）

### 2.1 引擎新增 `panYTo` 垂直锚点

`CameraPose` 增加可选 `panYTo: string`：zoom 与水平中心由 `target` 决定，垂直中心
向 `panYTo` 元素移动。destination 确认阶段使用
`{ zoom: 1.4, target: 弹框, panYTo: 确认按钮 }`，blend 期间 x 与 zoom 恒定、
y 单调下移，直到确认按钮垂直居中再点击。

理由：现有 `fit: 'width'` 按目标实测宽度反求 zoom，若直接 target 确认按钮会
违反"保持 zoom 1.4"；且会水平重新居中，违反"禁止水平移动"。

改动面：cameraDirector 透传、ProductStage 焦点计算、stageGeometry 纯函数；
合同测试锁"blend 中 x/zoom 不变、y 单调"。

### 2.2 点击时序分类（全部动作）

- **A 类（镜头到位才点击）**：全部 14 击。关键修正：`toggle-capture` 当前是
  点击后才动镜头，改为镜头先 zoom 1.4 聚焦 STT 按钮并停稳再点击；
  `reveal-reference` 当前点击时镜头还在拉远 blend 中，改为 zoom 1 全貌停稳后再点。
- **B 类（点击后才动镜头）**：本片无；所有切态点击的目标均先入画，由镜头/滚动
  在点击前完成就位。

### 2.3 测试锁定的 fit-width 位

- overview-initial：总览主元素 `[data-review-plan-overview]` fit-width
  （点击计划项、拉远右移后的落位）。
- practice-answering：复习主元素 `[data-practice-card]` fit-width
  （进入复习页后的介绍位）。

两者均写 direction 合同测试断言 pose 与 blend 到位时间。

### 2.4 各场镜头位

| 状态 | 镜头序列 |
| --- | --- |
| directions | zoom 1 全貌介绍 → 1.35 fit-width 方向卡 |
| destination | zoom 1 → 弹框 1.4 fit-width（弹框出现后立即）→ panYTo 确认按钮 |
| generating | zoom 1 |
| overview-initial | zoom 1 → 1.35 侧栏（巡览锁定）→ 计划项 → 拉远右移 fit-width 总览 → 1.4 开始复习按钮 |
| practice-answering | fit-width 复习卡（测试锁）→ 1.4 STT 按钮（停稳点击）→ 1.4 转写区 |
| practice-revealed | 拉远 zoom 1（停稳点击）→ 分段滚动介绍 |
| practice-rated | zoom 1（评分控件滚动居中） |
| practice-history | 顶部时间轴 1.4 → 音频证据区 → 播放 → 回时间轴 → 提交按钮 |
| practice-progress | 右上角题号特写（新增 data-review-progress-counter 锚点） |
| practice-final | fit-width 复习卡 → 评分控件 → 提交按钮 |
| overview-updated | zoom 1 总览 → 数据变化特写 → 拉远全貌收尾 |

## 三、滚动编排（scroll.ts）

- directions：保留预滚 0.6→1 轻滚露出方向卡，plateau 撑过弹框现身。
- destination：保留两段滚动（卡片列 → 确认按钮），配合 panYTo 点击前就位。
- overview-initial：**侧栏巡览改到 open-plan 点击前**（header → plan-backend →
  stages 三站，dwellRatio 0.5，zoom 锁定）；点击后镜头拉远右移；总览七分节巡览
  保持（dwellRatio 0.72）→ 尾段 reveal「开始复习」。
- practice-revealed：**改为三段停留巡览**：`data-growth-summary-grid` →
  `data-growth-score-panel` → `data-practice-attempt-review-item`，每站居中。
- practice-rated：滚动到 `data-practice-rating-controls` 居中（保留）。
- practice-history：切历史后滚动揭示历史回答卡（含音频证据
  `data-audio-binding-slot="candidateAnswerSource"`）→ 切回当前后滚动到
  `data-submit-practice`。
- practice-progress：无滚动（镜头特写题号）。
- practice-final：评分控件 → 提交按钮两段 reveal。
- overview-updated：两段 reveal——`data-overview-section="today-schedule"` →
  `data-overview-section="recent-result"`，plateau 至收尾。
- 无谱段（generating / 作答 / 历史切换瞬间）容器保持原点；切容器复位跳变藏在
  80% 遮罩或整页切态后。

## 四、数据与 UI 改动（videoStories + 帧驱动能力）

### 4.1 状态机与 manifest（主仓 videoStories）

- `reviewPlanWorkspaceStates.ts`：9 → 11 态。
- manifest：stateIds 自动跟随；anchors 补 `progress-counter`。
- `ReviewPlanWorkspaceInteractive.tsx`：阶段条补两个新态。

### 4.2 fixtures

- 卡 1 `queueProgress`：`{current: 1, total: 2}` → `{current: 1, total: 5}`。
- STT 模拟回答文本精简为一两句短句（"文字不要太多，展示功能即可"）。
- 历史尝试补 `audioBindings`（candidateAnswerSource 1–2 段），使"上次复习的音频"
  可渲染、可播放。
- 新增 `practiceCardProgressFixture`（过程态）与 `practiceCardFinalFixture`
  （`{current: 5, total: 5}`，评分控件可用）。
- Baseline 渲染映射补两个新状态；overview-updated 沿用 after fixture。

### 4.3 帧驱动能力（promo-video ReviewPlanStage，沿用 STT 逐字揭示模式）

- `progressCounterAt(frame)`：practice-progress 内标题栏题号按帧推进
  2/5 → 3/5 → 4/5 → 5/5（beforeMeasure 改 textContent）。
- `audioPlaybackAt(frame)`：play-history-audio 点击后驱动播放态（图标切换 +
  进度条推进），确定性分片。
- 两个均为先合同测试（红）再实现（绿）的纯函数。

### 4.4 产品侧最小改动（带产品测试）

- `ReviewPracticePageShell` 题号 `<strong>` 加 `data-review-progress-counter`
  （仅加属性，不改行为）。
- 播放按钮是纯图标按钮，文字在 `aria-label` 里，现有 `resolveAnchorElement` 的
  buttonText 只匹配 `textContent` 会漏。**确定性方案**：扩展 buttonText 锚点匹配
  为同时检查 `aria-label`（引擎小改动 + 合同测试，icon-only 按钮一并受益），
  不改产品代码。

## 五、测试与验收（TDD 红→绿）

按 Agents.md 强制流程：先合同测试红 → 实现绿 → typecheck → biome → 提交。

### 5.1 promo-video 合同测试

- 引擎 `panYTo`：cameraDirector/ProductStage/stageGeometry 新测试（x/zoom 恒定、
  y 单调）。
- 引擎 `resolveAnchorElement`：buttonText 匹配扩展 aria-label（icon-only 按钮用例）。
- `reviewPlanDirection.test.ts`：11 态起拍 pose；destination 即时 zoom +
  panYTo；侧栏巡览锁定；两个 fit-width 测试锁；toggle-capture / reveal-reference
  A 类断言；新增动作全部 A 类。
- `reviewPlanScroll.test.ts`：侧栏巡览先于 open-plan 点击；revealed 三段巡览；
  practice-final 两段；overview-updated 两段。
- `reviewPlanBeats.test.ts`：11 shots 零缝隙、14 击动作表、帧升序。
- 金表 `reviewPlanV1Baseline.ts` 按新拍数重冻结（先红再更新）。

### 5.2 主仓视频故事测试

- Baseline：新两态 fixture 断言（题号 1/5 与 5/5、历史音频绑定存在、STT 文本长度
  上限）。
- `reviewPlanScrollContainers.test.tsx`：新状态锚点归属断言（progress-counter、
  submit-practice、audio-binding-slot）。
- 交互 story 阶段条 11 态走通。
- 产品侧 `ReviewPracticePageShell` 补 `data-review-progress-counter` 属性断言。

### 5.3 防漂移与错误处理

- 锚点缺失走"最后已知位置 + 抛错"模式；动作表查不到即红。
- 合同测试与金表保证脚本不漂移。
- 渲染产物不入 git；Agent 只跑自动化验证，视觉验收由用户渲染确认。

### 5.4 验收命令（串行）

```bash
cd tools/promo-video
pnpm exec tsx --test --test-concurrency=1 tests/*.test.ts
pnpm exec tsc --noEmit
cd ../.. && pnpm exec biome check --write tools/promo-video/<files>
# 主仓对应测试（videoStories / 产品组件）
```

全部绿后提交；提交在 `ai-interviewer` 子仓（video-tmp 分支），父仓无提交。

## 六、风险与边界

- 时长增加约 20 秒（81.6s → ~101s）：拍数可再压，改 Recipe 一处即全局生效。
- 新状态扩展影响面：manifest / 交互 story 阶段条 / 金表需同步，TDD 先红保证无
  静默遗漏。
- 帧驱动 DOM 突变（题号跳动、播放进度）复用 STT 揭示先例，限制在 textContent /
  aria 与进度条宽度，不做布局结构性突变。
- 不触碰 breakpointLock / storyClock / 父仓文件。
