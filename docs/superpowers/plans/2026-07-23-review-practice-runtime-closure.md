# 专注复习生产闭环修补实现计划

> **面向 AI 代理的工作者：** 在当前 `replay-review` worktree 内按任务顺序严格执行 TDD；测试只能串行运行。当前环境未提供 `executing-plans`，因此由当前会话逐任务内联执行。

**目标：** 让专注复习生产页面完整复用既有卡片、语音、音频与成长详情能力，并用真实练习数据刷新复习总览。

**架构：** 保留已验收的 `PracticeCard` 和 `CardGrowthDetail` 作为唯一展示结构；将过载的生产容器拆为练习会话、语音协调和音频动作三个边界。当前 Attempt 是唯一可写对象，历史 Attempt 只读；总览只消费持久化练习事实和算法结果。

**技术栈：** React、TypeScript、Vitest、Testing Library、Electron preload Facade、现有 STT 与复盘应用服务。

---

## 文件职责

- 修改 `src/renderer/features/reviewPlan/ReviewPracticeSession.container.tsx`：只保留页面组合、导航和完成后的刷新。
- 创建 `src/renderer/features/reviewPlan/hooks/useReviewPracticeSession.ts`：加载/保存 Attempt、揭晓、复盘覆盖和历次回答选择。
- 创建 `src/renderer/features/reviewPlan/hooks/usePracticeSpeechSession.ts`：桥接连续转写 partial/final 与累积音频捕获状态。
- 创建 `src/renderer/features/reviewPlan/hooks/usePracticeAudioActions.ts`：桥接播放、暂停、删除、转写、重试与取消，并写回正确所有者。
- 创建 `src/renderer/features/reviewPlan/model/cardGrowthMapper.ts`：从卡片、Attempts 与复盘产物构造成长详情模型。
- 修改 `src/renderer/features/reviewPlan/model/reviewPlanOverviewMapper.ts`：从 Attempt、复盘产物、FSRS 和记忆状态聚合总览。
- 修改 `src/renderer/features/reviewPlan/ui/practice/PracticeCard.tsx`、`PracticeAttemptReviewItem.tsx`：本次 Attempt 揭晓后仍可编辑，历史 Attempt 只读，Docker 从 Q1 开始。
- 修改 `src/renderer/features/reviewPlan/ui/practice/PracticeSpeechControls.tsx`：组合既有捕获面板与连续转写草稿展示。
- 修改对应 `__test__` 文件：覆盖以下每个生产行为。

### 任务 1：锁定 Attempt 与成长详情契约

- [ ] 先在 `PracticeCard.attemptLifecycle.test.tsx`、`CardGrowthDetail.test.tsx` 和容器测试中写红测：Q1 编号、本次揭晓后可编辑、历史只读、重新复盘覆盖当前引用、不新增节点、生产页面揭晓后出现成长详情。
- [ ] 串行运行上述测试并确认因现有缺口失败。
- [ ] 实现最小模型映射和 UI 行为，使上述测试通过。
- [ ] 串行复跑上述测试并提交 `fix(review-practice): 修复练习回答与成长详情联动`。

### 任务 2：接通音频动作

- [ ] 为 `usePracticeAudioActions` 写红测，分别验证原卡音频与 Attempt 音频的播放、暂停、删除、转写、重试、取消及写回归属。
- [ ] 串行运行红测并确认空回调或缺失 Hook 导致失败。
- [ ] 复用现有 audio playback 与 bound-audio transcription Facade 完成最小实现，关键类型和参数补充中文注释。
- [ ] 串行复跑音频动作与 `PracticeAudioEvidence` 测试并提交 `fix(review-practice): 接通练习音频操作链路`。

### 任务 3：复用两种 STT 交互

- [ ] 为 `usePracticeSpeechSession` 与 `PracticeSpeechControls` 写红测：连续模式展示 partial、只持久化 final；累积模式展示波形并支持预览、清空、立即提交和自动提交。
- [ ] 串行运行红测，确认当前简化捕获链路无法满足断言。
- [ ] 组合既有 `SttCapturePanel`、遥测 Store 与 pending draft 行为，不复制底层 STT 实现；关键类型和参数补充中文注释。
- [ ] 串行复跑语音 Hook、控件和 `PracticeSpeechService` 测试并提交 `fix(review-practice): 复用现有语音捕获能力`。

### 任务 4：刷新真实复习总览

- [ ] 在 `reviewPlanOverviewMapper.test.ts` 和页面容器测试中写红测：最后一张完成后重新加载；进度、今日完成、AI 覆盖、近期成长和记忆分布随持久化 Attempt/复盘/FSRS 数据变化。
- [ ] 串行运行红测，确认初始化常量和缺少 reload 导致失败。
- [ ] 扩展总览 Mapper 输入并在完成导航前重新读取真实数据，缺失数据保持“暂无”而非制造零分。
- [ ] 串行复跑总览、队列、Attempt 与页面测试并提交 `fix(review-plan): 用真实练习数据刷新总览`。

### 任务 5：闭环验证

- [ ] 串行运行本计划涉及的全部测试：

```bash
pnpm vitest --run \
  src/renderer/features/reviewPlan \
  src/renderer/application/domain/reviewPlan \
  --maxWorkers=1 --no-file-parallelism
```

- [ ] 串行运行 `pnpm typecheck`、`pnpm lint`、`pnpm lint:structure`，修复本次变更引入的问题。
- [ ] 检查 `git diff --check` 和关键数据结构中文注释；确认容器已拆分且不存在空音频回调。
- [ ] 仅在所有验证有新鲜通过证据后提交收尾，并停在可手测节点：从复习总览进入专注复习，分别验证两种 STT、音频操作、编辑重评、历次切换、最后一张完成后总览更新。
