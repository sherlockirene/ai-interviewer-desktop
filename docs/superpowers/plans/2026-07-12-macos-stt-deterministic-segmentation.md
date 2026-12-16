# macOS STT 可重复分段实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 superpowers:executing-plans 逐任务实现此计划。步骤使用复选框（`- [ ]`）语法跟踪进度；本计划禁止并行测试。

**目标：** 消除 macOS partial 历史拼接，使用严格串行的 Speech task 和有界 PCM backlog 取得真实 final，并建立可独立回放的跨层事件链。

**架构：** Swift 运行时维护应用自有的 `active → finishing → completed` 状态，静音仅调用 `endAudio()`，等待 `didFinishSuccessfully` 后创建下一 task；finishing 期间 PCM 进入环形缓冲。原生事件携带 session/segment/revision，Renderer 对 partial 做 replace-only 投影，对 final 按 segment 幂等提交。

**技术栈：** Swift、Speech、AVFoundation、Objective-C++ N-API、Electron IPC、TypeScript、Vitest。

---

## 文件职责

- 修改 `scripts/macos-stt-file-probe/MacSpeechFileProbe.swift`：增加 paced segmentation 验证模式。
- 修改 `scripts/__test__/macSpeechFileProbeContract.test.ts`：探针静态契约。
- 创建 `src/main/stt/native/macos-addon/swift/MacSpeechSegmentState.swift`：纯生命周期与 backlog 状态机。
- 创建 `src/main/stt/native/macos-addon/swift/MacSpeechPcmBacklog.swift`：有界 PCM 缓冲。
- 修改 `src/main/stt/native/macos-addon/swift/MacSpeechRuntime.swift`：接入串行状态机和 Speech delegate。
- 修改 `src/main/stt/native/macos-addon/binding.gyp` 与构建脚本：编译新增 Swift 文件。
- 创建 `src/shared/stt/macosNativeTranscriptEvent.ts`：跨层事件与错误契约，关键结构含中文注释。
- 修改 `src/main/stt/macSpeech/nativeTypes.ts`、`nativeAdapter.ts`、`types.ts`：结构化原生事件。
- 修改 `src/main/stt/native/macos-addon/src/MacSpeechAddon.mm`、Swift exports/models：JSON 事件桥。
- 修改 `src/main/stt/registerMacSpeechSttIpc.ts`、Preload STT handlers：原样传递关联字段。
- 创建 `src/renderer/facade/stt/macosTranscriptProjection.ts`：replace-only 与 final 幂等投影。
- 修改 `sttEventNormalizer.ts`、`SttSessionController.ts`、Coordinator：macOS 绕过通用 partial 累加。
- 修改安全诊断模块：按真实层级记录 session/segment/revision。
- 创建真实事件 fixture 和组合回放测试。

## 任务 1：paced segmentation 探针验证生命周期假设

**文件：**
- 修改：`scripts/__test__/macSpeechFileProbeContract.test.ts`
- 修改：`scripts/macos-stt-file-probe/MacSpeechFileProbe.swift`

- [ ] **步骤 1：编写失败的 paced 模式契约测试**

```ts
it('paces PCM, seals one segment, and waits for completion before the next task', () => {
  const source = readProbeSource();
  expect(source).toContain('"paced-segmentation"');
  expect(source).toContain('Thread.sleep(forTimeInterval: chunkDuration)');
  expect(source).toContain('request.endAudio()');
  expect(source).toContain('didFinishSuccessfully');
  expect(source).toContain('backlog');
});
```

- [ ] **步骤 2：串行运行并确认红灯**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism scripts/__test__/macSpeechFileProbeContract.test.ts
```

预期：FAIL，paced 模式和 backlog 尚不存在。

- [ ] **步骤 3：实现最小 paced A/B 模式**

按 WAV 帧时长 sleep；在 60% 音频位置对 segment 1 调用 `endAudio()`，其后 PCM 暂存 backlog；只在 delegate `didFinishSuccessfully` 后创建 segment 2 并按序补送。NDJSON 增加 `segmentId`、`chunkSequence`、`backlogFrames`、`activeTaskCount`。

- [ ] **步骤 4：验证契约和编译，不运行权限探针**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism scripts/__test__/macSpeechFileProbeContract.test.ts
xcrun swiftc scripts/macos-stt-file-probe/MacSpeechFileProbe.swift -framework AVFoundation -framework Speech -o native-build/macos-stt-file-probe-compile/MacSpeechFileProbe
```

预期：PASS，Swift 编译成功。

- [ ] **步骤 5：提交**

```bash
git add scripts/__test__/macSpeechFileProbeContract.test.ts scripts/macos-stt-file-probe/MacSpeechFileProbe.swift
git commit -m "test(macos-stt): 增加实时分段原生探针"
```

