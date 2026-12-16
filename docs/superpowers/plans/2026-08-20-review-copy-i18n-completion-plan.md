# 复习遗留文案国际化完成计划

> **面向 AI 代理的工作者：** 必需子技能：按任务执行 TDD，并在每个阶段运行对应验证命令。

**目标：** 将静态扫描器登记的 29 个复习计划生产文件中的 398 条用户可见硬编码文案全部迁移到 `reviewPlan` i18n namespace，并把遗留数量降为 0。

**架构：** 模型层通过 `reviewPlanModelText('legacy.<module>.<key>', fallback, params)` 解析当前语言；UI 层通过 `createI18nTextProxy('reviewPlan', 'ui.legacy.<module>', fallbackObject)` 访问固定文案，动态提示使用 `translateI18nText`。资源按模型模块和 UI 模块分组，并以两种语言叶子键完全一致作为边界。

**技术栈：** i18next、`createI18nTextProxy`、`translateI18nText`、TypeScript、Vitest、Biome、tsx 静态扫描。

---

### 任务 1：迁移模型展示和状态文案

**文件：**
- 修改：`src/renderer/features/reviewPlan/model/cardGrowthMapper.ts`
- 修改：`src/renderer/features/reviewPlan/model/practiceSessionDisplayModel.ts`
- 修改：`src/renderer/features/reviewPlan/model/reviewPlanActionMapper.ts`
- 修改：`src/renderer/features/reviewPlan/model/reviewPlanAdjustmentDisplayMapper.ts`
- 修改：`src/renderer/features/reviewPlan/model/reviewPlanGenerationDisplay.ts`
- 修改：`src/renderer/features/reviewPlan/model/reviewPlanGenerationOverviewMapper.ts`
- 修改：`src/renderer/features/reviewPlan/model/reviewPlanLibrarySelection.ts`
- 修改：`src/renderer/features/reviewPlan/model/reviewPlanQueueMapper.ts`
- 修改：`src/renderer/features/reviewPlan/model/reviewPlanTrainingPathStageMapper.ts`
- 修改：`src/renderer/features/reviewPlan/model/reviewTodayActivityMapper.ts`
- 修改：`src/locales/en/reviewPlan.json`
- 修改：`src/locales/zh-CN/reviewPlan.json`
- 修改：`scripts/check-hardcoded-strings.ts`
- 测试：`src/renderer/features/reviewPlan/model/__test__/reviewPlanModelText.test.ts`

- [x] **步骤 1：编写失败的扫描验收**：从 `KNOWN_VIOLATIONS` 移除上述 10 个模型文件，运行 `pnpm exec tsx scripts/check-hardcoded-strings.ts`，确认输出这些文件的 `NEW hardcoded user-facing strings`。
- [x] **步骤 2：迁移最小模型边界**：为每个文件新增模型模块代理或 `reviewPlanModelText` 调用；将日期、时间、数量和状态文本改为当前语言解析，保留现有语义分支和返回类型。
- [x] **步骤 3：补齐双语资源**：在 `model.legacy` 下新增与模型调用一致的 key、插值参数和中英文值；避免复用含义不同的公共 key。
- [x] **步骤 4：运行扫描和模型测试**：运行 `pnpm exec tsx scripts/check-hardcoded-strings.ts` 与 `pnpm exec vitest run src/renderer/features/reviewPlan/model/__test__ --maxWorkers=1 --no-file-parallelism`，预期该批次不再有新硬编码且测试通过。

### 任务 2：迁移方向、生成和调整页面

**文件：**
- 修改：`src/renderer/features/reviewPlan/ui/adjustment/PlanAdjustmentRecovery.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/adjustment/PlanAdjustmentSummary.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/adjustment/PlanChangeApproval.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/directions/PlanCardSelection.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/directions/PlanDestinationDialog.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/directions/PlanTrainingSettings.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/directions/ReviewDirectionSection.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/directions/ReviewPlanGenerationOverlay.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/journey/ReviewPlanDirectionsContainer.tsx`
- 修改：`src/locales/en/reviewPlan.json`
- 修改：`src/locales/zh-CN/reviewPlan.json`
- 修改：`scripts/check-hardcoded-strings.ts`
- 测试：`src/renderer/features/reviewPlan/__test__/ReviewPlanCopy.structure.test.ts`

