# 阶段 3C 绑定音频补齐文本实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 superpowers:test-driven-development 逐任务内联实现此计划。步骤使用复选框（`- [ ]`）跟踪；禁止并行运行测试。

**目标：** 在 STT 完全停止后，使用任务启动时冻结的 macOS 或云端 STT provider 串行转写卡片绑定音频，只补齐缺失的问题文本或候选人回答，并支持真正取消、迟到结果保护、进度展示和评分 stale 传播。

**架构：** renderer 新增业务无关的 `BoundAudioTranscriptionService`，负责单片段转写、批量排序、聚合、取消和安全写回；它只能调用扩展后的 `SttServiceFacade`。每段结果先持久化到对应 `AudioBindingSegment.transcription`，再根据机器生成指纹安全同步目标文本。preload 根据冻结 provider 路由到 macOS 文件识别 IPC 或现有云端 batch client，云端继续经过现有控制面。UI 只派发 `InterviewUserAction`，不直接访问文件或 provider。

**技术栈：** TypeScript、React、Vitest、Electron IPC、Swift Speech、N-API、Storybook。

---

## 固定产品语义

- 转写按钮位于每段音频 hover/focus 后出现的操作组末尾，顺序为：播放、暂停、删除、转写。
- 每段音频 chip 的转写按钮只转写当前片段，用户可先试听再决定是否转写。
- 单段问题音频 Tooltip：`转写这段问题音频`；单段回答音频 Tooltip：`转写这段回答音频`。
- 每个问题/回答音频组单独提供一个常驻的“一键转写全部”按钮，只串行处理尚未成功转写的片段。
- 问题组 Tooltip：`一键转写全部问题音频`；回答组 Tooltip：`一键转写全部回答音频`。
- Tooltip 第一版复用原生 `title`，同时使用相同 `aria-label`；不引入新依赖或新 Tooltip 组件。
- 已成功转写的片段禁用单段按钮，Tooltip 为 `该片段已转写`；一键按钮仍可处理同组其他未转写片段。
- STT 非 `idle`、当前片段仍 processing 或当前卡片有转写任务时禁用并说明原因。
- 已有用户文本不阻止生成片段转写，但不得自动覆盖用户文本；片段结果仍保留在音频绑定中。
- 整轮“补齐后生成”按卡片、槽位、片段严格串行，只处理缺失文本对应槽位的未转写片段。

## 文件结构

- 创建 `src/shared/stt/fileTranscription.ts`：跨 renderer/preload/main 的请求、结果和取消契约。
- 创建 `src/main/stt/native/macos-addon/swift/MacSpeechFileTranscriber.swift`：隔离的文件识别与取消。
- 修改原生 exports、N-API、Main service 和 IPC：建立强类型 macOS 文件识别链路。
- 创建 `src/preload/stt/runtime/replay/boundAudioFileTranscription.ts`：WAV 读取、provider 路由、控制面和 AbortController 生命周期。
- 扩展 renderer STT facade：提供可取消的文件转写 session。
- 修改 `src/renderer/application/domain/replay/audioBindings.ts`：增加单片段转写结果和机器聚合来源契约。
- 创建 `src/renderer/application/domain/replay/audio/BoundAudioTranscriptionService.ts`：单片段、批量排序、聚合、指纹、写回和 stale 协调。
- `InterviewReplayService.ts` 仅增加委托方法，不承载转写实现。
- 修改音频卡片、复盘 actions、全局进度遮罩及 sibling 测试和 Storybook。

## 关键数据契约

