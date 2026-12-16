# 双音频双模式阶段 2 实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 superpowers:subagent-driven-development（推荐）或 superpowers:executing-plans 逐任务实现此计划。步骤使用复选框（`- [ ]`）语法来跟踪进度。

**目标：** 在阶段 1 的双模式草稿提交基础上，完成面试官模式 AI 闭环：候选人回答写入当前卡后生成单题评分和下一题草稿，用户确认下一题草稿后才创建下一张卡，并支持基于单题评分聚合整轮候选人评价。

**架构：** 阶段 2 复用当前 replay review 的 AI 基础设施、结构化解析保障、调试文件输出和 DisplayModel 展示模式，但新增独立的面试官评价 schema，避免污染 `card.metadata.review` 和 `session.metadata.review`。当前卡评分写入 `card.metadata.interviewerAssessment`，下一题候选写入来源卡的 `card.metadata.nextQuestionDraft`，整轮面试官评价写入 `session.metadata.interviewerReview`。

**技术栈：** TypeScript、React、Vitest、Storybook、现有 `InterviewReplayService`、`ReplayReviewAiExecutor` 模式、`UnifiedAiRequestOrchestrator`/raw-result AI path、现有结构化显示 primitives。

---

## 范围边界

阶段 2 做：

- 面试官单题评分数据结构、metadata 写入和 stale/error 状态。
- 面试官下一题草稿数据结构、生成状态、错误状态、确认建卡流程。
- 面试官整轮评价数据结构和聚合 use case。
- 面试官评分 AI 输入构造、结果解析、调试文件复用。
- 面试官评分结果和下一题草稿的 ViewModel/DisplayModel/UI 展示。
- 面试官模式 Pending 提交成功后触发“保存回答 -> 生成评分和下一题草稿”的动作链。

阶段 2 不做：

- 不做第二路 local 音频真实采集。
- 不做绑定音频转 STT。
- 不优化 prompt 文案，只提供最小可解析、可测试的 JSON 契约。
- 不新增 AI 并发、鉴权、账户、记账基础设施。
- 不让 UI 直接依赖 provider、STT、AI 细节。
- 不把 `reasoning` 当作参考答案或评分字段。

## 文件结构

### 新增文件

- `src/renderer/application/domain/replay/interviewerReview/types.ts`
  - 定义面试官单题评分、下一题草稿、整轮评价、错误状态等核心类型。
  - 所有关键数据结构必须有中文注释。

- `src/renderer/application/domain/replay/interviewerReview/interviewerReviewMetadata.ts`
  - 纯函数：读取、写入、置 stale、写 error、确认/清除 `nextQuestionDraft`。

- `src/renderer/application/domain/replay/interviewerReview/__test__/interviewerReviewMetadata.test.ts`
  - 覆盖 metadata 隔离、stale、error、nextQuestionDraft 幂等。

- `src/lib/ai/taskSpecs/interviewerReviewTaskSpecs.ts`
  - 构造面试官单题评分、下一题建议、整轮评价 AI 输入。
  - 复用现有 task spec 风格，不创建新的 AI 调用基础设施。

- `src/lib/ai/resultInterpreters/interpretInterviewerReviewResult.ts`
  - 解析和规范化单题评分/下一题草稿/整轮评价 JSON。

- `src/lib/ai/interviewerReviewRequestMeta.ts`
  - 构造稳定 `taskType` 和 `scopeKey`，用于并发限流、调试文件和请求追踪。

- `src/lib/ai/taskSpecs/__test__/interviewerReviewTaskSpecs.test.ts`
  - 覆盖输入字段、`reasoning` 排除、scopeKey、最小 prompt contract。

- `src/lib/ai/resultInterpreters/__test__/interpretInterviewerReviewResult.test.ts`
  - 覆盖解析成功、字段兜底、非法 JSON/非法枚举错误。

- `src/renderer/application/domain/replay/interviewerReview/InterviewerReviewAiExecutor.ts`
  - 复用 replay review raw-result AI path，封装面试官评价 AI 请求。

- `src/renderer/application/domain/replay/interviewerReview/CandidateAssessmentUseCase.ts`
  - 单题评分和下一题草稿生成 use case。

- `src/renderer/application/domain/replay/interviewerReview/InterviewerSessionReviewUseCase.ts`
  - 基于已 ready 的 `interviewerAssessment` 聚合整轮评价。

- `src/renderer/application/domain/replay/interviewerReview/__test__/CandidateAssessmentUseCase.test.ts`
  - 覆盖保存顺序、解析错误、下一题草稿错误、metadata 隔离。

- `src/renderer/application/domain/replay/interviewerReview/__test__/InterviewerSessionReviewUseCase.test.ts`
  - 覆盖只聚合 ready 单题评分，不读取 `metadata.review`。

- `src/renderer/domain/display/adapters/mapInterviewerReviewToDisplayModel.ts`
  - 将面试官评价 schema 映射成现有 `PrimitivesStructuredInfoCard` 可消费的 DisplayModel。

- `src/renderer/domain/display/adapters/__test__/mapInterviewerReviewToDisplayModel.test.ts`
  - 覆盖单题评分、下一题草稿、整轮评价展示模型。

- `src/renderer/features/interview/ui/interviewerReview/InterviewerReviewPanel.tsx`
  - 面试官模式评分和下一题草稿展示组件。

- `src/renderer/features/interview/ui/interviewerReview/__test__/InterviewerReviewPanel.test.tsx`
  - 覆盖评分中、评分成功、下一题失败、待确认、空状态。

- `src/renderer/features/interview/ui/interviewerReview/__storybooks__/InterviewerReviewPanel.stories.tsx`
  - 覆盖正常、生成中、错误、下一题待确认状态。

### 修改文件

- `src/renderer/application/types/InterviewApplicationTypes.ts`
  - `CardViewModel` 增加 `interviewerAssessment`。
  - `InterviewViewState` 增加 `nextQuestionDraft` 和 `interviewerReviewStatus`。
  - `InterviewUserAction` 增加面试官评价相关 action。

- `src/renderer/application/types/InterviewReplayTypes.ts`
  - 增加面试官评价状态类型，复用 `idle | generating | ready | error`。

- `src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts`
  - 注入面试官评价 use cases。
  - 增加 `generateInterviewerAssessment`、`confirmNextQuestionDraft`、`generateInterviewerSessionReview`、`cancelInterviewerReviewGeneration`。

- `src/renderer/application/domain/replay/core/read/interviewReplayState.ts`
  - 初始 view state 增加面试官评价状态。

- `src/renderer/features/replay/actions/actionExecutors.ts`
  - 在面试官模式 `SUBMIT_CAPTURE_DRAFT` 保存候选人回答后返回可触发评分的结果。

- `src/renderer/features/replay/actions/replayOverlayActions.ts`
  - 面试官模式提交候选人回答后调用 `generateInterviewerAssessment`。
  - 增加确认下一题、重新生成下一题、生成整轮面试官评价 action。

- `src/renderer/features/replay/hooks/useInterviewReplayState.ts`
  - 暴露面试官评价 callbacks 和状态。

- `src/renderer/features/replay/model/replayOverlayViewModel.ts`
  - 映射 `card.metadata.interviewerAssessment`、`card.metadata.nextQuestionDraft`、`session.metadata.interviewerReview`。

- `src/renderer/features/interview/ui/InterviewReplayDetail.tsx`
  - 面试官模式下展示 `InterviewerReviewPanel`，面试者模式继续展示 `ReplayReviewPanel`。

- `src/renderer/features/interview/container/page/MainPendingQuestionBridge.tsx`
  - 保持 submit action 决策不变，只确保面试官提交触发的后续 action 由 replay action 层处理。

