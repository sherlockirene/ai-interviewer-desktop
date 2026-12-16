# 2026-04-10 AI Contract Alignment Checklist

## 范围
- 目标：把最近主线收敛后的“真实运行契约”固定为可检查清单，防止测试和文档继续按旧语义漂移。
- 覆盖层级：`renderer application`、`facade/preload`、`replay`。

## 已对齐契约（当前真实语义）

### 1. AI 并发请求语义
- 同一会话下，后到请求允许进入执行，并以“最新请求结果”成为最终可见状态。
- 不再采用“新请求一律 ignored”的旧语义。
- 对应门禁：`InterviewApplicationService.ai.test.ts` 中“latest request wins”场景。

### 2. AI 超时语义
- 超时通过 `Promise.race` 映射到 `failed(timeout)` 与产品态 `ai_timeout`。
- 当前超时路径不强制调用 `cancelGenerateAnswer`。
- 对应门禁：`InterviewApplicationService.ai.test.ts` timeout 场景。

### 3. stream fallback 语义
- 收到 `fallback` 事件后，当前服务层状态仍保持 `streaming`，不会在该层直接切到 `fallback_batch` 展示态。
- `fallback_batch` 仍保留在底层编排/领域类型能力中，用于性能指标与更底层语义。
- 对应门禁：`InterviewApplicationService.ai.test.ts` stream lifecycle 场景。

### 4. RESET_ALL 与在途请求语义
- `RESET_ALL` 的目标是重置会话级展示/输入轨道。
- 在测试层需先确保请求已进入 active，再验证 reset 对在途请求的隔离行为，避免纯时序竞态导致伪失败。
- 对应门禁：`InterviewApplicationService.intent.integration.test.ts` reset sequence 场景。

### 5. viewState.cards 可见性语义
- `InterviewApplicationService` 当前公开 viewState 不承诺输出 `cards` 列表。
- 旧的“通过 viewState.cards 断言卡片导航/选卡”测试已迁移为“动作不破坏 AI/STT 状态”的契约断言。
- 卡片级断言下沉到 replay/card source 相关测试域。

### 6. 中途取消语义
- 当前服务层在“中途 stop/cancel + error(cancelled)”组合下可落为 `failed(cancelled)`，而非必然 `stopped(partial)`。
- 对应门禁：`InterviewApplicationService.intent.integration.test.ts` mid-way stop 场景。

## 需要持续观察的风险点
- `fallback` 事件是否应在应用层显式可见（当前未暴露）。
- timeout 后是否需要显式 cancel 以减少底层资源占用（当前行为是功能正确但策略保守）。
- `cards` 可见性边界是否需要在服务接口层文档化（避免新测试再次误用）。

## 本次验证命令
- `pnpm -C ai-interviewer test --run src/renderer/application/__test__/InterviewApplicationService.intent.integration.test.ts src/renderer/application/__test__/InterviewApplicationService.ai.test.ts`
- `pnpm -C ai-interviewer test --run src/renderer/application/ai/__tests__/GenerateAnswerUseCase.test.ts src/renderer/application/domain/__test__/InterviewReplayService.test.ts src/renderer/application/flows/ai/__test__/aiFlow.tokenTelemetry.test.ts src/renderer/features/replay/actions/__test__/actionExecutors.test.ts src/renderer/features/replay/actions/__test__/replayOverlayDispatcher.test.ts src/renderer/features/replay/actions/__test__/replayOverlayActions.test.ts src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.concurrent.test.tsx src/renderer/__test__/ai-concurrency-scenarios.test.ts src/renderer/__test__/ai-concurrency-integration.test.tsx src/renderer/application/__test__/InterviewApplicationService.intent.integration.test.ts src/renderer/application/__test__/InterviewApplicationService.ai.test.ts`
