# 安全存储、STT 诊断与整轮复盘进度实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 superpowers:subagent-driven-development（推荐）或 superpowers:executing-plans 逐任务实现此计划。步骤使用复选框（`- [ ]`）语法来跟踪进度。

**目标：** 合并启动期钥匙串读取，使 macOS STT 高频诊断只在显式环境开关下输出，并为整轮复盘/评分提供可取消的阶段化进度遮罩。

**架构：** Main 只解密一次完整安全快照；Preload 以共享 Promise 缓存这次读取，并在成功写入后失效。STT 五层高频日志统一受显式环境判断保护。整轮复盘扩展应用层可见进度，新遮罩组件只消费 ViewState 与取消回调。

**技术栈：** Electron IPC、TypeScript、React、Vitest、Storybook、Pino Logger。

---

## 文件结构

| 文件 | 责任 |
| --- | --- |
| `src/shared/auth/secureSession.ts` | 安全快照 IPC 契约与共享类型。 |
| `src/main/auth/registerAuthSecureSessionIpc.ts` | 一次解密并返回会话/最近账号快照。 |
| `src/preload/auth/session/authSecureSessionStore.ts` | 共享启动快照、成功写后失效。 |
| `src/main/stt/macosSttDiagnostic.ts` | 仅 `MACOS_STT_DIAGNOSTIC === '1'` 时启用诊断。 |
| 五个现有 STT 诊断调用点 | 调用集中开关，不再仅依赖 Logger 的 debug 级别。 |
| `src/renderer/application/types/InterviewReplayTypes.ts` | 带中文注释的阶段化整轮进度类型。 |
| `src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts` | 逐卡与汇总边界更新进度。 |
| `src/renderer/features/interview/ui/replayReview/SessionReviewProgressOverlay.tsx` | B 方案遮罩，仅展示状态和派发取消。 |
| `src/renderer/features/interview/ui/InterviewReplayDetail.tsx` | 只组合遮罩，不增加渲染细节。 |

## 任务 1：一次性安全快照 IPC 与 Preload 缓存

**文件：**
- 修改：`src/shared/auth/secureSession.ts`
- 修改：`src/main/auth/registerAuthSecureSessionIpc.ts`
- 修改：`src/preload/auth/session/authSecureSessionStore.ts`
- 测试：`src/main/auth/__test__/registerAuthSecureSessionIpc.test.ts`
- 测试：`src/preload/auth/__test__/authSecureSessionStore.test.ts`

- [ ] **步骤 1：编写失败测试**

Main 测试新增断言，调用 `getSnapshot` 时只调用一次 `decryptString`，并同时返回 `session` 与 `recentCredentials`：

```ts
expect(result).toMatchObject({
  session: { sessionId: 'session_1' },
  recentCredentials: [{ email: 'a@example.com' }],
});
expect(decryptStringMock).toHaveBeenCalledTimes(1);
```

Preload 测试连续调用 `store.get()` 与 `store.getRecentCredentials()`，断言只发生一次：

```ts
expect(invokeMock).toHaveBeenCalledTimes(1);
expect(invokeMock).toHaveBeenCalledWith(
  AUTH_SECURE_SESSION_IPC_CHANNELS.getSnapshot
);
```

再增加写后失效断言：成功 `set` 后下一次 `get` 会第二次调用 `getSnapshot`；写入失败则不失效。

- [ ] **步骤 2：串行确认失败**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/main/auth/__test__/registerAuthSecureSessionIpc.test.ts
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/preload/auth/__test__/authSecureSessionStore.test.ts
```

预期：FAIL，因 `getSnapshot` 合约和缓存尚不存在。

- [ ] **步骤 3：实现最小契约与缓存**

```ts
getSnapshot: 'auth-secure-session:get-snapshot',

/** 中文注释：同一次启动复用的安全存储读取结果，避免重复触发钥匙串访问。 */
export type AuthSecureSessionSnapshot = {
  session: PersistedAuthSession | null;
  recentCredentials: RecentCredential[];
};
```

Main 的 handler 用一次 `decryptPersistedSession()` 组装快照。Preload 使用：

```ts
/** 中文注释：启动期共享一次安全读取；成功改变持久文件后必须失效。 */
let snapshotInFlight: Promise<AuthSecureSessionSnapshot> | null = null;

