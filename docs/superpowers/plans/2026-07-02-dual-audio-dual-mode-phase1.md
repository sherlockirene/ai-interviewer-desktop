# 双音频双模式阶段 1 实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 superpowers:subagent-driven-development（推荐）或 superpowers:executing-plans 逐任务实现此计划。步骤使用复选框（`- [ ]`）语法来跟踪进度。

**目标：** 建立双模式音频语义路由和中性捕获草稿，让面试官模式能把 remote STT 候选人回答写入当前卡，同时为 local 音频绑定建立可测试的数据边界。

**架构：** 阶段 1 只做基础设施：新增 `InterviewMode`、`AudioSemanticRole`、`CaptureDraft`、模式路由和音频绑定 metadata 工具。面试者模式继续走现有 QA 链路；面试官模式提交候选人回答只持久化到当前卡并预留后续评分入口，不在本阶段实现评分 AI 和下一题草稿 UI。

**技术栈：** TypeScript、React、Vitest、Testing Library、Electron renderer application/replay 分层、现有 `InterviewReplayService` 和 replay overlay action。

---

## 文件结构

### 新增文件

- `src/renderer/application/domain/interviewMode/interviewModeTypes.ts`
  - 定义 `InterviewMode`、`AudioParty`、`AudioSemanticRole`、`CaptureDraftKind`、`CaptureDraft` 等核心类型。
  - 所有公开字段必须有中文注释。

- `src/renderer/application/domain/interviewMode/interviewModeRouting.ts`
  - 纯函数：根据模式和音频来源解析语义角色、草稿类型和默认提交策略。

- `src/renderer/application/domain/interviewMode/__test__/interviewModeRouting.test.ts`
  - 覆盖模式路由、unknown fallback、防止复用上一轮模式。

- `src/renderer/application/domain/interviewMode/captureDraftInput.ts`
  - 纯函数：从 STT final text、模式、party 构建 `CaptureDraft`。

- `src/renderer/application/domain/interviewMode/__test__/captureDraftInput.test.ts`
  - 覆盖 remote question / remote candidate answer / local 不进入 realtime draft。

- `src/renderer/application/domain/replay/audioBindings.ts`
  - 纯函数：构建、合并、读取 `metadata.audioBindings`。

- `src/renderer/application/domain/replay/__test__/audioBindings.test.ts`
  - 覆盖两种模式下 local audio 绑定、unbound、字段完整性。

### 修改文件

- `src/renderer/application/types/InterviewApplicationTypes.ts`
  - 增加 `interviewMode?: InterviewMode`、`captureDraft?: CaptureDraft`、新 action 类型。
  - 保留 `pendingQuestion` 兼容现有 UI。

- `src/renderer/application/domain/coordinator/handlers/interviewPendingQuestion.ts`
  - 在兼容期保留 pending question 行为。
  - 不在这里新增面试官提交业务，避免继续扩大“问题”语义。

- `src/renderer/features/replay/actions/replayOverlayParser.ts`
  - 解析新增 action：`SET_CAPTURE_DRAFT`、`DISMISS_CAPTURE_DRAFT`、`SUBMIT_CAPTURE_DRAFT`、`SET_INTERVIEW_MODE`。

- `src/renderer/features/replay/actions/replayOverlayDispatcher.ts`
  - 处理简单 capture draft 状态动作。

- `src/renderer/features/replay/actions/actionExecutors.ts`
  - 新增提交 capture draft 的执行器：
    - 面试者模式：创建问题卡并返回需要 QA 的问题输入。
    - 面试官模式：写入当前卡 `candidateAnswerText`。

- `src/renderer/features/replay/actions/replayOverlayActions.ts`
  - 将 `SUBMIT_CAPTURE_DRAFT` 接入 action 流。
  - 面试官模式不得调用现有 `GenerateAnswerUseCase` QA 链路。

- `src/renderer/features/replay/hooks/useInterviewReplayState.ts`
  - 增加 `interviewMode` 和 `captureDraft` 本地状态。
  - 暴露 mode/draft 相关 callbacks。

- `src/renderer/features/replay/model/replayOverlayViewModel.ts`
  - 将 mode/draft 映射到 `InterviewViewState`。
  - 兼容旧 `pendingQuestion` UI。

- `src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts`
  - 扩展现有 `updateCandidateAnswer` source 参数，默认保持 `manual`。
  - 不改动现有复盘生成逻辑。

### 修改或新增测试

- `src/renderer/features/replay/actions/__test__/replayOverlayActions.captureDraft.test.ts`
- `src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.captureDraft.test.tsx`
- `src/renderer/features/replay/model/__test__/replayOverlayViewModel.captureDraft.test.ts`
- `src/renderer/application/domain/replay/__test__/InterviewReplayService.captureDraft.test.ts`
- `src/renderer/features/interview/ui/pendingQuestionPanel/__storybooks__/PendingQuestionPanel.stories.tsx`

---

## 任务 1：新增模式路由纯函数

**文件：**
- 创建：`src/renderer/application/domain/interviewMode/interviewModeTypes.ts`
- 创建：`src/renderer/application/domain/interviewMode/interviewModeRouting.ts`
- 创建：`src/renderer/application/domain/interviewMode/__test__/interviewModeRouting.test.ts`

- [ ] **步骤 1：编写失败测试**

在 `src/renderer/application/domain/interviewMode/__test__/interviewModeRouting.test.ts` 写入：

```ts
import { describe, expect, it } from 'vitest';
import {
  resolveAudioSemanticRole,
  resolveRemoteCaptureDraftKind,
  resolveSafeInterviewMode,
} from '../interviewModeRouting';

describe('interviewModeRouting', () => {
  it('maps interviewee audio parties to question and candidate answer roles', () => {
    expect(resolveAudioSemanticRole('interviewee', 'remote')).toBe(
      'question_source'
    );
    expect(resolveAudioSemanticRole('interviewee', 'local')).toBe(
      'candidate_answer_source'
    );
  });

  it('maps interviewer audio parties to candidate answer and question roles', () => {
    expect(resolveAudioSemanticRole('interviewer', 'remote')).toBe(
      'candidate_answer_source'
    );
    expect(resolveAudioSemanticRole('interviewer', 'local')).toBe(
      'question_source'
    );
  });

  it('derives remote capture draft kind from mode', () => {
    expect(resolveRemoteCaptureDraftKind('interviewee')).toBe('question');
    expect(resolveRemoteCaptureDraftKind('interviewer')).toBe(
      'candidate_answer'
    );
  });

  it('falls back to interviewee for invalid mode values', () => {
    expect(resolveSafeInterviewMode('interviewer')).toBe('interviewer');
    expect(resolveSafeInterviewMode('')).toBe('interviewee');
    expect(resolveSafeInterviewMode('legacy')).toBe('interviewee');
    expect(resolveSafeInterviewMode(undefined)).toBe('interviewee');
  });
});
```

- [ ] **步骤 2：运行测试验证失败**

运行：

```bash
pnpm exec vitest --run src/renderer/application/domain/interviewMode/__test__/interviewModeRouting.test.ts
```