---

## 任务 1：定义面试官评价 metadata schema

**文件：**
- 创建：`src/renderer/application/domain/replay/interviewerReview/types.ts`
- 创建：`src/renderer/application/domain/replay/interviewerReview/interviewerReviewMetadata.ts`
- 创建：`src/renderer/application/domain/replay/interviewerReview/__test__/interviewerReviewMetadata.test.ts`

- [ ] **步骤 1：编写失败测试**

创建 `src/renderer/application/domain/replay/interviewerReview/__test__/interviewerReviewMetadata.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import {
  clearNextQuestionDraft,
  markInterviewerAssessmentStale,
  readInterviewerAssessment,
  readNextQuestionDraft,
  writeInterviewerAssessmentError,
  writeInterviewerAssessmentReady,
  writeNextQuestionDraftReady,
} from '../interviewerReviewMetadata';
import type {
  InterviewerAssessmentResult,
  NextQuestionDraft,
} from '../types';

const readyAssessment: InterviewerAssessmentResult = {
  correctness: 'partial',
  score: 72,
  summary: '候选人理解主流程，但边界说明不足。',
  strengths: ['能说明核心流程'],
  weaknesses: ['缺少异常场景'],
  gapAnalysis: '没有覆盖权限失败和重试。',
  followUpAdvice: ['追问错误恢复'],
  capabilityScores: [
    { name: '系统设计', score: 70, evidence: '能描述主要模块' },
  ],
  riskFlags: ['边界意识不足'],
  suggestedDecision: 'follow_up',
};

const readyDraft: NextQuestionDraft = {
  status: 'ready',
  sourceCardId: 'card-1',
  questionText: '如果权限失败，你会如何恢复？',
  referenceAnswer: {
    summary: '需要提示授权、保留草稿并允许重试。',
    keyPoints: ['权限提示', '草稿保留', '重试'],
    explanation: '恢复链路不能覆盖上一张卡。',
  },
  rationale: '继续考察异常处理能力。',
  createdAt: 100,
  updatedAt: 100,
};

describe('interviewerReviewMetadata', () => {
  it('writes interviewer assessment without touching replay review metadata', () => {
    const metadata = writeInterviewerAssessmentReady(
      {
        review: { status: 'ready', intent: '原有面试者复盘' },
      },
      readyAssessment,
      100
    );

    expect(metadata.review).toMatchObject({ intent: '原有面试者复盘' });
    expect(readInterviewerAssessment(metadata)).toMatchObject({
      status: 'ready',
      result: readyAssessment,
      updatedAt: 100,
    });
  });

  it('marks an existing assessment stale when candidate answer changes', () => {
    const metadata = markInterviewerAssessmentStale(
      writeInterviewerAssessmentReady({}, readyAssessment, 100),
      120
    );

    expect(readInterviewerAssessment(metadata)).toMatchObject({
      status: 'stale',
      result: readyAssessment,
      updatedAt: 120,
    });
  });

  it('writes safe assessment errors without raw provider output', () => {
    const metadata = writeInterviewerAssessmentError(
      {},
      {
        code: 'invalid_interviewer_assessment',
        message: '评分结果解析失败',
        retryable: true,
      },
      130
    );

    expect(readInterviewerAssessment(metadata)).toMatchObject({
      status: 'error',
      error: {
        code: 'invalid_interviewer_assessment',
        message: '评分结果解析失败',
        retryable: true,
      },
    });
  });

  it('stores and clears next question draft independently from card review', () => {
    const sessionMetadata = writeNextQuestionDraftReady({}, readyDraft);
    expect(readNextQuestionDraft(sessionMetadata)).toMatchObject(readyDraft);

    const cleared = clearNextQuestionDraft(sessionMetadata);
    expect(readNextQuestionDraft(cleared)).toBeUndefined();
  });
});
```

- [ ] **步骤 2：运行测试验证失败**

运行：

```bash
pnpm exec vitest --run src/renderer/application/domain/replay/interviewerReview/__test__/interviewerReviewMetadata.test.ts
```

预期：FAIL，报错包含找不到 `../interviewerReviewMetadata` 或 `../types`。

- [ ] **步骤 3：编写最少实现代码**

创建 `src/renderer/application/domain/replay/interviewerReview/types.ts`：

```ts
// 面试官模式评价领域类型。

/** 面试官单题评分正确性分档。 */
export type InterviewerAssessmentCorrectness =
  | 'excellent'
  | 'good'
  | 'partial'
  | 'poor'
  | 'unknown';

/** 面试官建议的当前题后续决策。 */
export type InterviewerSuggestedDecision =
  | 'pass'
  | 'follow_up'
  | 'change_topic'
  | 'risk';

/** 某一能力维度的评分和证据。 */
export type InterviewerCapabilityScore = {
  /** 能力维度名称，例如系统设计、编码基础、沟通表达。 */
  name: string;
  /** 0 到 100 的维度评分。 */
  score: number;
  /** 评分依据；不得包含完整原始音频或敏感信息。 */
  evidence: string;
};

/** 单题候选人回答评分结果，写入 card.metadata.interviewerAssessment.result。 */
export type InterviewerAssessmentResult = {
  /** 回答正确性分档。 */
  correctness: InterviewerAssessmentCorrectness;
  /** 0 到 100 的总体评分。 */
  score: number;
  /** 单题表现摘要。 */
  summary: string;
  /** 候选人回答中的优点。 */
  strengths: string[];
  /** 候选人回答中的不足。 */
  weaknesses: string[];
  /** 与参考答案或评分标准之间的差距。 */
  gapAnalysis: string;
  /** 建议追问或改进方向。 */
  followUpAdvice: string[];
  /** 多维度能力评分。 */
  capabilityScores: InterviewerCapabilityScore[];
  /** 风险标记，例如表达含糊、经验不足、事实错误。 */
  riskFlags: string[];
  /** 面试官下一步建议。 */
  suggestedDecision: InterviewerSuggestedDecision;
};

/** 可展示的安全错误；不得包含 provider 原始响应全文。 */
export type InterviewerReviewSafeError = {
  /** 稳定错误码。 */
  code: string;
  /** 可展示的简短错误信息。 */
  message: string;
  /** 是否建议重试。 */
  retryable: boolean;
};

/** 单题评分持久化元数据，写入 card.metadata.interviewerAssessment。 */
export type InterviewerAssessmentMetadata = {
  /** 当前评分状态。 */
  status: 'generating' | 'ready' | 'stale' | 'error';
  /** 成功或 stale 时保留的评分结果。 */
  result?: InterviewerAssessmentResult;
  /** 错误状态下的安全错误。 */
  error?: InterviewerReviewSafeError;
  /** 生成或状态变更时间。 */
  updatedAt: number;
};

/** 下一题草稿中的参考答案结构。 */
export type NextQuestionReferenceAnswer = {
  /** 下一题参考答案摘要。 */
  summary: string;
  /** 下一题参考答案要点。 */
  keyPoints: string[];
  /** 下一题参考答案说明。 */
  explanation: string;
};

/** 下一题候选草稿，确认前不得创建卡片。 */
export type NextQuestionDraft = {
  /** 草稿状态。 */
  status: 'generating' | 'ready' | 'error';
  /** 触发生成该下一题的来源卡 ID。 */
  sourceCardId: string;
  /** 候选下一题文本。 */
  questionText?: string;
  /** 候选下一题参考答案。 */
  referenceAnswer?: NextQuestionReferenceAnswer;
  /** 推荐该题的原因。 */
  rationale?: string;
  /** 生成失败时的安全错误。 */
  error?: InterviewerReviewSafeError;
  /** 创建时间。 */
  createdAt: number;
  /** 更新时间。 */
  updatedAt: number;
};

/** 面试官整轮评价结果，写入 session.metadata.interviewerReview.result。 */
export type InterviewerSessionReviewResult = {
  /** 整场候选人表现摘要。 */
  overallSummary: string;
  /** 多维度综合评价。 */
  dimensionSummary: InterviewerCapabilityScore[];
  /** 明确优势。 */
  strengths: string[];
  /** 明确风险或不足。 */
  weaknesses: string[];
  /** 岗位匹配建议。 */
  hiringRecommendation: 'strong_yes' | 'yes' | 'mixed' | 'no' | 'unknown';
  /** 下一轮或后续考察建议。 */
  nextRoundAdvice: string[];
};

/** 面试官整轮评价持久化元数据。 */
export type InterviewerSessionReviewMetadata = {
  /** 整轮评价状态。 */
  status: 'generating' | 'ready' | 'error';
  /** 成功时的整轮评价结果。 */
  result?: InterviewerSessionReviewResult;
  /** 错误状态下的安全错误。 */
  error?: InterviewerReviewSafeError;
  /** 聚合使用的已评分卡片 ID。 */
  assessedCardIds: string[];
  /** 未纳入聚合的卡片 ID。 */
  unassessedCardIds: string[];
  /** 更新时间。 */
  updatedAt: number;
};
```

