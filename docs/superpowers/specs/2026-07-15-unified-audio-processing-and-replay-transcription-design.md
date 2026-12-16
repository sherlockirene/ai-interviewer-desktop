# 统一音频处理与复盘转写设计

## 背景

双音频双模式已经能够保存并绑定 local 音频，但当前音频处理能力仍然分散：

- 云端实时 STT 在 preload 中维护在线 VAD、`cloudTrack`、pending/stable
  修正和提交链路。
- local 复盘录音在停止录制后单独执行 energy VAD 和静音 compact。
- remote 音频目前只用于实时 STT，没有持久化为卡片音频证据。
- macOS 原生语音识别按 Apple Speech 的静音和任务生命周期分段，其
  `segmentId` 不是业务卡片边界。

如果直接复制 local 录音逻辑来保存 remote 音频，后续优化静音判定、语音分段、
Silero 精修或聚合策略时，仍需分别修改云端 STT、local 和 remote 多套实现。

本设计将静音、分段、精修、聚合和编码收敛为统一底层能力，并由不同业务场景以
隔离实例和不同 profile 使用。

## 目标

- 建立与业务无关的统一语音音频处理引擎。
- 云端实时 STT、local 复盘音频和 remote 复盘音频共享同一套处理实现。
- local 和 remote 音频都按用户提交本轮内容的业务边界切段并正确绑定卡片。
- macOS 原生 STT 始终消费连续原始 PCM，不因录音切段或净化而重启或改变输入。
- 复盘音频移除大段静音，同时保留必要的语音前后 padding 和短停顿。
- STT 完全停止后，复盘/评分流程可按当前选中的 STT provider 补齐缺失文本。
- 云端离线转写复用现有控制面、计费、取消和错误处理链路。
- 任一音频处理失败不阻断实时 STT、草稿提交或 AI 主链路。

## 非目标

- 不改变 Apple Speech 的 partial/final 判定和识别任务分段策略。
- 不使用 VAD 片段或原生 `segmentId` 作为卡片归属依据。
- 不在 STT listening、starting 或 stopping 时执行绑定音频离线转写。
- 不做说话人分离、双方音频混音或声纹识别。
- 不让 UI、Replay Service 或 provider 各自实现一套 VAD/静音裁剪。
- 不强制保留永久 raw 音频；处理失败时才保留 raw 作为安全兜底。
- 不在本阶段重写 AI provider、鉴权、账户或卡片存储架构。

## 核心原则

### 业务边界与语音边界分离

- 用户提交本轮内容是唯一的卡片音频切分边界。
- VAD、Silero、Apple partial/final 和静音超时只决定音频内容如何净化，不决定音频
  属于哪张卡。
- 模式和卡片归属使用提交瞬间的状态，不在录制开始时绑定目标卡片。

### 共享实现，不共享运行时实例

所有场景共享同一个音频处理引擎、数据模型和算法实现，但每个场景创建独立实例。

禁止让云端 STT、local 录音和 remote 录音共享同一个 `cloudTrack` 实例，否则提交、
reset、窗口淘汰和失败降级会相互污染。

### 原始识别输入不受净化影响

macOS 原生路径对同一份输入 PCM 做分叉：

```text
AVAudioEngine PCM
        |
        +--> 连续原始 PCM --> Apple Speech
        |
        +--> 复盘录音临时文件 --> 统一音频处理引擎 --> compact WAV
```

录音切段只关闭当前临时文件并立即打开下一段文件，不调用 Apple Speech 的
`endAudio`，也不重启 `SFSpeechRecognitionTask`。

## 统一音频处理引擎

### 位置与边界

底层能力应位于 `src/lib/audio-core`，不得依赖 renderer 状态、Electron UI、卡片、
STT provider 或计费模型。

建议公共入口为 `SpeechAudioProcessingEngine`，负责：

- 接收 PCM chunk 或完整 WAV/PCM snapshot。
- 维护单一时间轴上的 raw、pending 和 stable 逻辑状态。
- energy VAD 快速产出 provisional 语音片段。
- Silero 异步精修已封口片段。
- 对片段执行 replace、drop、合并和 padding。
- 聚合 stable 片段并编码 compact WAV。
- 输出统一处理统计和降级信息。