```ts
/** 单次绑定音频文件转写的稳定请求。 */
export type SttFileTranscriptionRequest = {
  /** 用于取消和拒绝迟到结果的唯一请求 ID。 */
  requestId: string;
  /** 已绑定且已关闭的 WAV 文件路径。 */
  storageRef: string;
  /** 任务启动时冻结的 provider。 */
  providerId: SttProviderId;
  /** 可选识别语言。 */
  language?: string;
  /** 云端执行配置；不允许持久化密钥。 */
  listenConfig?: SttListenConfig;
};

/** 单个文件的稳定转写结果。 */
export type SttFileTranscriptionResult = {
  /** 与请求一一对应的 ID。 */
  requestId: string;
  /** provider 返回并完成 trim 的文本。 */
  text: string;
};

/** renderer 侧能够真正中断底层请求的文件转写 session。 */
export type SttFileTranscriptionSession = {
  /** 当前文件转写最终结果。 */
  result: Promise<SttFileTranscriptionResult>;
  /** 中断原生 task 或云端 fetch。 */
  cancel: () => void;
};

/** 持久化在单个音频片段上的转写事实。 */
export type AudioSegmentTranscription = {
  /** 当前片段转写生命周期。 */
  status: 'transcribing' | 'ready' | 'error';
  /** 本次任务冻结的 provider。 */
  providerId: SttProviderId;
  /** 成功时的片段文本；失败或处理中不得存在。 */
  text?: string;
  /** 成功完成时间。 */
  completedAt?: number;
  /** 稳定产品错误码，不保存 provider 原文。 */
  errorCode?: string;
};

/** 记录可安全更新的机器聚合文本，区分用户后续编辑。 */
export type BoundAudioTextProvenance = {
  /** 聚合所属的问题或回答槽。 */
  slot: AudioBindingSlot;
  /** 已进入当前聚合文本的有序片段 ID。 */
  segmentIds: string[];
  /** 当前机器聚合文本的稳定 hash。 */
  aggregateHash: string;
  /** 最近一次安全同步时间。 */
  updatedAt: number;
};
```

### 任务 1：统一文件转写契约与 facade 取消语义

**文件：**
- 创建：`src/shared/stt/fileTranscription.ts`
- 修改：`src/renderer/facade/domain/InterviewFacade.ts`
- 修改：`src/renderer/facade/preload/calls/preloadInterviewFacade.calls.ts`
- 修改：`src/renderer/facade/preload/sttFacade.ts`
- 测试：`src/renderer/facade/__test__/InterviewFacade.test.ts`
- 测试：`src/renderer/facade/__test__/PreloadInterviewFacade.test.ts`

- [ ] **步骤 1：编写失败测试**

```ts
it('returns a cancellable file transcription session', async () => {
  const transcribeBoundAudio = vi.fn().mockResolvedValue({
    requestId: 'file-1',
    text: '候选人回答',
  });
  const cancelBoundAudioTranscription = vi.fn();
  window.App = {
    stt: { transcribeBoundAudio, cancelBoundAudioTranscription },
  } as never;
  const facade = new PreloadSttFacade(() => null, () => 'macos');

  const session = facade.transcribeBoundAudio({
    requestId: 'file-1',
    storageRef: '/tmp/answer.wav',
    providerId: 'macos',
  });
  session.cancel();

  expect(cancelBoundAudioTranscription).toHaveBeenCalledWith('file-1');
  await expect(session.result).resolves.toMatchObject({ text: '候选人回答' });
});
```

- [ ] **步骤 2：串行运行红灯测试**

```bash
pnpm exec vitest --run src/renderer/facade/__test__/InterviewFacade.test.ts src/renderer/facade/__test__/PreloadInterviewFacade.test.ts --maxWorkers=1 --no-file-parallelism
```

预期：FAIL，两个文件转写方法尚未定义。

- [ ] **步骤 3：最小实现**

`PreloadSttFacade.transcribeBoundAudio()` 同步返回 session；`result` 调 preload Promise，`cancel` 按 `requestId` 调 preload 取消入口。缺少 preload 方法时返回 `provider_not_configured`，不得静默成功。

- [ ] **步骤 4：绿灯并提交**

```bash
pnpm exec vitest --run src/renderer/facade/__test__/InterviewFacade.test.ts src/renderer/facade/__test__/PreloadInterviewFacade.test.ts --maxWorkers=1 --no-file-parallelism
git add src/shared/stt/fileTranscription.ts src/renderer/facade
git commit -m "feat(stt): 增加可取消文件转写契约"
```

### 任务 2：macOS 原生文件识别与真正取消