- [x] **步骤 1：编写失败的扫描验收**：从 `KNOWN_VIOLATIONS` 移除上述 9 个 UI 文件，运行扫描器，确认 JSX 文本和表达式字符串按文件、行号报告。
- [x] **步骤 2：迁移固定和动态 UI 文案**：为组件建立 `ui.legacy.<module>` 代理；把按钮、标题、状态、错误、无数据提示和 `aria-label` 改为代理属性或 `translateI18nText`，保留事件处理和路由参数不变。
- [x] **步骤 3：补齐双语资源与插值**：为动态数量、计划标题、版本号和取消状态建立稳定插值名，英文和中文资源保持相同参数占位符。
- [x] **步骤 4：运行定向验证**：运行扫描器、`pnpm exec vitest run src/renderer/features/reviewPlan/__test__ src/renderer/features/reviewPlan/ui --maxWorkers=1 --no-file-parallelism` 和 `pnpm typecheck`，预期扫描器不报告该批次文件。

### 任务 3：迁移成长、练习和工作区页面

**文件：**
- 修改：`src/renderer/features/reviewPlan/ui/growth/CardGrowthDetail.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/growth/CardGrowthTrendChart.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/overview/ReviewPlanDeleteDialog.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/practice/PracticeAttemptDetails.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/practice/PracticeCard.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/practice/PracticeRevealControls.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/practice/PracticeSpeechControls.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/practicePage/ReviewPracticePageShell.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/workspace/ReviewPlanSidebarGroup.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/workspace/ReviewPlanWorkspaceShell.tsx`
- 修改：`src/locales/en/reviewPlan.json`
- 修改：`src/locales/zh-CN/reviewPlan.json`
- 修改：`scripts/check-hardcoded-strings.ts`
- 测试：相关组件测试及 `src/renderer/features/reviewPlan/__test__/ReviewPlanCopy.structure.test.ts`

- [x] **步骤 1：编写失败的扫描验收**：从 `KNOWN_VIOLATIONS` 移除上述 10 个 UI 文件，运行扫描器并确认剩余报告只来自这批文件。
- [x] **步骤 2：迁移成长和练习文案**：代理化图表 legend、详情指标、练习控制、语音状态、保存状态和动态 `aria-label`；不修改录音状态机、保存流程或回答内容。
- [x] **步骤 3：迁移工作区与删除确认文案**：代理化侧栏分组、分页、选择/恢复/归档/删除动作及删除标题插值；确保组件切换语言后文本实时更新。
- [x] **步骤 4：运行定向验证**：运行扫描器、相关 UI 测试、`pnpm typecheck` 和改动范围 Biome 检查，预期该批次通过且无新增硬编码。

### 任务 4：清零遗留并完成回归

**文件：**
- 修改：`src/locales/en/reviewPlan.json`
- 修改：`src/locales/zh-CN/reviewPlan.json`
- 修改：`src/i18n/__test__/reviewPlanNamespace.test.ts`
- 修改：`scripts/check-hardcoded-strings.ts`
- 测试：`pnpm test`

- [x] **步骤 1：验证资源完整性**：运行 `pnpm exec vitest run src/i18n/__test__/reviewPlanNamespace.test.ts scripts/__test__/check-hardcoded-strings.review-copy.test.ts scripts/__test__/check-i18n-keys.review-copy.test.ts --maxWorkers=1 --no-file-parallelism`，确认两种语言叶子键集合与插值参数一致。
- [x] **步骤 2：清理白名单**：确认 29 个文件已经不再命中扫描器后，从 `KNOWN_VIOLATIONS` 删除全部 29 条路径；不得用新增例外隐藏剩余文案。
- [x] **步骤 3：运行完整验证**：运行 `pnpm lint:structure`、`pnpm typecheck`、改动文件 Biome 检查、`git diff --check` 和 `pnpm test`，记录扫描器 0 条 known violation、全量测试失败数为 0。
- [x] **步骤 4：Commit**：使用 `git add` 提交所有资源、代码、测试和扫描器变更，提交信息使用中文格式 `fix(review-i18n): 清理复习遗留硬编码文案`。
