# 阶段 3 复盘与评分优化设计

## 背景

双音频双模式设计的阶段 3 要求统一云端 STT、local 与 remote 的底层音频处理能力，并继续优化面试官评分任务。当前阶段 1/2 主闭环已经可用，但代码审计确认仍有四项收尾缺口：生产复盘证据未真正启用 Silero、换题重复执行完整评分、i18n 新增展示键缺失，以及下一题 metadata 注释仍沿用旧的 session 命名。

本设计只补齐这四项，不改变音频绑定、评分持久化和 UI 页面结构。

## 审计结论

### replay_evidence 的 Silero 生产接线缺失

统一 `SpeechAudioProcessingEngine` 已支持：

- `replay_evidence` profile；
- 注入 `silero` 与 `energy` VAD provider；
- Silero 失败后降级到 energy；
- VAD 管线异常后保留 raw 音频。

但两个生产入口仍固定关闭 Silero：

- `src/lib/audio/recording/replayAudioEvidenceProcessor.ts`：local 录音；
- `src/preload/stt/runtime/replay/remoteReplayCapture.ts`：cloud remote 录音。

原生 remote WAV 最终也复用 local processor，因此同样只走 energy。该问题属于能力未接线，不是统一引擎缺功能。

### 换题重复执行完整 candidateAssessment

首次提交候选人回答时，将单题评分和首个下一题建议放在一次请求中，可以减少等待时间，符合阶段 2 允许的组合策略。

但用户主动点击“换题”时，`CandidateAssessmentUseCase.regenerateNextQuestion()` 仍调用 `assessCandidateAnswer()`，模型再次生成完整 assessment，应用层仅丢弃 assessment。这会重复消耗推理资源和计费额度。

### i18n 命名空间不完整

运行时代码已经读取：

- `interviewerReview.errorCode`；
- `interviewerReview.display.hiringRecommendationDetail`。

中英文 `interview.json` 均缺少这两个键，当前依赖 fallback 文本，因此会产生 missing-key 警告。`interviewReviewNamespace.test.ts` 没有覆盖它们。

### 下一题 metadata 命名漂移

运行时已经正确将 `nextQuestionDraft` 写入来源卡的 `card.metadata`。但：

- `interviewerReviewMetadata.ts` 的下一题读写函数参数仍叫 `sessionMetadata`；
- `mapInterviewerReviewToDisplayModel.ts` 的类型注释仍写 `session.metadata.nextQuestionDraft`。

这是文档和参数命名漂移，不是持久化位置错误。

## 设计决策

### 生产 replay_evidence 使用统一 Silero provider 工厂

新增 preload 侧薄适配器，统一创建复盘证据引擎和一次性 processor：

- 复用 `resolveSileroVadAssetPaths()`；
- 复用 `createSttSileroVadProvider()`；
- 复用 audio-core 的 Silero 初始化与推理超时配置；
- 设置 `sileroRefineEnabled: true`；
- 将 provider 注入现有 `SpeechAudioProcessingEngine`。

local、cloud remote 和原生 remote 共用该生产适配器，不复制模型路径、超时或 fallback 逻辑。

失败语义保持现状：

1. Silero 可用时输出 `vadEngine: silero`；
2. Silero 不可用时由统一管线降级到 energy；
3. VAD/编码异常时保留 raw fallback；
4. 不在 renderer UI 线程直接运行 ONNX；仍通过既有 preload/renderer Silero bridge。

### 仅“换题”拆为独立 AI task

新增 `interviewer-next-question-suggestion` task type。

首次提交候选人回答：

- 继续调用 `interviewer-candidate-assessment`；
- 一次返回 assessment 和首个 nextQuestion；
- 保持当前交互延迟和持久化语义。

用户主动换题或重试下一题：

