# 复盘图表命中与五维趋势实现计划

> **面向 AI 代理的工作者：** 在当前 worktree 内联执行，逐任务严格执行红—绿—重构；测试必须串行。

**目标：** 修复两类图表 Tooltip 命中偏移，并让整轮复盘一次展示五维逐题趋势及本地关注切换。

**架构：** Tooltip 修复限定在共享图表 Primitive。趋势能力以 `SessionTrendChart` 的可选多序列参数扩展，保留原单序列调用；整轮复盘只负责组装五维数据和当前维度状态。

**技术栈：** React、TypeScript、ECharts、Vitest。

---

### 任务 1：按维度整行触发 Tooltip

**文件：**
- 修改：`src/renderer/shared/ui/primitives/charts/StageComparisonChart.tsx`
- 修改：`src/renderer/shared/ui/primitives/charts/WeightedContributionChart.tsx`
- 测试：`src/renderer/shared/ui/primitives/charts/__test__/ReviewCharts.test.tsx`

- [ ] 先断言两图 `tooltip.trigger === 'axis'`，并用数组参数验证现有文案；串行运行该测试确认因当前 `item` API 失败。
- [ ] 将两个 Formatter 改为从同一类别行参数中提取带 `before/after` 或 `actualValue/maxValue` 的业务数据，忽略轨道与连接线。
- [ ] 串行运行 Primitive 测试确认通过。

### 任务 2：扩展多序列趋势 Primitive

**文件：**
- 修改：`src/renderer/shared/ui/primitives/charts/SessionTrendChart.tsx`
- 修改：`src/renderer/shared/ui/primitives/charts/ChartFrame.tsx`（仅在复用事件能力确有需要时）
- 测试：`src/renderer/shared/ui/primitives/charts/__test__/ReviewCharts.test.tsx`

- [ ] 先增加失败测试，要求五条折线全部存在、颜色固定、当前系列加粗、其他系列弱化、Tooltip 按题展示全部值，点击图例按钮返回系列 ID。
- [ ] 增加带中文注释的 `SessionTrendSeries` 与可选多序列参数；使用可访问按钮渲染常驻图例，单序列 API 和现有视觉保持不变。
- [ ] 串行运行 Primitive 测试确认新旧模式均通过。

### 任务 3：接入整轮复盘并回归

**文件：**
- 修改：`src/renderer/features/interview/ui/reviewInsights/CandidateSessionReviewInsight.tsx`
- 测试：`src/renderer/features/interview/ui/reviewInsights/__test__/CandidateSessionReviewInsight.test.tsx`

- [ ] 先增加失败测试，要求五个维度图例和五条趋势全部出现，选择“清晰度”后当前标签及确定性趋势结论联动变化。
- [ ] 使用固定五维颜色组装序列；缺失值保持缺失，不补零；自然语言只解释当前维度。
- [ ] 串行运行相关 Primitive、整轮复盘与 Story 测试。
- [ ] 依次运行 `pnpm typecheck`、`pnpm lint`、`pnpm lint:structure` 与 `git diff --check`。

### 任务 4：修复 CSS 缩放下的共享图表命中

**文件：**
- 修改：`src/renderer/shared/ui/primitives/charts/ChartFrame.tsx`
- 测试：`src/renderer/shared/ui/primitives/charts/__test__/ChartFrame.test.tsx`

- [x] 先增加失败测试，要求逻辑宽 500、可视宽 590 时，将可视横坐标
  258.42 校正为逻辑横坐标 219。
- [x] 在 `ChartFrame` 捕获阶段按 ECharts 逻辑尺寸与 DOM 可视尺寸写入
  `zrX/zrY`，不改动各图表的系列和标签。
- [x] 覆盖 ZRender 的悬浮、点击、离开和滚轮事件，并验证无缩放及
  1.02、1.12、1.18 四档比例与非零容器偏移。
- [x] 增加结构约束，禁止渲染进程绕过 `ChartFrame` 初始化 ECharts。
- [x] 串行运行共享图表、整轮复盘、整轮评分与 Story 回归，然后运行类型、
  lint 和格式检查。
