# macOS STT 可重复分段与分层验证设计

## 背景与根因

macOS Speech 长占用识别当前同时存在两个独立问题：

1. 原生回调到达 Renderer 后仍全部是 `partial`，没有任何 `final`，因此 Pending 没有可提交事件。Swift 在静音时结束旧 request，却立即在同一个 recognizer 上创建下一 task，没有等待旧 task 返回 final 并完成生命周期；旧段错误又被静默忽略。
2. Apple 的 partial 是当前识别段的累计、可改写快照。`SttSessionController` 仍通过通用 `resolvePartialBuffer` 合并快照；遇到 rewrite 时会拼接新旧完整文本，制造大段重复。

现有 `[stt:macos:diag] native-received` 实际表示 Renderer 收到 IPC 原始事件，不能区分 Swift、N-API 与 Main IPC。名称和诊断层级需要纠正。

## 目标

- macOS partial 始终以最新快照替换 provisional，不累加历史快照。
- 每个识别段只有 Apple 的真实 final 才能写入 Pending，且最多写入一次。
- 任意时刻只允许一个 `SFSpeechRecognitionTask` 处于 active/finishing 状态。
- 旧 task finishing 期间继续接收音频，暂存在有界 PCM 环形缓冲；下一段启动后按顺序补送，避免丢词。
- 使用固定 WAV 分别验证原生、前端和完整组合链路。
- 诊断事件可以精确区分 Native、Main IPC、Renderer normalize、Controller 和 Pending 五层。
- 不改变 OpenAI、腾讯 ASR 等按次提交 provider 的行为。

## 非目标

- 不断言固定 WAV 的逐字识别结果；系统模型、语言资源和 macOS 版本可能改变文本。
- 不把需要 Speech/TCC 权限的真实识别测试放入普通 `pnpm test`。
- 不通过扬声器播放 WAV 再由麦克风采集；该方法会引入设备路由、音量、回声消除和环境噪声变量。
- 不在此次改动中评价或提高 Apple Speech 的识别准确率。

## 事件协议

原生至 Renderer 使用结构化事件，不再只传字符串。

```ts
/** macOS 原生识别事件；跨层字段用于回放、关联和幂等处理。 */
export type MacosNativeTranscriptEvent = {
  sessionId: string;
  segmentId: number;
  revision: number;
  kind: 'partial' | 'final';
  text: string;
};
```

约束：

- `sessionId` 在一次 Start 到 Stop 之间不变。
- `segmentId` 单调递增；一个 segment 对应一个 request/task。
- `revision` 在 segment 内单调递增。
- 同一 segment 可有多个 partial，但只能有零个或一个 final。
- final 后该 segment 不得再产生 partial。
- Main、Preload、Renderer 必须原样转发关联字段。

普通运行日志仍不得记录文本原文。固定 WAV 集成测试可以将原文写入明确的本地测试产物，文件不提交 Git，并在命令输出中提示其位置。

## 原生运行架构

### 状态机

```text
idle
  → active(segment N)
  → finishing(segment N)
  → completed(segment N)
  → active(segment N+1)
  → ...
  → stopping
  → idle
```

关键规则：

- `active`：输入 tap 直接 append 到当前 request。
- 静音：只调用当前 request 的 `endAudio()`，进入 `finishing`；不叠加调用 task 的 `finish()`。
- `finishing`：不得启动新 task；输入 tap 把后续 PCM 写入有界环形缓冲。
- `didFinishRecognition`：上报一次真实 final，但仍不得启动下一 task。
- `didFinishSuccessfully`：标记旧 task 生命周期 completed；只有此后才创建下一 segment，并按采集顺序补送缓冲音频。
- 应用自有的 `active/finishing/completed` 状态是控制依据；Apple `task.state` 仅用于诊断，不能作为状态推进门禁。
- `speechRecognitionDidDetectSpeech`、`speechRecognitionTaskFinishedReadingAudio` 等可选 delegate 回调只用于诊断，缺失时不得阻塞状态机。
- 收到明确错误或 task 结束但没有 final：上报结构化错误；使用该段最后一个 non-empty partial 作为 `recoveryCandidate`，但不得自动伪装成 final。是否恢复由 Main 策略显式决定。
- Stop：停止 tap，结束 active task，等待有界 flush；超时后返回结构化错误，不静默丢弃 provisional。