`cloudTrack`、在线 VAD 状态机、refine patch 和复盘录音 compact 应逐步成为该引擎
的内部能力或薄适配器，业务层不再直接组合这些算法。

### 逻辑三轨

三轨是同一时间轴上的逻辑状态，不是三份独立的永久录音：

1. `raw`：未经裁剪的输入事实，用于回退和诊断。
2. `pending`：energy VAD 初步判定的 provisional 语音片段。
3. `stable`：经过 Silero 或降级策略确认的最终语音片段。

最终试听、云端提交和复盘文件都从各自实例的可提交输出生成；stable 优先，精修
不可用或等待超时时按统一降级策略保留可用的 pending 结果。

### 处理 profile

```ts
/** 统一音频处理场景；所有场景共享算法，仅生命周期和保留策略不同。 */
export type SpeechAudioProcessingProfile =
  | 'stt_online'
  | 'replay_evidence';

/** 创建处理实例时使用的策略；参数必须在进入底层前完成范围归一化。 */
export type SpeechAudioProcessingPolicy = {
  /** 当前实例的业务无关处理场景。 */
  profile: SpeechAudioProcessingProfile;
  /** 单时间轴最多保留的秒数；复盘证据不得静默淘汰卡片内音频。 */
  maxBufferedSeconds?: number;
  /** 是否启用 Silero 异步精修。 */
  sileroRefineEnabled: boolean;
  /** 单段语音前后保留的 padding，单位毫秒。 */
  paddingMs: number;
  /** 小于此时长的语音候选将按策略过滤，单位毫秒。 */
  minSpeechMs: number;
  /** 相邻语音片段允许合并的最大间隔，单位毫秒。 */
  mergeGapMs: number;
};
```

#### `stt_online`

- 用于云端实时 STT。
- 保持现有低延迟、滑动窗口、试听和提交同源语义。
- 允许按配置淘汰最早数据。
- 提交成功后可以 reset 当前实例。
- Silero 失败时降级到 energy provisional 结果，不阻断发送。

#### `replay_evidence`

- 用于 local 和 remote 卡片复盘音频。
- 按业务提交边界 finalize。
- 不允许因内存窗口上限静默丢弃本轮早期音频。
- 长音频应使用临时文件或分段落盘控制内存，而不是无限驻留 PCM。
- finalize 后异步生成 compact WAV。
- 精修失败时降级到 energy；整个处理链失败时保留 raw 文件。

### 统一结果

```ts
/** 单次复盘音频处理结果；不包含转写文本和业务卡片信息。 */
export type ReplayAudioEvidenceResult = {
  /** 最终可播放、可转写的音频存储引用。 */
  storageRef: string;
  /** 输出使用 compact 音频还是处理失败后的原始音频。 */
  outputKind: 'compact' | 'raw_fallback';
  /** 原始录制时长，单位秒。 */
  durationSec: number;
  /** 最终确认的有效语音时长，单位秒。 */
  effectiveSpeechSec: number;
  /** 从最终文件中移除的静音时长，单位毫秒。 */
  removedSilenceMs: number;
  /** 最终聚合的稳定语音片段数量。 */
  speechSegmentsCount: number;
  /** 实际完成结果的引擎；降级时可能为 energy。 */
  vadEngine: 'energy' | 'silero';
  /** 处理算法版本，用于诊断和后续迁移判断。 */
  processingVersion: number;
};
```

### 空白音频策略

- 当前 profile 配置启用的判定链正常完成且确认没有有效语音时，可以删除 raw 临时
  文件并返回 `empty_audio`，不创建卡片绑定。
- Silero 不可用但 energy 能正常处理时，保留 energy 结果。
- VAD 或编码链路异常时不得把音频当作纯静音删除，必须保留 raw 兜底。

## local 与 remote 捕获

### 统一捕获类型

现有 `LocalAudioSegmentInput` 应逐步泛化为中性的捕获结果；兼容迁移期间可保留类型
别名，避免一次性扩大调用面。