预期：FAIL，报错包含找不到 `../interviewModeRouting` 或导出函数不存在。

- [ ] **步骤 3：编写最少实现代码**

创建 `src/renderer/application/domain/interviewMode/interviewModeTypes.ts`：

```ts
// Interview mode shared domain types.

/** 面试运行模式；决定 remote/local 音频进入哪条业务链路。 */
export type InterviewMode = 'interviewee' | 'interviewer';

/** 音频物理来源；remote 表示会议对方声音，local 表示本机麦克风声音。 */
export type AudioParty = 'remote' | 'local';

/** 音频业务语义；用于决定音频或转写文本绑定到问题还是候选人回答。 */
export type AudioSemanticRole =
  | 'question_source'
  | 'candidate_answer_source';

/** 实时捕获草稿的业务类型；remote STT 根据模式映射为问题或候选人回答。 */
export type CaptureDraftKind = 'question' | 'candidate_answer';
```

创建 `src/renderer/application/domain/interviewMode/interviewModeRouting.ts`：

```ts
// Pure routing helpers for interview mode and audio semantics.

import type {
  AudioParty,
  AudioSemanticRole,
  CaptureDraftKind,
  InterviewMode,
} from './interviewModeTypes';

export const resolveSafeInterviewMode = (
  value: unknown
): InterviewMode => {
  return value === 'interviewer' ? 'interviewer' : 'interviewee';
};

export const resolveAudioSemanticRole = (
  mode: InterviewMode,
  party: AudioParty
): AudioSemanticRole => {
  if (mode === 'interviewer') {
    return party === 'remote' ? 'candidate_answer_source' : 'question_source';
  }
  return party === 'remote' ? 'question_source' : 'candidate_answer_source';
};

export const resolveRemoteCaptureDraftKind = (
  mode: InterviewMode
): CaptureDraftKind => {
  return mode === 'interviewer' ? 'candidate_answer' : 'question';
};
```

- [ ] **步骤 4：运行测试验证通过**

运行：

```bash
pnpm exec vitest --run src/renderer/application/domain/interviewMode/__test__/interviewModeRouting.test.ts
```

预期：PASS。

- [ ] **步骤 5：Commit**

```bash
git add src/renderer/application/domain/interviewMode
git commit -m "feat(dual-audio): 增加面试模式音频路由"
```

---

## 任务 2：新增 CaptureDraft 构造器

**文件：**
- 修改：`src/renderer/application/domain/interviewMode/interviewModeTypes.ts`
- 创建：`src/renderer/application/domain/interviewMode/captureDraftInput.ts`
- 创建：`src/renderer/application/domain/interviewMode/__test__/captureDraftInput.test.ts`

- [ ] **步骤 1：编写失败测试**

创建 `src/renderer/application/domain/interviewMode/__test__/captureDraftInput.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import { buildRemoteCaptureDraft } from '../captureDraftInput';

describe('buildRemoteCaptureDraft', () => {
  it('builds a question draft in interviewee mode', () => {
    const draft = buildRemoteCaptureDraft({
      mode: 'interviewee',
      text: 'Explain React memo.',
      now: 100,
      createId: () => 'draft-1',
    });

    expect(draft).toMatchObject({
      id: 'draft-1',
      kind: 'question',
      text: 'Explain React memo.',
      source: 'stt',
      audioParty: 'remote',
      semanticRole: 'question_source',
      createdAt: 100,
      updatedAt: 100,
    });
  });

  it('builds a candidate answer draft in interviewer mode', () => {
    const draft = buildRemoteCaptureDraft({
      mode: 'interviewer',
      text: 'I would use memoization for expensive computation.',
      targetCardId: 'card-1',
      now: 200,
      createId: () => 'draft-2',
    });

    expect(draft).toMatchObject({
      id: 'draft-2',
      kind: 'candidate_answer',
      text: 'I would use memoization for expensive computation.',
      targetCardId: 'card-1',
      semanticRole: 'candidate_answer_source',
    });
  });

  it('returns undefined for blank remote text', () => {
    expect(
      buildRemoteCaptureDraft({
        mode: 'interviewer',
        text: '   ',
        now: 1,
        createId: () => 'draft-empty',
      })
    ).toBeUndefined();
  });
});
```

- [ ] **步骤 2：运行测试验证失败**

运行：

```bash
pnpm exec vitest --run src/renderer/application/domain/interviewMode/__test__/captureDraftInput.test.ts
```

预期：FAIL，报错包含找不到 `../captureDraftInput` 或 `CaptureDraft` 字段不存在。

- [ ] **步骤 3：编写最少实现代码**

扩展 `interviewModeTypes.ts`：

```ts
/** 实时 STT 形成的中性草稿；提交时由模式路由决定写入问题或候选人回答。 */
export type CaptureDraft = {
  /** 草稿 ID；用于 UI 状态和防重入。 */
  id: string;
  /** 草稿业务类型；question 创建问题卡，candidate_answer 写入候选人回答。 */
  kind: CaptureDraftKind;
  /** 草稿文本；来自 remote STT 或用户编辑。 */
  text: string;
  /** 草稿来源；stt 表示语音识别，user 表示用户手动输入或编辑。 */
  source: 'stt' | 'user';
  /** 草稿对应的音频物理来源；阶段 1 只允许 remote 进入实时草稿。 */
  audioParty: AudioParty;
  /** 草稿对应的业务语义。 */
  semanticRole: AudioSemanticRole;
  /** 目标卡片 ID；面试官模式提交候选人回答时必须存在。 */
  targetCardId?: string;
  /** 草稿创建时间。 */
  createdAt: number;
  /** 草稿最后更新时间。 */
  updatedAt: number;
};
```

创建 `captureDraftInput.ts`：

```ts
// Capture draft builders for realtime remote STT text.

import type { CaptureDraft, InterviewMode } from './interviewModeTypes';
import {
  resolveAudioSemanticRole,
  resolveRemoteCaptureDraftKind,
} from './interviewModeRouting';

type BuildRemoteCaptureDraftInput = {
  mode: InterviewMode;
  text: string;
  targetCardId?: string;
  now?: number;
  createId?: () => string;
};

const defaultCreateId = (): string => `draft_${Date.now()}`;

export const buildRemoteCaptureDraft = (
  input: BuildRemoteCaptureDraftInput
): CaptureDraft | undefined => {
  const text = input.text.trim();
  if (!text) {
    return undefined;
  }
  const timestamp = input.now ?? Date.now();
  return {
    id: (input.createId ?? defaultCreateId)(),
    kind: resolveRemoteCaptureDraftKind(input.mode),
    text,
    source: 'stt',
    audioParty: 'remote',
    semanticRole: resolveAudioSemanticRole(input.mode, 'remote'),
    ...(input.targetCardId ? { targetCardId: input.targetCardId } : {}),
    createdAt: timestamp,
    updatedAt: timestamp,
  };
};
```

- [ ] **步骤 4：运行测试验证通过**

运行：

```bash
pnpm exec vitest --run src/renderer/application/domain/interviewMode/__test__/captureDraftInput.test.ts src/renderer/application/domain/interviewMode/__test__/interviewModeRouting.test.ts
```