创建 `src/renderer/application/domain/replay/interviewerReview/interviewerReviewMetadata.ts`：

```ts
// 面试官评价 metadata 读写工具。

import type {
  InterviewerAssessmentMetadata,
  InterviewerAssessmentResult,
  InterviewerReviewSafeError,
  NextQuestionDraft,
} from './types';

type Metadata = Record<string, unknown>;

export const readInterviewerAssessment = (
  metadata: Metadata | undefined
): InterviewerAssessmentMetadata | undefined => {
  const value = metadata?.interviewerAssessment;
  return value && typeof value === 'object'
    ? (value as InterviewerAssessmentMetadata)
    : undefined;
};

export const writeInterviewerAssessmentReady = (
  metadata: Metadata | undefined,
  result: InterviewerAssessmentResult,
  updatedAt: number
): Metadata => ({
  ...(metadata ?? {}),
  interviewerAssessment: {
    status: 'ready',
    result,
    updatedAt,
  } satisfies InterviewerAssessmentMetadata,
});

export const markInterviewerAssessmentStale = (
  metadata: Metadata | undefined,
  updatedAt: number
): Metadata => {
  const current = readInterviewerAssessment(metadata);
  if (!current?.result) {
    return metadata ?? {};
  }
  return {
    ...(metadata ?? {}),
    interviewerAssessment: {
      ...current,
      status: 'stale',
      updatedAt,
    } satisfies InterviewerAssessmentMetadata,
  };
};

export const writeInterviewerAssessmentError = (
  metadata: Metadata | undefined,
  error: InterviewerReviewSafeError,
  updatedAt: number
): Metadata => ({
  ...(metadata ?? {}),
  interviewerAssessment: {
    status: 'error',
    error,
    updatedAt,
  } satisfies InterviewerAssessmentMetadata,
});

export const readNextQuestionDraft = (
  cardMetadata: Metadata | undefined
): NextQuestionDraft | undefined => {
  const value = cardMetadata?.nextQuestionDraft;
  return value && typeof value === 'object'
    ? (value as NextQuestionDraft)
    : undefined;
};

export const writeNextQuestionDraftReady = (
  cardMetadata: Metadata | undefined,
  draft: NextQuestionDraft
): Metadata => ({
  ...(cardMetadata ?? {}),
  nextQuestionDraft: draft,
});

export const clearNextQuestionDraft = (
  cardMetadata: Metadata | undefined
): Metadata => {
  const next = { ...(cardMetadata ?? {}) };
  delete next.nextQuestionDraft;
  return next;
};
```

- [ ] **步骤 4：运行测试验证通过**

运行：

```bash
pnpm exec vitest --run src/renderer/application/domain/replay/interviewerReview/__test__/interviewerReviewMetadata.test.ts
```

预期：PASS，4 tests passed。

- [ ] **步骤 5：Commit**

```bash
git add src/renderer/application/domain/replay/interviewerReview
git commit -m "feat(dual-audio): 定义面试官评价元数据"
```

---

## 任务 2：新增面试官 AI task spec 和解析器

**文件：**
- 创建：`src/lib/ai/interviewerReviewRequestMeta.ts`
- 创建：`src/lib/ai/taskSpecs/interviewerReviewTaskSpecs.ts`
- 创建：`src/lib/ai/resultInterpreters/interpretInterviewerReviewResult.ts`
- 创建：`src/lib/ai/taskSpecs/__test__/interviewerReviewTaskSpecs.test.ts`
- 创建：`src/lib/ai/resultInterpreters/__test__/interpretInterviewerReviewResult.test.ts`
- 修改：`src/renderer/application/flows/ai/aiRequestMeta.ts`

- [ ] **步骤 1：编写失败测试**

创建 `src/lib/ai/taskSpecs/__test__/interviewerReviewTaskSpecs.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import {
  createCandidateAssessmentTaskSpec,
  createInterviewerSessionReviewTaskSpec,
} from '../interviewerReviewTaskSpecs';

describe('interviewerReviewTaskSpecs', () => {
  it('builds candidate assessment request without using reasoning as reference answer', () => {
    const spec = createCandidateAssessmentTaskSpec({
      sessionId: 'session-1',
      cardId: 'card-1',
      questionText: '解释 React useMemo',
      referenceAnswer: {
        summary: '缓存计算结果',
        keyPoints: ['依赖变化才重新计算'],
        explanation: '适合昂贵计算',
        reasoning: '这里是流式思考，不应进入评分输入',
      },
      candidateAnswerText: 'useMemo 可以缓存计算。',
      resumeSummary: '3 年前端经验',
      jobSummary: 'React 工程师',
    });

    expect(spec.requestMeta).toMatchObject({
      taskType: 'interviewer-candidate-assessment',
      scopeKey: 'interviewer-candidate-assessment:card:card-1',
    });
    expect(spec.userPrompt).toContain('题目：解释 React useMemo');
    expect(spec.userPrompt).toContain('候选人回答：useMemo 可以缓存计算。');
    expect(spec.userPrompt).toContain('参考答案摘要：缓存计算结果');
    expect(spec.userPrompt).not.toContain('流式思考');
  });

  it('builds session review only from interviewer assessment summaries', () => {
    const spec = createInterviewerSessionReviewTaskSpec({
      sessionId: 'session-1',
      assessedCards: [
        {
          cardId: 'card-1',
          questionText: '解释 useMemo',
          score: 72,
          summary: '答出主流程',
          strengths: ['清楚'],
          weaknesses: ['边界不足'],
        },
      ],
      unassessedCardIds: ['card-2'],
    });

    expect(spec.requestMeta).toMatchObject({
      taskType: 'interviewer-session-review',
      scopeKey: 'interviewer-session-review:session:session-1',
    });
    expect(spec.userPrompt).toContain('"cardId":"card-1"');
    expect(spec.userPrompt).toContain('未评分卡片 ID：card-2');
    expect(spec.userPrompt).not.toContain('metadata.review');
  });
});
```

