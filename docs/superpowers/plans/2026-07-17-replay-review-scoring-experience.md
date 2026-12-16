# 复盘与评分体验增强实现计划

> **面向 AI 代理的工作者：** 必须依次使用 `superpowers-zh:test-driven-development` 和 `superpowers-zh:verification-before-completion` 执行本计划；每个停止门禁都必须等待用户明确确认，禁止跳阶段。

**目标：** 先完成并验收两种单卡的生产级视觉，再依次接入面试者单卡、面试官单题、两种整轮视觉和整轮业务。

**架构：** 复用现有 AI task spec、请求执行器、structured-output interpreter、debug、Application 状态机和 DisplayModel。ECharts 只存在于共享 Primitives；AI 提供证据化字段，客户端纯函数负责计分、完整度、贡献和聚合，UI 只消费 ViewState 与 action。

**技术栈：** React 19、TypeScript、Apache ECharts Core、Tailwind CSS、Vitest、Storybook 9、Biome。

**设计依据：** `docs/superpowers/specs/2026-07-17-replay-scoring-prompt-visualization-design.md`

---

## 执行协议与当前状态

- 当前下一执行点：**模块 3 用户验收；确认后进入模块 4 最终验收**。
- 恢复任务时先读取本计划、设计规格、`AGENTS.md`、`git status` 和最近提交，从第一个未完成复选框继续。
- 所有测试命令逐条串行执行，统一显式携带 `--maxWorkers=1 --no-file-parallelism`；禁止同时启动两个测试进程。
- 所有功能和重构严格执行“红测 → 确认失败原因正确 → 最小实现 → 绿测 → 重构”。
- 所有关键领域结构、AI 输入输出、metadata、DisplayModel 字段、组件 Props、公共方法及其参数必须有简洁中文注释。
- 不自动打开 Electron、浏览器或其他程序，不截图、不读图。视觉阶段只启动 Storybook 服务并提供用户可访问入口，由用户检查。
- 每个阶段或模块单独提交；提交前逐条执行本阶段验证。用户未确认停止门禁，不得开始下一阶段。
- 已有提交 `14cfd5bd`、`a2a7254c` 可作为 ECharts 和 DisplayModel 基础复用；`a3259925` 的单卡视觉未获验收，只能作为待替换实现，不能视为阶段 0A 完成证据。

| 顺序 | 状态 | 强制停止点 |
| --- | --- | --- |
| 阶段 0A.1：两种单卡 ready 视觉 | 已验收 | 用户验收两个 ready Story |
| 阶段 0A.2：单卡状态与响应式 | 已验收 | 用户验收完整单卡视觉矩阵 |
| 模块 1：面试者单卡复盘 | 待用户验收 | 用户验收真实单卡复盘 |
| 模块 2：面试官单题评分与下一题 | 已实现，待验收 | 用户验收真实评分及建卡流程 |
| 阶段 0B：两种整轮视觉 | 已验收 | 用户验收两个整轮 Story |
| 模块 3：面试者整轮复盘 | 已实现，待验收 | 用户验收真实整轮复盘 |
| 模块 4：面试官整轮评价 | 已实现，待验收 | 用户完成最终验收 |

## 文件职责与复用边界

### 共享评分与展示

- 修改 `src/renderer/domain/display/DisplayModel.ts`：增加通用 `band`、`stackedBar`、`scatter` 字段及稳定选择 ID，不携带复盘领域对象。
- 修改 `src/renderer/shared/ui/display/DisplayFieldRenderer.tsx`：把新增通用字段映射到图表 Primitive。
- 修改 `src/renderer/shared/ui/primitives/charts/chartSetup.ts`、`chartTypes.ts`、`index.ts`：注册散点图并导出新增 Primitive。
- 创建 `ScoreBandChart.tsx`、`WeightedContributionChart.tsx`、`ImprovementLeverageChart.tsx`：分别表达档位、构成和双变量关系。
- 扩展相邻 `__test__`：覆盖数据规范化、选择事件、键盘、ARIA、reduced-motion 和渲染安全网。

### 单卡视觉