预期：PASS。

- [ ] **步骤 5：Commit**

```bash
git add src/renderer/application/domain/interviewMode
git commit -m "feat(dual-audio): 增加远端捕获草稿模型"
```

---

## 任务 3：扩展应用类型和 action 解析

**文件：**
- 修改：`src/renderer/application/types/InterviewApplicationTypes.ts`
- 修改：`src/renderer/features/replay/actions/replayOverlayParser.ts`
- 修改：`src/renderer/features/replay/actions/__test__/replayOverlayDispatcher.test.ts`
- 修改：`src/renderer/features/replay/actions/replayOverlayDispatcher.ts`

- [ ] **步骤 1：编写失败测试**

在 `src/renderer/features/replay/actions/__test__/replayOverlayDispatcher.test.ts` 增加：

```ts
it('stores and dismisses capture draft through simple dispatcher', () => {
  const setCaptureDraft = vi.fn();
  const draft = {
    id: 'draft-1',
    kind: 'candidate_answer' as const,
    text: '候选人回答',
    source: 'stt' as const,
    audioParty: 'remote' as const,
    semanticRole: 'candidate_answer_source' as const,
    targetCardId: 'card-1',
    createdAt: 1,
    updatedAt: 1,
  };

  expect(
    dispatchReplayOverlaySimpleAction({
      action: { type: 'SET_CAPTURE_DRAFT', draft },
      viewState: createViewState(),
      activeCardId: 'card-1',
      setActiveCardId: vi.fn(),
      setPendingQuestion: vi.fn(),
      setCaptureDraft,
      clearSttAppendContext: vi.fn(),
      resetAiStateForCard: vi.fn(),
      setErrorStatus: vi.fn(),
      setErrorStatusForCard: vi.fn(),
    })
  ).toBe(true);
  expect(setCaptureDraft).toHaveBeenCalledWith(draft);

  expect(
    dispatchReplayOverlaySimpleAction({
      action: { type: 'DISMISS_CAPTURE_DRAFT' },
      viewState: createViewState(),
      activeCardId: 'card-1',
      setActiveCardId: vi.fn(),
      setPendingQuestion: vi.fn(),
      setCaptureDraft,
      clearSttAppendContext: vi.fn(),
      resetAiStateForCard: vi.fn(),
      setErrorStatus: vi.fn(),
      setErrorStatusForCard: vi.fn(),
    })
  ).toBe(true);
  expect(setCaptureDraft).toHaveBeenCalledWith(undefined);
});
```

如果 `createViewState` 是本文件已有 helper，复用它；如果参数类型不匹配，先让测试暴露缺失的 `setCaptureDraft` 类型。

- [ ] **步骤 2：运行测试验证失败**

运行：

```bash
pnpm exec vitest --run src/renderer/features/replay/actions/__test__/replayOverlayDispatcher.test.ts
```

预期：FAIL，报错包含 action 类型不存在或 `setCaptureDraft` 参数不存在。

- [ ] **步骤 3：编写最少实现代码**

在 `InterviewApplicationTypes.ts` 引入类型：

```ts
import type {
  CaptureDraft,
  InterviewMode,
} from '../domain/interviewMode/interviewModeTypes';
```

给 `InterviewViewState` 增加：

```ts
  /** 当前面试模式；默认 interviewee，决定音频语义和提交行为。 */
  interviewMode?: InterviewMode;
  /** remote STT 形成的中性待提交草稿；兼容期可映射为 pendingQuestion。 */
  captureDraft?: CaptureDraft;
```

给 `InterviewUserAction` 增加：

```ts
  | {
      type: 'SET_INTERVIEW_MODE';
      /** 目标面试模式；切换时不得复用上一模式的草稿语义。 */
      mode: InterviewMode;
    }
  | {
      type: 'SET_CAPTURE_DRAFT';
      /** remote STT 或用户编辑形成的中性捕获草稿。 */
      draft: CaptureDraft;
    }
  | { type: 'DISMISS_CAPTURE_DRAFT' }
  | {
      type: 'SUBMIT_CAPTURE_DRAFT';
      /** 需要提交的草稿；缺失时由 action 层读取当前草稿状态。 */
      draft?: CaptureDraft;
    }
```

扩展 `ReplayOverlaySimpleActionContext`：

```ts
  setCaptureDraft?: (value: CaptureDraft | undefined) => void;
```

在 `dispatchReplayOverlaySimpleAction` switch 中增加：

```ts
    case 'SET_CAPTURE_DRAFT':
      input.setCaptureDraft?.(action.draft);
      return true;
    case 'DISMISS_CAPTURE_DRAFT':
      input.setCaptureDraft?.(undefined);
      return true;
```

如果 `replayOverlayParser.ts` 对 action kind 做穷尽判断，添加新增 action 类型并归入 simple 或 business action。

- [ ] **步骤 4：运行测试验证通过**

运行：

```bash
pnpm exec vitest --run src/renderer/features/replay/actions/__test__/replayOverlayDispatcher.test.ts
pnpm run typecheck
```

预期：测试 PASS，typecheck PASS。

- [ ] **步骤 5：Commit**

```bash
git add src/renderer/application/types/InterviewApplicationTypes.ts src/renderer/features/replay/actions/replayOverlayParser.ts src/renderer/features/replay/actions/replayOverlayDispatcher.ts src/renderer/features/replay/actions/__test__/replayOverlayDispatcher.test.ts
git commit -m "feat(dual-audio): 接入捕获草稿动作类型"
```

---

## 任务 4：提交 CaptureDraft 的 action 执行器

**文件：**
- 修改：`src/renderer/features/replay/actions/actionExecutors.ts`
- 创建：`src/renderer/features/replay/actions/__test__/actionExecutors.captureDraft.test.ts`

- [ ] **步骤 1：编写失败测试**

创建 `src/renderer/features/replay/actions/__test__/actionExecutors.captureDraft.test.ts`：

