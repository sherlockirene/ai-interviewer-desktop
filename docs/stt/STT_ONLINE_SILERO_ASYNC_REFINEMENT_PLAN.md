# STT 在线 Silero 异步修正方案（累计/试听/提交一致）

## 文档关系（先后）

1. 本文档承接 `STT_ONLINE_VAD_CLOUD_TRACK_PLAN.md`，聚焦在线 Silero 异步修正。
2. 当前阶段已进入“分层缓冲 + 可调参调度”收敛方案：
   - `STT_LAYERED_BUFFER_TUNING_PLAN.md`
3. UI 入口重排背景见：
   - `STT_PENDING_CAPTURE_PANEL_REDESIGN_PLAN.md`

## 1. 背景与目标

当前 STT 方案中，实时阶段使用 energy 判定 + 在线状态机产段，提交阶段存在再次裁剪路径。  
本方案目标是将音频链路收敛为**单一真源**，并在不牺牲性能的前提下提升有效语音质量：

1. 累计区、试听、提交完全一致（同一份 `cloudTrack` 快照）。
2. `Send` 不再做提交前二次裁剪（避免“听到的不是发出去的”）。
3. Silero 能力前移为在线异步修正，不阻塞录音主链路。

---

## 2. 现状问题

1. 实时与提交阶段存在两套语音边界策略，用户可感知到不一致风险。
2. 提交前二次裁剪会改变最终上云内容，破坏“累计/试听/提交一致性”。
3. 若实时全程跑 Silero，会显著提高 CPU 与调度抖动风险。

---

## 3. 总体设计

### 3.1 单一真源

`cloudTrack` 作为唯一上云音频源：

1. 累计波形读取 `cloudTrack`。
2. 试听播放读取 `cloudTrack`。
3. 提交发送读取 `cloudTrack`。

### 3.2 在线双层策略

1. **第一层（实时）**：继续 energy 阈值 + 在线状态机（低延迟、低成本）。
2. **第二层（异步修正）**：后台 worker 批量跑 Silero，仅修正“已封口段”，回写 `cloudTrack`。

### 3.3 提交策略

`commitNow` 只做：

1. 读取 `cloudTrack` 当前快照。
2. 进行上限/空音频/最小时长校验。
3. 直接提交 provider。

不再在 `commitNow` 内触发任何 VAD 重裁剪。

---

## 4. 模块拆分

### 4.1 `SttOnlineRefineQueue`（新增）

职责：

1. 接收 energy provisional 段任务（PCM + 时间区间 + 段 id）。
2. 按批次触发 Silero 分析（worker 内执行）。
3. 输出 patch（replace/drop/noop）给 `cloudTrack`。

关键约束：

1. 超时快速降级（fallback energy 结果，不阻塞主链）。
2. 队列背压（超阈值仅保留最近窗口任务）。

### 4.2 `cloudTrack`（增强）

在 append 之外新增 patch 能力：

1. `replaceRange(startMs, endMs, pcm)`
2. `dropRange(startMs, endMs)`
3. `getSnapshot()` 返回 `version`（用于 UI 稳定更新）

### 4.3 `batchController`（改造）

1. 保留在线状态机产段。
2. 产段先以 provisional 进入 `cloudTrack`。
3. 由 `RefineQueue` 异步修正已封口段。
4. `previewNow/commitNow` 均取同一 `cloudTrack` 快照。

### 4.4 `sentenceCommitExecution`（收敛）

1. 移除/旁路提交阶段 VAD 重裁剪分支。
2. 保留 payload policy 与观测日志。

---

## 5. 稳定性策略

### 5.1 右侧保护窗口

最近 `800ms` 内的数据不做 replace/drop，仅 append。  
避免用户看到最右侧波形反复回滚。

### 5.2 版本化渲染

UI 以 `cloudTrack.version` 为重绘信号：

1. 版本不变，不重建累计区。
2. 版本变化，最小范围重绘。

### 5.3 降级路径

1. Silero 资源不可用、超时、异常：记录原因并保持 provisional（energy）。
2. 严禁因 Silero 问题阻断 `Send`。

---

## 6. TDD 执行计划（先红后绿、步步提交）

### Step A：`cloudTrack` patch 能力

先红测：

1. `replaceRange` 能正确替换片段并维护窗口长度。
2. `dropRange` 后快照时长与数据连续性正确。
3. `version` 在有效 patch 时递增，无效 patch 不递增。

再实现最小代码到变绿，并提交。

### Step B：`RefineQueue` 任务调度

先红测：

1. 任务入队后能异步产生 patch 并回写。
2. 超时/异常走降级，不中断主流程。
3. 背压策略生效（旧任务被淘汰）。

再实现最小代码到变绿，并提交。

### Step C：Controller 接线

先红测：

1. energy 产段 -> provisional 入 `cloudTrack`。
2. refine patch 能修正既有段，不影响右侧保护窗口。
3. `previewNow` 与 `commitNow` 使用相同 `snapshot.version`。

再实现最小代码到变绿，并提交。

### Step D：提交路径收敛

先红测：

1. `commitNow` 不再触发提交前 VAD pipeline。
2. 空音频/过短音频/超大 payload 校验路径完整。
3. provider 请求体与 preview 音频一致（哈希或字节比对）。

再实现最小代码到变绿，并提交。

### Step E：UI 一致性与防抖

先红测：

1. 累计/试听/提交同源快照一致性（版本号一致）。
2. 右侧保护窗口内不出现回滚抖动。
3. 版本未变时避免重复重绘。

再实现最小代码到变绿，并提交。

---

## 7. 验收标准

1. 一致性：累计时长、试听时长、提交时长误差 <= 100ms。
2. 可用性：Silero 异常场景下仍可正常 Send。
3. 性能：STT Start 后 CPU 不高于当前基线明显回升。
4. 质量：噪声场景误触发率相对纯 energy 有可观下降。

---

## 8. 风险与回滚

风险：

1. patch 实现错误可能导致音频错位。
2. 异步修正时序不当可能造成 UI 波形跳变。

回滚策略：

1. 功能开关：`stt.onlineRefine.enabled=false` 时退回纯 energy 在线方案。
2. 保留当前 commit 路径代码开关，紧急时快速切回。

---

## 9. 非目标（本轮不做）

1. 不引入新的 provider-side streaming 协议。
2. 不改计费语义（onesentence 仍按次）。
3. 不做 UI 视觉重设计，仅保证一致性与稳定性。
