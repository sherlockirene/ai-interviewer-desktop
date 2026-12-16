# 整轮复盘方向降级与计划创建实现计划

> **面向 AI 代理的工作者：** 在当前 worktree 内按任务顺序执行；所有功能和修复必须先红后绿，测试只允许串行运行。

**目标：** 修复 Ollama 整轮复盘因默认上下文导致的截断，并在没有 AI 方向时提供可选本轮卡片、可恢复且阻塞等待的计划创建流程。

**架构：** 通过任务级资源策略把整轮复盘的上下文需求传递到 Ollama，不改变其他 AI 任务。计划创建以独立草稿承接 AI 方向或手动入口，用户确认后的卡片快照进入现有持久化生成 Job，全局模态态只展示该 Job 的真实阶段。

**技术栈：** TypeScript、React、Electron、Ollama Chat API、Vitest、Testing Library、Storybook。

---

## 文件结构

- `src/lib/ai/types.ts`：定义带中文注释的任务级资源策略。
- `src/lib/ai/taskSpecs/replayReviewTaskSpecs.ts`：仅为整轮复盘声明 8192 上下文。
- `src/lib/ai/AiService.ts`、`src/preload/ai/request/aiGenerateAnswerProviderCall.ts`：保持资源策略跨边界传递。
- `src/lib/ai/providers/ollama/ollamaChatRequest.ts`：把任务策略映射为 `options.num_ctx`。
- `src/shared/review-plan/creationDraftTypes.ts`：定义计划创建草稿和候选卡片。
- `src/renderer/application/domain/reviewPlan/reviewPlanCreationDraft.ts`：从整轮复盘建立、校验并更新草稿。
- `src/shared/review-plan/generationTypes.ts`、`src/renderer/application/domain/reviewPlan/ReviewPlanService.ts`：持久化用户确认后的卡片和方向快照。
- `src/renderer/features/reviewPlan/ui/directions/PlanDestinationDialog.tsx`：扩展为统一计划创建界面。
- `src/renderer/features/reviewPlan/ui/directions/ReviewPlanGenerationOverlay.tsx`：展示全局阻塞生成态。
- `src/renderer/features/reviewPlan/ui/journey/ReviewPlanDirectionsContainer.tsx`：编排有方向、无方向、提交、失败和成功跳转。
- 对应 sibling `__test__` 与 `__storybooks__`：覆盖领域、请求边界、正常态和异常态。

## 任务 1：整轮复盘任务级上下文

- [x] 先在 `replayReviewTaskSpecs.test.ts`、`AiService.test.ts` 和 `ollamaChatRequest.test.ts` 增加失败测试：整轮复盘声明并传递 8192，普通任务请求体不出现 `options`。
- [x] 串行运行上述测试，确认红测确实因资源策略缺失而失败。
- [x] 最小实现资源策略及 Ollama 映射；所有新增结构和参数写中文注释。
- [x] 串行运行目标测试并确认通过。
- [x] 提交：`fix(review-ai): 隔离整轮复盘上下文预算`。

运行：

```bash
pnpm vitest --run \
  src/lib/ai/__test__/replayReviewTaskSpecs.test.ts \
  src/lib/ai/__test__/AiService.test.ts \
  src/lib/ai/providers/ollama/__test__/ollamaChatRequest.test.ts \
  --maxWorkers=1 --no-file-parallelism
```

## 任务 2：截断诊断与手动创建草稿

- [x] 先补失败测试：`length` 结束能形成不完整状态；无有效方向时能建立手动草稿；候选只来自本轮有效卡片；默认选择稳定且至少一张。
- [x] 串行运行测试，若红测不能复现当前缺口则停止并重新分析。
- [x] 最小实现截断状态映射、创建草稿类型、初始化规则和增删校验，不改整轮复盘 Prompt 输出契约。
- [x] 串行运行目标测试并确认通过。
- [x] 提交：`feat(review-plan): 支持无方向创建计划草稿`。

目标测试：

```bash
pnpm vitest --run \
  src/lib/ai/__test__/interpretReplayReviewResult.test.ts \
  src/renderer/application/domain/reviewPlan/__test__/reviewPlanCreationDraft.test.ts \
  src/renderer/application/domain/reviewPlan/__test__/reviewDirectionMapper.test.ts \
  --maxWorkers=1 --no-file-parallelism
```