- 调用 `interviewer-next-question-suggestion`；
- 输入仍包含问题、结构化参考答案、候选人回答和已启用的面试上下文；
- 输出只包含 `nextQuestion`；
- 不要求、不解析、不丢弃 assessment；
- 使用独立 task type、scope key、结构化输出契约和调试 requestType；
- 继续写入来源卡的 `card.metadata.nextQuestionDraft`。

这不是第二套 AI 架构。新 task 继续复用 `AiTaskSpec`、`executeAiTask`、`UnifiedAiRequestOrchestrator`、既有 provider、鉴权、计费和取消链路。

### i18n 键补齐并锁定命名空间

在中英文 locale 增加：

- `interviewerReview.errorCode`；
- `interviewerReview.display.hiringRecommendationDetail`。

扩展现有 namespace 测试，直接断言两个 locale 均存在这些运行时键。

### metadata 参数统一使用 cardMetadata

下一题草稿的 read/write/clear helper 参数统一改名为 `cardMetadata`，并补齐中文参数注释。DisplayModel 输入注释改为 `card.metadata.nextQuestionDraft`。

不修改 JSON schema、不迁移数据、不增加兼容分支。

## 核心数据结构

### NextQuestionSuggestionExecutor

独立执行器只承担下一题建议：

```ts
export type NextQuestionSuggestionExecutor = {
  /** 基于当前卡片表现生成新的下一题建议。 */
  suggestNextQuestion: (
    /** 问题、参考答案、候选人回答和上下文。 */
    input: CandidateAssessmentExecutorInput
  ) => Promise<NonNullable<CandidateAssessmentExecutorResult['nextQuestion']>>;
};
```

`CandidateAssessmentUseCase` 保留现有评分生成职责，但 `regenerateNextQuestion()` 必须只调用该独立执行器。

### replay_evidence 生产工厂

生产工厂只接收 PCM 格式、来源和可替换 provider 创建函数，不读取卡片、模式或 UI 状态。所有参数和返回结构必须有中文注释。

## TDD 验收

### Silero

- 先用失败测试证明 local 生产 processor 会注入 Silero 并设置 refine enabled。
- 先用失败测试证明 cloud remote 的 node factory 使用同一生产工厂。
- Silero 成功时统计为 `vadEngine: silero`。
- Silero provider 失败时仍生成 energy compact 或 raw fallback，不丢音频。

### 独立换题 task

- task spec 的 `taskType` 和 scope 为 `interviewer-next-question-suggestion`。
- prompt 不要求 assessment，只要求 nextQuestion。
- executor 走共享 raw-result 链路并输出下一题结构。
- `regenerateNextQuestion()` 只调用 `suggestNextQuestion()`，不调用 `assessCandidateAnswer()`。
- 取消、迟到结果丢弃、输入哈希变化保护和 error metadata 行为保持不变。

### i18n

- namespace 测试在 locale 修改前因两个键缺失而失败。
- 中英文 locale 补齐后测试通过。

### 命名漂移

- 下一题 metadata helper 的公共注释和参数统一表述为 card metadata。
- 现有 metadata 行为测试保持通过，证明只改命名、不改存储语义。

## 非目标

- 不拆分首次评分和首个下一题的组合请求。
- 不改变下一题确认建卡流程。
- 不新增 provider、计费或取消架构。
- 不改变 Silero 模型、阈值或 VAD 算法。
- 不修改复盘/评分 UI 布局。
- 不处理其他 i18n 命名空间。

## File Size and Split Recommendation

`CandidateAssessmentUseCase.ts` 已进入 300 行以上的拆分评估区，当前同时包含评分与换题写回流程。本轮只替换换题执行器以保持 TDD 改动闭环；后续建议将换题状态写回提取为 `NextQuestionSuggestionUseCase.ts`，由 `InterviewerAssessmentService` 保持唯一公开入口。

相关大型测试文件也超过 500 行。后续建议按 assessment、next-question、session-review 拆分，并共享固定 fixture；本轮不在行为优化中混入测试目录重构。