**文件：**
- 创建：`src/main/stt/native/macos-addon/swift/MacSpeechFileTranscriber.swift`
- 修改：`src/main/stt/native/macos-addon/swift/MacSpeechExports.swift`
- 修改：`src/main/stt/native/macos-addon/src/MacSpeechAddon.mm`
- 修改：`src/main/stt/macSpeech/nativeTypes.ts`
- 修改：`src/main/stt/macSpeech/nativeAdapter.ts`
- 修改：`src/main/stt/MacSpeechSttService.ts`
- 修改：`src/main/stt/registerMacSpeechSttIpc.ts`
- 修改：`src/shared/stt/ipc.ts`
- 测试：`scripts/__test__/macSpeechNativeFileTranscriptionContract.test.ts`
- 测试：`src/main/stt/macSpeech/__test__/nativeAdapter.test.ts`
- 测试：`src/main/stt/__test__/MacSpeechSttService.test.ts`
- 测试：`src/main/stt/__test__/registerMacSpeechSttIpc.test.ts`

- [ ] **步骤 1：编写失败契约测试**

```ts
it('uses URL recognition and request-scoped cancellation', () => {
  const source = readFileSync(
    'src/main/stt/native/macos-addon/swift/MacSpeechFileTranscriber.swift',
    'utf8'
  );
  expect(source).toContain('SFSpeechURLRecognitionRequest');
  expect(source).toContain('requestId');
  expect(source).toContain('task.cancel()');
  expect(source).not.toContain('AVAudioEngine');
});
```

Main 测试固定：实时 adapter 运行时拒绝文件识别；idle 时返回文本；取消只影响匹配 `requestId` 的文件 task。

- [ ] **步骤 2：串行运行红灯**

```bash
pnpm exec vitest --run scripts/__test__/macSpeechNativeFileTranscriptionContract.test.ts src/main/stt/macSpeech/__test__/nativeAdapter.test.ts src/main/stt/__test__/MacSpeechSttService.test.ts src/main/stt/__test__/registerMacSpeechSttIpc.test.ts --maxWorkers=1 --no-file-parallelism
```

预期：FAIL，Swift 文件、IPC channel 和 binding 方法不存在。

- [ ] **步骤 3：实现隔离 Swift transcriber**

```swift
struct MacSpeechFileRequest: Decodable {
  /// renderer 创建的稳定请求 ID，用于精确取消。
  let requestId: String
  /// 已关闭 WAV 的绝对路径。
  let storageRef: String
  /// 本次任务冻结的识别语言。
  let language: String?
}
```

使用独立串行 queue 和 `SFSpeechURLRecognitionRequest`；只在 `result.isFinal` 时完成；保存 `requestId -> task`；取消调用匹配 task 的 `cancel()`。不得复用实时 `MacSpeechRuntime.recognitionTask`，不得启动 `AVAudioEngine`。

- [ ] **步骤 4：扩展 ABI、N-API、Main 和 IPC**

新增 `mac_speech_transcribe_file`、`mac_speech_cancel_file_transcription`；N-API 暴露 `transcribeFile(input)`、`cancelFileTranscription(requestId)`；IPC 新增 `transcribeFile`、`cancelFileTranscription`。`MacSpeechSttService.transcribeFile` 在实时识别运行时抛出 `{code:'conflict', reason:'stt_not_idle'}`。

- [ ] **步骤 5：构建、绿灯并提交**

```bash
pnpm exec vitest --run scripts/__test__/macSpeechNativeFileTranscriptionContract.test.ts src/main/stt/macSpeech/__test__/nativeAdapter.test.ts src/main/stt/__test__/MacSpeechSttService.test.ts src/main/stt/__test__/registerMacSpeechSttIpc.test.ts --maxWorkers=1 --no-file-parallelism
pnpm auto-native-node
git add src/main/stt src/shared/stt/ipc.ts scripts/__test__/macSpeechNativeFileTranscriptionContract.test.ts
git commit -m "feat(macos-stt): 支持复盘文件转写取消"
```

### 任务 3：preload provider 路由与云端控制面

**文件：**
- 创建：`src/preload/stt/runtime/replay/boundAudioFileTranscription.ts`
- 创建：`src/preload/stt/runtime/replay/__test__/boundAudioFileTranscription.test.ts`
- 修改：`src/preload/stt/api/sttIpcBridge.ts`
- 修改：`src/preload/stt/api/sttApi.ts`
- 修改：`src/preload/stt/api/__test__/sttAPI.test.ts`
- 修改：`src/preload/stt/api/__test__/sttAPI.batch.test.ts`