创建 `src/lib/ai/resultInterpreters/__test__/interpretInterviewerReviewResult.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import {
  interpretCandidateAssessmentResult,
  interpretInterviewerSessionReviewResult,
} from '../interpretInterviewerReviewResult';

describe('interpretInterviewerReviewResult', () => {
  it('parses candidate assessment and next question JSON', () => {
    const result = interpretCandidateAssessmentResult(
      JSON.stringify({
        assessment: {
          correctness: 'partial',
          score: 72,
          summary: '理解基本概念',
          strengths: ['答出缓存'],
          weaknesses: ['缺少依赖说明'],
          gapAnalysis: '没有说明依赖数组',
          followUpAdvice: ['追问依赖变化'],
          capabilityScores: [
            { name: 'React', score: 70, evidence: '答出 useMemo' },
          ],
          riskFlags: ['边界不足'],
          suggestedDecision: 'follow_up',
        },
        nextQuestion: {
          questionText: 'useMemo 和 React.memo 有什么区别？',
          referenceAnswer: {
            summary: '一个缓存值，一个缓存组件渲染',
            keyPoints: ['useMemo', 'React.memo'],
            explanation: '适用对象不同',
          },
          rationale: '继续考察性能优化边界',
        },
      })
    );

    expect(result.assessment.score).toBe(72);
    expect(result.nextQuestion.questionText).toContain('React.memo');
  });

  it('throws stable error for invalid candidate assessment', () => {
    expect(() =>
      interpretCandidateAssessmentResult('{"assessment":{"score":999}}')
    ).toThrow('invalid_interviewer_assessment');
  });

  it('parses interviewer session review JSON', () => {
    const result = interpretInterviewerSessionReviewResult(
      JSON.stringify({
        overallSummary: '整体符合初筛要求',
        dimensionSummary: [
          { name: 'React', score: 76, evidence: '多题表现稳定' },
        ],
        strengths: ['基础扎实'],
        weaknesses: ['系统性不足'],
        hiringRecommendation: 'mixed',
        nextRoundAdvice: ['继续考察项目深度'],
      })
    );

    expect(result.hiringRecommendation).toBe('mixed');
    expect(result.dimensionSummary[0]?.name).toBe('React');
  });
});
```

- [ ] **步骤 2：运行测试验证失败**

运行：

```bash
pnpm exec vitest --run src/lib/ai/taskSpecs/__test__/interviewerReviewTaskSpecs.test.ts src/lib/ai/resultInterpreters/__test__/interpretInterviewerReviewResult.test.ts
```

预期：FAIL，报错包含找不到新增模块。

- [ ] **步骤 3：编写最少实现代码**

实现要求：

- `buildInterviewerReviewRequestMeta(input)` 返回：
  - `interviewer-candidate-assessment:card:${cardId}`
  - `interviewer-session-review:session:${sessionId}`
- `createCandidateAssessmentTaskSpec` 返回：
  - `systemPrompt`
  - `userPrompt`
  - `requestMeta`
  - `taskType: 'interviewer-candidate-assessment'`
- `createInterviewerSessionReviewTaskSpec` 返回相同结构。
- parser 使用 `JSON.parse`，只做枚举和数组字段最小校验。
- `referenceAnswer.reasoning` 必须被忽略，不进入 prompt。

关键代码片段：

```ts
const VALID_CORRECTNESS = new Set([
  'excellent',
  'good',
  'partial',
  'poor',
  'unknown',
]);

const VALID_DECISION = new Set([
  'pass',
  'follow_up',
  'change_topic',
  'risk',
]);

const assertStringArray = (value: unknown, field: string): string[] => {
  if (!Array.isArray(value) || value.some(item => typeof item !== 'string')) {
    throw new Error(`invalid_interviewer_assessment:${field}`);
  }
  return value;
};
```

- [ ] **步骤 4：运行测试验证通过**

运行：

```bash
pnpm exec vitest --run src/lib/ai/taskSpecs/__test__/interviewerReviewTaskSpecs.test.ts src/lib/ai/resultInterpreters/__test__/interpretInterviewerReviewResult.test.ts
```

预期：PASS，5 tests passed。

- [ ] **步骤 5：Commit**

```bash
git add src/lib/ai/interviewerReviewRequestMeta.ts src/lib/ai/taskSpecs/interviewerReviewTaskSpecs.ts src/lib/ai/resultInterpreters/interpretInterviewerReviewResult.ts src/lib/ai/taskSpecs/__test__/interviewerReviewTaskSpecs.test.ts src/lib/ai/resultInterpreters/__test__/interpretInterviewerReviewResult.test.ts src/renderer/application/flows/ai/aiRequestMeta.ts
git commit -m "feat(dual-audio): 增加面试官评价AI任务"
```

---

## 任务 3：实现面试官评价 AI executor 和 use cases

**文件：**
- 创建：`src/renderer/application/domain/replay/interviewerReview/InterviewerReviewAiExecutor.ts`
- 创建：`src/renderer/application/domain/replay/interviewerReview/CandidateAssessmentUseCase.ts`
- 创建：`src/renderer/application/domain/replay/interviewerReview/InterviewerSessionReviewUseCase.ts`
- 创建：`src/renderer/application/domain/replay/interviewerReview/__test__/CandidateAssessmentUseCase.test.ts`
- 创建：`src/renderer/application/domain/replay/interviewerReview/__test__/InterviewerSessionReviewUseCase.test.ts`

- [ ] **步骤 1：编写失败测试**

创建 `CandidateAssessmentUseCase.test.ts`，核心测试：

```ts
import { describe, expect, it, vi } from 'vitest';
import { CandidateAssessmentUseCase } from '../CandidateAssessmentUseCase';

describe('CandidateAssessmentUseCase', () => {
  it('writes assessment and next question draft into separate metadata targets', async () => {
    const updateCard = vi.fn().mockResolvedValue(undefined);
    const updateSession = vi.fn().mockResolvedValue(undefined);
    const aiExecutor = {
      assessCandidateAnswer: vi.fn().mockResolvedValue({
        assessment: {
          correctness: 'partial',
          score: 72,
          summary: '答出主流程',
          strengths: ['概念正确'],
          weaknesses: ['边界不足'],
          gapAnalysis: '缺少依赖变化说明',
          followUpAdvice: ['追问 React.memo'],
          capabilityScores: [
            { name: 'React', score: 72, evidence: '答出 useMemo' },
          ],
          riskFlags: [],
          suggestedDecision: 'follow_up',
        },
        nextQuestion: {
          questionText: 'useMemo 和 React.memo 有什么区别？',
          referenceAnswer: {
            summary: '缓存值与缓存组件渲染不同',
            keyPoints: ['useMemo', 'React.memo'],
            explanation: '二者优化对象不同',
          },
          rationale: '继续考察性能优化边界',
        },
      }),
    };
    const useCase = new CandidateAssessmentUseCase({
      aiExecutor,
      now: () => 100,
      updateCard,
      updateSession,
    });

    await useCase.generate({
      session: { id: 'session-1', metadata: {} },
      card: {
        cardId: 'card-1',
        questionText: '解释 useMemo',
        summary: '缓存计算结果',
        keyPoints: ['依赖变化才重新计算'],
        explanation: '适合昂贵计算',
        reasoning: '不得进入评分输入',
        metadata: { candidateAnswerText: 'useMemo 可以缓存计算。' },
      },
    });

    expect(aiExecutor.assessCandidateAnswer).toHaveBeenCalledWith(
      expect.objectContaining({
        candidateAnswerText: 'useMemo 可以缓存计算。',
      })
    );
    expect(
      aiExecutor.assessCandidateAnswer.mock.calls[0]?.[0].referenceAnswer
        .reasoning
    ).toBeUndefined();
    expect(updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          interviewerAssessment: expect.objectContaining({ status: 'ready' }),
        }),
      })
    );
    expect(updateSession).toHaveBeenCalledWith(
      'session-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          nextQuestionDraft: expect.objectContaining({
            status: 'ready',
            sourceCardId: 'card-1',
          }),
        }),
      })
    );
  });

  it('does not call AI when candidate answer is missing', async () => {
    const aiExecutor = { assessCandidateAnswer: vi.fn() };
    const useCase = new CandidateAssessmentUseCase({
      aiExecutor,
      now: () => 100,
      updateCard: vi.fn(),
      updateSession: vi.fn(),
    });

    await expect(
      useCase.generate({
        session: { id: 'session-1', metadata: {} },
        card: { cardId: 'card-1', questionText: 'Q', metadata: {} },
      })
    ).rejects.toThrow('candidate_answer_required');

    expect(aiExecutor.assessCandidateAnswer).not.toHaveBeenCalled();
  });
});
```