## 任务 2：建立纯 Swift 分段状态机与 backlog

**文件：**
- 创建：`src/main/stt/native/macos-addon/swift/MacSpeechSegmentState.swift`
- 创建：`src/main/stt/native/macos-addon/swift/MacSpeechPcmBacklog.swift`
- 创建：`scripts/__test__/macSpeechSegmentStateContract.test.ts`
- 修改：`src/main/stt/native/macos-addon/binding.gyp`
- 修改：`src/main/stt/native/macos-addon/scripts/build-swift-core.sh`

- [ ] **步骤 1：编写失败的状态契约测试**

测试源码必须定义以下关键结构：

```swift
/// 长占用识别的应用自有生命周期；不依赖 Apple task.state 推进。
enum MacSpeechSegmentPhase { case idle, active, finishing, completed }

/// finishing 阶段暂存的 PCM 块及其采集顺序。
struct BufferedPcmChunk {
  let sequence: UInt64
  let buffer: AVAudioPCMBuffer
  let durationSeconds: Double
}
```

并断言 `endAudio` 后只能 active→finishing，`didFinishSuccessfully` 后才能 completed→active。

- [ ] **步骤 2：串行确认红灯**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism scripts/__test__/macSpeechSegmentStateContract.test.ts
```

- [ ] **步骤 3：实现最小状态机与 5 秒 backlog**

backlog 按 sequence 排序；超出 5 秒丢弃最旧块并返回 `audio_backlog_overflow`。状态机不导入 Electron，不发业务事件。

- [ ] **步骤 4：验证测试和原生编译**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism scripts/__test__/macSpeechSegmentStateContract.test.ts scripts/__test__/macSpeechNativeBuildConfig.test.ts
pnpm auto-native-node
```

- [ ] **步骤 5：提交**

```bash
git add src/main/stt/native/macos-addon scripts/__test__
git commit -m "feat(macos-stt): 建立串行分段状态机"
```

## 任务 3：用真实 final 驱动正式 Swift 运行时

**文件：**
- 修改：`src/main/stt/native/macos-addon/swift/MacSpeechRuntime.swift`
- 修改：`scripts/__test__/macSpeechNativeRuntimeContract.test.ts`

- [ ] **步骤 1：编写失败的运行时契约测试**

断言：静音 handler 只出现 `request.endAudio()`；源码不含静音 `emitFinal(lastTranscript)`；创建下一 task 的调用只存在于 `didFinishSuccessfully` 路径；finishing 时 tap 写入 backlog；旧段 error 不被忽略。

- [ ] **步骤 2：串行确认红灯**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism scripts/__test__/macSpeechNativeRuntimeContract.test.ts
```

- [ ] **步骤 3：最小改造运行时**

使用 `SFSpeechRecognitionTaskDelegate`：hypothesis 发 partial，`didFinishRecognition` 发唯一 final，`didFinishSuccessfully` 释放旧 task 并启动下一段。Stop 使用有界 flush；无 final 返回 `recognition_finished_without_final`，不得把最后 partial 伪装为 final。

- [ ] **步骤 4：验证原生契约和实际编译**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism scripts/__test__/macSpeechNativeRuntimeContract.test.ts
pnpm auto-native-node
```

- [ ] **步骤 5：提交**

```bash
git add src/main/stt/native/macos-addon/swift/MacSpeechRuntime.swift scripts/__test__/macSpeechNativeRuntimeContract.test.ts
git commit -m "fix(macos-stt): 串行完成原生识别分段"
```

## 任务 4：建立跨层结构化事件协议

**文件：**
- 创建：`src/shared/stt/macosNativeTranscriptEvent.ts`
- 修改：`src/main/stt/native/macos-addon/swift/MacSpeechModels.swift`
- 修改：`src/main/stt/native/macos-addon/swift/MacSpeechExports.swift`
- 修改：`src/main/stt/native/macos-addon/src/MacSpeechAddon.mm`
- 修改：`src/main/stt/macSpeech/nativeTypes.ts`
- 修改：`src/main/stt/macSpeech/nativeAdapter.ts`
- 修改：`src/main/stt/macSpeech/types.ts`
- 测试：`src/main/stt/macSpeech/__test__/nativeAdapter.test.ts`

- [ ] **步骤 1：先写结构化事件失败测试**

```ts
/** macOS 原生识别事件；关联字段用于跨层回放和幂等提交。 */
type MacosNativeTranscriptEvent = {
  sessionId: string;
  segmentId: number;
  revision: number;
  kind: 'partial' | 'final';
  text: string;
};
```

测试 native adapter 原样保留全部字段，generation 只丢弃旧 session 事件。