- [ ] **步骤 1：编写失败测试**

```ts
it.each(['starting', 'listening', 'stopping'] as const)(
  'rejects file transcription while STT is %s',
  async status => {
    const runtime = createHarness({ status });
    await expect(runtime.transcribe(request)).rejects.toMatchObject({
      code: 'conflict',
      reason: 'stt_not_idle',
    });
    expect(runtime.readFile).not.toHaveBeenCalled();
  }
);
```

另测：macOS 调 IPC；OpenAI/Tencent 调 `createSttBatchClient`；Tencent server 继续进入 `transcribeTencentWithControlPlane`；处理中切换 provider 不改变当前请求；取消触发 AbortController 或原生 cancel；日志不含路径和文本。

- [ ] **步骤 2：串行运行红灯**

```bash
pnpm exec vitest --run src/preload/stt/runtime/replay/__test__/boundAudioFileTranscription.test.ts src/preload/stt/api/__test__/sttAPI.test.ts src/preload/stt/api/__test__/sttAPI.batch.test.ts --maxWorkers=1 --no-file-parallelism
```

- [ ] **步骤 3：实现 provider 快照和取消表**

```ts
/** preload 内一条活动文件转写；不保存音频正文。 */
type ActiveFileTranscription = {
  /** 冻结 provider，设置变化只影响下一请求。 */
  providerId: SttProviderId;
  /** 云端 fetch 中止器；macOS 请求为空。 */
  abortController?: AbortController;
  /** macOS 精确取消回调；云端请求为空。 */
  cancelNative?: () => void;
};
```

读取 WAV 后构造 `SttAudioInput`。云端复用 `createSttBatchClient`；Tencent server 不得绕开 `transcribeTencentWithControlPlane`。完成或失败后在 `finally` 删除请求表项。

- [ ] **步骤 4：绿灯并提交**

```bash
pnpm exec vitest --run src/preload/stt/runtime/replay/__test__/boundAudioFileTranscription.test.ts src/preload/stt/api/__test__/sttAPI.test.ts src/preload/stt/api/__test__/sttAPI.batch.test.ts --maxWorkers=1 --no-file-parallelism
git add src/preload/stt
git commit -m "feat(stt): 路由复盘音频文件转写"
```

### 任务 4：领域排序、聚合、迟到保护和 stale 传播

**文件：**
- 修改：`src/renderer/application/domain/replay/audioBindings.ts`
- 修改：`src/renderer/application/domain/replay/__test__/audioBindings.test.ts`
- 创建：`src/renderer/application/domain/replay/audio/BoundAudioTranscriptionService.ts`
- 创建：`src/renderer/application/domain/replay/audio/__test__/BoundAudioTranscriptionService.test.ts`
- 修改：`src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts`
- 修改：`src/renderer/application/domain/replay/__test__/InterviewReplayService.localAudioBinding.test.ts`
- 修改：`src/renderer/application/types/InterviewReplayTypes.ts`

- [ ] **步骤 1：编写失败测试**

覆盖：非 idle 不读取文件；processing/error 不启动；单段动作只调用指定 `segmentId`；一键动作按 `capturedAt -> boundAt -> segmentId` 串行且跳过 ready 片段；每段结果先持久化；机器文本换行聚合；用户文本不覆盖；当前文本仍等于上一次机器聚合时允许加入后续片段；用户编辑或绑定指纹变化时保留片段结果但丢弃目标字段写回；取消当前 session 且不启动下一片段；已完成片段和卡片保留；安全写回后现有单卡/整轮复盘或评分标记 stale。

