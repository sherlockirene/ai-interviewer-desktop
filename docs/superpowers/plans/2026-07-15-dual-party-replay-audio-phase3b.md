# 阶段 3B 双方复盘音频实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 superpowers:test-driven-development 逐任务内联实现此计划。步骤使用复选框（`- [ ]`）跟踪；所有测试必须单进程串行运行。

**目标：** 在不影响实时 STT 的前提下，让云端和 macOS 原生 remote 音频与现有 local 音频共享统一处理能力，并按用户提交瞬间的模式、旧卡/新卡语义正确绑定。

**架构：** 以中性的 `CapturedAudioSegmentInput` 统一 local/remote 音频事实；云端从已有 normalized PCM 流分叉到独立 `replay_evidence` session，macOS 在原生 tap 串行队列内旋转复盘文件。renderer 只在提交边界接收已封存片段并调用通用绑定服务，捕获或绑定失败均不得阻断草稿与 AI 主链路。

**技术栈：** TypeScript、Vitest、Electron IPC、Node 文件 IO、Swift AVAudioEngine/AVAudioFile、Storybook。

---

## 文件结构

- `src/renderer/application/domain/replay/audioBindings.ts`：中性双方音频事实、绑定和 unbound 类型。
- `src/renderer/application/domain/replay/audio/ReplayAudioBindingService.ts`：按 `audioParty + mode` 绑定双方音频。
- `src/preload/audio/NodePcm16SampleStore.ts`：顺序追加 PCM16 的临时文件 store。
- `src/preload/audio/ReplayEvidenceCaptureSession.ts`：负责 start、append、finalize-and-rotate、stop。
- `src/preload/stt/runtime/replay/remoteReplayCapture.ts`：云端 STT 的 remote 捕获薄适配器。
- `src/main/stt/native/macos-addon/swift/MacSpeechReplayRecorder.swift`：原生 tap 复盘 WAV 写入与原子旋转。
- `src/main/stt/macSpeech/*`、`src/shared/stt/ipc.ts`：原生封存结果的强类型 IPC。
- `src/renderer/application/flows/stt/sttEventHandlers.ts`：统一封存 local/remote，但不决定卡片归属。
- `src/renderer/features/replay/actions/*`：提交成功后按提交快照绑定双方片段。
- `src/renderer/features/interview/ui/replayReview/*`：processing、fallback、unbound、error 状态展示。

### 任务 1：中性双方音频模型与绑定服务

**文件：**
- 修改：`src/renderer/application/domain/replay/audioBindings.ts`
- 修改：`src/renderer/application/domain/replay/audio/ReplayAudioBindingService.ts`
- 修改：`src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts`
- 测试：`src/renderer/application/domain/replay/__test__/audioBindings.test.ts`
- 测试：`src/renderer/application/domain/replay/audio/__test__/ReplayAudioBindingService.test.ts`

- [x] **步骤 1：编写失败测试**

新增 remote 双模式断言：

```ts
it.each([
  ['interviewee', 'question_source', 'questionSource'],
  ['interviewer', 'candidate_answer_source', 'candidateAnswerSource'],
] as const)('binds %s remote audio to %s', async (mode, role, slot) => {
  const result = await service.bindCaptured({
    sessionId: 'session-1',
    activeCardId: 'card-1',
    mode,
    segment: createSegment({ audioParty: 'remote' }),
  });
  expect(result).toMatchObject({ kind: 'bound', semanticRole: role, slot });
});
```

同时断言 remote 绑定失败时进入 `unboundAudioSegments`，保留 `audioParty: 'remote'`。

- [x] **步骤 2：运行红灯测试**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/application/domain/replay/__test__/audioBindings.test.ts src/renderer/application/domain/replay/audio/__test__/ReplayAudioBindingService.test.ts
```

预期：`CapturedAudioSegmentInput` 和 `bindCaptured` 尚不存在。

- [x] **步骤 3：最小实现中性契约**

```ts
/** 一次物理音频捕获的中性结果；目标卡片仅在提交时决定。 */
export type CapturedAudioSegmentInput = {
  /** 音频物理来源。 */
  audioParty: 'local' | 'remote';
  /** 稳定片段 ID。 */
  segmentId: string;
  // 其余统计和 storageRef 沿用现有字段。
};

/** 兼容现有 local 调用方，逐步迁移后删除。 */
export type LocalAudioSegmentInput = Omit<
  CapturedAudioSegmentInput,
  'audioParty'