- 修改 `reviewInsights/__storybooks__/singleCardReadyContracts.ts` 与两个 fixture：替换被否决的旧契约，使用设计规格中的维度详情、自然段完整改写和完整建卡字段。
- 创建 `reviewInsights/SingleCardOverviewGrid.tsx`：组合 A1 五图并统一 `activeDimensionId`。
- 创建 `CandidateDimensionWorkspace.tsx` 与 `InterviewerDimensionWorkspace.tsx`：分别呈现两种模式的维度详情，不复用错误的同构文字布局。
- 修改 `CandidateCardReviewInsight.tsx`、`InterviewerCardReviewInsight.tsx` 和现有辅助组件：组合概览、维度工作台、完整度及全局内容。
- 修改两个 ready Story 和相邻测试；现有重新生成、换题、确认、取消和重试仅接 action stub。

### 业务接线

- 面试者：扩展 `replayReviewTaskSpecs.ts`、`interpretReplayReviewResult.ts`、`application/domain/replay/review/*`、`mapReplayReviewToDisplayModel.ts`、`ReplayReviewPanel.tsx`。
- 面试官：扩展 `interviewerReviewTaskSpecs.ts`、`interpretInterviewerReviewResult.ts`、`application/domain/replay/interviewerReview/*`、`mapInterviewerReviewToDisplayModel.ts`、`InterviewerReviewPanel.tsx` 和 `InterviewerNextQuestionCard.tsx`。
- 创建 `application/domain/replay/scoring/*`：放置两种模式共享的固定五维、归一化、总分、贡献、改进机会和完整度纯函数；不得复制两套算法。
- 复用现有 Executor、request metadata、extraction debug、fingerprint、取消、stale、覆盖率和 action 状态机。

### 整轮

- 先基于模块 1、2 的真实 v2 单卡结构更新 `CandidateSessionReviewInsight.tsx`、`InterviewerSessionReviewInsight.tsx` 及 Story。
- 再扩展既有 session task spec、interpreter、UseCase、Service、workflow 和 Display adapter；不让模型重新计算客户端聚合分。

## 阶段 0A.1：两种单卡 ready 视觉

### 任务 0A.1.1：补齐通用图表数据能力

- [x] 为 `band`、`stackedBar`、`scatter` DisplayField、散点按需注册、三种图表 Primitive 和选择事件编写失败测试。
- [x] 串行运行定向测试，确认失败来自新增类型或行为尚不存在。
- [x] 最小扩展 DisplayModel、renderer 和 charts；保留旧字段兼容，所有关键类型与 Props 添加中文注释。
- [x] 串行运行定向测试确认转绿，并检查旧图表测试无回归。
- [x] 已提交：`3b329f14 feat(charts): 补齐单卡复盘图表能力`。

### 任务 0A.1.2：重建生产级 ready 契约与派生数据

- [x] 为两种新契约、五维详情、完整度展示数据、总分档位、加权贡献、改进机会和下一题建卡形状编写失败 fixture 测试。
- [x] 确认旧 fixture 因 `answerStructure`、`targetCompetency`、`evaluationPoints` 等废弃字段或缺失新字段而失败。
- [x] 最小改写正式契约与高、中、低、部分输出 fixture；缺失字段保持缺失，不填假默认值。
- [x] 确认面试者完整改写是单个自然段；面试官下一题包含 `questionText`、`referenceAnswer`、`evaluationFocus`、`difficulty`、`rationale`。
- [x] 串行运行 fixture 契约测试确认转绿；不在视觉阶段创建正式业务计分函数。
- [x] 已提交：`5e6b6800 test(review-ui): 重建单卡生产级视觉数据`。

### 任务 0A.1.3：实现 A1 概览和两种维度工作台

- [x] 为 A1 五图布局、默认维度、图表联动、Hover 不切换、维度内容整体变化和两种模式差异编写失败组件测试。
- [x] 确认测试因现有页面只切换单句证据、图表不足或旧详情结构而失败。
- [x] 最小实现共享概览和两个模式专属工作台；面试官下一题始终位于评分详情前，参考答案默认折叠。
- [x] 保留所有既有 action stub，补齐键盘选择、可复制文本和 180–220ms 克制动画；reduced-motion 禁用非必要动画。
- [x] 串行运行组件测试确认转绿，并运行类型与静态检查。
- [x] 更新两个 ready Story，只暴露面试者单卡和面试官单题两个正式验收入口。
- [x] 已提交：`15f3d882 feat(review-ui): 重做单卡维度联动视觉`。