```ts
await service.transcribeSegment({
  sessionId: 'session-1',
  cardId: 'card-1',
  slot: 'candidateAnswerSource',
  segmentId: 'segment-2',
});
expect(transcribeOrder).toEqual(['segment-2']);
expect(updateCard).toHaveBeenCalledWith(
  'session-1',
  'card-1',
  expect.objectContaining({
    metadata: expect.objectContaining({
      audioBindings: expect.objectContaining({
        candidateAnswerSource: expect.arrayContaining([
          expect.objectContaining({
            segmentId: 'segment-2',
            transcription: expect.objectContaining({ status: 'ready' }),
          }),
        ]),
      }),
    }),
  })
);

await service.transcribePendingInSlot({
  sessionId: 'session-1',
  cardId: 'card-1',
  slot: 'candidateAnswerSource',
});
expect(transcribeOrder).toEqual(['segment-2', 'segment-1']);
expect(updateCard).toHaveBeenCalledWith('session-1', 'card-1', {
  metadata: expect.objectContaining({
    candidateAnswerText: '第一段\n第二段',
  }),
});
```

- [ ] **步骤 2：串行运行红灯**

```bash
pnpm exec vitest --run src/renderer/application/domain/replay/audio/__test__/BoundAudioTranscriptionService.test.ts src/renderer/application/domain/replay/__test__/InterviewReplayService.localAudioBinding.test.ts --maxWorkers=1 --no-file-parallelism
```

- [ ] **步骤 3：实现状态和指纹**

```ts
/** 单卡单槽文件转写状态；UI 不读取内部 Promise 或 provider。 */
export type BoundAudioTranscriptionState = {
  /** 当前生命周期。 */
  status: 'idle' | 'transcribing' | 'error';
  /** 正在处理的卡片。 */
  cardId?: string;
  /** 正在补齐的问题或回答槽。 */
  slot?: AudioBindingSlot;
  /** 当前正在调用 provider 的音频片段 ID。 */
  segmentId?: string;
  /** 已完成片段数。 */
  completedSegments: number;
  /** 本任务片段总数。 */
  totalSegments: number;
  /** 稳定产品错误码，不保存 provider 正文。 */
  errorCode?: string;
};
```

每个文件成功后立即把 `transcription: {status:'ready', providerId, text, completedAt}` 合并回原片段。聚合指纹由 ready 片段的 `segmentId/completedAt` 和聚合文本 hash 组成。写回前重读完整卡片：目标字段为空时可写；目标字段 hash 等于上一次 `BoundAudioTextProvenance.aggregateHash` 时可安全扩充；否则视为用户文本，只保存片段转写事实而不覆盖。`questionSource` 只同步 `questionText`；`candidateAnswerSource` 只同步 `metadata.candidateAnswerText`。复用现有 review/assessment/session stale helper，禁止复制规则。

- [ ] **步骤 4：大门面只做委托**

`InterviewReplayService` 新增 `transcribeBoundAudioSegment(input)`、`transcribePendingBoundAudioInSlot(input)`、`cancelBoundAudioTranscription()` 和只读状态 getter。不得把排序、provider、文件 IO 或错误映射写入该文件。

- [ ] **步骤 5：绿灯并提交**

```bash
pnpm exec vitest --run src/renderer/application/domain/replay/audio/__test__/BoundAudioTranscriptionService.test.ts src/renderer/application/domain/replay/__test__/InterviewReplayService.localAudioBinding.test.ts --maxWorkers=1 --no-file-parallelism
git add src/renderer/application/domain/replay/audioBindings.ts src/renderer/application/domain/replay/audio src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts src/renderer/application/types/InterviewReplayTypes.ts
git commit -m "feat(replay): 补齐绑定音频文本"
```

### 任务 5：单卡转写按钮、Tooltip 和 Storybook

**文件：**
- 修改：`src/renderer/application/types/InterviewApplicationTypes.ts`
- 修改：`src/renderer/features/replay/actions/replayOverlayActions.ts`
- 修改：`src/renderer/features/replay/actions/replayOverlayParser.ts`
- 修改：`src/renderer/features/replay/actions/__test__/replayOverlayActions.audioPlayback.test.ts`
- 修改：`src/renderer/features/interview/ui/replayReview/CardAudioBindingsSummary.tsx`
- 修改：`src/renderer/features/interview/ui/replayReview/ReplayCardAudioEvidence.tsx`
- 修改：`src/renderer/features/interview/ui/replayReview/__test__/CardAudioBindingsSummary.test.tsx`
- 修改：`src/renderer/features/interview/ui/replayReview/__storybooks__/CardAudioBindingsSummary.stories.tsx`
- 修改：`src/locales/zh-CN/interview.json`
- 修改：`src/locales/en/interview.json`

