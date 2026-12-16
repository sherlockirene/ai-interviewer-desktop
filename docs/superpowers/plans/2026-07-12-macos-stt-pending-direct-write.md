# macOS 长连接 STT Pending 直写实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 superpowers:executing-plans 逐任务实现此计划。步骤使用复选框（`- [ ]`）语法来跟踪进度。

**目标：** 移除 macOS STT 的独立转写浮层，将确认文本直接写入 Pending，并以唯一归并器和隐私安全日志定位重复转写。

**架构：** macOS 原生回调保留累计文本与会话序号，经 IPC 传给 Renderer；macOS 专用归并器以 final 基线唯一地产出可追加 final 和可显示 partial。Pending 只接收归并后的 final，编辑器内临时展示 partial。按次 provider 不进入新归并路径，保留现有采集面板及音频链路。

**技术栈：** TypeScript、React、Electron IPC、Vitest、Storybook、项目 Logger。

---

## 文件结构

- 新建：`src/shared/stt/macosTranscriptEvent.ts`：macOS 文本事件及会话关联字段；关键结构使用中文注释。
- 新建：`src/renderer/facade/stt/macosTranscriptNormalizer.ts`：macOS 累计 partial/final 的唯一纯归并器。
- 新建：`src/main/stt/macSpeech/macosSttDiagnostic.ts`：Main 层隐私安全诊断事件构造与开关判断。
- 新建：`src/renderer/facade/stt/macosSttDiagnostic.ts`：归并与 Pending 写入的诊断事件构造，不记录原文。
- 修改：`src/main/stt/macSpeech/nativeAdapter.ts`、`src/main/stt/registerMacSpeechSttIpc.ts`、`src/preload/stt/api/sttEventHandlers.ts`、`src/preload/stt/api/sttStateSync.ts`：带会话序号转发 macOS 文本事件。
- 修改：`src/renderer/facade/preload/mappers/preloadInterviewFacade.helpers.ts`、`src/renderer/facade/stt/sttProviderAdapter.ts`、`src/renderer/facade/stt/sttProviderEventNormalizer.ts`：只让 macOS 专用归并器解释累计语义。
- 修改：`src/renderer/application/controllers/SttSessionController.ts`、`src/renderer/application/domain/coordinator/handlers/interviewSttCoordinator.ts`、`src/renderer/application/domain/coordinator/handlers/interviewPendingQuestion.ts`：消费归并结果，写入前记录幂等诊断。
- 修改：`src/renderer/features/interview/ui/PendingQuestionPanel.tsx`、`src/renderer/features/interview/ui/pendingQuestionPanel/usePendingQuestionDraft.ts`、`src/renderer/features/interview/ui/pendingQuestionPanel/pendingQuestionDraft.state.ts`：编辑器内显示临时 partial，并删除浮层动作模型。
- 保留：`src/renderer/features/interview/ui/pendingQuestionPanel/PendingQuestionTranscriptOverlay.tsx` 及按次 provider Storybook；macOS 条件分支不再渲染。
- 修改：同级 `__test__` 与 `__storybooks__/PendingQuestionPanel.stories.tsx`；新增上述新模块的同级 `__test__`。

所有 Vitest 命令均追加 `--maxWorkers=1 --no-file-parallelism`，且严格顺序执行。

### 任务 1：建立 macOS 事件契约与唯一归并器

**文件：**
- 创建：`src/shared/stt/macosTranscriptEvent.ts`
- 创建：`src/renderer/facade/stt/macosTranscriptNormalizer.ts`
- 测试：`src/renderer/facade/__test__/macosTranscriptNormalizer.test.ts`
- 修改：`src/renderer/facade/stt/sttProviderAdapter.ts`
- 修改：`src/renderer/facade/stt/sttProviderEventNormalizer.ts`
- 测试：`src/renderer/facade/__test__/sttProviderAdapter.test.ts`
- 测试：`src/renderer/facade/__test__/sttProviderEventNormalizer.test.ts`

- [ ] **步骤 1：编写归并器的失败测试**

```ts
it('commits the first final even when it equals the latest partial', () => {
  const normalizer = createMacosTranscriptNormalizer();
  expect(normalizer.reduce(partial('s1', 1, '候选人介绍项目'))).toMatchObject({
    partialText: '候选人介绍项目',
    finalDelta: '',
  });
  expect(normalizer.reduce(final('s1', 2, '候选人介绍项目'))).toMatchObject({
    partialText: '',
    finalDelta: '候选人介绍项目',
    decision: 'append_final',
  });
});

it('suppresses a repeated cumulative final and unsafe rewrite', () => {
  const normalizer = createMacosTranscriptNormalizer();
  normalizer.reduce(final('s1', 1, '第一段'));
  expect(normalizer.reduce(final('s1', 2, '第一段'))).toMatchObject({
    finalDelta: '', decision: 'suppress_duplicate',
  });
  expect(normalizer.reduce(final('s1', 3, '完全不同的改写'))).toMatchObject({
    finalDelta: '', decision: 'suppress_rewrite',
  });
});
```