创建 `InterviewerSessionReviewUseCase.test.ts`，核心测试：

```ts
import { describe, expect, it, vi } from 'vitest';
import { InterviewerSessionReviewUseCase } from '../InterviewerSessionReviewUseCase';

describe('InterviewerSessionReviewUseCase', () => {
  it('aggregates only ready interviewer assessments', async () => {
    const aiExecutor = {
      reviewSession: vi.fn().mockResolvedValue({
        overallSummary: '整体可进入下一轮',
        dimensionSummary: [
          { name: 'React', score: 76, evidence: '两题表现稳定' },
        ],
        strengths: ['基础扎实'],
        weaknesses: ['边界不足'],
        hiringRecommendation: 'mixed',
        nextRoundAdvice: ['追问项目深度'],
      }),
    };
    const updateSession = vi.fn().mockResolvedValue(undefined);
    const useCase = new InterviewerSessionReviewUseCase({
      aiExecutor,
      now: () => 200,
      updateSession,
    });

    await useCase.generate({
      session: { id: 'session-1', metadata: { review: { status: 'ready' } } },
      cards: [
        {
          cardId: 'card-1',
          questionText: 'Q1',
          metadata: {
            interviewerAssessment: {
              status: 'ready',
              result: {
                correctness: 'good',
                score: 80,
                summary: '不错',
                strengths: ['A'],
                weaknesses: ['B'],
                gapAnalysis: 'C',
                followUpAdvice: ['D'],
                capabilityScores: [
                  { name: 'React', score: 80, evidence: 'E' },
                ],
                riskFlags: [],
                suggestedDecision: 'pass',
              },
              updatedAt: 100,
            },
          },
        },
        {
          cardId: 'card-2',
          questionText: 'Q2',
          metadata: { review: { status: 'ready' } },
        },
      ],
    });

    expect(aiExecutor.reviewSession).toHaveBeenCalledWith(
      expect.objectContaining({
        assessedCards: [
          expect.objectContaining({ cardId: 'card-1', score: 80 }),
        ],
        unassessedCardIds: ['card-2'],
      })
    );
    expect(updateSession).toHaveBeenCalledWith(
      'session-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          review: { status: 'ready' },
          interviewerReview: expect.objectContaining({
            status: 'ready',
            assessedCardIds: ['card-1'],
            unassessedCardIds: ['card-2'],
          }),
        }),
      })
    );
  });
});
```

- [ ] **步骤 2：运行测试验证失败**

运行：

```bash
pnpm exec vitest --run src/renderer/application/domain/replay/interviewerReview/__test__/CandidateAssessmentUseCase.test.ts src/renderer/application/domain/replay/interviewerReview/__test__/InterviewerSessionReviewUseCase.test.ts
```

预期：FAIL，报错包含找不到 use case 文件。

- [ ] **步骤 3：编写最少实现代码**

实现要求：

- `InterviewerReviewAiExecutor` 构造器依赖与 `ReplayReviewAiExecutor` 对齐：
  - `generateRawAnswer(input)` 或现有 raw-result AI 执行函数。
  - `writeDebugFile?` 复用同一调试目录和 request meta。
- `CandidateAssessmentUseCase.generate`：
  - 缺失 `candidateAnswerText` 时抛 `candidate_answer_required`。
  - 构造 reference answer 时只取 `summary/keyPoints/explanation`，不取 `reasoning`。
  - 先写 `card.metadata.interviewerAssessment.status = generating`。
  - AI 成功后写 `card.metadata.interviewerAssessment.ready`。
  - 同一 AI 结果中的下一题写来源卡的 `card.metadata.nextQuestionDraft.ready`。
  - 如果评分成功但下一题缺失，保留评分，写 `card.metadata.nextQuestionDraft.error`。
- `InterviewerSessionReviewUseCase.generate`：
  - 只读取 `card.metadata.interviewerAssessment.status === 'ready'`。
  - 不读取 `card.metadata.review` 作为评分来源。
  - 无 ready assessment 时抛 `interviewer_assessment_required`。

- [ ] **步骤 4：运行测试验证通过**

运行：

```bash
pnpm exec vitest --run src/renderer/application/domain/replay/interviewerReview/__test__/CandidateAssessmentUseCase.test.ts src/renderer/application/domain/replay/interviewerReview/__test__/InterviewerSessionReviewUseCase.test.ts
```

预期：PASS。

- [ ] **步骤 5：Commit**

```bash
git add src/renderer/application/domain/replay/interviewerReview
git commit -m "feat(dual-audio): 实现面试官评价用例"
```

---

## 任务 4：接入 InterviewReplayService 和 replay actions

**文件：**
- 修改：`src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts`
- 修改：`src/renderer/application/domain/replay/core/read/interviewReplayState.ts`
- 修改：`src/renderer/application/types/InterviewReplayTypes.ts`
- 修改：`src/renderer/features/replay/actions/actionExecutors.ts`
- 修改：`src/renderer/features/replay/actions/replayOverlayActions.ts`
- 修改：`src/renderer/features/replay/hooks/useInterviewReplayState.ts`
- 新增或修改测试：
  - `src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts`
  - `src/renderer/features/replay/actions/__test__/replayOverlayActions.interviewerReview.test.ts`
  - `src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.interviewerReview.test.tsx`

- [ ] **步骤 1：编写失败测试**

新增 `InterviewReplayService.interviewerReview.test.ts`，关键测试：

```ts
it('generates interviewer assessment after candidate answer is saved', async () => {
  const service = createServiceWithCards({
    aiExecutorResult: {
      assessment: readyAssessment,
      nextQuestion: readyNextQuestion,
    },
  });

  await service.updateCandidateAnswer(
    'session-1',
    'card-1',
    '候选人回答',
    'capture_draft'
  );
  await service.generateInterviewerAssessment('session-1', 'card-1');

  const card = service.getViewState().cards.find(item => item.cardId === 'card-1');
  expect(card?.metadata?.interviewerAssessment).toMatchObject({
    status: 'ready',
    result: readyAssessment,
  });
  expect(service.getViewState().cards[0]?.metadata.nextQuestionDraft)
    .toMatchObject({
      status: 'ready',
      sourceCardId: 'card-1',
    });
});

it('confirms next question draft by creating a new active card', async () => {
  const service = createServiceWithCardMetadata({
    nextQuestionDraft: readyDraft,
  });

  await service.confirmNextQuestionDraft('session-1');

  expect(service.getViewState().cards[0]?.metadata.nextQuestionDraft)
    .toBeUndefined();
  expect(service.getViewState().activeCardId).toBe('created-card-id');
});
```

新增 `replayOverlayActions.interviewerReview.test.ts`，关键测试：