- [ ] **步骤 2：串行确认红灯**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/main/stt/macSpeech/__test__/nativeAdapter.test.ts
```

- [ ] **步骤 3：最小实现 JSON 事件桥**

Swift 对事件 JSON 编码；N-API ThreadSafeFunction 解析为 JS object；Main handlers 改成单一 `onTranscript(event)`，error 保持独立。原生 ABI 版本升为 `2`，Loader 契约同步更新。

- [ ] **步骤 4：验证桥接和原生构建**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/main/stt/macSpeech/__test__/nativeAdapter.test.ts scripts/__test__/macSpeechNativeRuntimeContract.test.ts
pnpm auto-native-node
```

- [ ] **步骤 5：提交**

```bash
git add src/shared/stt src/main/stt
git commit -m "feat(macos-stt): 传递原生分段事件标识"
```

## 任务 5：原样通过 Main、IPC 与 Preload

**文件：**
- 修改：`src/shared/stt/ipc.ts`
- 修改：`src/main/stt/registerMacSpeechSttIpc.ts`
- 修改：`src/preload/stt/api/sttEventHandlers.ts`
- 创建：`src/main/stt/__test__/registerMacSpeechSttIpc.test.ts`
- 修改：`src/preload/stt/api/__test__/sttAPI.test.ts`

- [ ] **步骤 1：编写失败的 IPC 保真测试**

输入一个 `{sessionId:'s1',segmentId:2,revision:3,kind:'partial',text:'改写'}`，断言 Main broadcast、Preload listener 和 Renderer callback 收到深相等对象；不允许降级成字符串。

- [ ] **步骤 2：串行确认红灯**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/main/stt/__test__/registerMacSpeechSttIpc.test.ts src/preload/stt/api/__test__/sttAPI.test.ts
```

- [ ] **步骤 3：实现统一 transcript IPC channel**

新增 `stt:macos-transcript`，只用于 macOS 结构化事件；原有 partial/final channel 保留给其他 provider，避免扩大改动。

- [ ] **步骤 4：串行验证**

重复步骤 2 命令，预期 PASS。

- [ ] **步骤 5：提交**

```bash
git add src/shared/stt/ipc.ts src/main/stt/registerMacSpeechSttIpc.ts src/preload/stt
git commit -m "feat(macos-stt): 保真转发分段事件"
```

## 任务 6：实现 macOS replace-only 投影

**文件：**
- 创建：`src/renderer/facade/stt/macosTranscriptProjection.ts`
- 创建：`src/renderer/facade/__test__/macosTranscriptProjection.test.ts`
- 修改：`src/renderer/facade/stt/sttEventNormalizer.ts`
- 修改：`src/renderer/application/controllers/SttSessionController.ts`
- 修改：`src/renderer/application/controllers/sttSession/eventReducer.ts`

- [ ] **步骤 1：使用真实事件模式写失败测试**

```ts
projection.apply(partial('每层时间关联'));
projection.apply(partial('每层时间关联关联信息'));
projection.apply(partial('每一层时间关联信息'));
expect(projection.provisionalText).toBe('每一层时间关联信息');
```

再输入 final，断言 provisional 清空、segment 只提交一次；重复和迟到 revision 被忽略。

- [ ] **步骤 2：串行确认红灯**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/facade/__test__/macosTranscriptProjection.test.ts
```

- [ ] **步骤 3：最小实现专用投影**

macOS partial 绕过 `resolvePartialBuffer`，直接替换；其他 provider 继续使用原逻辑。final 通过 `confirmedSegments` 幂等，并携带原始 segmentId 到 Coordinator。

- [ ] **步骤 4：验证投影和 Controller 回归**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/facade/__test__/macosTranscriptProjection.test.ts src/renderer/application/__test__/SttSessionController.test.ts src/renderer/facade/__test__/sttEventNormalizer.test.ts
```

- [ ] **步骤 5：提交**

```bash
git add src/renderer/facade/stt src/renderer/facade/__test__ src/renderer/application/controllers
git commit -m "fix(macos-stt): 以最新快照替换临时文本"
```

## 任务 7：final 幂等写入 Pending 与 UI 回归

**文件：**
- 修改：`src/renderer/application/domain/coordinator/handlers/interviewSttCoordinator.ts`
- 修改：`src/renderer/application/domain/coordinator/handlers/interviewPendingQuestion.ts`
- 修改：`src/renderer/application/domain/coordinator/__test__/interviewPendingQuestion.test.ts`
- 修改：`src/renderer/features/interview/ui/pendingQuestionPanel/__test__/PendingQuestionPanel.sttCapture.test.tsx`

- [ ] **步骤 1：编写失败的 final 幂等测试**

同一 segment final 回放两次，Pending 只追加一次；下一 segment 相同文本仍允许提交。partial rewrite 只改变独立 provisional，不改变 Pending。

- [ ] **步骤 2：串行确认红灯**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/application/domain/coordinator/__test__/interviewPendingQuestion.test.ts src/renderer/features/interview/ui/pendingQuestionPanel/__test__/PendingQuestionPanel.sttCapture.test.tsx
```