```ts
import { describe, expect, it, vi } from 'vitest';
import { executeReplaySubmitCaptureDraft } from '../actionExecutors';

const createQuestionDraft = () => ({
  id: 'draft-q',
  kind: 'question' as const,
  text: '解释 useMemo',
  source: 'stt' as const,
  audioParty: 'remote' as const,
  semanticRole: 'question_source' as const,
  createdAt: 1,
  updatedAt: 1,
});

const createAnswerDraft = () => ({
  id: 'draft-a',
  kind: 'candidate_answer' as const,
  text: '我会缓存昂贵计算结果',
  source: 'stt' as const,
  audioParty: 'remote' as const,
  semanticRole: 'candidate_answer_source' as const,
  targetCardId: 'card-1',
  createdAt: 2,
  updatedAt: 2,
});

describe('executeReplaySubmitCaptureDraft', () => {
  it('creates a question card for interviewee question drafts', async () => {
    const replayService = {
      createCard: vi.fn().mockResolvedValue({ cardId: 'card-new' }),
      updateCandidateAnswer: vi.fn(),
    };
    const setActiveCardId = vi.fn();
    const setCaptureDraft = vi.fn();

    const result = await executeReplaySubmitCaptureDraft({
      mode: 'interviewee',
      replayService: replayService as never,
      sessionId: 'session-1',
      activeCardId: null,
      draft: createQuestionDraft(),
      setActiveCardId,
      setCaptureDraft,
    });

    expect(replayService.createCard).toHaveBeenCalledWith(
      'session-1',
      '解释 useMemo'
    );
    expect(replayService.updateCandidateAnswer).not.toHaveBeenCalled();
    expect(setActiveCardId).toHaveBeenCalledWith('card-new');
    expect(setCaptureDraft).toHaveBeenCalledWith(undefined);
    expect(result).toEqual({
      kind: 'question_created',
      cardId: 'card-new',
      question: '解释 useMemo',
    });
  });

  it('writes candidate answer to active card for interviewer answer drafts', async () => {
    const replayService = {
      createCard: vi.fn(),
      updateCandidateAnswer: vi.fn().mockResolvedValue(undefined),
    };
    const setCaptureDraft = vi.fn();

    const result = await executeReplaySubmitCaptureDraft({
      mode: 'interviewer',
      replayService: replayService as never,
      sessionId: 'session-1',
      activeCardId: 'card-1',
      draft: createAnswerDraft(),
      setActiveCardId: vi.fn(),
      setCaptureDraft,
    });

    expect(replayService.updateCandidateAnswer).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      '我会缓存昂贵计算结果',
      'capture_draft'
    );
    expect(replayService.createCard).not.toHaveBeenCalled();
    expect(setCaptureDraft).toHaveBeenCalledWith(undefined);
    expect(result).toEqual({
      kind: 'candidate_answer_saved',
      cardId: 'card-1',
    });
  });

  it('keeps interviewer answer draft when active card is missing', async () => {
    const replayService = {
      createCard: vi.fn(),
      updateCandidateAnswer: vi.fn(),
    };
    const draft = createAnswerDraft();

    const result = await executeReplaySubmitCaptureDraft({
      mode: 'interviewer',
      replayService: replayService as never,
      sessionId: 'session-1',
      activeCardId: null,
      draft,
      setActiveCardId: vi.fn(),
      setCaptureDraft: vi.fn(),
    });

    expect(replayService.updateCandidateAnswer).not.toHaveBeenCalled();
    expect(replayService.createCard).not.toHaveBeenCalled();
    expect(result).toEqual({
      kind: 'missing_active_card',
      draft,
    });
  });
});
```

- [ ] **步骤 2：运行测试验证失败**

运行：

```bash
pnpm exec vitest --run src/renderer/features/replay/actions/__test__/actionExecutors.captureDraft.test.ts
```

预期：FAIL，报错包含 `executeReplaySubmitCaptureDraft` 未导出。

- [ ] **步骤 3：编写最少实现代码**

在 `actionExecutors.ts` 增加：

```ts
import type {
  CaptureDraft,
  InterviewMode,
} from 'renderer/application/domain/interviewMode/interviewModeTypes';

type CaptureDraftReplayService = Pick<InterviewReplayService, 'createCard'> & {
  updateCandidateAnswer: (
    interviewId: string,
    cardId: string,
    text: string,
    source?: 'manual' | 'capture_draft'
  ) => Promise<void>;
};

export type SubmitCaptureDraftResult =
  | { kind: 'question_created'; cardId: string; question: string }
  | { kind: 'candidate_answer_saved'; cardId: string }
  | { kind: 'missing_active_card'; draft: CaptureDraft }
  | { kind: 'empty_draft' };

export const executeReplaySubmitCaptureDraft = async (input: {
  mode: InterviewMode;
  replayService: CaptureDraftReplayService;
  sessionId: string;
  activeCardId: string | null;
  draft: CaptureDraft | undefined;
  setActiveCardId: (value: string | null) => void;
  setCaptureDraft: (value: CaptureDraft | undefined) => void;
}): Promise<SubmitCaptureDraftResult> => {
  const text = input.draft?.text.trim() ?? '';
  if (!input.draft || !text) {
    input.setCaptureDraft(undefined);
    return { kind: 'empty_draft' };
  }

  if (input.mode === 'interviewer') {
    const cardId = input.activeCardId ?? input.draft.targetCardId;
    if (!cardId) {
      return { kind: 'missing_active_card', draft: input.draft };
    }
    await input.replayService.updateCandidateAnswer(
      input.sessionId,
      cardId,
      text,
      'capture_draft'
    );
    input.setCaptureDraft(undefined);
    return { kind: 'candidate_answer_saved', cardId };
  }

  const created = await input.replayService.createCard(input.sessionId, text);
  if (created) {
    input.setActiveCardId(created.cardId);
    input.setCaptureDraft(undefined);
    return {
      kind: 'question_created',
      cardId: created.cardId,
      question: text,
    };
  }
  return { kind: 'empty_draft' };
};
```

- [ ] **步骤 4：运行测试验证通过或定位签名失败**

运行：

```bash
pnpm exec vitest --run src/renderer/features/replay/actions/__test__/actionExecutors.captureDraft.test.ts
```

预期：PASS。执行器通过窄接口接收可选 source，真实 service 的持久化语义在任务 5 补齐。

- [ ] **步骤 5：Commit**

```bash
git add src/renderer/features/replay/actions/actionExecutors.ts src/renderer/features/replay/actions/__test__/actionExecutors.captureDraft.test.ts
git commit -m "feat(dual-audio): 增加草稿提交执行器"
```

---

## 任务 5：扩展候选人回答来源持久化

**文件：**
- 修改：`src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts`
- 创建：`src/renderer/application/domain/replay/__test__/InterviewReplayService.captureDraft.test.ts`
- 修改：`src/renderer/application/domain/replay/__test__/InterviewReplayService.review.test.ts`

- [ ] **步骤 1：编写失败测试**

创建 `InterviewReplayService.captureDraft.test.ts`：

```ts
import { describe, expect, it, vi } from 'vitest';
import { InterviewReplayService } from '../core/facade/InterviewReplayService';
import type { InterviewReplayFacade } from 'renderer/facade/domain/InterviewReplayFacade';

const createReplayFacadeMock = (): InterviewReplayFacade => ({
  listSessions: vi.fn().mockResolvedValue([]),
  countSessions: vi.fn().mockResolvedValue(0),
  getSession: vi.fn().mockResolvedValue(null),
  upsertSession: vi.fn(),
  updateSession: vi.fn(),
  deleteSession: vi.fn(),
  listCardsLite: vi.fn().mockResolvedValue([]),
  listFullCardsForExport: vi.fn().mockResolvedValue([]),
  getCardDetail: vi.fn(),
  upsertCard: vi.fn(),
  updateCard: vi.fn(),
  deleteCard: vi.fn(),
  countCards: vi.fn().mockResolvedValue(0),
});

describe('InterviewReplayService capture draft candidate answer', () => {
  it('persists candidate answer source as capture_draft', async () => {
    const facade = createReplayFacadeMock();
    vi.mocked(facade.updateCard).mockResolvedValue({
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: 'Q',
      createdAt: 1,
      metadata: {
        candidateAnswerText: '候选人回答',
        candidateAnswerSource: 'capture_draft',
      },
    });
    const service = new InterviewReplayService({ facade });

    await service.updateCandidateAnswer(
      'session-1',
      'card-1',
      '候选人回答',
      'capture_draft'
    );

    expect(facade.updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          candidateAnswerText: '候选人回答',
          candidateAnswerSource: 'capture_draft',
          candidateAnswerUpdatedAt: expect.any(Number),
        }),
      })
    );
  });

  it('keeps manual as default candidate answer source', async () => {
    const facade = createReplayFacadeMock();
    vi.mocked(facade.updateCard).mockResolvedValue({
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: 'Q',
      createdAt: 1,
      metadata: {},
    });
    const service = new InterviewReplayService({ facade });

    await service.updateCandidateAnswer('session-1', 'card-1', '手动回答');

    expect(facade.updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          candidateAnswerSource: 'manual',
        }),
      })
    );
  });
});
```