```ts
it('runs interviewer assessment after SUBMIT_CAPTURE_DRAFT saves candidate answer', async () => {
  const replayService = {
    updateCandidateAnswer: vi.fn().mockResolvedValue(undefined),
    generateInterviewerAssessment: vi.fn().mockResolvedValue(undefined),
  };

  await handleReplayOverlayAction({
    action: {
      type: 'SUBMIT_CAPTURE_DRAFT',
      draft: candidateAnswerDraft,
    },
    mode: 'interviewer',
    replayService,
    selectedSessionId: 'session-1',
    activeCardId: 'card-1',
  } as never);

  expect(replayService.updateCandidateAnswer).toHaveBeenCalledBefore(
    replayService.generateInterviewerAssessment
  );
  expect(replayService.generateInterviewerAssessment).toHaveBeenCalledWith(
    'session-1',
    'card-1'
  );
});
```

- [ ] **步骤 2：运行测试验证失败**

运行：

```bash
pnpm exec vitest --run src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts src/renderer/features/replay/actions/__test__/replayOverlayActions.interviewerReview.test.ts src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.interviewerReview.test.tsx
```

预期：FAIL，报错包含缺少 service 方法或 action 未处理。

- [ ] **步骤 3：编写最少实现代码**

实现要求：

- `InterviewReplayService`：
  - 构造阶段注入 `CandidateAssessmentUseCase` 和 `InterviewerSessionReviewUseCase`。
  - `generateInterviewerAssessment(sessionId, cardId)` 只在找到 session/card 时执行。
  - `confirmNextQuestionDraft(sessionId)`：
    - 读取来源卡的 `card.metadata.nextQuestionDraft`。
    - draft 必须 `status === 'ready'` 且有 `questionText`。
    - 调用现有 `createCard(sessionId, questionText)`。
    - 将 draft 的 `referenceAnswer` 写入新卡 answer fields。
    - 清除 `nextQuestionDraft`。
    - 新卡设为 active。
  - `generateInterviewerSessionReview(sessionId)` 聚合 ready 单题评分。
- `replayOverlayActions`：
  - 面试官模式 `SUBMIT_CAPTURE_DRAFT` 成功返回 `candidate_answer_saved` 后，调用 `generateInterviewerAssessment`。
  - 保存候选人回答失败时不得发 AI。
  - 无 active card 时保持阶段 1 行为：不落库、不发 AI、保留草稿。
- `useInterviewReplayState`：
  - 暴露 `onGenerateInterviewerAssessment(cardId)`。
  - 暴露 `onConfirmNextQuestionDraft()`。
  - 暴露 `onGenerateInterviewerSessionReview()`。

- [ ] **步骤 4：运行测试验证通过**

运行：

```bash
pnpm exec vitest --run src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts src/renderer/features/replay/actions/__test__/replayOverlayActions.interviewerReview.test.ts src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.interviewerReview.test.tsx
```

预期：PASS。

- [ ] **步骤 5：Commit**

```bash
git add src/renderer/application/domain/replay/core src/renderer/application/types src/renderer/features/replay/actions src/renderer/features/replay/hooks src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts src/renderer/features/replay/actions/__test__/replayOverlayActions.interviewerReview.test.ts src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.interviewerReview.test.tsx
git commit -m "feat(dual-audio): 接入面试官评价动作链"
```

---

## 任务 5：ViewModel 和 DisplayModel adapter

**文件：**
- 修改：`src/renderer/application/types/InterviewApplicationTypes.ts`
- 修改：`src/renderer/features/replay/model/replayOverlayViewModel.ts`
- 创建：`src/renderer/domain/display/adapters/mapInterviewerReviewToDisplayModel.ts`
- 创建：`src/renderer/domain/display/adapters/__test__/mapInterviewerReviewToDisplayModel.test.ts`
- 修改或新增：`src/renderer/features/replay/model/__test__/replayOverlayViewModel.interviewerReview.test.ts`

- [ ] **步骤 1：编写失败测试**

创建 `mapInterviewerReviewToDisplayModel.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import {
  mapInterviewerAssessmentToDisplayModel,
  mapInterviewerSessionReviewToDisplayModel,
  mapNextQuestionDraftToDisplayModel,
} from '../mapInterviewerReviewToDisplayModel';

describe('mapInterviewerReviewToDisplayModel', () => {
  it('maps candidate assessment into structured display sections', () => {
    const model = mapInterviewerAssessmentToDisplayModel({
      status: 'ready',
      updatedAt: 100,
      result: {
        correctness: 'partial',
        score: 72,
        summary: '答出主流程',
        strengths: ['概念正确'],
        weaknesses: ['边界不足'],
        gapAnalysis: '缺少异常场景',
        followUpAdvice: ['追问错误处理'],
        capabilityScores: [
          { name: 'React', score: 72, evidence: '答出 useMemo' },
        ],
        riskFlags: ['边界意识不足'],
        suggestedDecision: 'follow_up',
      },
    });

    expect(model.title).toBe('单题评分');
    expect(JSON.stringify(model)).toContain('答出主流程');
    expect(JSON.stringify(model)).toContain('React');
  });

  it('maps next question draft into structured display sections', () => {
    const model = mapNextQuestionDraftToDisplayModel({
      status: 'ready',
      sourceCardId: 'card-1',
      questionText: '继续追问什么？',
      referenceAnswer: {
        summary: '参考摘要',
        keyPoints: ['要点'],
        explanation: '说明',
      },
      rationale: '继续考察边界',
      createdAt: 100,
      updatedAt: 100,
    });

    expect(model.title).toBe('下一题建议');
    expect(JSON.stringify(model)).toContain('继续追问什么？');
  });
});
```

创建 `replayOverlayViewModel.interviewerReview.test.ts`：

```ts
it('maps interviewer assessment and next question draft without using replay review fields', () => {
  const viewModel = buildReplayOverlayViewModel({
    cards: [
      {
        cardId: 'card-1',
        questionText: 'Q',
        metadata: {
          review: { status: 'ready', intent: '面试者复盘' },
          interviewerAssessment: {
            status: 'ready',
            result: readyAssessment,
            updatedAt: 100,
          },
        },
      },
    ],
    selectedSession: {
      id: 'session-1',
      metadata: {
        review: { status: 'ready' },
        nextQuestionDraft: readyDraft,
      },
    },
  } as never);

  expect(viewModel.cards?.all[0]?.review).toMatchObject({
    intent: '面试者复盘',
  });
  expect(viewModel.cards?.all[0]?.interviewerAssessment).toMatchObject({
    status: 'ready',
    result: readyAssessment,
  });
  expect(viewModel.nextQuestionDraft).toMatchObject(readyDraft);
});
```

- [ ] **步骤 2：运行测试验证失败**

运行：

```bash
pnpm exec vitest --run src/renderer/domain/display/adapters/__test__/mapInterviewerReviewToDisplayModel.test.ts src/renderer/features/replay/model/__test__/replayOverlayViewModel.interviewerReview.test.ts
```

预期：FAIL，报错包含 adapter 不存在或 ViewModel 字段缺失。

- [ ] **步骤 3：编写最少实现代码**

实现要求：

- `CardViewModel` 增加：
  - `interviewerAssessment?: InterviewerAssessmentMetadata`
- `InterviewViewState` 增加：
  - `nextQuestionDraft?: NextQuestionDraft`
  - `interviewerReview?: InterviewerSessionReviewMetadata`
  - `interviewerReviewStatus?: 'idle' | 'generating' | 'ready' | 'error'`
- `replayOverlayViewModel` 从 metadata 读取面试官字段，但保留现有 `review` 映射。
- DisplayModel adapter 只输出展示模型，不改变原始 metadata。