**阶段验证命令（逐条执行）：**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/shared/ui/primitives/charts/__test__ src/renderer/shared/ui/display/__test__/DisplayFieldRenderer.charts.test.tsx src/renderer/features/interview/ui/reviewInsights/__test__ src/renderer/features/interview/ui/interviewerReview/__test__/InterviewerNextQuestionCard.test.tsx
pnpm typecheck
pnpm lint
pnpm lint:structure
pnpm storybook:build
git diff --check
```

### 阶段 0A.1 停止门禁

- [ ] 仅启动 Storybook 服务，不自动打开浏览器或截图；向用户提供两个 ready Story 的访问入口。
- [x] 用户确认信息密度、图表尺寸、联动、两种模式区分、完整改写和下一题位置后，进入阶段 0A.2。

## 阶段 0A.2：单卡状态、响应式与视觉边界

- [x] 先为 generating、stale、评分不完整、洞察不完整、无回答、error、下一题补偿中和下一题 error 编写失败组件测试。
- [x] 最小补齐状态展示：评分不完整只保留有效分值和文字；洞察不完整显示百分比与更强模型建议；不得伪造图表或文案。
- [x] 为 360–420px、正常宽度、中英文长文本、键盘、Tooltip、ARIA、reduced-motion 编写并转绿行为测试。
- [x] 扩展两个 Story 的 controls/variants；不增加整轮 Story，不接真实服务。
- [x] 串行完成定向测试、typecheck、lint、structure lint、Storybook build 和 diff 检查。
- [x] 提交：`feat(review-ui): 完善单卡复盘视觉状态`。

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/features/interview/ui/reviewInsights/__test__ src/renderer/features/interview/ui/interviewerReview/__test__/InterviewerNextQuestionCard.test.tsx
```

**停止门禁：**

- [x] 用户已验收完整状态矩阵并确认进入模块 1。

## 模块 1：面试者单卡复盘

### 复用边界

- 复用 `createReplayCardReviewTaskSpec`、`executeAiTask`、`ReplayReviewAiExecutor`、extraction debug、`CardReviewUseCase`、现有 metadata 和阶段 0A 已批准 UI。
- 只升级面试者单卡 Prompt、解析、共享五维计分、v2 metadata、Display adapter 和真实 action 接线。
- 不修改面试官任务、整轮聚合、候选人回答自动保存或 STT 语义。

### TDD 任务

- [x] Prompt 红测：固定键、可信边界、无回答降级、禁止 `reasoning`、字段长度和单自然段完整改写。
- [x] Interpreter 红测：逐字段保留、5 倍数规范化、非法证据、partial 和 v1 兼容。
- [x] 领域红测：固定权重总分、档位、贡献、改进机会、两类完整度和 v2 metadata。
- [x] 最小扩展 task spec、interpreter、共享评分纯函数、类型、metadata 和 `CardReviewUseCase`，保持请求与 debug 链路不变。
- [x] Adapter/UI 红测并接线：维度联动、重新生成、stale、无回答、错误和旧数据 fallback。
- [x] 串行完成定向回归、typecheck、lint、structure lint 和 diff 检查。
- [x] 已提交：`535e5c95 feat(replay): 增强面试者单卡复盘`。

### 模块 1 验收修复：弱模型输出与 stale 闭环

- [x] Prompt 使用完整、紧凑、合法的五维 JSON 示例；有候选人回答时要求逐维洞察和顶层 `overall`，解析器继续允许部分输出。
- [x] 题目或参考答案变化时复用输入哈希，将已有单卡复盘标记为 stale，并保持面试官评分与整轮传播行为。
- [x] 顶层通用 `details` 只作为全局兜底洞察保留，不复制到五个维度；完整度据实计算，UI 在维度洞察缺失时展示全局兜底。
- [x] 公共解析器按任务白名单恢复语法合法的级联错层级字段；单卡复盘启用五维和顶层结论恢复，其他任务默认不变。
- [x] 单卡生成态复用既有洞察骨架；优秀维度具备证据和优势且无改进三项时按无需专项改进处理。
- [x] 三项分别按红灯、最小实现、绿灯执行；相关测试串行运行，完成类型、lint、结构检查后提交并交由用户验收。