- [ ] **步骤 2：串行运行并确认失败**

运行：

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/facade/__test__/macosTranscriptNormalizer.test.ts
```

预期：FAIL，提示 `createMacosTranscriptNormalizer` 尚未导出。

- [ ] **步骤 3：实现最小事件契约和归并器**

```ts
/** macOS Speech 单次监听内的有序文本事件；text 不写入日志。 */
export type MacosTranscriptEvent = {
  sessionId: string;
  eventSeq: number;
  kind: 'partial' | 'final';
  text: string;
};

export const createMacosTranscriptNormalizer = () => {
  let confirmedFinal = '';
  let activeSessionId: string | null = null;
  return {
    reduce(event: MacosTranscriptEvent): MacosTranscriptDecision {
      // 会话切换时清空基线；partial 只返回显示文本；
      // final 仅相对 confirmedFinal 计算新增内容。
    },
    reset: () => { confirmedFinal = ''; activeSessionId = null; },
  };
};
```

`final` 的比较基线必须仅为已确认 final，不能使用 partial。适配器将 macOS 事件交给此归并器；通用 `sttProviderEventNormalizer` 不再对 macOS 文本执行第二次累计归并。

- [ ] **步骤 4：串行运行归并与既有适配器测试**

运行：

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/facade/__test__/macosTranscriptNormalizer.test.ts src/renderer/facade/__test__/sttProviderAdapter.test.ts src/renderer/facade/__test__/sttProviderEventNormalizer.test.ts
```

预期：PASS；覆盖首次 final、重复、扩展、重叠、标点差异、回退、改写和会话重置。

- [ ] **步骤 5：提交**

```bash
git add src/shared/stt/macosTranscriptEvent.ts src/renderer/facade/stt src/renderer/facade/__test__
git commit -m "fix(macos-stt): 统一累计转写归并边界"
```

### 任务 2：贯通会话序号并接入无原文诊断

**文件：**
- 创建：`src/main/stt/macSpeech/macosSttDiagnostic.ts`
- 创建：`src/renderer/facade/stt/macosSttDiagnostic.ts`
- 修改：`src/main/stt/macSpeech/nativeAdapter.ts`
- 修改：`src/main/stt/registerMacSpeechSttIpc.ts`
- 修改：`src/preload/stt/api/sttEventHandlers.ts`
- 修改：`src/preload/stt/api/sttStateSync.ts`
- 修改：`src/renderer/facade/preload/mappers/preloadInterviewFacade.helpers.ts`
- 测试：`src/main/stt/macSpeech/__test__/macosSttDiagnostic.test.ts`
- 测试：`src/renderer/facade/__test__/macosSttDiagnostic.test.ts`
- 测试：`src/preload/stt/api/__test__/sttStateSync.test.ts`

- [ ] **步骤 1：编写失败的诊断与 IPC 关联测试**

```ts
it('writes only correlation metadata when diagnostic is enabled', () => {
  const event = createMacosSttDiagnosticEvent({
    sessionId: 'session-7', eventSeq: 3, kind: 'final', text: '敏感转写',
  });
  expect(event).toMatchObject({ sessionId: 'session-7', eventSeq: 3 });
  expect(JSON.stringify(event)).not.toContain('敏感转写');
  expect(event.sourceLength).toBe(4);
});

it('forwards one macOS sessionId and monotonic eventSeq to both listeners', () => {
  // Main 回调两次后，Preload 收到同一 sessionId 的 1、2 序号事件。
});
```

- [ ] **步骤 2：串行运行并确认失败**

运行：

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/main/stt/macSpeech/__test__/macosSttDiagnostic.test.ts src/renderer/facade/__test__/macosSttDiagnostic.test.ts src/preload/stt/api/__test__/sttStateSync.test.ts
```

预期：FAIL，提示诊断模块及带关联字段的文本事件尚不存在。

- [ ] **步骤 3：实现最小诊断和事件转发**

```ts
const enabled = process.env.MACOS_STT_DIAGNOSTIC === '1';

