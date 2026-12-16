# Audio Core 重构与 VAD 接入改造方案（Electron + AudioWorklet + 多 STT Provider）

> 目标：把「采集/缓冲/切段/VAD/编码/大小与时长策略/观测与 dump」从 STT provider 里抽离为可复用模块，统一适配 `continuous_stream`（macos/openai）与 `sentence_window_commit`（tencent-asr 一句话识别）。
>
> 约束：本轮方案必须 **分步骤**、每步 **可调试/可观察/可回滚**；默认不破坏现有行为，逐步用 feature flags 灰度启用。
>
> 关键背景：
> - Tencent 一句话识别要求：音频 ≤60s，Base64 后 ≤3MB；`SourceType=1` 必填 `Data`(Base64) + `DataLen`(编码前字节数)，且 Base64 不得含换行。
> - Base64 体积至少 +33%（4/3）。
> - WebAudio / AudioContext 的 `sampleRate` 可能随系统输出设备而变化（32k/48k 常见），导致 PCM16 WAV 体积翻倍、Base64 超限风险显著。

---

## 0. 总体设计（最终形态）

### 0.1 模块边界
- **audio-core**（新增）：纯音频策略模块  
  - CaptureAdapter（接 AudioWorklet）
  - Resampler/Normalizer（统一内部音频标准）
  - VAD Engine（可插拔：energy / ricky0123-vad-web / 未来更多）
  - Segmenter（连续流切片 / 句窗 commit）
  - Encoder（可扩展：WAV PCM16 / 未来 OGG-OPUS / MP3 / AAC）
  - PayloadPolicy（按 provider 能力与限制做“时长/体积/降级”决策）
  - Observability（stats + trace + debug dump）
- **stt-providers**（保留现有）：只做 API 适配与鉴权
  - macOS：系统语音识别服务
  - OpenAI：流式/批处理识别
  - Tencent SentenceRecognition：一句话识别

### 0.2 内部音频标准（AudioCore Contract）
统一所有来自 AudioWorklet 的帧流为：
- `sampleRate = 16000`
- `channels = 1`
- `sampleFormat = PCM16LE`

> 说明：只要内部标准固定，60s 的 WAV PCM16 体积就可预测，Base64 ≤3MB 更容易稳定达成；否则 32k/48k 会直接把体积拉爆。

### 0.3 两种 STT 形态如何复用
- `continuous_stream`：AudioCore 输出 **frame stream / chunk stream**，按 provider 要求切片推送
- `sentence_window_commit`：AudioCore 输出 **AudioArtifact**（最终要提交的一段音频 + 元数据 + Base64/大小）

---

## 1. 迁移路线图（分步骤，逐步替换，确保可回滚）

> 每一步都要求：
> 1) 增量改动（可独立 PR）  
> 2) 可观测（新增 metrics / logs / dump）  
> 3) 可回滚（feature flag 默认关闭或回退到旧路径）  
> 4) 有验收点（本地/集成验证）

---

### Step 1：建立 AudioCore 骨架与“零行为变化接入”（安全起步）
**目标**：引入 audio-core 目录结构与类型/接口，但默认仍走旧逻辑（不改变结果）。

**改动**
- 新增 `audio-core/` 目录（或 package），包含：
  - `types.ts`：`AudioFrame`, `AudioArtifact`, `AudioStats`, `Segment`, `VadDecision`
  - `pipeline/`：`AudioPipeline` 接口（`pushFrames` / `snapshot` / `reset`）
  - `observability/`：统一 logger + stats emitter（可开关）
- 在现有 `sttBatchScheduler`/`sttBatchBuffer` 前面加一层 **Adapter**：
  - Adapter 把原始 buffer/快照封装为 AudioArtifact（但底层仍用现有实现）

**观测/调试**
- 增加 `audio.debug.traceStages`（默认 false）：
  - 输出每次 commit 的：duration、DataLen、base64Bytes、sampleRate（来源）、trim 情况

**回滚**
- 本阶段回滚能力已移除，`audio-core` 为默认且唯一路径

**验收**
- tencent commit 输出的 Data/DataLen 与现网一致
- macOS/openai 路径不受影响

---

### Step 2：采样率稳定（强烈推荐优先做）——在进入 buffer 前统一重采样到 16k
**目标**：解决“系统 sampleRate 变成 32k/48k 导致体积翻倍、Base64 超 3MB”的根因。

**改动**
- 在 AudioWorklet 输出的 float32 帧流进入 `sttBatchBuffer` 之前，新增 `Resampler/Normalizer`：
  - 输入：`Float32Array` @ `audioContext.sampleRate`
  - 输出：`Int16Array` @ 16000Hz mono（PCM16LE）