const getSnapshot = () =>
  snapshotInFlight ??= ipcRenderer.invoke(
    AUTH_SECURE_SESSION_IPC_CHANNELS.getSnapshot
  );
const invalidateSnapshot = () => {
  snapshotInFlight = null;
};
```

`get` 和 `getRecentCredentials` 分别投影同一个快照；`set`、`clear`、`setRecentCredentials` 仅在成功后失效。

- [ ] **步骤 4：串行验证并提交**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/main/auth/__test__/registerAuthSecureSessionIpc.test.ts src/preload/auth/__test__/authSecureSessionStore.test.ts
git add src/shared/auth/secureSession.ts src/main/auth/registerAuthSecureSessionIpc.ts src/preload/auth/session/authSecureSessionStore.ts src/main/auth/__test__/registerAuthSecureSessionIpc.test.ts src/preload/auth/__test__/authSecureSessionStore.test.ts
git commit -m "fix(auth): 合并启动期钥匙串读取"
```

预期：PASS。

## 任务 2：显式 macOS STT 高频诊断开关

**文件：**
- 创建：`src/main/stt/macosSttDiagnostic.ts`
- 创建：`src/main/stt/__test__/macosSttDiagnostic.test.ts`
- 修改：`src/main/stt/registerMacSpeechSttIpc.ts`
- 修改：`src/main/stt/macSpeech/nativeAdapter.ts`
- 修改：`src/renderer/facade/stt/sttEventNormalizer.ts`
- 修改：`src/renderer/facade/preload/mappers/preloadInterviewFacade.events.ts`
- 修改：`src/renderer/application/domain/coordinator/handlers/interviewPendingQuestion.ts`
- 测试：上述调用点的既有测试文件。

- [ ] **步骤 1：编写失败测试**

```ts
it.each([
  [undefined, false],
  ['0', false],
  ['true', false],
  ['1', true],
])('enables diagnostics only for %s', (value, expected) => {
  process.env.MACOS_STT_DIAGNOSTIC = value;
  expect(isMacosSttDiagnosticEnabled()).toBe(expected);
});
```

在 Main、Renderer 既有测试中补断言：开关关闭时 mock logger 没有 `[stt:macos:diag]`；开关为 `'1'` 时有对应日志，且 metadata 不含 `text`。

- [ ] **步骤 2：串行确认失败**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/main/stt/__test__/macosSttDiagnostic.test.ts
```

预期：FAIL，模块不存在。

- [ ] **步骤 3：实现最小开关**

```ts
/** 中文注释：只允许显式环境变量开启高频、脱敏的 macOS STT 分段诊断。 */
export const isMacosSttDiagnosticEnabled = (): boolean =>
  process.env.MACOS_STT_DIAGNOSTIC === '1';
```

五个日志点都使用：

```ts
if (isMacosSttDiagnosticEnabled()) {
  logger.debug('[stt:macos:diag] ...', metadata);
}
```

Renderer 从既有安全运行时环境入口取得同一布尔值，禁止 UI/业务层直接读取环境变量。

- [ ] **步骤 4：串行验证并提交**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/main/stt/__test__/macosSttDiagnostic.test.ts src/main/stt/__test__/registerMacSpeechSttIpc.test.ts src/main/stt/macSpeech/__test__/nativeAdapter.test.ts src/renderer/facade/__test__/sttEventNormalizer.test.ts src/renderer/facade/preload/mappers/__test__/preloadInterviewFacade.events.test.ts src/renderer/application/domain/coordinator/__test__/interviewPendingQuestion.test.ts
git add src/main/stt src/renderer/facade/stt/sttEventNormalizer.ts src/renderer/facade/preload/mappers/preloadInterviewFacade.events.ts src/renderer/application/domain/coordinator/handlers/interviewPendingQuestion.ts src/renderer/application/domain/coordinator/__test__/interviewPendingQuestion.test.ts
git commit -m "fix(macos-stt): 显式启用高频诊断"
```