```ts
/** 一次物理音频捕获的结果；尚未决定卡片归属。 */
export type CapturedAudioSegmentInput = {
  /** 稳定片段 ID，用于绑定去重和故障恢复。 */
  segmentId: string;
  /** 音频物理来源。 */
  audioParty: 'local' | 'remote';
  /** 最终可播放、可转写的音频存储引用。 */
  storageRef: string;
  /** 原始录制时长，单位秒。 */
  durationSec: number;
  /** 有效语音时长，单位秒。 */
  effectiveSpeechSec: number;
  /** 被移除的静音时长，单位毫秒。 */
  removedSilenceMs: number;
  /** 最终稳定语音片段数量。 */
  speechSegmentsCount: number;
  /** 实际使用的 VAD 引擎。 */
  vadEngine: 'energy' | 'silero';
  /** 音频完成捕获的时间。 */
  capturedAt: number;
  /** 不包含密钥和音频正文的采集配置摘要。 */
  captureConfig: Record<string, string | number | boolean>;
  /** 统一处理引擎版本。 */
  processingVersion: number;
};
```

### local 路径

- 保持现有独立设备捕获。
- 提交边界停止当前录音并立即启动下一段。
- 原有 `processReplayAudioEvidence()` 改为 `replay_evidence` profile 的薄适配器，
  删除其独立的 energy-only 算法组合。
- STT Stop 时 finalize 最后一段。

### 云端 remote 路径

- 从云端 STT 已有 PCM 捕获流分叉，不额外打开相同设备。
- `stt_online` 实例继续负责实时净化、试听和 provider 提交。
- 独立的 `replay_evidence` 实例负责本轮 remote 复盘文件。
- 两个实例共享底层实现，但 reset 和窗口策略完全隔离。

### macOS 原生 remote 路径

- 在现有 `AVAudioEngine` tap 中继续把完整 buffer 交给 Apple Speech。
- 同一 tap 将 raw PCM 写入当前 remote 临时 WAV，不通过高频 Electron IPC 传输 PCM。
- 用户提交时在原生串行队列上原子旋转文件，Apple Speech 任务保持不变。
- 已关闭文件交给 `replay_evidence` profile 异步处理。
- 下一段临时文件必须在异步净化开始前创建，避免产生录音空洞。

## 卡片切段和绑定

### 模式语义

| 模式 | remote 音频 | local 音频 |
| --- | --- | --- |
| 面试者模式 | `questionSource` | `candidateAnswerSource` |
| 面试官模式 | `candidateAnswerSource` | `questionSource` |

### 面试者模式提交

一次提交可能涉及两张卡：

1. finalize 当前 local 片段；它表示候选人对旧 active card 的回答。
2. finalize 当前 remote 片段；它表示即将创建的新问题。
3. 使用 Pending 创建新卡。
4. local 片段绑定旧 active card 的 `candidateAnswerSource`。
5. remote 片段绑定新卡的 `questionSource`。
6. 任一录音净化或绑定失败不得阻断新卡创建和 AI 回答。

### 面试官模式提交

1. finalize 当前 local 和 remote 片段。
2. 使用提交瞬间的 active card 保存候选人回答。
3. local 片段绑定该卡的 `questionSource`。
4. remote 片段绑定该卡的 `candidateAnswerSource`。
5. 音频绑定完成与否不改变候选人回答已成功持久化的事实。

### STT Stop 尾段

- Stop 必须 finalize local 和 remote 最后一段。
- 尚未提交的尾段不在录制开始时绑定卡片。
- 尾段与当前 Pending 一起保留为待绑定音频；用户之后提交时再按提交瞬间的模式和
  active card 绑定。
- 用户明确放弃 Pending 时，尾段进入 session 的 `unboundAudioSegments`，不得误绑到
  上一张卡。
- `unboundAudioSegments` 继续按 `segmentId` 幂等去重。

## 音频处理和绑定状态

复盘音频净化不能阻塞提交，因此音频片段允许先以 processing 状态进入可恢复流程。

```ts
/** 卡片音频证据的后台处理状态；旧数据缺失该字段时按 ready 处理。 */
export type AudioEvidenceProcessingState = {
  /** 当前净化状态。 */
  status: 'processing' | 'ready' | 'raw_fallback' | 'error';
  /** 统一处理引擎版本。 */
  processingVersion: number;
  /** 处理完成时间；processing 时不存在。 */
  completedAt?: number;
  /** 稳定错误码；不得存储原始异常正文。 */
  errorCode?: string;
};
```