- [ ] **步骤 2：运行测试验证失败**

运行：

```bash
pnpm exec vitest --run src/renderer/application/domain/replay/__test__/InterviewReplayService.captureDraft.test.ts
```

预期：FAIL，报错包含 `updateCandidateAnswer` 参数数量或 source 不匹配。

- [ ] **步骤 3：编写最少实现代码**

在 `InterviewReplayService.updateCandidateAnswer` 签名改为：

```ts
  public async updateCandidateAnswer(
    interviewId: string,
    cardId: string,
    text: string,
    source: 'manual' | 'capture_draft' = 'manual'
  ): Promise<void> {
```

将 metadata 中的来源写入改为：

```ts
      candidateAnswerSource: source,
```

保持 review stale 逻辑不变。

- [ ] **步骤 4：运行测试验证通过**

运行：

```bash
pnpm exec vitest --run src/renderer/application/domain/replay/__test__/InterviewReplayService.captureDraft.test.ts src/renderer/application/domain/replay/__test__/InterviewReplayService.review.test.ts src/renderer/features/replay/actions/__test__/actionExecutors.captureDraft.test.ts
```

预期：PASS。

- [ ] **步骤 5：Commit**

```bash
git add src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts src/renderer/application/domain/replay/__test__/InterviewReplayService.captureDraft.test.ts src/renderer/features/replay/actions/actionExecutors.ts src/renderer/features/replay/actions/__test__/actionExecutors.captureDraft.test.ts
git commit -m "feat(dual-audio): 持久化草稿候选人回答"
```

---

## 任务 6：在 replay overlay action 接入 SUBMIT_CAPTURE_DRAFT

**文件：**
- 修改：`src/renderer/features/replay/actions/replayOverlayActions.ts`
- 创建：`src/renderer/features/replay/actions/__test__/replayOverlayActions.captureDraft.test.ts`

- [ ] **步骤 1：编写失败测试**

创建 `replayOverlayActions.captureDraft.test.ts`：

```ts
import { describe, expect, it, vi } from 'vitest';
import { handleReplayOverlayAction } from '../replayOverlayActions';
import type { InterviewReplayViewState } from 'renderer/application/types/InterviewReplayTypes';

vi.mock('renderer/application/runtime/snapshots/aiProviderSnapshot', () => ({
  getActiveAiProviderIdSnapshot: () => 'openai',
}));

vi.mock('renderer/application/runtime/factories/runtimeHelpers', () => ({
  getWindowLogger: () => ({
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  }),
}));

const createViewState = (): InterviewReplayViewState => ({
  status: 'ready',
  sessions: [],
  selectedSessionId: 'session-1',
  selectedSession: null,
  cards: [
    {
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: '解释 useMemo',
      answerText: '',
      createdAt: 1,
    },
  ],
  cardsStatus: 'ready',
  cardsTotalCount: 1,
  cardsHasMore: false,
  sessionsTotalCount: 0,
  sessionsHasMore: false,
  sessionQuery: '',
  cardQuery: '',
});

const createDraft = () => ({
  id: 'draft-1',
  kind: 'candidate_answer' as const,
  text: '我会缓存昂贵计算结果',
  source: 'stt' as const,
  audioParty: 'remote' as const,
  semanticRole: 'candidate_answer_source' as const,
  targetCardId: 'card-1',
  createdAt: 1,
  updatedAt: 1,
});

describe('handleReplayOverlayAction capture draft', () => {
  it('saves interviewer candidate answer without calling QA generation', async () => {
    const replayService = {
      updateCandidateAnswer: vi.fn().mockResolvedValue(undefined),
      createCard: vi.fn(),
      getViewState: vi.fn(),
    };
    const generateAnswerUseCase = {
      execute: vi.fn(),
    };

    await handleReplayOverlayAction({
      action: { type: 'SUBMIT_CAPTURE_DRAFT', draft: createDraft() },
      viewState: createViewState(),
      activeCardId: 'card-1',
      setActiveCardId: vi.fn(),
      setPendingQuestion: vi.fn(),
      setCaptureDraft: vi.fn(),
      clearSttAppendContext: vi.fn(),
      resetAiStateForCard: vi.fn(),
      setErrorStatus: vi.fn(),
      setErrorStatusForCard: vi.fn(),
      replayService: replayService as never,
      pendingQuestion: undefined,
      captureDraft: createDraft(),
      interviewMode: 'interviewer',
      aiState: { status: 'idle' },
      generateAnswerUseCase: generateAnswerUseCase as never,
    });

    expect(replayService.updateCandidateAnswer).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      '我会缓存昂贵计算结果',
      'capture_draft'
    );
    expect(generateAnswerUseCase.execute).not.toHaveBeenCalled();
    expect(replayService.createCard).not.toHaveBeenCalled();
  });

  it('keeps interviewer draft when active card is missing', async () => {
    const setCaptureDraft = vi.fn();
    const replayService = {
      updateCandidateAnswer: vi.fn(),
      createCard: vi.fn(),
      getViewState: vi.fn(),
    };

    await handleReplayOverlayAction({
      action: { type: 'SUBMIT_CAPTURE_DRAFT', draft: createDraft() },
      viewState: createViewState(),
      activeCardId: null,
      setActiveCardId: vi.fn(),
      setPendingQuestion: vi.fn(),
      setCaptureDraft,
      clearSttAppendContext: vi.fn(),
      resetAiStateForCard: vi.fn(),
      setErrorStatus: vi.fn(),
      setErrorStatusForCard: vi.fn(),
      replayService: replayService as never,
      pendingQuestion: undefined,
      captureDraft: createDraft(),
      interviewMode: 'interviewer',
      aiState: { status: 'idle' },
      generateAnswerUseCase: { execute: vi.fn() } as never,
    });

    expect(replayService.updateCandidateAnswer).not.toHaveBeenCalled();
    expect(setCaptureDraft).not.toHaveBeenCalledWith(undefined);
  });
});
```

- [ ] **步骤 2：运行测试验证失败**

运行：

```bash
pnpm exec vitest --run src/renderer/features/replay/actions/__test__/replayOverlayActions.captureDraft.test.ts
```