预期：PASS。

## 任务 3：阶段化整轮进度与串行取消语义

**文件：**
- 修改：`src/renderer/application/types/InterviewReplayTypes.ts`
- 修改：`src/renderer/application/domain/replay/core/read/interviewReplayState.ts`
- 修改：`src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts`
- 测试：`src/renderer/application/domain/replay/__test__/InterviewReplayService.review.test.ts`
- 测试：`src/renderer/application/domain/replay/review/__test__/ReviewBatchRunner.test.ts`

- [ ] **步骤 1：编写阶段和取消失败测试**

让两张卡的生成器可控 resolve，断言第一张完成后和汇总开始前的状态：

```ts
expect(service.getViewState().reviewProgress).toEqual({
  phase: 'reviewing_cards',
  completed: 1,
  total: 2,
  currentCardIndex: 2,
});
expect(service.getViewState().reviewProgress).toEqual({
  phase: 'generating_session',
  completed: 2,
  total: 2,
});
```

第一个卡片执行中调用 `service.cancelReviewGeneration()`，断言第二张和整轮生成器未调用，第一张已经写入的结果保留。

- [ ] **步骤 2：串行确认失败**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/application/domain/replay/__test__/InterviewReplayService.review.test.ts src/renderer/application/domain/replay/review/__test__/ReviewBatchRunner.test.ts
```

预期：FAIL，旧进度对象没有 `phase` 或汇总前不切换阶段。

- [ ] **步骤 3：实现最小进度类型和状态更新**

```ts
/** 中文注释：整轮批处理的可见阶段；UI 仅据此展示，不推断业务执行顺序。 */
export type SessionReviewProgressPhase =
  | 'reviewing_cards'
  | 'generating_session';

/** 中文注释：已成功完成的卡片进度；currentCardIndex 是当前执行卡片的一基序号。 */
export type SessionReviewProgress = {
  phase: SessionReviewProgressPhase;
  completed: number;
  total: number;
  currentCardIndex?: number;
};
```

初始化为 `reviewing_cards`；逐卡开始/完成更新索引和已完成数；调用 session generator 前设置：

```ts
{ phase: 'generating_session', completed: total, total }
```

保留 `ReviewBatchRunner` 的串行 `await` 和 `shouldStop`；不增加并发和回滚。

- [ ] **步骤 4：串行验证并提交**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/application/domain/replay/__test__/InterviewReplayService.review.test.ts src/renderer/application/domain/replay/review/__test__/ReviewBatchRunner.test.ts
git add src/renderer/application/types/InterviewReplayTypes.ts src/renderer/application/domain/replay/core/read/interviewReplayState.ts src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts src/renderer/application/domain/replay/__test__/InterviewReplayService.review.test.ts src/renderer/application/domain/replay/review/__test__/ReviewBatchRunner.test.ts
git commit -m "feat(replay): 暴露整轮复盘阶段进度"
```

预期：PASS。

## 任务 4：B 方案进度遮罩、i18n、UI 测试与 Storybook

**文件：**
- 创建：`src/renderer/features/interview/ui/replayReview/SessionReviewProgressOverlay.tsx`
- 创建：`src/renderer/features/interview/ui/replayReview/__test__/SessionReviewProgressOverlay.test.tsx`
- 修改：`src/renderer/features/interview/ui/replayReview/replayReviewText.ts`
- 修改：`src/renderer/features/interview/ui/InterviewReplayDetail.tsx`
- 修改：`src/renderer/features/interview/ui/__test__/InterviewReplayDetail.reviewSections.test.tsx`
- 修改：`src/renderer/features/interview/ui/__storybooks__/InterviewReplayDetail.stories.tsx`

### File Size and Split Recommendation

`InterviewReplayDetail.tsx` 已有 624 行，不能加入遮罩 JSX、进度判断和文案逻辑。新建
`SessionReviewProgressOverlay.tsx`，公共入口只接收 `mode`、`progress`、`onCancel`；
Detail 只组合它。

