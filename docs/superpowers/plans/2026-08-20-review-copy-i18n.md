# 复习文案国际化修补实现计划

> **面向 AI 代理的工作者：** 必需子技能：按任务执行 TDD，并在每个阶段运行对应验证命令。

**目标：** 为复习计划、回放复盘和复盘洞察建立完整的多语言文案边界，消除英文环境下的中文 fallback 与用户可见硬编码。

**架构：** 新增并注册 `reviewPlan` namespace；复用 `interview` namespace 承载 replayReview/reviewInsights 文案。UI 使用翻译代理，展示模型返回语义枚举与本地化格式化结果，静态检查覆盖代理和映射表。

**技术栈：** i18next、`createI18nTextProxy`、TypeScript、Vitest、Biome、tsx 静态检查脚本。

---

### 任务 1：锁定资源注册和运行时缺失键

**文件：**
- 修改：`src/i18n/__test__/interviewReviewNamespace.test.ts`
- 创建：`src/i18n/__test__/reviewPlanNamespace.test.ts`
- 修改：`src/locales/en/interview.json`
- 修改：`src/locales/zh-CN/interview.json`
- 创建：`src/locales/en/reviewPlan.json`
- 创建：`src/locales/zh-CN/reviewPlan.json`
- 修改：`src/i18n/resources.ts`

- [x] **步骤 1：编写失败测试**：断言两种语言包含 replayReview 运行时缺失键、reviewDetail coverage 键、reviewPlan namespace 注册和两种语言完全相同的叶子键集合。
- [x] **步骤 2：运行定向测试确认红灯**：运行 `pnpm exec vitest run src/i18n/__test__/interviewReviewNamespace.test.ts src/i18n/__test__/reviewPlanNamespace.test.ts`，预期缺失键或 namespace 导入失败。
- [x] **步骤 3：实现最小资源层修复**：添加两种语言资源、注册 namespace、补齐缺失键并保持已有插值参数不变。
- [x] **步骤 4：运行定向测试确认绿灯**：同一命令应通过，且不产生 missing-key 告警。

### 任务 2：迁移复习计划核心 UI 与展示层文案

**文件：**
- 修改：`src/renderer/features/reviewPlan/ReviewPlanOverviewWorkspaceStateBranch.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/pageShell/ReviewPlanPageShell.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/workspace/ReviewPlanSidebar.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/overview/ReviewPlanOverview.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/overview/ReviewQueuePanel.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/practice/PracticeRatingControls.tsx`
- 修改：`src/renderer/features/reviewPlan/model/reviewPlanWorkspaceModel.ts`
- 修改：`src/renderer/features/reviewPlan/model/reviewPlanQueueDisplayFormatters.ts`
- 修改：`src/renderer/features/reviewPlan/model/reviewPlanOverviewMapper.ts`
- 修改：`src/renderer/features/reviewPlan/model/reviewPlanFutureLoadMapper.ts`
- 修改：`src/renderer/features/reviewPlan/model/reviewPlanCompletionDeltaMapper.ts`

- [x] **步骤 1：编写失败测试**：为核心 overview/sidebar/queue 展示模型断言当前语言下返回对应英文/中文文案，且状态判断使用语义值而不是翻译文本。
- [x] **步骤 2：运行测试确认红灯**：运行对应 reviewPlan model/UI 测试，确认英文仍暴露中文 fallback 或未注册 namespace。
- [x] **步骤 3：实现最小迁移**：将核心 UI 常量改为 `reviewPlan` 代理；展示 mapper 改用语义枚举、i18n key+params 和 `Intl` 本地化日期/数字。
- [x] **步骤 4：运行测试确认绿灯**：运行 overview、sidebar、queue、practice 定向测试。

### 任务 3：迁移回放复盘和复盘洞察文案

**文件：**
- 修改：`src/renderer/features/interview/ui/replayReview/UnboundAudioRecoveryPanel.tsx`
- 修改：`src/renderer/features/interview/ui/reviewInsights/ReviewSectionHeader.tsx`
- 修改：`src/renderer/features/interview/ui/reviewInsights/CandidateSessionReviewPresentation.tsx`
- 修改：`src/renderer/features/interview/ui/reviewInsights/ReviewInsightSurface.tsx`
- 修改：`src/renderer/features/interview/ui/reviewInsights/InterviewerCardReviewInsight.tsx`
- 修改：`src/renderer/features/interview/ui/reviewInsights/InterviewerSessionDecisionOverview.tsx`
- 修改：`src/renderer/features/interview/ui/reviewInsights/InterviewerSessionQuestionEvidence.tsx`
- 修改：`src/renderer/features/interview/ui/reviewInsights/InterviewerAssessmentSignals.tsx`
- 修改：`src/renderer/features/interview/ui/reviewInsights/ReviewDataProvenance.tsx`
- 修改：`src/renderer/features/interview/ui/reviewInsights/SingleCardResultCompleteness.tsx`

- [x] **步骤 1：编写失败测试**：覆盖回放错误、未绑定音频、洞察状态、维度/信号/分数段文案的两种语言访问。
- [x] **步骤 2：运行测试确认红灯**：运行 replayReview/reviewInsights 定向测试，确认硬编码路径未进入资源层。
- [x] **步骤 3：实现最小迁移**：统一使用 `interview.replayReview` 或新增的 reviewInsights 子树，清理 JSX 中直接出现的用户可见中文。
- [x] **步骤 4：运行测试确认绿灯**：运行 replayReview/reviewInsights 组件测试与结构测试。

### 任务 4：扩大扫描并完成最终验证

**文件：**
- 修改：`scripts/check-i18n-keys.ts`
- 修改：`scripts/check-hardcoded-strings.ts`
- 创建：`scripts/__test__/check-i18n-keys.review-copy.test.ts`
- 创建：`scripts/__test__/check-hardcoded-strings.review-copy.test.ts`

- [x] **步骤 1：编写失败测试**：用最小 fixture 验证代理缺键、表达式中的中文和展示映射表能被扫描器发现。
- [x] **步骤 2：运行测试确认红灯**：运行两个脚本测试，确认当前扫描器漏报。
- [x] **步骤 3：实现扫描器扩展**：加入代理 namespace/key 提取、资源键覆盖检查和复习功能目录的表达式字符串检测，同时排除测试/storybook/fixture。
- [x] **步骤 4：运行全量验证**：运行 `pnpm exec vitest run` 的相关集合、`pnpm typecheck`、`pnpm lint:structure` 和 Biome；对扫描输出逐项分类并报告剩余历史生产文件。

> 验证结果：本次迁移范围没有新增硬编码；扫描器登记了 29 个未改动历史生产文件中的 398 条遗留文案，作为下一批迁移清单，不视为已国际化。