### PCM 环形缓冲

```swift
/// finishing 阶段暂存的音频块；只保存复制后的 PCM 和采集顺序。
struct BufferedPcmChunk {
  let sequence: UInt64
  let buffer: AVAudioPCMBuffer
  let durationSeconds: Double
}
```

- 缓冲按采集顺序保存转换后的单声道 PCM。
- 默认最大时长 5 秒；超限丢弃最旧块并上报 `audio_backlog_overflow`。
- task `didFinishSuccessfully` 后创建新 request，再按 sequence 依次 append 缓冲块。
- Start、Stop、错误恢复和 generation 切换必须清空缓冲。
- 所有生命周期状态仍封闭在现有串行 queue。

## 前端状态语义

macOS 使用专用 snapshot reducer，不能进入通用流式 partial 累加逻辑。

```ts
/** macOS 当前识别段的展示投影；confirmed 与 provisional 严格分离。 */
export type MacosTranscriptProjection = {
  sessionId: string | null;
  segmentId: number | null;
  revision: number;
  provisionalText: string;
  confirmedSegments: ReadonlySet<number>;
};
```

- partial：当 session/segment 有效且 revision 更新时，直接替换 `provisionalText`。
- 迟到或重复 revision：忽略。
- final：仅首次 final 可追加 Pending；随后清空同 segment provisional，并记录 segment 已确认。
- 下一 segment 的 partial 不得与上一 segment 文本做前缀、首尾重叠或 append 合并。
- 通用 `SttSessionController.resolvePartialBuffer` 保留给原有 provider；macOS 路径绕开它。
- UI 文本框只绑定 Pending confirmed；provisional 继续用独立、紧凑、弱化样式展示。

## 分层诊断

诊断消息改为与真实边界一致：

| 层级 | 消息 | 关键字段 |
|---|---|---|
| Swift/N-API | `native-emitted` | sessionId、segmentId、revision、kind、taskState |
| Main IPC | `ipc-forwarded` | 同上、sourceHash |
| Renderer | `renderer-received` | 同上、sourceHash |
| Snapshot reducer | `projection-applied` | decision、outputHash、provisionalLength |
| Pending | `pending-applied` | segmentId、applied、pendingBeforeHash、pendingAfterHash |

跨进程关联依赖 session/segment/revision，不依赖不同进程各自生成的文本 hash。生产诊断只记录长度、短哈希、状态和决策，不记录文本。

## 四层测试体系

### 1. 原生纯状态机测试

通过 fake recognizer/task/request 验证：

- active task 永远不超过一个。
- 静音后必须先 finishing，不能立即启动下一 task。
- final 只提交文本；`didFinishSuccessfully` 后才创建下一 segment。
- finishing 期间 PCM 进入 backlog，并在下一段按序补送。
- 旧段错误必须上报，不能因 segment 过期被忽略。
- Stop flush、超时、overflow、generation 隔离和重复 final 均为确定性测试。

这组测试不调用 Speech framework，不需要权限，纳入普通串行 `pnpm test`。

### 2. 固定 WAV 原生集成测试

新增仅限 macOS、本机显式运行的测试工具：

```bash
pnpm test:macos-stt-native -- \
  "$HOME/Library/Application Support/ai-interviewer/recordings/speech-recognize/ai-interviewer-local-audio-2026-07-11T18-29-43-698Z.wav"
```

工具顺序执行两条对照路径：`url-control` 使用 `SFSpeechURLRecognitionRequest` 验证文件、权限和 Speech 服务；`pcm-runtime` 使用 `AVAudioFile` 读取 WAV，按正式运行时相同规则选取最高能量通道并转换为单声道 `AVAudioPCMBuffer`，再逐块 append 到 request。两条路径均通过 `SFSpeechRecognitionTaskDelegate` 等待明确终态。输出未提交的 NDJSON，记录真实 `mode/text/kind/isFinal/taskState/error`。

