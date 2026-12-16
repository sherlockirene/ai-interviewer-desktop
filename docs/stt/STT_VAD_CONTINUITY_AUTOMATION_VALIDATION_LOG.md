# STT VAD 连续性与自动化体验优化验收记录

## 0. 记录范围

对应方案：

- `STT_VAD_CONTINUITY_AUTOMATION_TDD_PLAN.md`

本记录覆盖 Step A ~ Step D（TDD：Red -> Green），记录时间：

- 2026-03-09（CST）

---

## 1. Step A（配置模型扩展）

目标：

1. 扩展 `sttTuningConfig` 字段：
   - `preRollMs`
   - `hangoverMs`
   - `mergeGapMs`
   - `adaptiveGateEnabled`
   - `sendRefineWaitMs`
2. 补齐默认值、边界 clamp、store 持久化。

Red：

```bash
pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer vitest run \
  src/shared/stt/__test__/sttTuningConfig.test.ts \
  src/renderer/store/settings/__test__/sttTuningConfigStore.test.ts
```

结果：

1. 失败（5 tests failed）；
2. 失败点为新增字段 `undefined` 与断言不匹配。

Green：

```bash
pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer vitest run \
  src/shared/stt/__test__/sttTuningConfig.test.ts \
  src/renderer/store/settings/__test__/sttTuningConfigStore.test.ts
```

结果：

1. 通过（2 files, 6 tests passed）。

补充验证：

```bash
pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer typecheck
pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer vitest run \
  src/shared/stt/__test__/sttTuningConfig.test.ts \
  src/renderer/store/settings/__test__/sttTuningConfigStore.test.ts \
  src/renderer/store/settings/__test__/useSettingsStore.test.ts \
  src/renderer/features/settings/ui/SettingsPage/__test__/SettingsPage.profileActions.test.tsx
```

结果：

1. `typecheck` 通过；
2. 目标测试通过（4 files, 41 tests passed）。

---

## 2. Step B（在线状态机连续性增强）

目标：

1. 增强在线状态机：
   - `preRollMs`
   - `mergeGapMs`
   - `hangoverMs` 配置化行为验证

Red：

```bash
pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer vitest run \
  src/preload/stt/runtime/online/__test__/sttOnlineVadStateMachine.test.ts
```

结果：

1. 失败（2 tests failed）；
2. 失败点：pre-roll 未生效、短间隙并段未生效。

Green：

```bash
pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer vitest run \
  src/preload/stt/runtime/online/__test__/sttOnlineVadStateMachine.test.ts
```

结果：

1. 通过（1 file, 7 tests passed）。

补充验证：

```bash
pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer typecheck
pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer vitest run \
  src/preload/stt/runtime/online/__test__/sttOnlineRefineQueue.test.ts \
  src/preload/stt/runtime/online/__test__/sttOnlineCloudTrack.test.ts \
  src/preload/stt/runtime/online/__test__/sttOnlineRefineAnalyzer.test.ts
```

结果：

1. `typecheck` 通过；
2. 在线 runtime 回归通过（3 files, 12 tests passed）。

---

## 3. Step C（自适应门限 adaptive gate）

目标：

1. 在捕获链路引入自适应噪声门限；
2. 高噪背景下降低误触发；
3. 突发语音仍可触发。

Red：

```bash
pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer vitest run \
  src/preload/stt/orchestration/batch/__test__/capture/sttBatchAdaptiveSpeechGate.test.ts \
  src/preload/stt/orchestration/batch/__test__/capture/sttBatchCaptureChunkHandler.test.ts
```

结果：

1. 初次失败（3 tests failed）；
2. `createAdaptiveSpeechGate` 不存在 + 高噪误触发。

Green：

```bash
pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer vitest run \
  src/preload/stt/orchestration/batch/__test__/capture/sttBatchAdaptiveSpeechGate.test.ts \
  src/preload/stt/orchestration/batch/__test__/capture/sttBatchCaptureChunkHandler.test.ts
```

结果：

1. 通过（2 files, 5 tests passed）。

补充验证：

```bash
pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer typecheck
pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer vitest run \
  src/shared/stt/__test__/sttTuningConfig.test.ts \
  src/renderer/store/settings/__test__/sttTuningConfigStore.test.ts \
  src/preload/stt/runtime/online/__test__/sttOnlineVadStateMachine.test.ts \
  src/preload/stt/orchestration/batch/__test__/capture/sttBatchAdaptiveSpeechGate.test.ts \
  src/preload/stt/orchestration/batch/__test__/capture/sttBatchCaptureChunkHandler.test.ts
```

结果：

1. `typecheck` 通过；
2. 相关回归通过（5 files, 18 tests passed）。

---

## 4. Step D（发送前短等待窗）

目标：

1. `commitNow` 支持 `sendRefineWaitMs`：
   - 等待窗内 refine 完成则继续提交；
   - 超时后不阻断提交。

Red：

```bash
pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer vitest run \
  src/preload/stt/orchestration/batch/__test__/actions/sttBatchCommitPreviewActions.test.ts
```

结果：

1. 失败（timeout 用例 5s 超时）；
2. 表明“超时后继续提交”能力未实现。

Green：

```bash
pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer vitest run \
  src/preload/stt/orchestration/batch/__test__/actions/sttBatchCommitPreviewActions.test.ts
```

结果：

1. 通过（1 file, 4 tests passed）。

补充验证：

```bash
pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer typecheck
pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer vitest run \
  src/preload/stt/orchestration/batch/__test__/actions/sttBatchCommitPreviewActions.test.ts \
  src/preload/stt/orchestration/batch/__test__/controller/sttBatchController.previewCommit.test.ts
```

结果：

1. `typecheck` 通过；
2. 相关回归通过（2 files, 10 tests passed）。

---

## 5. 当前结论

1. Step A ~ Step D 均完成 Red -> Green 闭环；
2. 功能语义满足当前方案约束：
   - 自动连续捕获；
   - 不引入按住说话；
   - refine 超时不阻断提交（提交当前 cloud 快照）；
3. 下一步建议按方案进入手工场景验证（断句、尾词、高噪）并补充日志证据。
