# STT 分层缓冲与可调参调度统一方案（当前主方案）

## 0. 文档定位

本文件是在以下历史方案基础上的统一收敛版本：

1. `STT_PENDING_CAPTURE_PANEL_REDESIGN_PLAN.md`
2. `STT_ONLINE_VAD_CLOUD_TRACK_PLAN.md`
3. `STT_ONLINE_SILERO_ASYNC_REFINEMENT_PLAN.md`

目标是把“交互、数据模型、调度策略、设置页调参、验证链路”合并为一套可持续迭代的实施基线。

---

## 1. 目标与最终语义

### 1.1 用户可见目标

1. `live` 波形：从右到左滚动并消失，反映实时输入状态。
2. `pending` 区：energy 已累计但尚未被 Silero 修正的区段（保持当前配色）。
3. `stable` 区：经 Silero patch 后的稳定区（绿色）。
4. 60s 满载时按时间顺序淘汰最左侧旧数据，优先淘汰最老稳定区；保证最左侧始终是“当前窗口中最老稳定区”。

### 1.2 业务与一致性目标

1. 累计显示、试听、发送均基于同一音频真源（`cloudTrack`）。
2. 自动 Silero 在默认参数下可见，但不引入窗口膨胀。
3. 所有关键参数可在设置页热更新，不依赖改代码反复试错。

---

## 2. 架构设计

### 2.1 单一时间轴 + 三层状态

在同一个 60s ring buffer 上维护每个 bin 的状态：

1. `live`：瞬态覆盖层，仅用于实时视觉反馈。
2. `pending`：已入累计但未精修。
3. `stable`：已完成 Silero patch。

禁止另建“第二条累计时间轴”，避免状态错位。

### 2.2 patch 语义

1. `replace`：替换目标区间样本并标记为 `stable`。
2. `drop`：删除目标区间并在同一时间轴内压缩回填，保持窗口约束。
3. `noop`：不改变数据，仅用于诊断和降级计数。

### 2.3 调试入口（dev only）

保留 `Apply Silero Patch` 按钮，仅用于验证链路：

1. 调试 patch 必须走真实 `enqueue -> analyze -> applyPatch`。
2. 调试 patch 采用 in-place refine，不允许再次 append 导致窗口膨胀。

---

## 3. 调度策略（性能优先）

采用“事件驱动优先 + 低频兜底”，避免高频轮询。

### 3.1 触发机制

1. 主触发：energy VAD 段落边界触发。
2. 兜底触发：按可配置低频间隔触发（默认建议 4s）。

### 3.2 调度预算

1. 单次仅处理最近未精修区（默认建议 5s）。
2. 右侧保护区默认建议 1.2s（避免最新输入来回改写）。
3. 最小触发门槛默认建议 1.5s 未精修累计。

### 3.3 队列与降级

1. 队列已有任务时不重复入队（或按策略丢弃最新任务）。
2. 连续失败达到阈值后降级到 energy-only。
3. 降级后按恢复探测间隔重试（默认建议 30s）。

---

## 4. 设置页参数化方案

新增 `STT Tuning` 区块，支持热更新（无需重启）。

### 4.1 参数分组

1. Capture：
   - `windowSec`
   - `rightEdgeProtectionSec`
   - `minSpeechMs`
2. Refine：
   - `eventDrivenEnabled`
   - `fallbackIntervalSec`
   - `refineSliceSec`
   - `minUnrefinedSec`
   - `maxQueuePending`
3. Degrade：
   - `degradeFailThreshold`
   - `recoverProbeSec`
4. UI：
   - `patchHighlightMs`
   - `showRefineDiagnostics`

### 4.2 配置规则

1. 每项参数必须有默认值、最小值、最大值、单位说明。
2. 设置页提供“恢复默认”。
3. 配置存储采用统一 `sttTuningConfig`，renderer/preload 同步使用该真源。

---

## 5. 可观测与诊断

### 5.1 日志

保留结构化日志：

1. `online refine enqueue`
2. `online refine analyze start/result`
3. `online refine patch applied/degraded`

### 5.2 UI 诊断

在捕获面板展示最近一次 patch 信息：

1. `kind`
2. `start/end`
3. `state`（running/patched/degraded）

仅开发/调试模式显示详细诊断信息。

---

## 6. TDD 实施计划（先红后绿，分步提交）

## Step A：参数模型与校验

1. 先补参数 schema、默认值、边界校验测试（红）。
2. 实现配置模型与 store 同步（绿）。
3. 提交。

## Step B：设置页 `STT Tuning`

1. 先补设置页渲染、编辑、恢复默认、持久化测试（红）。
2. 最小实现 UI 与 store（绿）。
3. 提交。

## Step C：调度器参数化

1. 先补“事件驱动 + 兜底 + 阈值 + 降级恢复”行为测试（红）。
2. 改造 `batchController` 调度逻辑（绿）。
3. 提交。

## Step D：三层可视语义

1. 先补 `stable/pending/live` 渲染优先级与 60s 淘汰测试（红）。
2. 实现 UI 映射与 patch 高亮（绿）。
3. 提交。

## Step E：回归与联调

1. targeted tests + typecheck + lint。
2. 手工验证：
   - 自动 patch 可见；
   - debug patch 可见；
   - 不膨胀窗口；
   - CPU 占用稳定。
3. 提交验收记录。

---

## 7. 验收标准

1. 自动 Silero 在默认参数下可看到 `pending -> stable` 转化。
2. 点击 `Apply Silero Patch` 时可稳定看到 patch 反馈，且不增加累计窗口长度。
3. 60s 满载行为为左侧有序淘汰，不出现全量重置或异常膨胀。
4. 设置页改参数后可即时生效。
5. lint/typecheck/targeted tests 通过。

---

## 8. 风险与回滚

1. 风险：参数过于激进导致 UI 抖动或 CPU 回升。  
   缓解：参数上限、默认值、降级机制、恢复默认。

2. 风险：事件触发不足导致 patch 不明显。  
   缓解：低频兜底触发 + 诊断日志。

3. 回滚策略：  
   通过开关退回 energy-only（不关闭发送链路）。