- [ ] **步骤 4：运行测试验证通过**

运行：

```bash
pnpm exec vitest --run src/renderer/domain/display/adapters/__test__/mapInterviewerReviewToDisplayModel.test.ts src/renderer/features/replay/model/__test__/replayOverlayViewModel.interviewerReview.test.ts
```

预期：PASS。

- [ ] **步骤 5：Commit**

```bash
git add src/renderer/application/types/InterviewApplicationTypes.ts src/renderer/features/replay/model src/renderer/domain/display/adapters
git commit -m "feat(dual-audio): 映射面试官评价展示模型"
```

---

## 任务 6：面试官评价 UI 和 Storybook

**文件：**
- 创建：`src/renderer/features/interview/ui/interviewerReview/InterviewerReviewPanel.tsx`
- 创建：`src/renderer/features/interview/ui/interviewerReview/interviewerReviewText.ts`
- 创建：`src/renderer/features/interview/ui/interviewerReview/__test__/InterviewerReviewPanel.test.tsx`
- 创建：`src/renderer/features/interview/ui/interviewerReview/__storybooks__/InterviewerReviewPanel.stories.tsx`
- 修改：`src/renderer/features/interview/ui/InterviewReplayDetail.tsx`
- 修改：`src/renderer/features/interview/ui/__storybooks__/InterviewReplayDetail.stories.tsx`

- [ ] **步骤 1：编写失败测试**

创建 `InterviewerReviewPanel.test.tsx`：

```tsx
// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { InterviewerReviewPanel } from '../InterviewerReviewPanel';

describe('InterviewerReviewPanel', () => {
  it('renders assessment and next question draft', () => {
    render(
      <InterviewerReviewPanel
        assessment={{
          status: 'ready',
          updatedAt: 100,
          result: readyAssessment,
        }}
        nextQuestionDraft={readyDraft}
        onConfirmNextQuestion={vi.fn()}
        onRegenerateNextQuestion={vi.fn()}
      />
    );

    expect(screen.getByText('单题评分')).toBeInTheDocument();
    expect(screen.getByText('下一题建议')).toBeInTheDocument();
    expect(screen.getByText('确认创建下一题')).toBeInTheDocument();
  });

  it('renders generating and error states', () => {
    render(
      <InterviewerReviewPanel
        assessment={{ status: 'generating', updatedAt: 100 }}
        nextQuestionDraft={{
          status: 'error',
          sourceCardId: 'card-1',
          error: {
            code: 'provider_error',
            message: '下一题生成失败',
            retryable: true,
          },
          createdAt: 100,
          updatedAt: 100,
        }}
        onConfirmNextQuestion={vi.fn()}
        onRegenerateNextQuestion={vi.fn()}
      />
    );

    expect(screen.getByText('评分生成中')).toBeInTheDocument();
    expect(screen.getByText('下一题生成失败')).toBeInTheDocument();
  });
});
```

- [ ] **步骤 2：运行测试验证失败**

运行：

```bash
pnpm exec vitest --run src/renderer/features/interview/ui/interviewerReview/__test__/InterviewerReviewPanel.test.tsx
```

预期：FAIL，报错包含组件不存在。

- [ ] **步骤 3：编写最少实现代码**

实现要求：

- UI 只消费 props，不调用 provider/use case。
- 使用 `PrimitivesStructuredInfoCard` 渲染 adapter 输出。
- 按 Raycast/native macOS utility 风格，避免大卡片嵌套。
- 按文本常量 `interviewerReviewText.ts` 提供文案，不在 JSX 内联中文。
- Storybook 覆盖：
  - `Empty`
  - `Generating`
  - `ReadyWithNextQuestion`
  - `NextQuestionError`

- [ ] **步骤 4：运行测试验证通过**

运行：

```bash
pnpm exec vitest --run src/renderer/features/interview/ui/interviewerReview/__test__/InterviewerReviewPanel.test.tsx
```

预期：PASS。

- [ ] **步骤 5：Commit**

```bash
git add src/renderer/features/interview/ui/interviewerReview src/renderer/features/interview/ui/InterviewReplayDetail.tsx src/renderer/features/interview/ui/__storybooks__/InterviewReplayDetail.stories.tsx
git commit -m "feat(dual-audio): 展示面试官评分结果"
```

---

## 任务 7：确认下一题草稿创建新卡流程

**文件：**
- 修改：`src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts`
- 修改：`src/renderer/features/replay/actions/replayOverlayParser.ts`
- 修改：`src/renderer/features/replay/actions/replayOverlayDispatcher.ts`
- 修改：`src/renderer/features/replay/actions/replayOverlayActions.ts`
- 修改：`src/renderer/features/replay/hooks/useInterviewReplayState.ts`
- 修改：`src/renderer/features/interview/ui/interviewerReview/InterviewerReviewPanel.tsx`
- 测试：
  - `src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts`
  - `src/renderer/features/replay/actions/__test__/replayOverlayActions.interviewerReview.test.ts`

- [ ] **步骤 1：编写失败测试**

在 `InterviewReplayService.interviewerReview.test.ts` 追加：

```ts
it('does not create card when next question draft source card no longer exists', async () => {
  const service = createServiceWithSessionMetadata({
    nextQuestionDraft: {
      ...readyDraft,
      sourceCardId: 'deleted-card',
    },
  });

  await expect(
    service.confirmNextQuestionDraft('session-1')
  ).rejects.toThrow('next_question_source_card_missing');

  expect(service.getViewState().cards).toHaveLength(0);
});
```

在 action 测试追加：

```ts
it('dispatches CONFIRM_NEXT_QUESTION_DRAFT to replay service once', async () => {
  const replayService = {
    confirmNextQuestionDraft: vi.fn().mockResolvedValue(undefined),
  };

  await handleReplayOverlayAction({
    action: { type: 'CONFIRM_NEXT_QUESTION_DRAFT' },
    replayService,
    selectedSessionId: 'session-1',
  } as never);

  expect(replayService.confirmNextQuestionDraft).toHaveBeenCalledWith(
    'session-1'
  );
});
```

- [ ] **步骤 2：运行测试验证失败**

运行：

```bash
pnpm exec vitest --run src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts src/renderer/features/replay/actions/__test__/replayOverlayActions.interviewerReview.test.ts
```

预期：FAIL，报错包含 action 未识别或 source card 校验缺失。

- [ ] **步骤 3：编写最少实现代码**

实现要求：

- 新增 action：
  - `CONFIRM_NEXT_QUESTION_DRAFT`
  - `DISMISS_NEXT_QUESTION_DRAFT`
  - `REGENERATE_NEXT_QUESTION_DRAFT`
- 确认下一题：
  - 必须检查 `sourceCardId` 仍存在。
  - 必须检查 draft `status === 'ready'`。
  - 创建卡后清除 draft。
  - 重复确认时没有 draft，返回明确 no-op 或错误，不重复创建。
- 重新生成下一题：
  - 复用最近的 `sourceCardId`，只替换 draft，不创建卡。

- [ ] **步骤 4：运行测试验证通过**

运行：

```bash
pnpm exec vitest --run src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts src/renderer/features/replay/actions/__test__/replayOverlayActions.interviewerReview.test.ts
```

预期：PASS。

- [ ] **步骤 5：Commit**

```bash
git add src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts src/renderer/features/replay/actions src/renderer/features/replay/hooks src/renderer/features/interview/ui/interviewerReview
git commit -m "feat(dual-audio): 支持确认下一题草稿建卡"
```

---

## 任务 8：整轮面试官评价入口和 UI 接线