- `processing`：raw 已安全落盘，compact 尚未完成。
- `ready`：compact 文件可播放、可转写。
- `raw_fallback`：净化失败但 raw 文件可安全使用。
- `error`：raw 和 compact 都不可用；UI 提供删除或重新处理动作。
- 应用重启后发现 `processing` 时可以安全恢复处理，不得重复创建绑定。

## STT Stop 后补齐文本

### 前置条件

- STT controller 必须为稳定 `idle` 状态。
- starting、listening、stopping 均禁止启动绑定音频转写。
- 音频处理状态必须为 `ready` 或 `raw_fallback`。
- 只在复盘/评分的“补齐后生成”流程或明确的单卡补齐动作中执行。
- 实时 Pending 和实时 STT 不消费离线转写结果。

### provider 路由

任务启动时读取一次当前选中的 STT provider，并在本次任务内固定：

- `macos`：使用原生文件识别能力处理已绑定 WAV。
- 云端 provider：使用现有统一批量转写入口。
- provider 在处理中被用户修改，只影响下一次任务。

云端路径必须继续执行现有控制面生命周期：

```text
reserve -> authorize -> provider -> report -> settle/cancel
```

不得从 Replay Service、UI 或新的音频服务直接调用云端 provider。BYOK/server 的计费
和鉴权差异继续由现有统一入口处理。

macOS 文件转写使用本机 Speech 权限和原生能力，不伪造云端 provider 费用；产品若需
统计本地处理用量，应通过统一操作遥测记录，不复用云端结算凭据。

### 文本写入

- `questionSource` 的转写只补齐缺失的 `questionText`。
- `candidateAnswerSource` 的转写只补齐缺失的 `candidateAnswerText`。
- 多个片段按 `capturedAt`、`boundAt` 和 `segmentId` 的稳定顺序依次转写和聚合。
- 已存在的用户文本不得自动覆盖。
- 任务返回前重新读取目标字段和音频绑定指纹；字段已被用户填写或绑定已变化时丢弃
  迟到结果。
- 写入成功后按现有规则传播单卡和整轮评分 stale 状态。

### 批处理和取消

- 整轮补齐严格串行处理卡片和音频片段，禁止并行 provider 请求。
- 全局遮罩展示当前阶段、卡片序号和片段序号。
- 取消操作必须中断当前原生或云端转写请求，并停止后续未开始任务。
- 已成功持久化的补齐文本和已完成音频处理结果保留。
- 取消后迟到结果不得写回。

## 错误与恢复

- remote 录音失败：实时 STT 继续，记录安全错误码。
- 文件旋转失败：保留当前 raw 文件并停止该路后续录音，不能重启 Apple Speech。
- VAD/Silero 失败：按 energy、raw 的顺序降级。
- compact 写盘失败：保留 raw，标记 `raw_fallback`。
- 音频绑定失败：进入 `unboundAudioSegments`，不阻断草稿提交。
- 云端转写失败：沿用现有产品错误映射、计费 cancel/settle 和重试语义。
- macOS 文件识别失败：保留音频和缺失文本，允许用户重试或切换 provider。
- 文本持久化失败：不得把音频标记为已转写。
- 日志不得包含原始音频、完整转写文本、密钥或不可控 provider 错误正文。

## 进程和性能边界

- macOS 原生 PCM 不通过高频 IPC 发送到 renderer/preload。
- 原生文件旋转在 macOS Speech 串行队列内完成，避免跨线程关闭正在写入的文件。
- VAD/Silero 精修不得运行在 renderer UI 线程。
- 复盘长音频使用临时文件或分段落盘控制内存。
- 云端 STT 的 60 秒窗口策略不得应用到 `replay_evidence`，避免静默丢失本轮早期音频。
- 后台净化任务需要有队列背压，同一物理片段最多存在一个活动处理任务。

## 服务边界

### `SpeechAudioProcessingEngine`

- 位于 `src/lib/audio-core`。
- 只负责 PCM、VAD、refine、track、compact、编码和统计。
- 不读取卡片、模式、provider 设置或 UI 状态。

### `ReplayAudioEvidenceService`

- 位于 replay application domain。
- 管理 local/remote finalize、处理状态、绑定、unbound 和恢复。
- 使用 `SpeechAudioProcessingEngine`，不实现 VAD 算法。

### `BoundAudioTranscriptionService`