- 保持 `encodeWav` 不变：输入已经标准化即可

**观测/调试**
- 新增 stats：
  - `inputSampleRate`（系统）
  - `resampledFrames` / `droppedFrames`
  - `artifact.dataLen`、`artifact.base64Bytes`
- 在 debug dump 中同时保存：
  - `pre_resample.wav`（可选：仅调试）
  - `post_resample.wav`

**回滚**
- feature flag：`audio.resample.force16k=false`（默认 false）
  - false：仍用旧逻辑（现状）
  - true：启用 resampler

**验收**
- 在系统 sampleRate=32k/48k 的机器上，54s 音频 Base64 明显下降，接近 16k 理论体积
- 60s 以内音频 Base64 不再轻易突破 3MB

---

### Step 3：把“3MB 保护/缩窗策略”下沉为统一 PayloadPolicy（不改行为，先搬家）
**目标**：把 `sttBatchScheduler` 里的 tencent 3MB 保护逻辑迁移为 `audio-core/policy/tencentSentencePolicy`，保持行为一致，但结构更清晰。

**改动**
- 新增 `audio-core/policy/`：
  - `tencentSentencePolicy.ts`：输入 AudioArtifact，输出 **可发送** artifact 或返回 “需降级/截断” 的决策
- `sttBatchScheduler` 只负责：
  - 何时 commit（业务节奏）
  - 调用 policy 得到最终 artifact
  - 交给 provider.transcribe

**观测/调试**
- policy 输出统一 decision log：
  - `OK | TRUNCATED | EMPTY | TOO_LARGE | TOO_LONG`
  - 触发原因与裁剪后指标

**回滚**
- `audio.policy.tencent.enabled=false`：scheduler 继续用旧逻辑

**验收**
- 行为一致：同样输入应得到同样输出（可用快照对比）

---

### Step 4：VAD 插件化（先提供“无依赖增强版 energy VAD”，再接入 ricky0123/vad-web）
**目标**：替换当前“只裁前导静音”的单点策略，升级为：
- 仍支持裁前导静音（兼容）
- 可选启用：**中段静音压缩/语音段拼接**
- 可选启用：更稳的现成 VAD

#### 4.1 设计 VAD 接口（AudioCore 内）
- `VadEngine`：
  - `process(frame: PCM16Frame): VadDecision`
  - 输出：`speechProbability` 或 `isSpeech` + 可选 `stateChange`（start/end）
- `Segmenter`：
  - 基于 VadEngine 的 decisions，生成 `Segment[]`（startMs/endMs/padding）

#### 4.2 引擎 1：Adaptive Energy VAD（无依赖，快速可控）
- 比你现有的固定阈值更稳：
  - 估计噪声底（rolling RMS / percentile）
  - 动态阈值（noiseFloor + margin）
  - hysteresis（进入/退出阈值不同）降低抖动

#### 4.3 引擎 2：集成 ricky0123/vad-web（Silero VAD）
**当前状态（2026-02-17）**
- ✅ 依赖接入：`@ricky0123/vad-web` + `onnxruntime-web`
- ✅ 资产拷贝：通过 `pnpm run sync:vad-assets` 将模型和 wasm 复制到 `src/resources/public/vad`
- ✅ Shadow 模式：对同一 commit snapshot 并行跑 Silero，仅记录指标，不改变最终提交音频
- ✅ Replace 开关：当 `audio.vad.engine=silero` 且 `audio.vad.silero.mode=replace` 时才允许替换
- ✅ 自动 fallback：初始化失败/超时、推理失败/超时、无段、过碎、压缩后为空都回退 energy

**实现说明**
- 优先使用 `NonRealTimeVAD`（离线 snapshot 推理），不新增麦克风采集与 AudioContext
- 完整复用现有 pipeline：segments → 静音压缩/拼接 → 编码 → 发送
- Silero 仅提供更准确 segments；commit 调度、policy、编码、发送链路保持不变

**观测/调试**
- 输出 VAD 统计：
  - `speechSegmentsCount`
  - `totalSpeechMs`、`removedSilenceMs`
  - `paddingMs`
- dump：
  - `pre_vad.wav`（原始/重采样后）
  - `post_vad_compact.wav`（去中段静音后的提交音频）

**回滚**
- `audio.vad.compact=false`：关闭中段静音压缩，仅保留前导 trim
- `audio.vad.engine=energy`：强制回退到稳定能量 VAD 路径
- `audio.vad.silero.mode=shadow`：保留并行观测，不启用替换
- 任何异常：保留 fail-safe（返回未压缩样本），不再回退到旧阈值链路