export const logMacosTranscriptDiagnostic = (
  logger: Logger,
  phase: 'native-received' | 'normalized' | 'pending-applied',
  input: MacosTranscriptDiagnosticInput
) => {
  if (!enabled) return;
  logger.debug('[stt:macos:diag] ' + phase, buildSafeDiagnosticMeta(input));
};
```

`buildSafeDiagnosticMeta` 只能输出规格定义的序号、长度、进程内盐值哈希、关系和决策。Main 在 `MacSpeechNativeAdapter` 为每次 `start` 创建 `sessionId`，每个回调递增 `eventSeq`；IPC、Preload 和 Facade 必须原样传递这两个字段。删除现有 `console.log` 诊断分支，统一使用 `Logger`。

- [ ] **步骤 4：串行运行诊断、IPC 和日志回归测试**

运行：

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/main/stt/macSpeech/__test__/macosSttDiagnostic.test.ts src/renderer/facade/__test__/macosSttDiagnostic.test.ts src/preload/stt/api/__test__/sttStateSync.test.ts src/preload/stt/api/__test__/sttDiagnosticLogging.test.ts
```

预期：PASS；禁用开关无日志，启用开关不含原文、音频、设备名或敏感字段。

- [ ] **步骤 5：提交**

```bash
git add src/main/stt src/preload/stt src/renderer/facade/preload src/renderer/facade/stt src/shared/stt
git commit -m "feat(macos-stt): 增加隐私安全诊断链路"
```

### 任务 3：让 macOS final 直接写入 Pending，partial 内联显示

**文件：**
- 修改：`src/renderer/application/controllers/SttSessionController.ts`
- 修改：`src/renderer/application/domain/coordinator/handlers/interviewSttCoordinator.ts`
- 修改：`src/renderer/application/domain/coordinator/handlers/interviewPendingQuestion.ts`
- 修改：`src/renderer/features/interview/ui/PendingQuestionPanel.tsx`
- 修改：`src/renderer/features/interview/ui/pendingQuestionPanel/usePendingQuestionDraft.ts`
- 修改：`src/renderer/features/interview/ui/pendingQuestionPanel/pendingQuestionDraft.state.ts`
- 测试：`src/renderer/application/__test__/SttSessionController.test.ts`
- 测试：`src/renderer/application/domain/coordinator/__test__/interviewPendingQuestion.test.ts`
- 测试：`src/renderer/features/interview/ui/pendingQuestionPanel/__test__/PendingQuestionPanel.sttCapture.test.tsx`

- [ ] **步骤 1：编写失败的应用层与 UI 测试**

```ts
it('appends a macOS final once while partial never changes Pending', () => {
  coordinator.handleSttPartial(macosPartial('s1', 1, '正在识别'));
  expect(manager.getPendingQuestion()).toBeUndefined();
  coordinator.handleSttFinal(macosFinal('s1', 2, '已确认文本'));
  expect(manager.getPendingQuestion()?.text).toBe('已确认文本');
});

it('renders partial in the editor without rendering the transcript overlay', () => {
  const { container } = renderPanel({
    sttProviderId: 'macos', sttState: 'capturing', partialTranscript: '临时尾部',
  });
  expect(container.querySelector('[data-testid="pending-stt-panel"]')).toBeNull();
  expect(getTextarea(container).value).toContain('临时尾部');
});
```

- [ ] **步骤 2：串行运行并确认失败**

运行：

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/application/__test__/SttSessionController.test.ts src/renderer/application/domain/coordinator/__test__/interviewPendingQuestion.test.ts src/renderer/features/interview/ui/pendingQuestionPanel/__test__/PendingQuestionPanel.sttCapture.test.tsx
```

预期：FAIL，现状仍渲染 `pending-stt-panel`，且 partial/final 需要浮层动作。

- [ ] **步骤 3：实现最小直写与临时展示逻辑**

```ts
const editorValue = transientPartial
  ? mergeEditorPreview(draftText, transientPartial)
  : draftText;

const handleMacosFinal = (delta: string) => {
  if (!delta) return;
  pendingQuestionManager.appendFromStt(delta);
  clearTransientPartial();
};
```

`draftText` 保持 Pending 真值；`editorValue` 只用于显示。停止、清空、发送、会话切换调用 `clearTransientPartial`。`SttSessionController` 不再对已归并的 macOS final 做第二次增量计算；按次 provider 保持原方法与 capture panel 条件不变。

- [ ] **步骤 4：串行运行应用层和 UI 测试**

运行：

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/application/__test__/SttSessionController.test.ts src/renderer/application/domain/coordinator/__test__/interviewPendingQuestion.test.ts src/renderer/features/interview/ui/pendingQuestionPanel/__test__/PendingQuestionPanel.sttCapture.test.tsx
```

