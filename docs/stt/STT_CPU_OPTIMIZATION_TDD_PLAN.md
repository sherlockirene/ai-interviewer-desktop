# STT CPU 优化 TDD 实施方案

## 1. 背景与目标

当前 STT Start 后 CPU 占用偏高，主要集中在高频 chunk 处理、Cloud 轨拼接与 fallback refine 的编码/解码往返。  
本方案目标是在不破坏现有 STT 语义（连续捕获、云轨一致性、可调参）的前提下，按严格 TDD 降低 CPU 占用与内存抖动。

## 2. 约束与范围

- 必须遵守 TDD：先写失败测试（Red），再最小实现（Green），最后重构（Refactor）。
- 不改变 `main/preload/renderer` 分层与 IPC 契约。
- 不修改业务语义：
  - energy gate 关闭时 raw 直通 cloud；
  - preset/custom 持久化行为保持既有契约；
  - commit/preview/refine 的可见行为不回退。

## 3. 已识别热点（以当前实现为准）

1. 采集侧工作线程上抛频率过高：AudioWorklet 每 render quantum 即 postMessage。  
2. Cloud 轨 `appendSegment` 每次合并整段数据，导致随窗口增长的重复拷贝。  
3. fallback refine 定时器路径使用 `getSnapshot()->decodeWav`，存在编码-解码往返。  
4. level telemetry 推送频率与 chunk 同步，UI 更新过密。  

## 4. TDD 分步计划

### Step A：Worklet 聚合输出（降消息频率）

#### Red（先写失败测试）

- `SystemAudioInput` 新增测试：当 worklet 连续输入小帧时，仅在达到聚合阈值后才触发一次监听回调。
- 覆盖停止/重启场景，验证内部缓冲会被重置，不会跨会话泄漏。

#### Green（最小实现）

- 在 Worklet 中增加帧聚合缓冲（默认 4096 帧，可配置）。
- 仅在达到阈值或 stop flush 时向主线程发送 PCM16。

#### Refactor

- 抽离聚合阈值常量与工具函数，避免 `SystemAudioInput` 继续膨胀。

#### 验收

- 事件频率显著下降（预期由 100+ 次/秒下降到约 3~8 次/秒，取决于采样率与阈值）。
- STT 文本输出连续性无回退。

### Step B：Cloud 轨改为分段追加（消除 O(n²) 拷贝）

#### Red

- `cloudTrack` 新增回归测试：
  - 多次 `appendSegment` 不应触发“上一段+新段”整段重建。
  - 在 60s 窗口下 append N 次后，`getBufferedSeconds` 与快照音频时长一致。
  - `replaceRange/dropRange` 结果与既有语义一致。

#### Green

- `appendSegment` 改为仅 `segments.push(copied)`，不再与 last 合并。
- 保留 `getSnapshot` 的一次性拼接语义，作为编码边界。

#### Refactor

- 抽离区间替换/删除公共拼接逻辑，降低重复数组操作代码。

#### 验收

- 长窗口连续说话下 CPU 与 GC 抖动显著下降。
- preview/commit 的音频内容与时序保持一致。

### Step C：fallback refine 直接取 PCM 尾段（移除编码往返）

#### Red

- `refineFallbackSlice` 新增测试：
  - 有足够缓冲时，直接从 cloud 轨 PCM 尾段取 `refineSliceSec`；
  - 缓冲不足/空轨时返回 `null`；
  - 不再依赖 WAV 解码分支。

#### Green

- 在 `cloudTrack` 增加 `getTailPcm(samples)` 接口。
- fallback refine 改为调用 `getTailPcm`，删除 `snapshot->decode` 路径。

#### Refactor

- 统一 `sample -> ms` 与 `ms -> sample` 换算工具，避免多处重复换算。

#### 验收

- refine 定时触发时 CPU 峰值降低。
- patch 效果与触发时机不退化。

### Step D：Telemetry 节流（降低 UI 高频副作用）

#### Red

- telemetry emitter 新增测试：
  - 高频输入下按节流窗口发射（例如 66~100ms）。
  - refine 状态变化（running/patched/degraded）可即时透传，不被节流吞掉。

#### Green

- 为 level telemetry 增加节流门控，仅在时间窗到达或关键信号变化时发射。

#### Refactor

- 提炼统一 `shouldEmitTelemetry` 判定函数，简化 emitter 主流程。

#### 验收

- Preview UI 不再因空白/高频抖动出现明显副作用。
- 波形与状态指示在视觉上仍然实时可用。

## 5. 测试与证据要求（硬门禁）

每个 Step 必须提供：

1. Red 证据：新增/调整测试并确认失败（失败断言需与目标一致）。  
2. Green 证据：最小实现后同一组测试通过。  
3. Refactor 证据：重构后全量相关测试仍为绿。  
4. 回归覆盖：至少包含 `SystemAudioInput`、`cloudTrack`、`refineRuntime/refineFallbackSlice`、`telemetryEmitter` 中被触达模块。  

建议记录格式（提交说明或验证日志）：

- `Red`: 执行命令 + 失败用例名 + 失败断言摘要  
- `Green`: 执行命令 + 通过用例名  
- `Refactor`: 执行命令 + 回归结果

## 6. 性能验收基线

以同一机器、同一输入源、同一 60s 窗口对比：

- STT Start 后稳定 30s 区间内：
  - CPU 均值显著下降（目标 >= 30%）；
  - 峰值显著降低（目标 >= 20%）。
- commit/preview/refine 主路径可用且无功能回退。
- 不新增用户可见设置项（本轮以内部性能优化为主）。

## 7. 实施顺序与回滚策略

- 顺序：A -> B -> C -> D（每步独立提交，随时可回滚）。
- 任何一步出现行为回退，优先回滚该步提交，不跨步带病推进。
- 下一阶段权威验证文档将按本计划生成独立 Validation Log。