**定向测试范围：**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/lib/ai/__test__/replayReviewTaskSpecs.test.ts src/lib/ai/resultInterpreters/__test__/interpretReplayReviewResult.test.ts src/renderer/application/domain/replay/scoring/__test__ src/renderer/application/domain/replay/review/__test__ src/renderer/domain/display/__test__/ReplayReviewDisplayModelAdapter.test.ts src/renderer/features/interview/ui/replayReview/__test__/ReplayReviewPanel.test.tsx
```

**停止门禁：**

- [x] 向用户提供可直接验证的真实面试者单卡复盘成果；用户确认后才能进入模块 2。

## 模块 2：面试官单题评分与下一题

### 复用边界

- 复用 `createCandidateAssessmentTaskSpec`、独立 next-question task、`InterviewerReviewAiExecutor`、`CandidateAssessmentUseCase`、`InterviewerAssessmentService`、`NextQuestionConfirmationService`、metadata、debug 和现有下一题状态机。
- 正常路径仍由一次组合请求返回评分和完整下一题；只有评分有效而下一题无效时，自动串行补偿一次独立换题。
- 不重复评分、不并行请求、不自动第二次补偿；取消、fingerprint 变化或 stale 时不启动或写入补偿结果。

### TDD 任务

- [x] Prompt 红测：固定五维详情、能力信号、风险、决策、完整下一题和输出复杂度。
- [x] Interpreter/领域红测：逐字段保留、计分、洞察完整度、v2 metadata、旧数据兼容和建卡契约校验。
- [x] 补偿流程红测：评分先保存；下一题无效只补偿一次；不重复评分；取消、stale、指纹变化和补偿失败行为正确。
- [x] 最小扩展既有 task spec、interpreter、UseCase、Service、Executor 和 metadata，继续复用现有 request/debug 链路。
- [x] Adapter/UI 红测并接线：下一题高优先级、参考答案折叠、重新评分、换题、确认、取消、重试和补偿状态。
- [x] 确认建卡写入题干与参考答案，并把 `evaluationFocus`、`difficulty`、`rationale` 写入 metadata。
- [x] 串行完成定向回归、typecheck、lint、structure lint 和 diff 检查。
- [x] 提交：`feat(replay): 增强面试官单题评分`。

### 模块 2 验收修复：下一题草稿质量与确认闭环

- [x] 使用“结构完整 / 内容较简略 / 关键内容缺失”透明状态判断问题、摘要、要点和解释，不伪造语义完整度百分比。
- [x] 草稿完整展示确认后写入新卡的题干和参考答案；简略草稿可确认并建议换题，缺失草稿提供独立重试且禁止确认。
- [x] 独立换题 Prompt 要求更完整参考答案；零参考要点的组合结果只串行补偿一次，不重复评分。
- [x] 确认后源卡保留草稿并记录目标卡 ID，页面显示“下一题已生成”，避免返回源卡后误报草稿不完整或重复确认。
- [x] Error metadata 保持 v2，避免回退旧版左右布局；评分 Prompt 使用分区规则、格式化完整示例与输出前自检，空简历、空岗位和请求 ID 不进入模型正文。
- [x] 评分 Prompt 约束下一题与决策、能力信号证据门槛、纯文本长度和字段唯一性；评分专用参考说明去除 Markdown 并限长，不修改卡片原文。
- [x] 公共结构化解析增加默认关闭的重复键根字段保护；评分中的下一题异常保留有效评分并串行补偿，独立换题重复键直接拒绝。

### 模块 2 验收修复：追问与换题由用户决策

- [x] AI 仅提供建议动作和预生成草稿；不得自动替用户确认追问或换题。
- [x] “追问”“换题”作为独立草稿生成入口，并继续保留“确认下一题”建卡步骤。
- [x] 两种生成意图贯穿共享 task spec、执行器、用例、服务、协调器和 UI 回调；追问只补当前缺口，换题只切换能力主题。
- [x] Ready、缺失、可重试错误和生成中状态保留既有取消、重试、确认与迟到结果保护。
- [x] 严格按领域契约、状态链路、UI 三轮 TDD 串行验证；提供可验收 Storybook 后停止。
- [x] 面试官 extraction debug 复用安全 Prompt 诊断，记录契约版本、长度和 SHA-256，不保存系统 Prompt 正文。

**定向测试范围：**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/lib/ai/taskSpecs/__test__/interviewerReviewTaskSpecs.test.ts src/lib/ai/resultInterpreters/__test__/interpretInterviewerReviewResult.test.ts src/renderer/application/domain/replay/scoring/__test__ src/renderer/application/domain/replay/interviewerReview/__test__ src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts src/renderer/domain/display/adapters/__test__/mapInterviewerReviewToDisplayModel.test.ts src/renderer/features/interview/ui/interviewerReview/__test__
```

**停止门禁：**

- [ ] 向用户提供可验证的真实评分、一次补偿、换题、确认建卡、取消、重试、stale 和错误成果；用户确认后才能进入阶段 0B。