- [ ] **步骤 3：最小实现 segment 幂等**

Pending manager 接收 `{segmentId,text}`；session reset 时清空已提交集合。UI 保持 confirmed textarea 与 provisional 灰色行分离，不新增大块面板。

- [ ] **步骤 4：串行验证**

重复步骤 2 命令，预期 PASS。

- [ ] **步骤 5：提交**

```bash
git add src/renderer/application/domain/coordinator src/renderer/features/interview/ui/pendingQuestionPanel
git commit -m "fix(macos-stt): 按识别段幂等提交最终文本"
```

## 任务 8：五层诊断与组合回放

**文件：**
- 修改：`src/shared/stt/macosSttDiagnostic.ts`
- 修改：Native/Main/Renderer/Pending 日志调用点
- 创建：`src/renderer/facade/__test__/fixtures/macosSpeechRewriteSession.ts`
- 创建：`src/renderer/application/__test__/macosSttPipelineReplay.test.ts`
- 修改：`docs/stt/MACOS_SPEECH_NATIVE_MIGRATION_VALIDATION_LOG.md`

- [ ] **步骤 1：写失败的组合回放测试**

回放真实模式 `31 partial → final → completed` 的脱敏 fixture，断言：各层 session/segment/revision 一致；provisional 等于最新 partial；Pending 等于唯一 final；无历史拼接。

- [ ] **步骤 2：串行确认红灯**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/application/__test__/macosSttPipelineReplay.test.ts
```

- [ ] **步骤 3：实现五层安全日志**

消息固定为 `native-emitted`、`ipc-forwarded`、`renderer-received`、`projection-applied`、`pending-applied`。跨进程用 session/segment/revision 关联；文本 hash 仅在各进程内辅助，不作为跨进程主键。

- [ ] **步骤 4：验证组合链与文档**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/application/__test__/macosSttPipelineReplay.test.ts src/main/stt/macSpeech/__test__/nativeAdapter.test.ts src/preload/stt/api/__test__/sttAPI.test.ts
```

- [ ] **步骤 5：提交**

```bash
git add src/shared/stt src/main/stt src/preload/stt src/renderer docs/stt/MACOS_SPEECH_NATIVE_MIGRATION_VALIDATION_LOG.md
git commit -m "feat(macos-stt): 建立分段事件诊断链"
```

## 任务 9：最终串行验证

- [ ] **步骤 1：运行所有 macOS STT 目标测试**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism scripts/__test__/macSpeechFileProbeContract.test.ts scripts/__test__/macSpeechSegmentStateContract.test.ts scripts/__test__/macSpeechNativeRuntimeContract.test.ts src/main/stt/macSpeech/__test__/nativeAdapter.test.ts src/preload/stt/api/__test__/sttAPI.test.ts src/renderer/facade/__test__/macosTranscriptProjection.test.ts src/renderer/application/__test__/SttSessionController.test.ts src/renderer/application/__test__/macosSttPipelineReplay.test.ts src/renderer/features/interview/ui/pendingQuestionPanel/__test__/PendingQuestionPanel.sttCapture.test.tsx
```

- [ ] **步骤 2：运行静态与构建验证**

```bash
pnpm typecheck
pnpm compile:app
pnpm auto-native-node
```

- [ ] **步骤 3：运行完整测试，禁止并行**

```bash
pnpm test
```

- [ ] **步骤 4：检查工作树和差异**

```bash
git diff --check
git status --short
```

- [ ] **步骤 5：记录未自动执行的用户验收**

文档明确：代理不启动应用、不触发 TCC、不运行真实 Speech 探针；用户运行 paced probe 与 `pnpm dev:macos-stt` 后提供事件日志，验收连续分段、无重复、final 自动进入 Pending。

## 计划自检

- 规格中的真实 final、task 严格串行、PCM backlog、结构化事件、replace-only、幂等 Pending、五层诊断和四层测试均有对应任务。
- 所有测试命令均为单进程顺序执行，未使用并行测试。
- 新增关键数据结构均要求中文注释。
- 按次 provider 的原 IPC channel 和通用 partial reducer保留，避免过度修改。
- paced probe 在正式运行时改造前执行，若真实结果否定串行/backlog 假设，应停止后续任务并回到规格阶段。