- [ ] **步骤 1：编写遮罩失败测试**

```tsx
expect(container.querySelector('[data-session-review-progress-overlay]')).toBeTruthy();
expect(container.textContent).toContain('正在补齐本轮复盘');
expect(container.textContent).toContain('1 / 3');
expect(container.querySelector('[role="status"]')).toHaveAttribute('aria-live', 'polite');
```

另一例输入 `mode: 'interviewer'` 和 `phase: 'generating_session'`，断言“正在汇总本轮评分”，点击“取消处理”后 `onCancel` 被调用一次。

- [ ] **步骤 2：串行确认失败**

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/features/interview/ui/replayReview/__test__/SessionReviewProgressOverlay.test.tsx
```

预期：FAIL，组件不存在。

- [ ] **步骤 3：实现展示组件与本地化文案**

接口：

```ts
export interface SessionReviewProgressOverlayProps {
  mode: 'interviewee' | 'interviewer';
  progress: SessionReviewProgress;
  onCancel: () => void;
}
```

根节点使用 `data-session-review-progress-overlay`、半透明拦截层、`role="status"`、`aria-live="polite"`。进度宽度：

```ts
const percent = progress.total > 0
  ? Math.round((progress.completed / progress.total) * 100)
  : 0;
```

文案新增至 `replayReviewText.ts` 的中英文映射，禁止 JSX 拼接字符串。

- [ ] **步骤 4：编写 Detail 集成失败测试并组合遮罩**

测试输入：

```tsx
reviewStatus: 'generating',
reviewProgress: {
  phase: 'reviewing_cards',
  completed: 1,
  total: 3,
  currentCardIndex: 2,
}
```

断言遮罩存在、点击“取消处理”会调用 `onCancelReviewGeneration`。实现只传递模式、进度和回调；遮罩存在时禁用已有生成动作并截获详情区指针操作。

- [ ] **步骤 5：增加 Storybook 状态并串行验证**

添加 `CompletingCardReviews`、`GeneratingSessionReview`、`ReviewFailed` 三个 Storybook 状态。

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/features/interview/ui/replayReview/__test__/SessionReviewProgressOverlay.test.tsx src/renderer/features/interview/ui/__test__/InterviewReplayDetail.reviewSections.test.tsx
pnpm test:storybook -- --maxWorkers=1 --no-file-parallelism src/renderer/features/interview/ui/__storybooks__/InterviewReplayDetail.stories.tsx
git add src/renderer/features/interview/ui/replayReview src/renderer/features/interview/ui/InterviewReplayDetail.tsx src/renderer/features/interview/ui/__test__/InterviewReplayDetail.reviewSections.test.tsx src/renderer/features/interview/ui/__storybooks__/InterviewReplayDetail.stories.tsx
git commit -m "feat(replay): 显示整轮复盘处理进度"
```

预期：PASS。

## 任务 5：最终串行验证与记录

**文件：**
- 修改：`docs/stt/MACOS_SPEECH_NATIVE_MIGRATION_VALIDATION_LOG.md`

- [ ] **步骤 1：顺序运行质量门禁**

一次只运行一个命令：

```bash
pnpm typecheck
pnpm compile:app
pnpm test -- --maxWorkers=1 --no-file-parallelism
git diff --check
```

预期：每条命令退出码为 0。不得启动应用、`pnpm dev:macos-stt`、录音播放或触发钥匙串/TCC。

- [ ] **步骤 2：更新验证记录**

记录实际测试数量、typecheck 和 build 结果；明确用户手测项：启动只出现一次钥匙串授权、普通 dev 没有高频 STT 诊断、显式三变量命令才产生 ndjson、两种整轮模式显示遮罩并正确取消。

- [ ] **步骤 3：差异检查并提交**

```bash
git diff --check
git status --short
git add docs/stt/MACOS_SPEECH_NATIVE_MIGRATION_VALIDATION_LOG.md
git commit -m "docs: 记录安全存储与复盘进度验证"
```