## 阶段 0B：两种整轮 Ready 视觉

### 面试者整轮 Ready

- [x] 基于已验收的 v2 单卡结构和真实聚合输入，先编写整轮 Ready 契约、派生数据和组件失败测试。
- [x] 只实现面试者整轮 Ready 瀑布流：顶部指标、雷达、逐题趋势、改进杠杆、报告结论、题目得分、五维热力图、维度分析、优先卡片和学习计划。
- [x] 图表联动使用稳定的 `activeCardId` 与 `activeDimensionId`；报告以图表为主、文字解释为辅，不使用页签。
- [x] 复用现有雷达、得分条、得分环、改进杠杆、热力图和加权贡献 Primitive，仅扩展缺失的成熟 ECharts 逐题趋势组件。
- [x] 保留重新生成 action stub；本阶段不接 AI、不优化 Prompt、不实现抽卡、复习记录或成长曲线。
- [x] 串行完成定向测试、typecheck、lint、Storybook build 和 diff 检查。
- [x] 提交：`feat(review-ui): 完善整轮复盘报告视觉`。

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/features/interview/ui/reviewInsights/__test__
```

**停止门禁：**

- [x] 提供面试者整轮 Ready Story 入口；用户确认数据价值、图表、联动和瀑布流排版后才能进入模块 3。

### 面试官整轮 Ready

- [x] 基于真实 v2 单题评分结构定义生产级视觉契约；客户端确定性聚合五维、覆盖率、逐题分数、建议动作和证据来源。
- [x] AI 视觉输出只包含总体评价、能力主题、风险主题、录用建议理由和下一轮考察计划；JD 仅作为可选输入，不在结果页重复展示。
- [x] 严格 TDD 实现决策摘要、五维稳定区间、能力信号平衡、建议结论、风险证据、逐题评分和下一轮计划瀑布流。
- [x] 复用现有 ECharts Primitive，并只补充缺失的双向能力信号图；保留重新生成 action stub，不接 AI、Prompt 或业务状态机。
- [x] 串行完成定向测试、typecheck、lint、Storybook build 和 diff 检查，提交后提供面试官整轮 Ready Story 验收入口。

**停止门禁：**

- [x] 用户确认面试官整轮 Ready 的数据价值、模式区分、图表密度、证据可追溯性和下一轮计划后，阶段 0B 才视为完成。

## 模块 3：面试者整轮复盘

- [x] 聚合红测：仅纳入完整、ready、非 stale、同 rubric 的 v2 单卡；算术平均、固定权重、覆盖率、纳入/排除 ID 正确。
- [x] Prompt/解析红测：只解释聚合结果，不读取全量原始回答或 `reasoning`，不重新评分，逐字段保留趋势、优先卡片和学习计划。
- [x] 最小扩展 `SessionReviewUseCase`、`ReplaySessionReviewWorkflow`、session task spec、interpreter、metadata、fingerprint 和 adapter。
- [x] UI/流程红测并接线：重新生成、覆盖率确认、缺失卡补齐、直接生成、取消、重试、stale 和 v1 fallback。
- [x] 串行完成定向回归、typecheck、lint、structure lint 和 diff 检查。
- [x] 提交：`feat(replay): 增强面试者整轮复盘`。

### 模块 3 验收修复：AI 解读失败时保留确定性报告

- [x] TDD 固定模型回显、截断或无有效洞察时仍持久化客户端确定性报告，只把 AI 解读标为失败。
- [x] UI 在既有 Ready 布局原位展示解读失败与重试提示，不隐藏图表、逐题数据、覆盖率和优先卡片。
- [x] 精简整轮 AI 输入并补齐弱模型可模仿的完整输出示例；禁止复述输入，限制解释长度。
- [x] 补充 Ollama 完成原因与 token 诊断，确保不记录请求正文或模型输出正文。
- [x] 串行完成定向测试、typecheck、lint、structure lint、Storybook build、diff 检查并提交。

### 模块 3 验收修复：收紧聚合精度与证据可信边界

- [x] TDD 固定改进杠杆只输出稳定小数，不向模型暴露浮点噪声。
- [x] TDD 固定代表证据正文只从对应单卡维度回填，AI 只选择短证据编号。
- [x] TDD 收紧趋势说明和建议数值边界，要求描述真实波动轨迹，允许行动建议使用明确验收门槛。
- [x] 串行完成定向回归、typecheck、lint、structure lint 和 diff 检查并提交。

### 模块 3 验收修复：确定性趋势主结论

- [x] TDD 固定单题、持平、持续升降、下探恢复、冲高回落和一般波动的客户端趋势分类。
- [x] TDD 在既有趋势图下优先展示本地化确定性结论，把 AI 文本降为带边界说明的次级补充。
- [x] 串行完成定向回归、typecheck、lint、structure lint、Storybook build 和 diff 检查并提交。

**停止门禁：**

- [ ] 用户使用真实整轮复盘确认趋势主结论与折线轨迹一致。

**停止门禁：**

- [ ] 用户使用真实整轮复盘确认趋势解释、代表证据和改进杠杆展示正确。

**停止门禁：**

- [ ] 用户使用真实整轮复盘验证：弱模型解读失败时仍可阅读确定性报告，且可独立重试整轮解读。

**定向测试范围：**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/application/domain/replay/review/__test__ src/renderer/application/domain/replay/core/review/__test__ src/renderer/application/domain/replay/sessionReviewCoverage/__test__ src/renderer/application/domain/replay/__test__/InterviewReplayService.review.test.ts src/renderer/features/interview/ui/__test__/InterviewReplayDetail.reviewSections.test.tsx
```