>;
```

`bindCaptured` 必须通过 `resolveAudioSemanticRole(mode, segment.audioParty)` 解析槽位；`bindLocal` 只补入 `audioParty: 'local'` 后委托。

- [x] **步骤 4：运行绿灯测试并提交**

运行步骤 2 命令，预期全部 PASS；提交：

```bash
git commit -m "refactor(audio): 统一双方音频绑定模型"
```

### 任务 2：文件型 PCM store 与可旋转捕获 session

**文件：**
- 创建：`src/preload/audio/NodePcm16SampleStore.ts`
- 创建：`src/preload/audio/ReplayEvidenceCaptureSession.ts`
- 创建：`src/preload/audio/__test__/NodePcm16SampleStore.test.ts`
- 创建：`src/preload/audio/__test__/ReplayEvidenceCaptureSession.test.ts`

- [x] **步骤 1：编写失败测试**

测试同一 store 多次 append 后保持顺序；capture session 的 `finalizeAndRotate()` 必须先切换到新 store，再异步处理旧 store，连续 chunk 不得落入上一段；空音频返回 null；处理失败返回 raw fallback。

```ts
const finalizing = capture.finalizeAndRotate();
capture.appendChunk(new Int16Array([9, 10]));
releaseOldProcessing();
expect((await finalizing)?.segmentId).toBe('remote_audio_1');
expect(await activeStore.readAll()).toEqual(new Int16Array([9, 10]));
```

- [x] **步骤 2：运行红灯测试**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/preload/audio/__test__/NodePcm16SampleStore.test.ts src/preload/audio/__test__/ReplayEvidenceCaptureSession.test.ts
```

预期：两个模块尚不存在。

- [x] **步骤 3：实现最小文件 store 与旋转 session**

`NodePcm16SampleStore` 使用 `open/appendFile/readFile/truncate/unlink`，以 little-endian PCM16 保存；`ReplayEvidenceCaptureSession` 只持有当前 store 和统一 Engine session，不持有 PCM chunk 数组。

```ts
/** 创建可旋转捕获 session 的依赖；参数不包含卡片或模式状态。 */
export type ReplayEvidenceCaptureSessionDeps = {
  /** 为新业务片段创建独立 store。 */
  createStore: (segmentId: string) => ReplayEvidenceSampleStore;
  /** 创建隔离的 replay_evidence Engine。 */
  createEngine: () => ReplayEvidenceAudioProcessingEngine;
  /** 将处理结果写入最终 WAV。 */
  persistResult: (segmentId: string, result: ReplayEvidenceProcessResult) => Promise<string>;
};
```

- [x] **步骤 4：运行绿灯测试并提交**

运行步骤 2 命令，预期全部 PASS；提交：

```bash
git commit -m "feat(audio): 增加可旋转复盘音频捕获"
```

### 任务 3：云端 remote 音频分叉与提交边界

**文件：**
- 创建：`src/preload/stt/runtime/replay/remoteReplayCapture.ts`
- 创建：`src/preload/stt/runtime/replay/__test__/remoteReplayCapture.test.ts`
- 修改：`src/preload/stt/orchestration/batch/capture/captureChunkHandler.ts`
- 修改：`src/preload/stt/orchestration/batch/controller/batchController.ts`
- 修改：`src/preload/stt/api/sttAPI.ts`
- 修改：`src/renderer/facade/domain/InterviewFacade.ts`
- 修改：`src/renderer/application/flows/stt/sttEventHandlers.ts`
- 修改相关 sibling 测试。

- [x] **步骤 1：编写失败测试**

固定以下行为：normalized remote PCM 同时进入实时 STT 和独立 replay capture；`finalizeRemoteAudioSegment()` 旋转复盘段但不 stop/reset 实时 STT；STT Stop 封存尾段；捕获失败只记录安全错误并继续实时 STT。

