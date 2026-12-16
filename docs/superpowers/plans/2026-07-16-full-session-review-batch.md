# 整轮复盘完整卡片后台批处理实现计划

> **面向 AI 代理的工作者：** 在当前 worktree 内按严格 TDD 顺序执行；测试必须显式串行运行，不得并行。

**目标：** 让面试者模式的整轮复盘基于全部持久化完整卡片执行文本补齐、单卡复盘和最终聚合，不受 UI 分页或搜索影响。

**架构：** `ReplaySessionReviewWorkflow` 负责在阶段边界读取完整卡片快照，`ReplayCardReviewWorkflow` 继续复用同一个 `CardReviewUseCase`，但允许批处理传入完整卡片。批处理只发布进度，单卡结果直接持久化，最终一次同步当前页可见卡片。

**技术栈：** TypeScript、Vitest、Electron renderer application/facade 分层、现有 replay review AI task specs。

---

## 文件结构

- 修改：`src/renderer/application/domain/replay/core/review/ReplaySessionReviewWorkflow.ts`，改为全量快照驱动三个阶段和直接聚合。
- 修改：`src/renderer/application/domain/replay/core/review/ReplayCardReviewWorkflow.ts`，允许批处理传入完整卡片并选择状态同步策略。
- 修改：`src/renderer/application/domain/replay/core/review/ReplayReviewCoordinator.ts`，组装交互与批处理所需的既有持久化端口。
- 修改：`src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts`，向复盘协调器提供不重复架构的持久化能力。
- 修改：`src/renderer/application/domain/replay/__test__/InterviewReplayService.review.test.ts`，覆盖分页外卡片、直接生成、进度、取消和最终聚合。
- 视测试需要修改：`src/renderer/application/domain/replay/review/ReviewBatchRunner.ts`，仅补足阶段间动态完整快照能力。

### 任务 1：用失败测试锁定完整集合语义

- [ ] **步骤 1：编写分页外卡片失败测试**

在 `InterviewReplayService.review.test.ts` 建立当前页只有 `card-visible`、持久化完整集合还包含 `card-hidden` 的状态化 facade，断言：

```ts
expect(sessionReviewPrompt).toContain('"cardId":"card-visible"');
expect(sessionReviewPrompt).toContain('"cardId":"card-hidden"');
expect(service.getViewState().reviewProgress?.total).toBe(2);
```

- [ ] **步骤 2：编写直接生成失败测试**

```ts
await service.generateSessionReviewDirectly('session-1');
expect(sessionReviewPrompt).toContain('"cardId":"card-hidden"');
expect(generateAnswerResult).toHaveBeenCalledTimes(1);
```

- [ ] **步骤 3：串行运行目标测试并确认红灯**

运行：

```bash
pnpm vitest run src/renderer/application/domain/replay/__test__/InterviewReplayService.review.test.ts --maxWorkers=1 --no-file-parallelism
```

预期：新增断言因整轮仍只使用 `viewState.cards` 而失败。

### 任务 2：最小实现完整快照批处理

- [ ] **步骤 1：扩展单卡工作流输入**

为 `ReplayCardReviewWorkflow.generate` 增加带中文注释的可选参数：

```ts
export type ReplayCardReviewGenerateOptions = {
  /** 是否忽略相同输入的已完成结果。 */
  force?: boolean;
  /** 整轮批处理传入的完整卡片快照。 */
  cardSnapshot?: InterviewCard;
  /** 是否将中间状态逐张同步到当前页。 */
  stateSync?: 'interactive' | 'batch';
};
```

批处理使用传入快照；交互入口保持从当前页读取。

- [ ] **步骤 2：让整轮工作流读取完整集合**

在每个阶段按 spec 使用：

```ts
const cards = await config.facade.listFullCardsForExport(sessionId);
```

完整集合决定 `total`、音频检查、逐卡复盘和最终聚合；禁止从 `viewState.cards` 推导整轮范围。

- [ ] **步骤 3：最终聚合前重新读取**

文本补齐后重新读取完整卡片供单卡阶段使用；单卡阶段后再次读取完整卡片供 `SessionReviewUseCase` 使用。

- [ ] **步骤 4：串行运行目标测试并确认绿灯**

运行：

```bash
pnpm vitest run src/renderer/application/domain/replay/__test__/InterviewReplayService.review.test.ts --maxWorkers=1 --no-file-parallelism
```

预期：目标文件全部通过。

### 任务 3：补齐一致性、取消和状态同步回归

- [ ] **步骤 1：先写失败测试**

覆盖：完整集合变化不写 ready、取消不开始下一张、批处理不追加分页外卡片、已完成输入哈希匹配时不重复调用单卡 AI。

- [ ] **步骤 2：串行确认红灯**

运行同一目标测试命令，确认每个新行为在实现前失败且失败原因准确。

- [ ] **步骤 3：最小实现**

在任务开始冻结排序后的卡片 ID；最终读取后比较集合。批处理期间只发布 `reviewStatus`、`reviewProgress` 和安全错误；完成后至多一次同步当前页已有卡片。

- [ ] **步骤 4：串行确认绿灯**

运行同一目标测试命令，确认目标文件全部通过。

### 任务 4：重构与验证

- [ ] **步骤 1：重构重复读取和进度计算**

只在测试保持绿色后提取小型私有辅助函数；所有关键参数使用中文注释。

- [ ] **步骤 2：串行运行相关回归测试**

```bash
pnpm vitest run \
  src/renderer/application/domain/replay/__test__/InterviewReplayService.review.test.ts \
  src/renderer/application/domain/replay/review/__test__/ReviewBatchRunner.test.ts \
  src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.review.test.tsx \
  --maxWorkers=1 --no-file-parallelism
```

- [ ] **步骤 3：运行类型检查与差异检查**

```bash
pnpm typecheck
git diff --check
```

- [ ] **步骤 4：核对 spec**

确认分页外完整集合、直接生成、取消、阶段重试、UI 缓存不变和禁止并行测试均有代码或测试证据。