- 位于 replay application domain。
- 校验 STT Stop 状态。
- 选择当前 provider 的统一转写 facade。
- 串行补齐文本、处理取消和迟到结果。
- 不直接调用原生 binding 或云端 provider。

### `InterviewReplayService`

- 保持公共兼容门面。
- 仅委托音频保存、绑定和补齐动作给上述服务。
- 不新增 VAD、文件 IO、provider 或计费逻辑。

## 兼容和迁移

- 现有 `audioBindings` 缺少处理状态时按 legacy ready 读取。
- 现有 local 音频继续可播放和删除，不要求批量迁移。
- `LocalAudioSegmentInput` 在调用方迁移完成前可以保留为
  `CapturedAudioSegmentInput` 的兼容别名。
- metadata 继续使用 `questionSource` 和 `candidateAnswerSource`，不新增第三套存储位置。
- 现有云端 STT 行为必须先通过特征测试固定，再迁移到底层统一引擎。

## TDD 和验证要求

实现必须严格执行先红、后绿、再重构，并分批串行运行测试。

### 批次 1：统一底层引擎

- 固定现有 cloudTrack、在线 VAD、patch、降级和 compact 行为。
- 提取统一 engine 后，相同输入必须保持相同 stable PCM 和统计结果。
- `stt_online` reset、窗口淘汰和 preview/commit 同源行为不得回归。
- `replay_evidence` 不得静默淘汰长音频。

### 批次 2：local 迁移

- local 使用统一 engine 后，静音 compact 和统计结果保持兼容。
- Silero 可用、降级到 energy、保留 raw 三种路径都有测试。
- 提交边界 finalize 后立即开始下一段。

### 批次 3：remote 保存和卡片绑定

- 云端和 macOS 原生 remote 都能按提交边界输出独立片段。
- 原生文件旋转不停止、不重启 Apple Speech recognition task。
- 面试者模式 local 绑定旧卡、remote 绑定新卡。
- 面试官模式双方音频绑定同一 active card。
- Stop 尾段不会误绑上一张卡。
- 绑定失败进入 unbound 且主链路继续。

### 批次 4：Stop 后离线补齐

- 非 idle 状态拒绝离线转写且不读取音频。
- macOS 和云端 provider 路由正确。
- 云端请求经过统一控制面和计费入口。
- 多片段串行聚合，取消后不启动后续片段。
- 用户文本或绑定变化时丢弃迟到结果。
- 文本补齐后 stale 传播正确。

### UI 和 Storybook

至少覆盖：

- 音频 processing。
- compact ready。
- raw fallback。
- Stop 后补齐处理中。
- 补齐失败可重试。
- 补齐取消且保留已完成结果。
- STT 未停止时补齐入口禁用。

所有测试必须单进程串行运行。所有新增关键数据结构及参数必须有中文注释。

## 验收标准

- 音频静音、分段、精修、聚合和编码只有一个底层实现来源。
- 优化统一 engine 后，云端 STT、local 和 remote 新录音都自动受益。
- macOS 原生 STT 连续识别不受卡片录音切段和后台净化影响。
- local 和 remote 都能形成按卡片归属的 compact 复盘音频。
- 面试者和面试官模式的双方音频语义、旧卡/新卡归属完全正确。
- 长时间静音不会造成同等长度的最终复盘文件。
- 长回答不会被云端 STT 的滚动窗口静默截断。
- STT 未完全停止时不能执行绑定音频离线转写。
- 选择 macOS 时使用原生文件识别；选择云端时使用现有统一计费转写链路。
- 取消、迟到结果、写盘失败、绑定失败和 provider 失败均可恢复且不污染主链路。

## 分阶段交付

### 阶段 3A：底层音频能力统一

- 下沉统一 processing engine。
- 迁移云端 STT 和 local 复盘音频。
- 保持现有用户行为不变。

### 阶段 3B：双方复盘音频

- 增加云端和 macOS 原生 remote 保存。
- 完成两种模式的双方音频卡片绑定。
- 完成 processing、fallback、unbound 和恢复状态。

### 阶段 3C：绑定音频补齐文本

- 增加 macOS 原生文件识别。
- 云端复用统一转写和计费链路。
- 接入单卡和整轮复盘/评分补齐、取消、进度和 stale 传播。