预期：FAIL，报错包含 context 缺少 `setCaptureDraft`、`interviewMode` 或 `SUBMIT_CAPTURE_DRAFT` 未处理。

- [ ] **步骤 3：编写最少实现代码**

扩展 `ReplayOverlayActionContext`：

```ts
  interviewMode?: InterviewMode;
  captureDraft?: CaptureDraft;
  setCaptureDraft?: (value: CaptureDraft | undefined) => void;
```

在 imports 中增加类型和执行器：

```ts
import type {
  CaptureDraft,
  InterviewMode,
} from 'renderer/application/domain/interviewMode/interviewModeTypes';
import { resolveSafeInterviewMode } from 'renderer/application/domain/interviewMode/interviewModeRouting';
```

在 switch 中增加：

```ts
    case 'SUBMIT_CAPTURE_DRAFT': {
      if (!sessionId || !setCaptureDraft) {
        return;
      }
      await executeReplaySubmitCaptureDraft({
        mode: resolveSafeInterviewMode(interviewMode),
        replayService,
        sessionId,
        activeCardId,
        draft: action.draft ?? captureDraft,
        setActiveCardId,
        setCaptureDraft,
      });
      return;
    }
```

- [ ] **步骤 4：运行测试验证通过**

运行：

```bash
pnpm exec vitest --run src/renderer/features/replay/actions/__test__/replayOverlayActions.captureDraft.test.ts src/renderer/features/replay/actions/__test__/replayOverlayActions.test.ts
```

预期：PASS。

- [ ] **步骤 5：Commit**

```bash
git add src/renderer/features/replay/actions/replayOverlayActions.ts src/renderer/features/replay/actions/__test__/replayOverlayActions.captureDraft.test.ts
git commit -m "feat(dual-audio): 接入草稿提交动作"
```

---

## 任务 7：在 useInterviewReplayState 持有 mode 和 draft 状态

**文件：**
- 修改：`src/renderer/features/replay/hooks/useInterviewReplayState.ts`
- 创建：`src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.captureDraft.test.tsx`

- [ ] **步骤 1：编写失败测试**

创建 `useInterviewReplayState.captureDraft.test.tsx`：

```ts
// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { InterviewReplayViewState } from 'renderer/application/types/InterviewReplayTypes';
import { useInterviewReplayState } from '../useInterviewReplayState';

const runtimeService = {
  getViewState: vi.fn<() => InterviewReplayViewState>(),
  subscribe: vi.fn((_listener: (value: InterviewReplayViewState) => void) => {
    return () => undefined;
  }),
  loadSessions: vi.fn().mockResolvedValue(undefined),
  selectSession: vi.fn().mockResolvedValue(undefined),
  createSession: vi.fn().mockResolvedValue(null),
  exportSelectedSessionToMemory: vi.fn().mockResolvedValue(undefined),
  setSessionQuery: vi.fn().mockResolvedValue(undefined),
  setCardQuery: vi.fn().mockResolvedValue(undefined),
  updateSession: vi.fn().mockResolvedValue(undefined),
  updateCard: vi.fn().mockResolvedValue(undefined),
  createCard: vi.fn().mockResolvedValue(null),
  deleteSession: vi.fn().mockResolvedValue(true),
  deleteSessions: vi.fn().mockResolvedValue(true),
  cancelAnswer: vi.fn(),
  updateCandidateAnswer: vi.fn().mockResolvedValue(undefined),
  generateCardReview: vi.fn().mockResolvedValue(undefined),
  generateSessionReview: vi.fn().mockResolvedValue(undefined),
  cancelReviewGeneration: vi.fn(),
};

vi.mock('renderer/application/runtime/bootstrap/interviewReplayRuntime', () => ({
  getInterviewReplayRuntime: () => ({
    service: runtimeService,
    ai: {
      aiFacade: { generateAnswerResult: vi.fn(), cancelGenerateAnswer: vi.fn() },
      contextAssembler: { buildContext: vi.fn().mockResolvedValue([]) },
      memoryProvider: {
        search: vi.fn().mockResolvedValue([]),
        loadShortTerm: vi.fn().mockResolvedValue([]),
      },
      getMemoryConfig: vi.fn().mockReturnValue({
        enabled: false,
        topK: 5,
        similarityThreshold: 0.7,
      }),
      getAiRequestTimeoutMs: vi.fn().mockReturnValue(60000),
      getInterviewContext: vi.fn().mockReturnValue({ enabled: false }),
    },
  }),
}));

const createViewState = (): InterviewReplayViewState => ({
  status: 'ready',
  sessions: [],
  selectedSessionId: 'session-1',
  selectedSession: null,
  cards: [],
  cardsTotalCount: 0,
  cardsHasMore: false,
  sessionsTotalCount: 0,
  sessionsHasMore: false,
  cardsStatus: 'ready',
  reviewStatus: 'idle',
  sessionQuery: '',
  cardQuery: '',
});

describe('useInterviewReplayState capture draft state', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    runtimeService.getViewState.mockReturnValue(createViewState());
  });

  it('defaults to interviewee mode and exposes capture draft state', () => {
    const { result } = renderHook(() => useInterviewReplayState(null));

    expect(result.current.interviewMode).toBe('interviewee');
    expect(result.current.captureDraft).toBeUndefined();
  });

  it('clears capture draft when switching mode', () => {
    const { result } = renderHook(() => useInterviewReplayState(null));
    const draft = {
      id: 'draft-1',
      kind: 'question' as const,
      text: '问题',
      source: 'stt' as const,
      audioParty: 'remote' as const,
      semanticRole: 'question_source' as const,
      createdAt: 1,
      updatedAt: 1,
    };

    act(() => {
      result.current.onSetCaptureDraft(draft);
      result.current.onSetInterviewMode('interviewer');
    });

    expect(result.current.interviewMode).toBe('interviewer');
    expect(result.current.captureDraft).toBeUndefined();
  });
});
```

- [ ] **步骤 2：运行测试验证失败**

运行：

```bash
pnpm exec vitest --run src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.captureDraft.test.tsx
```

预期：FAIL，报错包含 `interviewMode`、`captureDraft` 或 callbacks 不存在。

- [ ] **步骤 3：编写最少实现代码**

在 `useInterviewReplayState.ts` 增加状态：

```ts
  const [interviewMode, setInterviewMode] =
    useState<InterviewMode>('interviewee');
  const [captureDraft, setCaptureDraft] = useState<CaptureDraft | undefined>();
```

增加 callbacks：

```ts
  const onSetInterviewMode = useCallback((mode: InterviewMode) => {
    setInterviewMode(mode);
    setCaptureDraft(undefined);
  }, []);

  const onSetCaptureDraft = useCallback((draft: CaptureDraft | undefined) => {
    setCaptureDraft(draft);
  }, []);
```

在返回值中暴露：

```ts
    interviewMode,
    captureDraft,
    onSetInterviewMode,
    onSetCaptureDraft,
```

将 `handleReplayOverlayAction` 调用处传入：

```ts
        interviewMode,
        captureDraft,
        setCaptureDraft,
```

