# STT 在线净化双轨缓冲实施方案（Raw/Cloud）

## 文档关系（先后）

1. 本文档承接 `STT_PENDING_CAPTURE_PANEL_REDESIGN_PLAN.md`，聚焦“累计/试听/提交一致”的双轨数据基础。
2. 后续引入 Silero 异步修正见：
   - `STT_ONLINE_SILERO_ASYNC_REFINEMENT_PLAN.md`
3. 当前统一实施基线见：
   - `STT_LAYERED_BUFFER_TUNING_PLAN.md`

## 1. 背景与目标

当前 `tencent-asr/onesentence` 链路在点击 `Send` 时才执行主要裁剪与净化，导致：

- 试听与发送时序不一致（试听是“当前缓冲”，发送是“再次裁剪后的快照”）。
- 高压面试场景下，用户需要额外操作才能确认“将要上云”的真实音频。

本方案目标：

1. 不增加额外点击（保留一次 `Send` 触发）。
2. `Send` 上云音频有效信息占比高（减少静音/噪声）。
3. UI 三者一致：
   - live 波动：实时采集态；
   - 累计区域：将要上云版本；
   - 试听：将要上云版本。

---

## 2. 核心设计：双轨缓冲（Single Source of Truth）

新增双轨模型：

- `RawTrack`：原始采集 ring buffer（保底回退、调试观测）。
- `CloudTrack`：在线 VAD 净化后的片段队列（唯一“上云真相”）。

`Send` 与 `Preview` 都只消费 `CloudTrack` 快照，不再在 `Send` 时做一次完整重裁剪。

---

## 3. 数据流与状态机

## 3.1 数据流

1. 音频 chunk 输入。
2. 更新 `RawTrack`（用于 live 电平、回退与调试）。
3. 在线 VAD 状态机判定：
   - 进入语音段；
   - 退出语音段；
   - hangover 收尾；
   - 最小语音长度过滤。
4. 将有效段按策略写入 `CloudTrack`。
5. `CloudTrack` 维护最大窗口（60s 队列式挤出旧片段）。
6. UI:
   - live：从 `RawTrack` 电平推送；
   - cumulative：从 `CloudTrack` 可视化；
   - preview：播放 `CloudTrack`。
7. `Send`：序列化 `CloudTrack` 快照 -> 控制面 reserve/authorize/report/settle -> provider 调用。

## 3.2 在线 VAD 状态机（建议）

- `Idle`：等待进入阈值；
- `InSpeech`：持续收集语音；
- `Hangover`：短静音保留，避免截断尾词；
- `EmitSegment`：输出片段到 CloudTrack；
- `Discard`：片段过短/低质量丢弃。

关键参数（沿用现有配置口径）：

- `sentenceMinSpeechMs`
- `vadEngine`（`energy` / `silero`）
- `vadCompactEnabled`
- `sentenceWindowSec`

---

## 4. 与现有代码的对齐点

复用优先，不重造底层：

- 现有 VAD 能力与 fallback：`src/lib/audio-core/vad/*`
- 现有 segment/compact：`src/lib/audio-core/segmenter/*`
- 现有调度与提交流程：`src/preload/stt/orchestration/batch/*`
- 现有 commit 执行与日志：`src/preload/stt/runtime/execution/sentenceCommitExecution.ts`

新增建议模块（最小化边界）：

- `src/preload/stt/runtime/online/cloudTrack.ts`
  - 维护 `CloudTrack`；
  - 暴露 `appendChunk/getSnapshot/reset/getBufferedSeconds/getStats`。

- `src/preload/stt/runtime/online/vadStateMachine.ts`
  - 处理 enter/exit/hangover/minSpeech；
  - 输出标准化语音段事件给 CloudTrack。

`batchController` 变更点：

- `previewNow` 从 `CloudTrack` 取快照并播放；
- `commitNow` 从 `CloudTrack` 取快照发送；
- 保留回退：`CloudTrack` 为空或在线 VAD 不可用时，走现有离线提交链路。

---

## 5. UI 映射策略

- live 区：继续使用现有实时电平逻辑（反映当前采集状态）。
- cumulative 区：改为 `CloudTrack` 波形（即将上云）。
- preview：播放 `CloudTrack`（即将上云）。
- send：提交 `CloudTrack` 快照；成功后清空双轨缓冲。

用户认知统一原则：

> “看见的累计波形 = 听见的试听 = 发出去的音频”。

---

## 6. 兼容与回退策略

1. 在线 VAD 异常（模型超时/初始化失败/运行失败）：
   - 记录原因；
   - 自动降级到现有离线 commit 裁剪路径。
2. `CloudTrack` 空：
   - 维持当前错误语义（如 `empty_audio`）；
   - 不触发 provider 调用。
3. 参数热切换（engine/window/minSpeech/compact）：
   - 清空 `CloudTrack`，避免混用不同配置生成的片段。

---

## 7. TDD 实施步骤（先红后绿）

## Step A：新增在线状态机纯单测

新增：

- `src/preload/stt/runtime/online/__test__/sttOnlineVadStateMachine.test.ts`（文件名保留历史命名）

覆盖：

1. 语音进入/退出与 hangover 正确。
2. 短语音段被过滤。
3. 静音段不写入 CloudTrack。
4. 参数变化触发状态重置。

## Step B：新增 CloudTrack 单测

新增：

- `src/preload/stt/runtime/online/__test__/sttOnlineCloudTrack.test.ts`（文件名保留历史命名）

覆盖：

1. 片段追加与合并。
2. 60s 上限队列挤出逻辑。
3. 快照序列化稳定（mime/format/bytes）。
4. reset 后状态归零。

## Step C：控制器红测（行为级）

更新：

- `src/preload/stt/orchestration/batch/__test__/controller/sttBatchController.test.ts`（测试文件名保留历史命名）

覆盖：

1. preview 消费 `CloudTrack`。
2. commit 消费 `CloudTrack`。
3. `Send` 后清空缓冲。
4. 在线链路失败自动回退离线路径。

## Step D：回归与契约测试

更新：

- `src/preload/stt/orchestration/batch/__test__/infra/sttBatchScheduler.test.ts`
- `src/preload/stt/runtime/execution/__test__/sttSentenceCommitExecution*.test.ts`（按现有测试命名）

重点：

- 不破坏 reserve/authorize/report/settle 顺序；
- 不破坏错误码映射；
- 不破坏现有日志字段。

---

## 8. 验收标准

功能验收：

1. 不点击 Preview，也可直接 Send。
2. 试听内容与发送内容一致（同一 CloudTrack 快照）。
3. 累计波形只显示“即将上云”数据。
4. 静音较多场景下，发送 payload 明显小于 raw 快照。

可观测验收：

1. 日志可看到 `rawBufferedSec`、`cloudBufferedSec`、`cloudBytes`。
2. 回退触发时有明确 `fallbackReason`。

质量验收：

1. `lint`、`typecheck` 通过；
2. 本文提及的 targeted tests 全绿；
3. 现有 STT 主链路回归测试不降级。

---

## 9. 风险与控制

风险：

- 在线 VAD 增加采集期计算负载。
- engine 切换时若处理不当可能产生缓存污染。

控制：

- 将在线状态机做成轻量增量处理，不在 UI 线程做重计算。
- 参数切换强制重置状态与缓存。
- 保留离线 commit 路径作为兜底，避免功能阻断。