- [ ] **步骤 1：编写失败测试**

```ts
expect(within(actions).getAllByRole('button').map(
  button => button.getAttribute('aria-label')
)).toEqual([
  '播放回答音频 1',
  '暂停回答音频 1',
  '删除回答音频 1',
  '转写这段回答音频',
]);
const transcribe = screen.getByRole('button', {
  name: '转写这段回答音频',
});
expect(transcribe.getAttribute('title')).toBe(
  '转写这段回答音频'
);
expect(screen.getByRole('button', {
  name: '一键转写全部回答音频',
})).toBeTruthy();
```

另测键盘 focus 可显示操作组；单段 ready、非 idle、processing、transcribing 的 disabled 和 Tooltip；点击单段按钮派发 `{type:'TRANSCRIBE_BOUND_AUDIO_SEGMENT', cardId, slot, segmentId}`；点击组级按钮派发 `{type:'TRANSCRIBE_PENDING_BOUND_AUDIO_SLOT', cardId, slot}`。两个 action 都不携带 `storageRef`。

- [ ] **步骤 2：串行运行红灯**

```bash
pnpm exec vitest --run src/renderer/features/interview/ui/replayReview/__test__/CardAudioBindingsSummary.test.tsx src/renderer/features/replay/actions/__test__/replayOverlayActions.audioPlayback.test.ts --maxWorkers=1 --no-file-parallelism
```

- [ ] **步骤 3：最小 UI**

操作容器使用 `group-hover:inline-flex group-focus-within:inline-flex`。单段转写按钮使用 `FileText` 图标，放在删除之后；它携带当前 `segmentId`。每个音频组摘要旁增加常驻、紧凑的“一键转写全部”按钮，只处理该组非 ready 片段。所有文案来自 i18n proxy，`ReplayCardAudioEvidence` 只组装 action。

- [ ] **步骤 4：Storybook**

增加 `ReadyToTranscribeOneSegment`、`PartiallyTranscribed`、`Transcribing`、`SttMustStop`、`UserTextPreserved`、`TranscriptionError`。`PartiallyTranscribed` 必须展示已转写片段禁用、未转写片段可用以及组级“一键转写全部”仍可用。

- [ ] **步骤 5：绿灯并提交**

```bash
pnpm exec vitest --run src/renderer/features/interview/ui/replayReview/__test__/CardAudioBindingsSummary.test.tsx src/renderer/features/replay/actions/__test__/replayOverlayActions.audioPlayback.test.ts --maxWorkers=1 --no-file-parallelism
git add src/renderer/features/interview/ui/replayReview src/renderer/features/replay/actions src/renderer/application/types/InterviewApplicationTypes.ts src/locales
git commit -m "feat(replay-ui): 增加音频转写入口"
```

### 任务 6：整轮“补齐后生成”串行接入和全局进度

**文件：**
- 修改：`src/renderer/application/domain/replay/review/ReviewBatchRunner.ts`
- 修改：`src/renderer/application/domain/replay/interviewerReview/InterviewerSessionReviewService.ts`
- 修改对应 sibling `__test__`
- 修改：`src/renderer/application/types/InterviewReplayTypes.ts`
- 修改：`src/renderer/features/interview/ui/replayReview/SessionReviewProgressOverlay.tsx`
- 修改：`src/renderer/features/interview/ui/replayReview/__storybooks__/ReplayReviewPanel.stories.tsx`
- 修改：`src/renderer/features/interview/ui/__test__/InterviewReplayDetail.reviewSections.test.tsx`

- [ ] **步骤 1：编写失败测试**

固定顺序：补齐缺失文本 -> 补齐单卡复盘/评分 -> 生成整轮结果。取消时中断当前 STT file session 与 AI request，停止未开始卡片，保留已写回文本和单卡结果。

```ts
expect(progressSnapshots).toContainEqual({
  phase: 'transcribing_audio',
  completed: 1,
  total: 3,
  currentCardIndex: 2,
  currentSegmentIndex: 1,
  currentSegmentTotal: 2,
});
```