- [ ] **步骤 4：运行测试验证通过**

运行：

```bash
pnpm exec vitest --run src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.captureDraft.test.tsx src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.review.test.tsx
pnpm run typecheck
```

预期：PASS。

- [ ] **步骤 5：Commit**

```bash
git add src/renderer/features/replay/hooks/useInterviewReplayState.ts src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.captureDraft.test.tsx
git commit -m "feat(dual-audio): 管理复盘页模式和草稿状态"
```

---

## 任务 8：将 mode 和 draft 映射到 InterviewViewState

**文件：**
- 修改：`src/renderer/features/replay/model/replayOverlayViewModel.ts`
- 创建：`src/renderer/features/replay/model/__test__/replayOverlayViewModel.captureDraft.test.ts`

- [ ] **步骤 1：编写失败测试**

创建 `replayOverlayViewModel.captureDraft.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import { buildReplayOverlayViewState } from '../replayOverlayViewModel';

const createReplayViewState = () => ({
  status: 'ready' as const,
  sessions: [],
  selectedSessionId: 'session-1',
  selectedSession: null,
  cards: [],
  cardsStatus: 'ready' as const,
  cardsTotalCount: 0,
  cardsHasMore: false,
  sessionsTotalCount: 0,
  sessionsHasMore: false,
  sessionQuery: '',
  cardQuery: '',
});

describe('buildReplayOverlayViewState capture draft', () => {
  it('maps interview mode and capture draft into interview view state', () => {
    const draft = {
      id: 'draft-1',
      kind: 'candidate_answer' as const,
      text: '候选人回答',
      source: 'stt' as const,
      audioParty: 'remote' as const,
      semanticRole: 'candidate_answer_source' as const,
      targetCardId: 'card-1',
      createdAt: 1,
      updatedAt: 1,
    };

    const next = buildReplayOverlayViewState({
      replayViewState: createReplayViewState(),
      activeCardId: 'card-1',
      pendingQuestion: undefined,
      captureDraft: draft,
      interviewMode: 'interviewer',
      aiState: { status: 'idle' },
      errorStatus: null,
    });

    expect(next.interviewMode).toBe('interviewer');
    expect(next.captureDraft).toBe(draft);
  });
});
```

- [ ] **步骤 2：运行测试验证失败**

运行：

```bash
pnpm exec vitest --run src/renderer/features/replay/model/__test__/replayOverlayViewModel.captureDraft.test.ts
```

预期：FAIL，报错包含 `captureDraft` 或 `interviewMode` 参数不存在。

- [ ] **步骤 3：编写最少实现代码**

扩展 `buildReplayOverlayViewState` 参数：

```ts
  captureDraft,
  interviewMode = 'interviewee',
```

参数类型增加：

```ts
  captureDraft: CaptureDraft | undefined;
  interviewMode?: InterviewMode;
```

返回对象增加：

```ts
    interviewMode,
    captureDraft,
```

更新所有调用点，未持有新状态的测试传 `captureDraft: undefined` 或依赖默认值。

- [ ] **步骤 4：运行测试验证通过**

运行：

```bash
pnpm exec vitest --run src/renderer/features/replay/model/__test__/replayOverlayViewModel.captureDraft.test.ts src/renderer/features/replay/model/__test__/replayOverlayViewModel.test.ts
pnpm run typecheck
```

预期：PASS。

- [ ] **步骤 5：Commit**

```bash
git add src/renderer/features/replay/model/replayOverlayViewModel.ts src/renderer/features/replay/model/__test__/replayOverlayViewModel.captureDraft.test.ts
git commit -m "feat(dual-audio): 暴露模式和草稿视图态"
```

---

## 任务 9：新增 audioBindings 纯函数

**文件：**
- 创建：`src/renderer/application/domain/replay/audioBindings.ts`
- 创建：`src/renderer/application/domain/replay/__test__/audioBindings.test.ts`

- [ ] **步骤 1：编写失败测试**

创建 `audioBindings.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import {
  mergeAudioBinding,
  readAudioBindings,
} from '../audioBindings';

const baseSegment = {
  segmentId: 'segment-1',
  audioParty: 'local' as const,
  semanticRole: 'candidate_answer_source' as const,
  durationSec: 12,
  effectiveSpeechSec: 8,
  storageRef: 'audio://segment-1',
  capturedAt: 100,
  boundAt: 120,
  captureConfig: {
    vadEngine: 'silero',
    vadCompactEnabled: true,
    trackProfile: 'sentence_window_commit',
  },
};

describe('audioBindings', () => {
  it('merges candidate answer source binding without dropping existing metadata', () => {
    const metadata = mergeAudioBinding(
      { existing: true },
      'candidateAnswerSource',
      baseSegment
    );

    expect(metadata).toMatchObject({
      existing: true,
      audioBindings: {
        candidateAnswerSource: [baseSegment],
      },
    });
  });

  it('merges question source binding independently', () => {
    const metadata = mergeAudioBinding({}, 'questionSource', {
      ...baseSegment,
      semanticRole: 'question_source',
    });

    expect(readAudioBindings(metadata).questionSource).toHaveLength(1);
    expect(readAudioBindings(metadata).candidateAnswerSource).toEqual([]);
  });
});
```

- [ ] **步骤 2：运行测试验证失败**

运行：

```bash
pnpm exec vitest --run src/renderer/application/domain/replay/__test__/audioBindings.test.ts
```

预期：FAIL，报错包含找不到 `../audioBindings`。

- [ ] **步骤 3：编写最少实现代码**

创建 `audioBindings.ts`：

```ts
// Helpers for storing replay-card audio binding metadata.

import type {
  AudioParty,
  AudioSemanticRole,
} from '../interviewMode/interviewModeTypes';

/** 音频绑定槽位；按业务语义区分问题来源和候选人回答来源。 */
export type AudioBindingSlot = 'questionSource' | 'candidateAnswerSource';

/** 单段已采集音频的持久化引用和统计信息。 */
export type AudioBindingSegment = {
  /** 音频片段 ID；用于去重和恢复。 */
  segmentId: string;
  /** 音频物理来源。 */
  audioParty: AudioParty;
  /** 音频业务语义。 */
  semanticRole: AudioSemanticRole;
  /** 原始片段时长，单位秒。 */
  durationSec: number;
  /** VAD 后有效语音时长，单位秒。 */
  effectiveSpeechSec: number;
  /** 底层音频存储引用。 */
  storageRef: string;
  /** 音频捕获时间。 */
  capturedAt: number;
  /** 音频绑定到卡片的时间。 */
  boundAt: number;
  /** 采集配置摘要；不得包含密钥或完整音频内容。 */
  captureConfig: Record<string, string | number | boolean>;
};

/** 卡片 metadata 中的音频绑定容器。 */
export type CardAudioBindings = {
  /** 问题来源音频片段列表。 */
  questionSource: AudioBindingSegment[];
  /** 候选人回答来源音频片段列表。 */
  candidateAnswerSource: AudioBindingSegment[];
};

const EMPTY_BINDINGS: CardAudioBindings = {
  questionSource: [],
  candidateAnswerSource: [],
};

export const readAudioBindings = (
  metadata: Record<string, unknown> | undefined
): CardAudioBindings => {
  const raw = metadata?.audioBindings;
  if (!raw || typeof raw !== 'object') {
    return { ...EMPTY_BINDINGS };
  }
  const record = raw as Partial<CardAudioBindings>;
  return {
    questionSource: Array.isArray(record.questionSource)
      ? record.questionSource
      : [],
    candidateAnswerSource: Array.isArray(record.candidateAnswerSource)
      ? record.candidateAnswerSource
      : [],
  };
};

export const mergeAudioBinding = (
  metadata: Record<string, unknown> | undefined,
  slot: AudioBindingSlot,
  segment: AudioBindingSegment
): Record<string, unknown> => {
  const bindings = readAudioBindings(metadata);
  return {
    ...(metadata ?? {}),
    audioBindings: {
      ...bindings,
      [slot]: [...bindings[slot], segment],
    },
  };
};
```

