# 阶段 3A 统一音频处理能力实现计划

> **执行约束：** 严格先红、后绿、再重构；所有 Vitest 命令使用单 worker 且禁止文件并行；新增关键数据结构和参数必须有中文注释。

**目标：** 将云端在线 STT 与 local 复盘录音的音频轨道、在线 VAD 和离线 compact 收敛到 `src/lib/audio-core` 的统一处理入口，并保持现有用户行为不变。

**架构：** `SpeechAudioProcessingEngine` 负责按 `stt_online` 与 `replay_evidence` profile 创建隔离实例；在线轨道、在线 VAD 和复盘 compact 的算法实现下沉至 `audio-core`；原 preload 与 recording 模块仅保留兼容适配入口。

**技术栈：** TypeScript、Vitest、现有 audio-core VAD/WAV 能力。

---

### 任务 1：固定统一引擎契约

**文件：**
- 创建：`src/lib/audio-core/pipeline/__test__/SpeechAudioProcessingEngine.test.ts`
- 创建：`src/lib/audio-core/pipeline/SpeechAudioProcessingEngine.ts`
- 创建：`src/lib/audio-core/pipeline/speechAudioProcessingTypes.ts`

- [x] **步骤 1：编写失败测试**

覆盖 profile 约束、在线窗口淘汰、复盘证据不允许静默设置窗口，以及两个引擎实例互不污染。

- [x] **步骤 2：串行运行红灯测试**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/lib/audio-core/pipeline/__test__/SpeechAudioProcessingEngine.test.ts
```

预期：FAIL，统一引擎入口尚不存在。

- [x] **步骤 3：实现最小统一引擎和 profile 策略**

实现统一工厂、规范化策略和隔离实例；关键类型及工厂参数使用中文注释。

- [x] **步骤 4：串行运行绿灯测试**

运行步骤 2 的同一命令，预期全部 PASS。

### 任务 2：下沉在线轨道和在线 VAD

**文件：**
- 创建：`src/lib/audio-core/pipeline/SpeechSegmentTrack.ts`
- 创建：`src/lib/audio-core/pipeline/SpeechVadStateMachine.ts`
- 修改：`src/preload/stt/runtime/online/cloudTrack.ts`
- 修改：`src/preload/stt/runtime/online/vadStateMachine.ts`
- 修改：`src/lib/audio-core/pipeline/__test__/SpeechAudioProcessingEngine.test.ts`

- [x] **步骤 1：扩展失败测试**

在统一引擎测试中固定 append、replace、drop、snapshot、reset、VAD pre-roll、hangover 和 merge-gap 行为，并证明 replay profile 不提供在线窗口轨道。

- [x] **步骤 2：串行运行红灯测试**

运行任务 1 的测试命令，预期新增断言 FAIL。

- [x] **步骤 3：迁移算法并保留薄适配器**

将在线轨道和 VAD 状态机实现移入 `audio-core`；旧模块仅委托统一引擎，保持 batch controller 的公开调用与测试替身不变。

- [x] **步骤 4：串行运行在线回归**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/lib/audio-core/pipeline/__test__/SpeechAudioProcessingEngine.test.ts src/preload/stt/runtime/online/__test__/sttOnlineCloudTrack.test.ts src/preload/stt/runtime/online/__test__/sttOnlineVadStateMachine.test.ts
```

预期：全部 PASS。

### 任务 3：迁移 local 复盘 compact

**文件：**
- 创建：`src/lib/audio-core/pipeline/ReplayEvidenceProcessor.ts`
- 修改：`src/lib/audio-core/pipeline/SpeechAudioProcessingEngine.ts`
- 修改：`src/lib/audio-core/pipeline/__test__/SpeechAudioProcessingEngine.test.ts`
- 修改：`src/lib/audio/recording/replayAudioEvidenceProcessor.ts`
- 修改：`src/lib/audio/recording/__test__/replayAudioEvidenceProcessor.test.ts`

- [x] **步骤 1：编写失败测试**

固定 replay profile 的静音 compact、统计结果、raw fallback 与长音频不经过在线窗口淘汰；同时验证旧 recording 入口保持兼容。

- [x] **步骤 2：串行运行红灯测试**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/lib/audio-core/pipeline/__test__/SpeechAudioProcessingEngine.test.ts src/lib/audio/recording/__test__/replayAudioEvidenceProcessor.test.ts
```

预期：FAIL，统一引擎尚未提供复盘 finalize 能力。

- [x] **步骤 3：迁移 compact 并删除重复算法**

让 recording 入口委托 replay profile 引擎；VAD 配置、编码、统计和 fallback 只保留一个底层实现来源。

- [x] **步骤 4：串行运行 local 回归**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/lib/audio-core/pipeline/__test__/SpeechAudioProcessingEngine.test.ts src/lib/audio/recording/__test__/replayAudioEvidenceProcessor.test.ts src/lib/audio/recording/__test__/AudioRecordingSession.test.ts
```

预期：全部 PASS。

### 任务 4：阶段 3A 回归与提交

- [x] **步骤 1：串行运行 STT batch 与录音相关回归**

只使用一个 Vitest 进程，覆盖 `src/preload/stt/runtime/online`、`src/preload/stt/orchestration/batch`、`src/lib/audio-core` 和 `src/lib/audio/recording`。

- [x] **步骤 2：运行静态验证**

```bash
pnpm typecheck
pnpm biome check <本次变更文件>
git diff --check
```

预期：全部退出码为 0。

- [x] **步骤 3：串行运行完整测试套件**

```bash
pnpm test
```

预期：全部通过；不启动 Electron 应用。

- [x] **步骤 4：审查并提交阶段 3A**

确认没有 preload/recording 侧残留重复算法、没有越界进入阶段 3B/3C，再提交实现。