## 任务 3：卡片可选的统一创建界面

- [x] 先补 UI 失败测试：空方向显示“自行创建复习计划”；创建界面列出已选卡片；仅能添加本轮候选；支持移除、去重和至少一张校验。
- [x] 串行运行测试确认正确红测。
- [x] 扩展现有去向对话框并新增创建草稿展示模型；不创建第二套计划页面。
- [x] 补齐 Storybook：AI 方向正常态、手动创建正常态、无有效卡片和版本冲突态。
- [x] 串行运行组件与结构测试并确认通过。
- [x] 提交：`feat(review-plan): 增加本轮卡片选择界面`。

目标测试：

```bash
pnpm vitest --run \
  src/renderer/features/reviewPlan/ui/directions/__test__/ReviewDirectionSection.test.tsx \
  src/renderer/features/reviewPlan/ui/directions/__test__/ReviewDirectionStates.test.tsx \
  src/renderer/features/reviewPlan/ui/journey/__test__/ReviewPlanDirectionsContainer.test.tsx \
  --maxWorkers=1 --no-file-parallelism
```

## 任务 4：持久化快照与全局阻塞生成

- [x] 先补失败测试：Job 保存最终卡片快照；生成期间不可关闭或重复提交；阶段文字随 Job 状态变化；失败恢复原草稿；成功后才跳转。
- [x] 串行运行测试确认正确红测。
- [x] 扩展现有 `ReviewPlanService` 命令并实现全局生成遮罩，状态只读取持久化 Job，不复制业务状态。
- [x] 补齐 Storybook：生成、校验、修复、失败恢复四种状态。
- [x] 串行运行服务、容器和 Storybook 结构测试并确认通过。
- [x] 提交：`feat(review-plan): 阻塞展示计划生成进度`。

目标测试：

```bash
pnpm vitest --run \
  src/renderer/application/domain/reviewPlan/__test__/ReviewPlanService.test.ts \
  src/renderer/features/reviewPlan/ui/journey/__test__/ReviewPlanDirectionsContainer.test.tsx \
  src/renderer/features/reviewPlan/ui/journey/__test__/ReviewPlanJourney.structure.test.ts \
  --maxWorkers=1 --no-file-parallelism
```

## 任务 5：串行回归与手动验收点

- [x] 依次运行相关测试、类型检查、lint 和结构检查；任何失败先修复再继续，不并行启动命令。
- [x] 核对 `git diff`：整轮复盘 Prompt 契约未缩减，其他任务没有上下文参数，关键结构和参数均有中文注释。
- [x] 提交必要的测试或整理变更。
- [x] 停止并交付可手测成果：用户可从整轮复盘分别验证有方向和无方向入口、增删本轮卡片、阻塞生成、失败重试及成功跳转。

验证顺序：

```bash
pnpm vitest --run \
  src/lib/ai/__test__/replayReviewTaskSpecs.test.ts \
  src/lib/ai/__test__/AiService.test.ts \
  src/lib/ai/providers/ollama/__test__/ollamaChatRequest.test.ts \
  src/lib/ai/__test__/interpretReplayReviewResult.test.ts \
  src/renderer/application/domain/reviewPlan/__test__/reviewPlanCreationDraft.test.ts \
  src/renderer/application/domain/reviewPlan/__test__/reviewDirectionMapper.test.ts \
  src/renderer/application/domain/reviewPlan/__test__/ReviewPlanService.test.ts \
  src/renderer/features/reviewPlan/ui/directions/__test__/ReviewDirectionSection.test.tsx \
  src/renderer/features/reviewPlan/ui/directions/__test__/ReviewDirectionStates.test.tsx \
  src/renderer/features/reviewPlan/ui/journey/__test__/ReviewPlanDirectionsContainer.test.tsx \
  src/renderer/features/reviewPlan/ui/journey/__test__/ReviewPlanJourney.structure.test.ts \
  --maxWorkers=1 --no-file-parallelism
pnpm typecheck
pnpm lint
pnpm lint:structure
```
