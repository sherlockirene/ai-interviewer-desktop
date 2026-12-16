# 当前维度诊断图表优化计划

> **面向 AI 代理的工作者：** 在当前分支内执行；不创建 worktree，不改正式页面。

**目标：** 让当前维度诊断的三个等宽区域以紧凑、数据驱动的微图表承载分数、题目分布与阶段变化。

**架构：** 继续使用实验 Story 及其现有 Ready fixture。逐题分布从已纳入统计的 `report.cards[].dimensions` 取值；汇总图继续使用客户端计算的 `dimensionDistributions` 与 `improvementLeverage`。

**技术栈：** React、SVG、CSS、Vitest、Storybook 截图脚本。

---

### 任务 1：先锁定图表数据与语义测试

**文件：**
- 修改：`src/renderer/experimentalStories/__test__/SessionDimensionDiagnosisConcepts.stories.test.tsx`
- 验证：`pnpm vitest --run src/renderer/experimentalStories/__test__/SessionDimensionDiagnosisConcepts.stories.test.tsx`

- [x] 断言三个栏目保留等宽布局契约；稳定范围中的点数、题卡 ID 和分值必须与纳入统计的逐题维度分数一致；排除卡不能出现。
- [x] 断言稳定范围图包含 P25–P75、均值和极值；当前得分的权重/理论机会有微图；阶段变化图包含正确的前后数值和变化值。
- [x] 先运行并确认旧组件因缺少这些结构而失败。

### 任务 2：实现紧凑的等宽图表布局

**文件：**
- 修改：`src/renderer/experimentalStories/SessionDimensionDiagnosisConcepts.tsx`
- 修改：`src/renderer/experimentalStories/sessionDimensionDiagnosisConcepts.css`

- [x] 稳定范围改为逐题点图，按题序排点、纵轴表达分数，叠加四分位带、均值与最小/最大值；不生成或伪造样本。
- [x] 当前得分保留主环图，并将权重与理论机会改成两条紧凑微型刻度图。
- [x] 前后变化改为两个端点与短连接线，展示前/后均分和变化量；三栏共享标题基线、图表画布高度和底部对齐。
- [x] 保持同一外卡片材质，窄屏退化为单列，不增加内层卡片。

### 任务 3：回归测试与视觉验收

**文件：**
- 验证：上述 Vitest Story 测试与 Storybook 实验 Story
- 截图：`docs/verification/storybook-screenshots/`

- [x] 运行 Story 测试与相关格式检查。
- [x] 用固定桌面视口分别截取亮色、暗色长图，实际检查三栏对齐、图表密度、文字裁切和安全边距；发现问题后继续调整并重截。
- [x] 检查 `git diff`，确认改动只涉及当前维度诊断实验及本计划，不进入正式页面。

### 任务 4：拉开两侧图表与中栏分布的视觉密度

**文件：**
- 修改：`src/renderer/experimentalStories/__test__/SessionDimensionDiagnosisConcepts.stories.test.tsx`
- 修改：`src/renderer/experimentalStories/SessionDimensionDiagnosisConcepts.tsx`
- 修改：`src/renderer/experimentalStories/sessionDimensionDiagnosisConcepts.css`

- [x] 用测试锁定稳定范围箱线图、逐题悬停来源、标题区波动数据与前后阶段双柱。
- [x] 左侧放大分数环；中栏收敛为箱线分布与必要摘要；右侧改为同尺度前后柱图。
- [x] 运行定向测试、静态检查；固定尺寸截取亮暗主题并实看，修复后重截。
- [x] 最终差异确认仅限实验 Story 与计划，不触碰正式页面或用户已有修改。

### 任务 5：参考成熟图表重新平衡指标环与稳定范围

**设计参照：**
- Apple HIG 的 Gauge：圆形容量刻度用于表示明确范围内的数值，并通过短标签说明量程。
- Apple Activity Rings：圆环表达具体目标进度；本页不复制其交叠造型，只借用独立圆环的紧凑容量表达。
- Apple HIG Charts：先给图表上下文，再让数据成为视觉主角；图例和说明不应遮挡主要数据。

**文件：**
- 修改：`src/renderer/experimentalStories/__test__/SessionDimensionDiagnosisConcepts.stories.test.tsx`
- 修改：`src/renderer/experimentalStories/SessionDimensionDiagnosisConcepts.tsx`
- 修改：`src/renderer/experimentalStories/sessionDimensionDiagnosisConcepts.css`

- [x] 将当前分数、总权重和理论机会改为三个并列且互不嵌套的容量环，明确展示 100、100% 和维度权重三个分母。
- [x] 将三环放大至桌面 120px、移动端 92px（超窄屏 80px），使用主题图表蓝/绿/紫区分，并收紧环间距；数值与单位置于环心。
- [x] 将稳定范围的四分位区间与均值摘要移到绘图区上方，绘图区保留中心位置，不再在图下重复文字。
- [x] 运行定向测试、类型检查、Storybook 边界与格式检查，并重新截取亮/暗主题固定尺寸截图验收。
- [x] 检查改动范围，只更新实验 Story 和计划，不进入正式页面。

### 任务 6：放回完整整轮复盘报告验收

**文件：**
- 修改：`src/renderer/experimentalStories/SessionReviewSingleCardMaterial.stories.tsx`
- 修改：`src/renderer/experimentalStories/sessionReviewSingleCardMaterial.css`
- 新增：`src/renderer/experimentalStories/__test__/SessionReviewCurrentDimensionIntegration.stories.test.tsx`

- [x] 增加完整报告实验入口，在“当前维度诊断 / 阶段变化”原位置合并为三栏图表卡；只在此实验入口隐藏被替代的重复区块。
- [x] 保留完整整轮报告其他章节与真实 Ready fixture，复用统一卡片材质；窄屏改为纵向图表流。
- [x] 新入口与图表测试共 4 项通过，`pnpm typecheck`、Storybook 边界、Biome 和 `git diff --check` 通过。
- [x] 固定 2000px 桌面宽度验收完整长图：亮色 `docs/verification/storybook-screenshots/experimental-session-review-single-card-visual-language-integrated-current-dimension-diagnosis--light--20261015T035826925Z.png`，暗色 `docs/verification/storybook-screenshots/experimental-session-review-single-card-visual-language-integrated-current-dimension-diagnosis--dark--20261015T035854335Z.png`。
- [x] 浏览器测量 2000/1440/1280/1024/900/390px 下无横向溢出，三栏在窄视口自动纵向排列；新卡与原替代区块无视觉重复。
