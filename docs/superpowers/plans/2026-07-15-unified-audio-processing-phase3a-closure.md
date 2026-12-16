# 阶段 3A 统一音频处理收口实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 superpowers:test-driven-development 逐任务实现此计划。步骤使用复选框（`- [ ]`）语法跟踪进度；所有 Vitest 命令必须单进程串行运行。

**目标：** 让云端 STT 真正使用统一音频 Engine，并补齐复盘音频的 Silero/energy 降级、空音频、raw fallback 和可插拔长时 session 契约，为阶段 3B 提供可直接复用的底层入口。

**架构：** `SpeechAudioProcessingEngine` 继续保持业务无关；在线 preload 通过一个兼容工厂一次性取得同一 Engine 的 track/VAD；复盘 profile 通过注入式 VAD provider 与 sample store 支持完整 PCM 和增量 session。卡片绑定、remote 捕获和 UI 状态仍属于阶段 3B，不在本批次实现。

**技术栈：** TypeScript、Vitest、audio-core VAD/WAV、现有 STT batch runtime。

---

### 任务 1：收口复盘处理结果与 VAD 降级语义

**文件：**
- 修改：`src/lib/audio-core/pipeline/__test__/SpeechAudioProcessingEngine.test.ts`
- 修改：`src/lib/audio-core/pipeline/speechAudioProcessingTypes.ts`
- 修改：`src/lib/audio-core/pipeline/ReplayEvidenceProcessor.ts`
- 修改：`src/lib/audio-core/pipeline/SpeechAudioProcessingEngine.ts`

- [x] **步骤 1：编写失败测试**

新增四个独立用例：Silero 成功返回 `vadEngine: 'silero'`；Silero 失败后使用 energy；确认无语音返回 `empty_audio`；provider 抛错返回 `raw_fallback` 且保留原始 WAV。

- [x] **步骤 2：运行测试验证红灯**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/lib/audio-core/pipeline/__test__/SpeechAudioProcessingEngine.test.ts
```

预期：新增的 provider 注入和 `empty_audio` 断言失败。

- [x] **步骤 3：实现最小 provider 组合和结果分类**

为 Engine 输入增加带中文注释的可选 VAD provider；Silero 开启时执行 `silero -> energy`，仅 `no_segments/empty_compaction` 归类为空音频，执行异常归类为 raw fallback。

- [x] **步骤 4：运行测试验证绿灯**

运行步骤 2 的同一命令，预期全部 PASS。

### 任务 2：增加可插拔复盘长时 session

**文件：**
- 创建：`src/lib/audio-core/pipeline/ReplayEvidenceSession.ts`
- 修改：`src/lib/audio-core/pipeline/SpeechAudioProcessingEngine.ts`
- 修改：`src/lib/audio-core/pipeline/__test__/SpeechAudioProcessingEngine.test.ts`

- [x] **步骤 1：编写失败测试**

用不在 Engine 内保存 PCM 的 fake store 连续追加多个 chunk，断言 finalize 前不读取完整数据、finalize 后只处理一次、reset 后可开始下一段，并断言未注入 store 时拒绝创建 session。

- [x] **步骤 2：运行测试验证红灯**

运行任务 1 的测试命令，预期 `createReplayEvidenceSession` 尚不存在。

- [x] **步骤 3：实现最小 session 与 store 端口**

实现 `appendChunk`、`finalize`、`reset`；append 使用串行 promise 队列保证异步文件 store 顺序，Engine 不保留 chunk 列表，具体临时文件实现留给 3B 的捕获适配层。

- [x] **步骤 4：运行测试验证绿灯**

运行任务 1 的测试命令，预期全部 PASS。

### 任务 3：让云端 STT 实际创建统一 Engine

**文件：**
- 创建：`src/preload/stt/runtime/online/processingEngine.ts`
- 创建：`src/preload/stt/runtime/online/__test__/sttOnlineProcessingEngine.test.ts`
- 修改：`src/preload/stt/orchestration/batch/controller/batchController.ts`
- 修改：`src/preload/stt/orchestration/batch/controller/sessionLifecycleBinding.ts`
- 修改：`src/preload/stt/orchestration/batch/capture/startRuntimeApplier.ts`
- 修改：`src/preload/stt/orchestration/batch/__test__/capture/sttBatchStartRuntimeApplier.test.ts`
- 修改：`src/preload/stt/orchestration/batch/__test__/testkit/batchController.testkit.ts`

- [x] **步骤 1：编写失败测试**

先要求 preload 在线工厂返回同一 Engine 产生的 `cloudTrack` 和 `onlineVad`；再修改 start runtime 测试，要求一次创建并一次设置组合 runtime，禁止分别创建两套 primitive。

- [x] **步骤 2：串行运行红灯测试**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/preload/stt/runtime/online/__test__/sttOnlineProcessingEngine.test.ts src/preload/stt/orchestration/batch/__test__/capture/sttBatchStartRuntimeApplier.test.ts
```

预期：在线工厂不存在，start runtime 仍调用两个独立工厂。

- [x] **步骤 3：实现在线组合工厂并迁移 batch lifecycle**

让初始化和每次 start 都创建一个 `stt_online` Engine，组合设置 track/VAD；保留旧 `cloudTrack` 和 `vadStateMachine` 模块作为外部脚本兼容入口。

- [x] **步骤 4：串行运行在线回归**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/preload/stt/runtime/online src/preload/stt/orchestration/batch
```

预期：全部 PASS，现有在线行为不变。

### 任务 4：收口 local 空音频与诊断字段

**文件：**
- 修改：`src/lib/audio/recording/AudioRecordingSession.ts`
- 修改：`src/lib/audio/recording/__test__/AudioRecordingSession.test.ts`
- 修改：`src/lib/audio/recording/replayAudioEvidenceProcessor.ts`

- [x] **步骤 1：编写失败测试**

新增确认纯静音结果不写文件且返回 `captured: false` 的测试；扩展正常和 raw fallback 断言，确认 `outputKind`、`processingVersion` 不在 recording 边界丢失。

- [x] **步骤 2：串行运行红灯测试**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/lib/audio/recording/__test__/AudioRecordingSession.test.ts src/lib/audio/recording/__test__/replayAudioEvidenceProcessor.test.ts
```

预期：空音频仍被写盘，诊断字段未返回。

- [x] **步骤 3：实现最小 recording 边界处理**

`empty_audio` 清理 session 后返回未捕获；其他结果写盘并返回处理类型和版本，保持现有 facade 对新增字段向后兼容。

- [x] **步骤 4：串行运行 local 回归**

运行步骤 2 的同一命令，预期全部 PASS。

### 任务 5：统一验证与提交

- [x] **步骤 1：串行运行音频和 STT 定向测试**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/lib/audio-core src/lib/audio/recording src/preload/stt/runtime/online src/preload/stt/orchestration/batch
```

- [x] **步骤 2：运行静态检查**

```bash
pnpm typecheck
pnpm biome check <本次修改的 TypeScript 文件>
git diff --check
```

- [x] **步骤 3：串行运行完整测试**

```bash
pnpm test
```

- [x] **步骤 4：审查范围并提交**

确认没有实现 remote 捕获、卡片绑定或 3B UI，再使用中文提交信息提交本批次。