- [ ] **步骤 2：串行运行红灯**

```bash
pnpm exec vitest --run src/renderer/application/domain/replay/review/__test__/ReviewBatchRunner.test.ts src/renderer/application/domain/replay/interviewerReview/__test__/InterviewerSessionReviewService.test.ts src/renderer/features/interview/ui/__test__/InterviewReplayDetail.reviewSections.test.tsx --maxWorkers=1 --no-file-parallelism
```

- [ ] **步骤 3：扩展进度和取消**

`SessionReviewProgressPhase` 增加 `transcribing_audio`。批处理只调用领域服务批量入口；服务内部使用 `for...of`，禁止 `Promise.all`。全局取消先取消活动 STT session，再取消活动 AI scope。

- [ ] **步骤 4：Storybook、绿灯和提交**

```bash
pnpm exec vitest --run src/renderer/application/domain/replay/review/__test__/ReviewBatchRunner.test.ts src/renderer/application/domain/replay/interviewerReview/__test__/InterviewerSessionReviewService.test.ts src/renderer/features/interview/ui/__test__/InterviewReplayDetail.reviewSections.test.tsx --maxWorkers=1 --no-file-parallelism
git add src/renderer/application/domain/replay src/renderer/application/types/InterviewReplayTypes.ts src/renderer/features/interview/ui
git commit -m "feat(replay): 串联音频补齐与整轮生成"
```

### 任务 7：统一验证与收口

- [ ] **步骤 1：检查关键注释和敏感日志**

```bash
rg -n "console\.|storageRef.*logger|text.*logger" src/main/stt src/preload/stt src/renderer/application/domain/replay/audio
rg -n "type |interface |constructor\(|public .+\(" src/shared/stt/fileTranscription.ts src/renderer/application/domain/replay/audio/BoundAudioTranscriptionService.ts
```

确认关键数据结构及参数均有中文注释；日志不包含绝对路径、音频正文、完整转写文本或密钥。

- [ ] **步骤 2：串行运行阶段范围测试**

```bash
pnpm exec vitest --run src/main/stt src/preload/stt src/renderer/facade src/renderer/application/domain/replay src/renderer/features/replay/actions src/renderer/features/interview/ui/replayReview --maxWorkers=1 --no-file-parallelism
```

- [ ] **步骤 3：静态验证**

```bash
pnpm typecheck
pnpm exec biome check src/shared/stt src/main/stt src/preload/stt src/renderer/facade src/renderer/application/domain/replay/audio src/renderer/features/interview/ui/replayReview
git diff --check
```

- [ ] **步骤 4：提交必要收口修正**

```bash
git add src docs/superpowers/plans/2026-07-15-bound-audio-transcription-phase3c.md
git commit -m "test(replay): 收口绑定音频转写"
```

## File Size and Split Recommendation

`src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts` 已超过 500 行并承担公共门面职责。本阶段不把文件转写状态机写入该文件：新增逻辑必须位于 `audio/BoundAudioTranscriptionService.ts`，门面只保留构造注入和公开委托。完整拆分不属于阶段 3C，避免扩大改动；后续可按 `review/interviewerReview/audio/crud` 拆分，并继续以当前 `InterviewReplayService` 为唯一公共入口。

## 手测验收

1. STT Stop 后 hover 任意问题/回答音频，操作顺序为播放、暂停、删除、转写；点击只处理当前片段。
2. hover 单段转写按钮显示“转写这段问题/回答音频”；每个音频组另有“一键转写全部”按钮；键盘 focus 同样可访问。
3. macOS provider 只使用本机 Speech 权限，不产生云端计费；文字写入正确字段。
4. 云端 provider 走现有鉴权和计费；切换 provider 不改变已开始任务。
5. 可先试听并只转写其中一段；之后“一键转写全部”只处理其余片段。片段结果分别保存并按时间聚合，不遗漏、不重复；用户编辑文本不被覆盖。
6. STT Start 时按钮禁用并提示先停止；停止后无需刷新即可恢复。
7. 转写中取消会真正停止请求，不启动下一片段；已完成结果保留。
8. “补齐后生成”保持全局遮罩，先显示音频补齐进度，再显示单卡和整轮进度。
