# 2026-04-10 AI Legacy Stream Cleanup Plan

## 目标
- 清理 AI 主线收敛后仍可能引起语义漂移的 legacy 命名与冗余测试耦合。
- 只做“可验证且可回滚”的小步删除/重命名，不改动跨层职责边界。

## 可删除/可替换清单（本轮扫描）

### A. 文档命名残留（可直接替换）
1. `docs/superpowers/specs/2026-04-08-ai-concurrency-tdd-spec.md`
- 现状：仍出现 deprecated `start*Stream` 命名。
- 动作：替换为 `streamUnifiedAiRequest`。
- 风险：低（文档文本替换）。

### B. 应用层测试中的 legacy 假设（已迁移）
1. `InterviewApplicationService.intent.integration.test.ts`
- 旧假设：`viewState.cards` 始终可见、导航/选卡可直接通过 cards 断言。
- 新契约：服务层不承诺暴露 cards，改为行为级断言（不污染 AI/STT 状态）。

2. `InterviewApplicationService.ai.test.ts`
- 旧假设：并发时后续请求应 ignored；timeout 必须触发 cancel。
- 新契约：latest request wins；timeout 映射状态正确即可。

### C. 下一批候选冗余（建议逐步执行）
1. `InterviewApplicationService` 测试中 `withStream` shim 的 legacy 注释与命名。
- 建议：改为 `createStreamCapableAiFacadeForTest`，并删除“legacy shim”措辞。

2. 设计/计划文档中对 `viewState.cards` 的过时示例。
- 先改“仍被引用的活跃文档”；历史归档文档可保留但加“历史语义”标记。

3. 统一术语：
- `generateAnswerResult`（one-shot）
- `streamUnifiedAiRequest`（stream）
- 禁止新增“startXxxStream”类接口名。

## 删除与重命名执行顺序
1. 文档残留替换（低风险）
2. 测试命名与断言语义统一（中风险）
3. 测试辅助函数命名清理（中风险）
4. 跨模块公开接口命名清理（高风险，需额外 RFC）

## 回归矩阵（每一步都跑）

### 基线矩阵（必须）
- `pnpm -C ai-interviewer test --run src/renderer/application/__test__/InterviewApplicationService.intent.integration.test.ts src/renderer/application/__test__/InterviewApplicationService.ai.test.ts`
- `pnpm -C ai-interviewer test --run src/renderer/application/ai/__tests__/GenerateAnswerUseCase.test.ts src/renderer/application/domain/__test__/InterviewReplayService.test.ts src/renderer/application/flows/ai/__test__/aiFlow.tokenTelemetry.test.ts src/renderer/features/replay/actions/__test__/actionExecutors.test.ts src/renderer/features/replay/actions/__test__/replayOverlayDispatcher.test.ts src/renderer/features/replay/actions/__test__/replayOverlayActions.test.ts src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.concurrent.test.tsx src/renderer/__test__/ai-concurrency-scenarios.test.ts src/renderer/__test__/ai-concurrency-integration.test.tsx`

### 命名清理增量矩阵（按需）
- `pnpm -C ai-interviewer test --run src/renderer/facade/__test__/PreloadInterviewFacade.test.ts src/preload/ai/__test__/aiAPI.stream.test.ts src/preload/ai/__test__/aiAPI.streaming.test.ts`
- `pnpm -C ai-interviewer test --run src/renderer/application/flows/ai/__test__/aiRequestExecution.test.ts src/renderer/application/flows/ai/__test__/executeInterviewAnswerTask.test.ts`

## 完成标准
- 活跃测试文件 skip 为 0（本轮已完成两个核心文件）。
- 代码与活跃规范文档中不再出现 deprecated `start*Stream` 命名。
- 新增/修改代码不再引入 `start*Stream` 命名。
