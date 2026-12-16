# STT CPU 优化 TDD 验证记录

## 范围

- 对应方案：`STT_CPU_OPTIMIZATION_TDD_PLAN.md`
- 目标：补齐 Step A/B/C/D 的核心缺口，提供 Red/Green/Refactor 证据。

## Step D：Telemetry 节流补齐

### Red

- 新增测试：`keeps throttling when buffered seconds only increases gradually`
- 执行：
  - `pnpm -C ai-interviewer exec vitest src/preload/stt/orchestration/batch/__test__/shared/sttBatchTelemetryEmitter.test.ts --run --reporter=dot`
- 失败摘要：
  - 预期 1 次发射，实际 3 次（buffer 秒数递增导致节流被绕过）。

### Green

- 修复点：
  - 仅在关键变化（speech/refine 状态变化、patch seq 变化、buffer 回退/清零）绕过节流。
  - 常规 buffer 正向增长继续受时间窗控制。
- 同文件测试转绿。

### Refactor

- 抽离判断函数：
  - `isBufferResetToZero`
  - `isBufferBacktrack`
- 回归：
  - `src/preload/stt/orchestration/batch/__test__/shared/sttBatchTelemetryEmitter.test.ts`

## Step A：stop flush 竞态补齐

### Red

- 新增测试：`waits for worklet flush ack before resolving stop`
- 执行：
  - `pnpm -C ai-interviewer exec vitest src/preload/audio/__test__/SystemAudioInput.test.ts --run --reporter=dot`
- 失败摘要：
  - `stop` 结束后未收到尾段回调，暴露 flush 竞态。

### Green

- 修复点：
  - Worklet 支持 `flush` 指令并回传 `flush_ack`。
  - `SystemAudioInput.stop()` 在关闭节点前等待 `flush_ack`（含超时兜底）。

### Refactor

- 保持现有聚合与 fallback 行为不变，仅收敛 stop 时序。
- 回归：
  - `src/preload/audio/__test__/SystemAudioInput.test.ts`

## Step C：fallback refine 先判阈值后取尾段

### Red

- 新增测试：`does not read tail pcm when buffered seconds is below threshold`
- 执行：
  - `pnpm -C ai-interviewer exec vitest src/preload/stt/orchestration/batch/__test__/refine/sttBatchRefineRuntime.test.ts --run --reporter=dot`
- 失败摘要：
  - `bufferedSeconds` 不足仍调用 `getTailPcm`。

### Green

- 修复点：
  - 在 fallback timer 中先检查 `bufferedSeconds < minUnrefinedSec`，不足直接返回。
  - 达阈值后再调用 `getTailPcm`。

### Refactor

- 补充回归锁：`uses tail pcm path without reading snapshot for fallback refine`
- 回归：
  - `src/preload/stt/orchestration/batch/__test__/refine/sttBatchRefineRuntime.test.ts`

## Step B：Cloud 轨拼接逻辑收敛

### Refactor

- 抽离 `splicePcmRange`，统一 `replaceRange/dropRange` 的区间拼接逻辑。
- 维持 `appendSegment` 分段追加语义。
- 回归：
  - `src/preload/stt/runtime/online/__test__/sttOnlineCloudTrack.test.ts`

## 组合回归

- 执行：
  - `pnpm -C ai-interviewer exec vitest src/preload/audio/__test__/SystemAudioInput.test.ts src/preload/stt/runtime/online/__test__/sttOnlineCloudTrack.test.ts src/preload/stt/orchestration/batch/__test__/shared/sttBatchTelemetryEmitter.test.ts src/preload/stt/orchestration/batch/__test__/refine/sttBatchRefineRuntime.test.ts --run --reporter=dot`
- 结果：
  - `4 passed` files，`20 passed` tests。

## 全量回归

- 执行：
  - `pnpm -C ai-interviewer test`
- 结果：
  - `341 passed | 1 skipped` files
  - `1797 passed | 1 skipped` tests