预期：PASS；macOS final 自动追加，partial 不落盘，手动文本不被覆盖，按次 capture panel 仍显示。

- [ ] **步骤 5：提交**

```bash
git add src/renderer/application src/renderer/features/interview/ui/PendingQuestionPanel.tsx src/renderer/features/interview/ui/pendingQuestionPanel
git commit -m "feat(macos-stt): 识别文本直接写入待提交区"
```

### 任务 4：隔离按次浮层并补齐 Storybook 与全量验证

**文件：**
- 保留：`src/renderer/features/interview/ui/pendingQuestionPanel/PendingQuestionTranscriptOverlay.tsx`
- 保留：`src/renderer/features/interview/ui/pendingQuestionPanel/__storybooks__/PendingQuestionTranscriptOverlay.stories.tsx`
- 修改：`src/renderer/features/interview/ui/pendingQuestionPanel/__storybooks__/PendingQuestionPanel.stories.tsx`
- 创建：`src/renderer/features/interview/ui/pendingQuestionPanel/__test__/PendingQuestionPanel.stories.test.tsx`
- 修改：`src/renderer/features/interview/ui/pendingQuestionPanel/__test__/PendingQuestionPanel.sttCapture.test.tsx`
- 修改：`src/renderer/features/interview/ui/pendingQuestionPanel/pendingQuestionPanelText.ts`
- 修改：`docs/stt/MACOS_SPEECH_NATIVE_MIGRATION_VALIDATION_LOG.md`

- [ ] **步骤 1：编写失败的 Storybook 与遗留引用测试**

```ts
it('exposes macOS listening, inline partial, and committed final stories', () => {
  expect(Object.keys(stories)).toEqual(
    expect.arrayContaining(['MacosListening', 'MacosInlinePartial', 'MacosCommittedFinal'])
  );
});

it('has no pending transcript overlay import or test id', () => {
  expect(renderMacosPanel().querySelector('[data-testid="pending-stt-panel"]')).toBeNull();
  expect(renderBatchPanel().querySelector('[data-testid="pending-stt-panel"]')).not.toBeNull();
});
```

- [ ] **步骤 2：串行运行并确认失败**

运行：

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/features/interview/ui/pendingQuestionPanel/__test__/PendingQuestionPanel.sttCapture.test.tsx src/renderer/features/interview/ui/pendingQuestionPanel/__test__/PendingQuestionPanel.stories.test.tsx
```

预期：FAIL，macOS 仍渲染浮层或缺少专用 Storybook 状态。

- [ ] **步骤 3：隔离浮层并补齐故事、验证记录**

```ts
export const MacosInlinePartial: Story = {
  args: {
    sttProviderId: 'macos',
    sttState: 'capturing',
    partialTranscript: '正在识别的临时尾部',
  },
};
```

macOS 条件分支不渲染浮层；按次 provider 保留浮层、动作键和 `SttCaptureActive` 故事。新增 macOS 空闲、聆听、内联 partial、已确认 final 故事。验证记录写明无原文诊断命令，不包含手测截图或启动操作。

- [ ] **步骤 4：串行执行完整验证**

运行：

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/facade/__test__/macosTranscriptNormalizer.test.ts src/main/stt/macSpeech/__test__/macosSttDiagnostic.test.ts src/renderer/facade/__test__/macosSttDiagnostic.test.ts src/renderer/application/__test__/SttSessionController.test.ts src/renderer/application/domain/coordinator/__test__/interviewPendingQuestion.test.ts src/renderer/features/interview/ui/pendingQuestionPanel/__test__/PendingQuestionPanel.sttCapture.test.tsx
pnpm typecheck
pnpm test
git diff --check
```

预期：所有命令依次 PASS；完整测试保持单 worker、无文件并行。

- [ ] **步骤 5：提交**

```bash
git add src/renderer/features/interview/ui/pendingQuestionPanel docs/stt/MACOS_SPEECH_NATIVE_MIGRATION_VALIDATION_LOG.md
git commit -m "refactor(macos-stt): 清理转写浮层遗留"
```

## 自检结果

- 规格中的 macOS 直写、唯一归并、隐私诊断、错误边界、按次 provider 隔离、Storybook 和串行测试均由任务 1 至任务 4 覆盖。
- 计划未包含占位步骤；每个实现任务均先给出失败测试、串行红灯验证、最小实现、串行绿灯验证与提交。
- `MacosTranscriptEvent`、`MacosTranscriptDecision`、`sessionId` 和 `eventSeq` 的命名在所有任务中保持一致。
