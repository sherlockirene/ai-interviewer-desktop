# renderer/application/services 目录结构建议

本文档梳理 `src/renderer/application/services` 的职责边界与目录组织建议，并给出迁移步骤。目标是让服务逻辑按领域聚合、边界清晰，同时保持现有行为不变。

## 推荐目录结构树

```
src/renderer/application/services/
  interview/
    InterviewApplicationService.ts
    interviewApplicationDeps.ts
  coordinator/
    interviewCoordinator.ts
    interviewCoordinatorCards.ts
    interviewCoordinatorPending.ts
    interviewAiCoordinator.ts
    interviewSttCoordinator.ts
    interviewStreamingSession.ts
    interviewPendingQuestion.ts
  intent/
    intentExecution.ts
    interviewIntentDispatcher.ts
    intentLogging.ts
    interviewIntentHandlers.ts
  strategy/
    interviewStrategyManager.ts
    interviewStrategyApi.ts
    strategyUpdates.ts
  replay/
    InterviewReplayService.ts
    interviewReplayCrud.ts
    interviewReplayState.ts
    interviewReplayIds.ts
    InterviewReplayRecorder.ts
  extensions/
    interviewExtensionRegistry.ts
    answerSnapshotExtension.ts
  settings/
    SettingsApplicationService.ts
  subscription/
    interviewSubscriptionManager.ts
  __test__/
    interviewCoordinator.test.ts
    interviewAiCoordinator.memory.test.ts
    interviewIntentDispatcher.test.ts
    interviewStrategyManager.test.ts
    interviewSubscriptionManager.test.ts
    InterviewReplayService.test.ts
    InterviewReplayRecorder.test.ts
    interviewExtensionRegistry.test.ts
    answerSnapshotExtension.test.ts
```

## 目录与文件职责说明

### interview/
- `InterviewApplicationService.ts`：应用层服务入口，负责订阅、策略更新、协调器组装与意图执行入口。
- `interviewApplicationDeps.ts`：装配 memory/context/assembler/repository 等依赖与 system prompt。

### coordinator/
- `interviewCoordinator.ts`：核心协调器（STT/AI/卡片/状态统一调度）。
- `interviewCoordinatorCards.ts`：卡片 CRUD + 选中/导航逻辑。
- `interviewCoordinatorPending.ts`：pending question 接受/忽略/设置逻辑。
- `interviewAiCoordinator.ts`：AI 请求生命周期、超时/取消、回放记录、状态通知。
- `interviewSttCoordinator.ts`：STT 流程、格式化、pending 合并、状态更新。
- `interviewStreamingSession.ts`：流式 STT 会话的启动/停止/事件分发。
- `interviewPendingQuestion.ts`：pending question 状态与审计日志。

### intent/
- `intentExecution.ts`：intent 规则评估 → dispatch → 回调记录。
- `interviewIntentDispatcher.ts`：桥接到 `interviewActionHandlers`。
- `intentLogging.ts`：intent 与状态迁移日志。
- `interviewIntentHandlers.ts`：将 intent handler 映射到 coordinator。

### strategy/
- `interviewStrategyManager.ts`：策略状态持有（AI/STT/格式化/记忆）。
- `interviewStrategyApi.ts`：对外 API 适配，转交 strategyUpdates。
- `strategyUpdates.ts`：策略更新过程与必要的副作用协调。

### replay/
- `InterviewReplayService.ts`：回放 UI 的应用服务入口。
- `interviewReplayCrud.ts`：回放 CRUD 与错误处理。
- `interviewReplayState.ts`：回放 viewState store 与订阅。
- `interviewReplayIds.ts`：回放 ID 与默认标题生成。
- `InterviewReplayRecorder.ts`：AI 回答落盘为 replay 记录。

### extensions/
- `interviewExtensionRegistry.ts`：扩展注册、执行、生命周期管理。
- `answerSnapshotExtension.ts`：默认扩展能力实现。

### settings/
- `SettingsApplicationService.ts`：AI provider 校验与选择状态管理。

### subscription/
- `interviewSubscriptionManager.ts`：viewState 订阅与通知封装。

### __test__/
- 测试文件按模块归档。可先整体移入 `__test__`，后续再细分到子模块目录。

## 聚合点与跨模块依赖

- `InterviewApplicationService` 是核心聚合入口：
  依赖 `interviewApplicationDeps`、`InterviewStrategyManager`、`InterviewCoordinator`、`intentExecution`。
- `InterviewCoordinator` 是运行时协调中心：
  组合 `InterviewSttCoordinator`、`InterviewAiCoordinator`、`interviewStreamingSession`、`interviewPendingQuestion`，并通过 `interviewCoordinatorCards/Pending` 分拆细节。
- `strategyUpdates` 同时依赖 `InterviewStrategyManager` 与 `InterviewCoordinator`，用于策略调整与副作用处理。
- `intentExecution` → `interviewIntentDispatcher` → `interviewActionHandlers` 构成意图执行链。
- `InterviewAiCoordinator` 可选依赖 `InterviewReplayRecorder`，用于回放落盘。

## 迁移步骤（不改行为，仅组织）

1. 新建上述目录结构。
2. 将对应文件移动到新目录。
3. 批量更新 import 路径（相对路径变更）。
4. 将测试文件移到 `services/__test__`（或按子模块细分）。
5. 运行 services 相关测试验证行为不变。