- [ ] **步骤 4：运行测试验证通过**

运行：

```bash
pnpm exec vitest --run src/renderer/application/domain/replay/__test__/audioBindings.test.ts
```

预期：PASS。

- [ ] **步骤 5：Commit**

```bash
git add src/renderer/application/domain/replay/audioBindings.ts src/renderer/application/domain/replay/__test__/audioBindings.test.ts
git commit -m "feat(dual-audio): 增加卡片音频绑定元数据工具"
```

---

## 任务 10：UI Storybook 状态补充

**文件：**
- 修改：`src/renderer/features/interview/ui/pendingQuestionPanel/__storybooks__/PendingQuestionPanel.stories.tsx`
- 修改：`src/renderer/features/interview/ui/PendingQuestionPanel.tsx`
- 修改：`src/renderer/features/interview/ui/pendingQuestionPanel/PendingQuestionEditor.tsx`
- 修改：`src/renderer/features/interview/ui/pendingQuestionPanel/pendingQuestionPanelText.ts`

- [ ] **步骤 1：编写或扩展 Storybook 状态**

在 stories 中增加两个状态。使用 `pendingQuestion` 模拟兼容期展示，故事名必须体现新语义：

```tsx
export const InterviewerCandidateAnswerDraft = {
  args: {
    pendingQuestion: {
      text: '候选人回答：我会用缓存避免重复计算。',
      source: 'stt',
      timestamp: Date.now(),
    },
    sttState: 'idle',
    sendEnabled: true,
    modeLabel: '候选人回答草稿',
    sendLabel: '提交并评分',
  },
};

export const InterviewerMissingActiveCard = {
  args: {
    pendingQuestion: {
      text: '候选人回答：我会先分析瓶颈。',
      source: 'stt',
      timestamp: Date.now(),
    },
    sttState: 'idle',
    sendEnabled: false,
    modeLabel: '候选人回答草稿',
    helperText: '请先创建或选择当前问题卡',
    sendLabel: '提交并评分',
  },
};
```

先写 stories 并让 TypeScript 暴露缺失 props，再以最小改动补齐 `PendingQuestionPanel` 到 `PendingQuestionEditor` 的透传。所有新增文案放进文本常量，不在 JSX 条件中硬编码。

- [ ] **步骤 2：运行 Storybook 相关类型检查**

运行：

```bash
pnpm run typecheck
```

预期：初次 FAIL 时应指向缺失 props 或 stories 类型不匹配。

- [ ] **步骤 3：编写最少 UI props 支持**

在 `PendingQuestionPanel.tsx` props 中增加可选展示文案：

```ts
  modeLabel?: string;
  helperText?: string;
  sendLabel?: string;
```

渲染时只替换已有固定文案，不改变布局层级。若已有 i18n/text constants，新增到常量对象中：

```ts
candidateAnswerDraftLabel: '候选人回答草稿',
submitForAssessmentLabel: '提交并评分',
missingActiveCardHint: '请先创建或选择当前问题卡',
```

- [ ] **步骤 4：运行验证**

运行：

```bash
pnpm run typecheck
```

预期：PASS。

- [ ] **步骤 5：Commit**

```bash
git add src/renderer/features/interview/ui/pendingQuestionPanel
git commit -m "feat(dual-audio): 增加面试官草稿展示状态"
```

---

## 任务 11：阶段 1 集成验证

**文件：**
- 不新增文件；只运行验证并修正阶段 1 引入的小范围类型或测试问题。

- [ ] **步骤 1：运行阶段 1 单进程测试集合**

不要并行启动多个测试进程。运行：

```bash
pnpm exec vitest --run \
  src/renderer/application/domain/interviewMode/__test__/interviewModeRouting.test.ts \
  src/renderer/application/domain/interviewMode/__test__/captureDraftInput.test.ts \
  src/renderer/application/domain/replay/__test__/audioBindings.test.ts \
  src/renderer/application/domain/replay/__test__/InterviewReplayService.captureDraft.test.ts \
  src/renderer/features/replay/actions/__test__/actionExecutors.captureDraft.test.ts \
  src/renderer/features/replay/actions/__test__/replayOverlayActions.captureDraft.test.ts \
  src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.captureDraft.test.tsx \
  src/renderer/features/replay/model/__test__/replayOverlayViewModel.captureDraft.test.ts
```

预期：PASS。

- [ ] **步骤 2：运行相关回归测试**

运行：

```bash
pnpm exec vitest --run \
  src/renderer/features/replay/actions/__test__/replayOverlayActions.test.ts \
  src/renderer/features/replay/actions/__test__/replayOverlayDispatcher.test.ts \
  src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.review.test.tsx \
  src/renderer/features/replay/model/__test__/replayOverlayViewModel.test.ts \
  src/renderer/application/domain/replay/__test__/InterviewReplayService.review.test.ts
```

预期：PASS。

- [ ] **步骤 3：运行类型检查**

运行：

```bash
pnpm run typecheck
```

预期：PASS。

- [ ] **步骤 4：运行 diff 检查**

运行：

```bash
git diff --check
```

预期：无输出，退出码 0。

- [ ] **步骤 5：提交验证修正**

如果步骤 1-4 需要小修正，提交：

```bash
git add <修正过的文件>
git commit -m "fix(dual-audio): 修正阶段一集成问题"
```

如果无修正，不创建空提交。

---

## 规格覆盖自检

- 设计中的 `InterviewMode`、`AudioSemanticRole`、`CaptureDraft` 由任务 1-3 覆盖。
- 面试者模式保持旧 QA 行为由任务 4、6、11 的 action 回归测试覆盖。
- 面试官模式提交候选人回答、无 active card 不写上一张卡、不走 QA 由任务 4、6 覆盖。
- `candidateAnswerSource = capture_draft` 持久化由任务 5 覆盖。
- local 音频绑定 metadata 边界由任务 9 覆盖。
- UI 草稿语义和 Storybook 状态由任务 8、10 覆盖。
- 阶段 2 的面试官评分、下一题候选、整轮面试官评价不在本计划实现；任务 6 只预留不走 QA 的动作边界。