**验收**
- 中段长停顿显著缩短，识别结果更聚焦
- 不出现“咬字被切掉”（padding + hysteresis 保证）
- 仍严格满足 60s / 3MB 限制

---

### Step 5：编码器可扩展（WAV 保底 + 为 OPUS/AAC 留扩展口）
**目标**：你说“不是必须 wav，但要可扩展”，因此先把编码器抽象出来，短期继续 WAV（最稳、最少依赖），中期可无痛加 Opus/AAC。

**改动**
- `audio-core/encoder/`：
  - `AudioEncoder` 接口：`encode(pcm16, sampleRate, channels) -> { bytes, voiceFormat, dataLen }`
  - `WavPcm16Encoder`：直接复用你现有 `encodeWav`
- `tencentSentencePolicy` 允许选择 encoder（默认 wav）

**观测/调试**
- 每次 encode 输出：
  - `voiceFormat`
  - `dataLen`
  - `base64Bytes`

**回滚**
- encoder 默认固定 `wav`，不启用新格式

**验收**
- tencent provider 请求字段保持正确：`SourceType=1` + `VoiceFormat` + `Data` + `DataLen`

---

### Step 6：把 continuous_stream 与 sentence_window_commit 的“缓冲/切段策略”统一到 AudioCore
**目标**：你未来可能接入其他“长时占用 ASR”，让它们都复用相同的：
- capture → resample → (optional VAD) → segment

**当前状态（2026-02-17）**
- ✅ `sentence_window_commit` 已收敛到 `audio-core/segmenter/sentenceWindowSegmenter`（含 policy/observability）
- ✅ `continuous_stream` 的 partial/final 快照窗口已收敛到 `audio-core/segmenter/streamingSegmenter`
- ✅ scheduler 已拆分为 streaming/sentence 两条执行模块，保留统一调度层
- 🕒 `macos` 系统语音识别链路仍走主进程 Speech IPC，不在本轮 AudioCore 音频切段范围内

**改动**
- `audio-core/segmenter/streamingSegmenter`：固定帧长/切片节奏（供 openai streaming/batch）
- `audio-core/segmenter/sentenceWindowSegmenter`：commit 专用（供 tencent）

**观测/调试**
- streaming：每个 chunk 的时长/bytes、发送频率、积压情况
- sentence：commit 的决策与降级链路（OK/截断/空音频）

**回滚**
- provider 仍可走旧 batch/stream controller；audio-core 只在某 provider 上灰度启用

**验收**
- macOS continuous 不受影响
- openai batch 的 partial 节奏不被破坏
- tencent sentence 的成功率提升（超限失败显著下降）

---

## 2. Feature Flags（建议统一放 settings + runtime 注入）
建议新增并沿用你现有“设置态 → 业务态注入”的模式：
- `audio.resample.force16k`
- `audio.policy.tencent.enabled`
- `audio.encoder.preferred = wav | opus | aac`（短期仅 wav）
- `audio.debug.traceStages`
- `audio.debug.dumpWavStages`
- `audio.vad.engine = energy | silero`
- `audio.vad.silero.mode = shadow | replace`
- `audio.vad.silero.shadow.enabled`
- `audio.vad.silero.initTimeoutMs`
- `audio.vad.silero.inferenceTimeoutMs`

> 每个 flag 都必须可在 settings page 配置，并通过 runtime 注入，便于灰度与回滚。

---

## 3. 观测与调试（必须做成“可开关”）
### 3.1 每次 commit/每分钟 streaming 都要输出的指标（开发态）
- `inputSampleRate`（系统）
- `normalizedSampleRate`（应为 16000）
- `durationMs`
- `dataLen`
- `base64Bytes`
- `vad.removedSilenceMs`
- `policy.decision`（OK/TRUNCATED/EMPTY/TOO_LARGE/TOO_LONG）

### 3.2 Debug dump（你已有基础，建议上升到 AudioCore）
- 保存到统一目录（按 sessionId/commitId 分桶）
- 文件命名带 stage：
  - `01_raw.wav`（可选）
  - `02_resampled.wav`
  - `03_trimmed.wav`
  - `04_vad_compact.wav`
  - `05_final_submit.wav`

---

## 4. 风险与策略（提前规避）
1) **重采样质量**：线性插值可能足够，但要避免 aliasing；先做最简单可用，再逐步优化（低通滤波/更好 resampler）。
2) **VAD 误判丢字**：必须加 padding + hysteresis；并保留 fallback。
3) **依赖引入风险**：ricky0123/vad-web 属于可选依赖，必须能在禁用时完全不影响构建与运行。
4) **Electron 进程边界**：VAD 若在 renderer，主进程只消费“已切好段”的 artifact；保持 IPC 简洁。

---