已取得的固定 WAV 证据：URL 与 PCM 两条路径均产生 `31 partial → 1 final → completed(success=true)`，且文本事件序列完全一致；partial 在 final 前发生累计扩展、缩短和 rewrite。PCM 路径只调用 `endAudio()` 即得到真实 final，证明 buffer 格式和单声道转换不是当前应用缺失 final 的原因。

只断言：

- 至少产生一个非空转写事件。
- EOF 后在超时内到达 final 或明确错误终态。
- 每段 final 最多一次，且 final 后无 partial。
- 事件编号和 task 状态合法。
- URL 成功而 PCM 失败时归因于 buffer 输入管线；两者都失败时归因于音频、权限、locale 或 Speech 服务环境。

在 A/B 文件探针之外增加 paced segmentation 模式：按 WAV 的真实时间逐块 append，在指定边界触发 `endAudio()`；旧 task finishing 期间继续按真实时间采集后续 PCM 到 backlog，等待 `final → didFinishSuccessfully` 后创建下一 task 并补送 backlog。断言 task 从不重叠、每段最多一个 final、补送顺序连续且最终转写事件全部进入明确终态。该模式用于验证环形缓冲和长占用分段，运行时间允许接近音频实际时长。

### 3. 前端 fixture 回放测试

使用人工 fixture 覆盖累计扩展、回退、rewrite、重复 revision、迟到事件和 final：

```text
partial A → partial AB → partial AX → partial AXC → final AXC
```

断言 provisional 每次都等于最新快照，绝不产生 `AAB...`；final 只写 Pending 一次。

真实 WAV 集成测试生成的事件 NDJSON可经过显式脱敏后固化为第二个 fixture，以验证实际 Apple 事件模式。

### 4. 完整组合契约测试

将结构化 fixture 依次回放通过：

```text
Main IPC → Preload → Renderer snapshot reducer → Controller → Pending
```

断言关联字段不丢失、provisional 与最后 partial 相同、Pending 与唯一 final 相同、没有重复追加。组合测试使用 fake IPC，不启动 Electron 应用。

## 错误与恢复

- `recognition_finished_without_final`：task 完成但没有 final；保留 provisional，显示可恢复状态，不自动确认。
- `recognition_finalize_timeout`：Stop 或静音封段后超时；同上。
- `audio_backlog_overflow`：继续识别，但提示该段可能丢失开头音频并写诊断。
- `recognition_task_failed`：携带安全错误分类和 segmentId，禁止静默忽略。
- 用户可在明确错误状态下手动将 provisional 接受为 Pending；正常路径不展示额外大块面板。

## TDD 与验证约束

- 每个行为先写失败测试、串行确认红灯，再做最小实现并确认绿灯。
- 禁止并行启动任何测试；Vitest 始终使用 `--maxWorkers=1 --no-file-parallelism`。
- 关键状态、事件和 PCM 数据结构必须有中文注释。
- 自动验证期间不启动应用、不播放音频、不触发 TCC。
- 固定 WAV 原生集成命令由用户在已有授权环境主动运行。
- 最终依次执行目标测试、关联测试、`pnpm typecheck`、`pnpm compile:app`、完整 `pnpm test` 和 `git diff --check`。

## 成功标准

- 同一 Apple partial 的任意累计扩展或 rewrite 都只替换 provisional，不产生历史拼接。
- 静音后真实 final 能进入 Pending；若无 final，必须出现明确错误而不是无限 provisional。
- 连续分段期间不存在重叠 recognition task，finishing 期间音频不丢失且 backlog 有界。
- 固定 WAV 可独立产出原生事件报告，前端可独立回放事件，组合测试可以复现完整数据流。
- 诊断日志能够用 sessionId/segmentId/revision 精确定位事件在哪一层重复、丢失或改变类型。
- OpenAI、腾讯 ASR 等按次提交路径测试保持通过。