**停止门禁：**

- [ ] 用户验收真实整轮复盘、覆盖率、补齐、直接生成、重新生成、取消、重试、stale 和 v1 降级后，才能进入模块 4。

## 模块 4：面试官整轮评价

- [x] 生产契约与聚合红测：判别纳入状态、五维统计、评分覆盖、证据引用校验、报告完整度和版本边界正确。
- [x] 证据门槛红测：少于 3 张有效 v2 单卡或覆盖率低于 60% 时建议固定为 `unknown`；无 JD 时标记 `interview_evidence_only`，不得宣称岗位匹配。
- [x] Prompt/解析红测：模型只生成总体评价、能力与风险主题、建议理由和下一轮计划，不修改客户端数值；弱模型部分输出按字段保留。
- [x] 最小扩展 `InterviewerSessionReviewService`、session task spec、interpreter、metadata、fingerprint 和 adapter。
- [x] UI/流程红测并接线：重新生成、覆盖率、资源互斥、取消、重试、stale、错误和 v1 fallback；保持既有实时 STT 与整轮请求规则。
- [x] 串行完成定向回归、typecheck、lint、structure lint、Storybook build 和 diff 检查。
- [x] 提交：`feat(replay): 增强面试官整轮评价`。

### 模块 4 验收修复：题序与证据引用可靠性

- [x] 按卡片创建时间正序生成整轮题号，不受列表倒序展示影响。
- [x] AI 使用短证据编号引用题目并映射回真实卡片 ID；移除会被弱模型复制的静态语义示例，禁止输出客户端聚合字段。
- [x] 能力、风险和推荐仅在具有有效题目引用时计入报告完整度；无效引用保留质量告警。
- [x] Prompt 明确信号冲突时优先采用维度证据、缺口和摘要，不机械继承单题能力标签。
- [x] 全部修改严格执行红灯、最小实现、绿灯，并串行完成定向回归与静态检查。

### 模块 4 验收修复：整轮语义质量

- [x] 收紧 Prompt：区分单题动作与整轮建议，要求跨题归纳、证据边界表述、风险验证文本和可直接提问的单一问题。
- [x] 对证据极性冲突采用保守降级；风险、推荐和下一轮计划只有内容有效时才计入完整度。
- [x] 严格执行红灯、最小实现、绿灯，并串行完成相关回归与静态检查。

**定向测试范围：**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/application/domain/replay/interviewerReview/__test__ src/renderer/application/domain/replay/core/interviewerReview src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.review.test.tsx src/renderer/features/interview/ui/__test__/InterviewReplayDetail.reviewSections.test.tsx
```

## 最终验证与完成条件

- [ ] 逐条运行 `pnpm typecheck`、`pnpm lint`、`pnpm lint:structure`、`pnpm storybook:build` 和 `git diff --check`。
- [ ] 逐条串行运行四个模块的定向 Vitest 命令；不得改成并行全量测试。
- [ ] 检查所有关键结构和参数的中文注释，确认没有新增第二套请求器、解析器、debug、页面或状态机。
- [ ] 确认候选人回答自动保存、重新生成、换题、确认下一题、取消、重试、stale、覆盖率和 STT 互斥规则均未丢失。
- [ ] 用户验收面试官整轮评价及四类界面整体一致性后，记录最终提交，任务才可声明完成。
