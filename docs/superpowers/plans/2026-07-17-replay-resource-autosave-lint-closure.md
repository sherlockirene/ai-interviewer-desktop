# 整轮复盘资源门禁、回答自动保存与 lint 闭环实施计划

> 日期：2026-07-17
> 分支：`codex/macos-stt-helper-cleanup`
> 执行方式：严格遵循红测 → 最小实现 → 绿测 → 重构。

## 目标与边界

1. 实时 STT 活跃或处于启停过渡时，拒绝本次整轮复盘/评分请求并发送消息通知；不得主动停止或打断实时 STT，用户结束后自行重试。
2. 整轮任务运行期间不额外限制 `STT_START` 控件；页面已有阻塞式进度层负责交互隔离。评价流程内部仍允许对已绑定录音执行补转文本。
3. 候选人实际回答改为防抖自动保存，删除手动保存按钮；切换卡片、失焦和卸载时尽力刷新未保存草稿。
4. 修复 `pnpm lint` 实际扫描 0 个文件的问题，并处理恢复扫描后暴露的 lint 错误。
5. 收紧审计中发现的模型边界：保留采集草稿来源，UI 通过展示模型读取整轮复盘元数据，不直接解析持久化结构。

## Task 1：整轮任务的非打断式实时 STT 冲突保护

**测试文件**

- `src/renderer/features/interview/hooks/__test__/useMainScreenContainerState.test.tsx`
- `src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.review.test.tsx`
- 复用既有音频补转录测试，确认事后文件转录链路不受影响。

**实现文件**

- `src/renderer/features/replay/hooks/useInterviewReplayState.ts`
- `src/renderer/application/domain/notification/mappings/shared/notificationMappingCatalog.ts`

**步骤**

1. 红测：实时 STT 活跃时，所有整轮复盘/评分入口均不得调用整轮服务。
2. 红测：冲突时只发送现有消息通知，不派发 `STT_STOP`、不打开确认弹框。
3. 红测：整轮任务状态不得反向禁用或拦截 `STT_START`。
4. 最小实现统一请求保护，并运行音频补转录与双模式定向回归。

## Task 2：候选人实际回答防抖自动保存

**测试文件**

- `src/renderer/features/interview/ui/replayReview/__test__/CandidateAnswerEditor.test.tsx`
- `src/renderer/features/interview/ui/__test__/InterviewReplayDetail.reviewSections.test.tsx`

**实现文件**

- `src/renderer/features/interview/ui/replayReview/CandidateAnswerEditor.tsx`
- `src/renderer/features/interview/ui/replayReview/replayReviewText.ts`
- `src/renderer/features/interview/ui/replayReview/__storybooks__/CandidateAnswerEditor.stories.tsx`

**步骤**

1. 红测：编辑后不会逐字符保存，防抖到期仅保存最新值，页面无保存按钮。
2. 红测：失焦、切换卡片或卸载时刷新尚未落盘的草稿；外部回写不得覆盖用户正在编辑的新草稿。
3. 最小实现：用 refs 管理已确认值、当前草稿和定时器，默认 700ms 防抖；保存保留用户原始文本，不隐式 trim。
4. 增加自动保存状态提示及 Storybook 状态，运行定向测试。

## Task 3：恢复 lint 的真实扫描

**测试文件**

- 新增 `scripts/__test__/lint-command-contract.test.ts`

**实现文件**

- `package.json`
- Biome 扫描后报告的具体源文件。

**步骤**

1. 红测：`lint` 与 `lint:fix` 必须包含显式扫描目标，且不得用 unmatched 选项掩盖空扫描。
2. 最小修改命令为 `biome lint .` / `biome lint --write .`。
3. 运行 `pnpm lint`，逐条修复真实规则错误，再次确认扫描文件数大于 0。

## Task 4：草稿来源与展示模型边界

**测试文件**

- `src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.captureDraft.test.tsx`
- 展示模型和 `InterviewReplayDetail` 的既有测试目录。

**实现文件**

- `src/renderer/features/replay/hooks/useInterviewReplayState.ts`
- `src/renderer/features/replay/viewModel/replayOverlayViewModel.ts`（以实际路径为准）
- `src/renderer/features/interview/ui/InterviewReplayDetail.tsx`

**步骤**

1. 红测：手工编辑产生 `source: 'user'`，STT 最终文本产生 `source: 'stt'`。
2. 最小实现：来源随捕获事件传递，不在草稿构造器中硬编码。
3. 红测：整轮复盘展示字段由 ViewModel 投影，UI 不直接解释 session metadata。
4. 最小实现并运行定向测试、类型检查。

## 完成证据

- 每项保留对应红测失败与绿测通过记录。
- 最终运行相关定向测试、`pnpm lint` 与 `pnpm typecheck`；不重复执行用户已确认通过的全量测试。
- 不提交代码，等待用户审阅后决定是否提交。