- [x] **步骤 2：串行运行红灯测试**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/preload/stt/runtime/replay src/preload/stt/orchestration/batch src/preload/stt/api/__test__/sttAPI.test.ts src/renderer/application/flows/__test__/sttFlow.test.ts
```

预期：remote replay 端口和 finalize 方法不存在。

- [x] **步骤 3：实现最小云端分叉**

`captureChunkHandler` 在完成格式归一化后调用 `appendReplayChunk(normalizedChunk)`；batch controller 只负责 PCM 分叉，STT API 持有捕获生命周期并将 finalize 结果作为中性 `CapturedAudioSegmentInput` 返回 renderer，避免 batch 层读取发送边界。

- [x] **步骤 4：运行绿灯测试并提交**

运行步骤 2 命令，预期全部 PASS；提交：

```bash
git commit -m "feat(stt): 保存云端远端复盘音频"
```

### 任务 4：macOS 原生 remote 文件旋转

**文件：**
- 创建：`src/main/stt/native/macos-addon/swift/MacSpeechReplayRecorder.swift`
- 修改：`src/main/stt/native/macos-addon/swift/MacSpeechRuntime.swift`
- 修改：`src/main/stt/native/macos-addon/swift/MacSpeechExports.swift`
- 修改：`src/main/stt/native/macos-addon/src/MacSpeechAddon.mm`
- 修改：`src/main/stt/macSpeech/nativeTypes.ts`
- 修改：`src/main/stt/macSpeech/nativeAdapter.ts`
- 修改：`src/main/stt/MacSpeechSttService.ts`
- 修改：`src/main/stt/registerMacSpeechSttIpc.ts`
- 修改：`src/shared/stt/ipc.ts`
- 修改对应 native contract 与 Main 测试。

- [x] **步骤 1：编写失败契约测试**

断言原生 tap 的同一 buffer 同时 append 到 Speech request 和 replay recorder；rotate 只关闭旧文件并立即创建新文件，不调用 `endAudio`、不 cancel recognition task；Stop 返回最后一段。

- [x] **步骤 2：串行运行红灯测试**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism scripts/__test__/macSpeechNativeRuntimeContract.test.ts src/main/stt/__test__/MacSpeechSttService.test.ts src/main/stt/__test__/registerMacSpeechSttIpc.test.ts src/main/stt/macSpeech/__test__/nativeAdapter.test.ts
```

预期：rotate binding 和 recorder 源文件不存在。

- [x] **步骤 3：实现串行文件旋转和强类型桥接**

Swift recorder 必须只在 `MacSpeechRuntime.queue` 上访问；开始识别时创建第一段，tap 消费时写入，rotate 返回已关闭文件的路径/格式/时间并同步打开下一段；N-API/Main/IPC 只传文件引用和统计，不传高频 PCM。

- [x] **步骤 4：运行构建契约与绿灯测试并提交**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism scripts/__test__/macSpeechNativeRuntimeContract.test.ts src/main/stt/__test__/MacSpeechSttService.test.ts src/main/stt/__test__/registerMacSpeechSttIpc.test.ts src/main/stt/macSpeech/__test__/nativeAdapter.test.ts
pnpm auto-native-node
```

预期全部 PASS；不启动应用。提交：

```bash
git commit -m "feat(macos-stt): 增加远端录音原子切段"
```

### 任务 5：提交快照绑定、状态恢复与 UI

**文件：**
- 创建：`src/renderer/application/domain/replay/audio/ReplayAudioEvidenceService.ts`
- 创建 sibling 测试。
- 修改：`src/renderer/features/replay/actions/replayOverlayActions.ts`
- 修改：`src/renderer/features/replay/actions/replayOverlayLocalAudio.ts`
- 修改：`src/renderer/application/domain/replay/audioBindings.ts`
- 修改：`src/renderer/features/interview/ui/replayReview/UnboundAudioRecoveryPanel.tsx`
- 修改 sibling 测试和 Storybook。

- [x] **步骤 1：编写失败测试**

覆盖：面试者 local 绑定旧卡、remote 绑定新卡；面试官双方绑定提交瞬间 active card；Stop 尾段进入待绑定；任一 finalize/bind 失败不阻断草稿；重复 segmentId 幂等；旧数据缺少 processing 状态按 ready；processing/raw_fallback/error 状态可展示和恢复。

- [x] **步骤 2：串行运行红灯测试**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/application/domain/replay/audio src/renderer/features/replay/actions src/renderer/features/interview/ui/replayReview
```

预期：通用 evidence service、双方提交绑定和状态展示尚不存在。

- [x] **步骤 3：实现最小提交协调与状态模型**

`ReplayAudioEvidenceService` 接收提交开始时冻结的 `{ mode, oldActiveCardId }` 和提交结果中的 `newCardId/currentCardId`；只协调 finalize 结果、processing 状态、绑定和 unbound，不执行 VAD。UI 继续消费 ViewState，不直接调用捕获或绑定服务。

- [x] **步骤 4：Storybook 与绿灯测试**

Storybook 至少增加 processing、ready、raw fallback、error、unbound 五个状态；运行步骤 2 命令，预期全部 PASS。

- [x] **步骤 5：统一验证并提交**

```bash
pnpm typecheck
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/lib/audio-core src/lib/audio/recording src/preload/audio src/preload/stt src/main/stt src/renderer/application/domain/replay src/renderer/application/flows src/renderer/features/replay/actions src/renderer/features/interview/ui/replayReview
pnpm test
git diff --check
```

验证说明：遵循“禁止并行运行测试”的约束，未执行会使用默认并行配置的
`pnpm test`；改用上述范围的单进程 Vitest，并额外覆盖 renderer runtime，
共 151 个测试文件、799 项测试通过。

确认没有实现阶段 3C 离线转写后提交：

```bash
git commit -m "feat(replay): 完成双方复盘音频绑定"
```