**文件：**
- 修改：`src/renderer/features/interview/ui/InterviewReplayDetail.tsx`
- 修改：`src/renderer/features/replay/hooks/useInterviewReplayState.ts`
- 修改：`src/renderer/features/replay/model/replayOverlayViewModel.ts`
- 修改：`src/renderer/features/interview/ui/interviewerReview/InterviewerReviewPanel.tsx`
- 测试：
  - `src/renderer/features/interview/ui/interviewerReview/__test__/InterviewerReviewPanel.test.tsx`
  - `src/renderer/features/interview/__test__/MainScreen.view.layout.test.tsx`

- [ ] **步骤 1：编写失败测试**

在 `InterviewerReviewPanel.test.tsx` 追加：

```tsx
it('renders interviewer session review action and result', () => {
  const onGenerateSessionReview = vi.fn();
  render(
    <InterviewerReviewPanel
      assessment={{
        status: 'ready',
        result: readyAssessment,
        updatedAt: 100,
      }}
      interviewerReview={{
        status: 'ready',
        result: {
          overallSummary: '整体可进入下一轮',
          dimensionSummary: [
            { name: 'React', score: 76, evidence: '多题稳定' },
          ],
          strengths: ['基础扎实'],
          weaknesses: ['边界不足'],
          hiringRecommendation: 'mixed',
          nextRoundAdvice: ['继续考察项目深度'],
        },
        assessedCardIds: ['card-1'],
        unassessedCardIds: [],
        updatedAt: 200,
      }}
      onGenerateSessionReview={onGenerateSessionReview}
      onConfirmNextQuestion={vi.fn()}
      onRegenerateNextQuestion={vi.fn()}
    />
  );

  expect(screen.getByText('整轮候选人评价')).toBeInTheDocument();
  expect(screen.getByText('整体可进入下一轮')).toBeInTheDocument();
});
```

- [ ] **步骤 2：运行测试验证失败**

运行：

```bash
pnpm exec vitest --run src/renderer/features/interview/ui/interviewerReview/__test__/InterviewerReviewPanel.test.tsx src/renderer/features/interview/__test__/MainScreen.view.layout.test.tsx
```

预期：FAIL，报错包含 props 或文案缺失。

- [ ] **步骤 3：编写最少实现代码**

实现要求：

- 面试官模式下 `InterviewReplayDetail`：
  - 正常结束按钮位置仍遵循现有复盘按钮规则。
  - 展示“整轮候选人评价”按钮。
  - 调用 `onGenerateInterviewerSessionReview`。
- 面试者模式下保持现有“复盘本轮”按钮和 `ReplayReviewPanel`。
- `InterviewerReviewPanel` 展示整轮评价 DisplayModel。

- [ ] **步骤 4：运行测试验证通过**

运行：

```bash
pnpm exec vitest --run src/renderer/features/interview/ui/interviewerReview/__test__/InterviewerReviewPanel.test.tsx src/renderer/features/interview/__test__/MainScreen.view.layout.test.tsx
```

预期：PASS。

- [ ] **步骤 5：Commit**

```bash
git add src/renderer/features/interview/ui src/renderer/features/replay/hooks src/renderer/features/replay/model
git commit -m "feat(dual-audio): 接入面试官整轮评价入口"
```

---

## 任务 9：阶段 2 回归验证

**文件：**
- 不新增业务文件。
- 根据前面任务产生的测试文件执行验证。

- [ ] **步骤 1：运行面试官评价相关测试，单个 vitest 进程**

运行：

```bash
pnpm exec vitest --run \
  src/renderer/application/domain/replay/interviewerReview/__test__/interviewerReviewMetadata.test.ts \
  src/lib/ai/taskSpecs/__test__/interviewerReviewTaskSpecs.test.ts \
  src/lib/ai/resultInterpreters/__test__/interpretInterviewerReviewResult.test.ts \
  src/renderer/application/domain/replay/interviewerReview/__test__/CandidateAssessmentUseCase.test.ts \
  src/renderer/application/domain/replay/interviewerReview/__test__/InterviewerSessionReviewUseCase.test.ts \
  src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts \
  src/renderer/features/replay/actions/__test__/replayOverlayActions.interviewerReview.test.ts \
  src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.interviewerReview.test.tsx \
  src/renderer/domain/display/adapters/__test__/mapInterviewerReviewToDisplayModel.test.ts \
  src/renderer/features/replay/model/__test__/replayOverlayViewModel.interviewerReview.test.ts \
  src/renderer/features/interview/ui/interviewerReview/__test__/InterviewerReviewPanel.test.tsx
```

预期：全部 PASS。严禁并行运行多个测试进程。

- [ ] **步骤 2：运行阶段 1 回归测试，单个 vitest 进程**

运行：

```bash
pnpm exec vitest --run \
  src/renderer/application/domain/interviewMode/__test__/pendingSubmitAction.test.ts \
  src/renderer/application/domain/interviewMode/__test__/captureDraftInput.test.ts \
  src/renderer/features/interview/container/page/__test__/MainPendingQuestionBridge.test.tsx \
  src/renderer/features/interview/__test__/MainScreen.view.layout.test.tsx \
  src/renderer/features/interview/ui/interviewOverlay/__test__/InterviewOverlay.behavior.test.ts \
  src/renderer/features/replay/actions/__test__/actionExecutors.captureDraft.test.ts \
  src/renderer/features/replay/actions/__test__/replayOverlayActions.captureDraft.test.ts
```

预期：全部 PASS，尤其验证面试官模式 Pending 发送不走 QA。

- [ ] **步骤 3：运行类型检查**

运行：

```bash
pnpm run typecheck
```

预期：exit 0。

- [ ] **步骤 4：运行 lint**

运行：

```bash
pnpm run lint
```

预期：exit 0。若输出仍是 `Checked 0 files`，最终报告必须如实说明 lint 覆盖不足。

- [ ] **步骤 5：运行 diff 检查**

运行：

```bash
git diff --check
```

预期：无输出，exit 0。

- [ ] **步骤 6：Commit 验证收尾**

```bash
git status --short
git add docs/superpowers/plans/2026-07-02-dual-audio-dual-mode-phase2.md
git commit -m "docs(dual-audio): 增加阶段2实现计划"
```

如果计划文档已在开始阶段单独提交，则本步骤只检查 `git status --short`，不重复提交。

---

## 自检清单

- 规格覆盖：
  - 单题评分：任务 1、2、3、4、5、6 覆盖。
  - 下一题草稿：任务 1、3、4、5、6、7 覆盖。
  - 确认建卡：任务 4、7 覆盖。
  - 整轮候选人评价：任务 2、3、4、5、8 覆盖。
  - DisplayModel adapter 复用：任务 5、6、8 覆盖。
  - 不使用 `reasoning`：任务 2、3 覆盖。
  - 不污染 `metadata.review` / `session.metadata.review`：任务 1、3、5 覆盖。

- 占位符扫描：
  - 本计划不包含禁止占位符文本。
  - 每个任务都包含失败测试、运行命令、实现要求、通过验证和 commit。

- 范围检查：
  - 本计划只覆盖全局 spec 的阶段 2：面试官模式 AI 闭环。
  - 第二路 local 音频真实采集、绑定音频转 STT 和 prompt 深度优化不在本计划内。

- 类型一致性：
  - 单题评分统一使用 `InterviewerAssessmentMetadata`。
  - 下一题草稿统一使用 `NextQuestionDraft`。
  - 整轮评价统一使用 `InterviewerSessionReviewMetadata`。
  - 持久化路径统一为 `card.metadata.interviewerAssessment`、`card.metadata.nextQuestionDraft`、`session.metadata.interviewerReview`。
