# 双音频双模式架构设计

## 背景

当前前端子仓已经支持面试者模式的远端音频实时 STT：远端声音被识别为面试官问题，进入待确认问题区，用户点击发送后创建卡片并调用现有 QA 生成参考答案。复盘功能已经以单卡为核心，使用卡片问题、参考答案摘要和候选人实际回答生成单卡复盘，并聚合整轮复盘。

下一阶段需要支持双音频和双模式：

- 面试者模式：远端是问题来源，本地是候选人回答来源。
- 面试官模式：远端是候选人回答来源，本地是问题来源。

设计目标是在复用现有 STT、AI、卡片、复盘和 UI 基础设施的前提下，避免把两种模式实现成两套重复页面，也避免把语义不同的数据强行塞进同一个业务结构。

## 目标

- 引入模式和音频语义路由，让 remote/local 在不同模式下进入正确业务链路。
- 抽象中性的语音识别草稿，避免继续把所有实时 STT 文本都命名为问题。
- 让 local 音频复用现有 VAD、三轨音频优化、有效音频累计能力，但不进入实时 STT 主链路。
- 保持卡片作为一轮 interview exchange 的统一事实结构。
- 隔离面试者复盘和面试官评分的数据结构，但复用展示组件和 DisplayModel 适配层。
- 为后续面试官模式的单题评分、下一题建议和整轮候选人评价预留清晰边界。

## 非目标

- 第一阶段不重写 STT、AI provider、计费、鉴权、账户或调试文件基础设施。
- 第一阶段不引入完整事件流架构。
- 第一阶段不把 local 音频做实时 STT。
- 不把面试官评分强行复用到现有面试者复盘结构。
- 不把 `reasoning` 当作参考答案字段输入复盘或评分。

## 现有代码约束

- UI 必须只消费 `InterviewViewState`，不能直接访问 STT、AI、provider 或持久化实现。
- 业务代码需要在 `ai-interviewer` 子仓提交。
- 新增核心数据结构必须有中文注释。
- 所有实现必须按 TDD：先写失败测试，再最小实现，再重构。
- 当前 `pendingQuestion` 明确表示“待确认问题”，不适合直接承载面试官模式下的候选人回答。
- 当前 `AI_REQUEST_ANSWER` 在发送时会把 STT commit 结果拼到 question 并走 QA 生成链路，面试官模式不能原样复用该行为。
- 当前复盘结果写入 `card.metadata.review` 和 `session.metadata.review`，这些结构属于面试者复盘语义。

## 方案选择

采用“中性捕获草稿 + 模式路由”方案。

不采用最小补丁方案：继续复用 `pendingQuestion` 会造成语义错位，候选人回答容易被当作问题进入 QA 生成链路。

不采用完全事件流方案：长期更干净，但当前会触碰 IPC、STT、卡片、UI 状态机和 AI 链路，改动面过大。

推荐方案的核心是新增三个领域概念：

- `InterviewMode`：面试者模式或面试官模式。
- `AudioSemanticRole`：音频在业务上的语义，例如问题来源或候选人回答来源。
- `CaptureDraft`：remote 实时 STT 形成的中性待提交文本，由模式决定提交到问题还是回答。

## 模式与音频角色

模式映射如下：

| 模式 | remote 音频角色 | local 音频角色 |
| --- | --- | --- |
| 面试者模式 | `question_source` | `candidate_answer_source` |
| 面试官模式 | `candidate_answer_source` | `question_source` |

remote 继续作为实时 STT 主链路，因为两种线上面试模式都需要实时理解对方声音。

local 作为静默音频链路，只做采集、VAD、有效音频累计和卡片绑定；默认不实时转文本，避免打扰线上面试体验。

## CaptureDraft

`CaptureDraft` 是应用层中性草稿，不直接等同于问题。

建议字段：

- `id`：草稿 ID。
- `kind`：`question` 或 `candidate_answer`。
- `text`：识别出的文本。
- `source`：`stt` 或 `user`。
- `audioParty`：`remote`。
- `semanticRole`：根据模式解析出的音频语义。
- `createdAt` / `updatedAt`：草稿时间。

`CaptureDraft` 不绑定目标卡片。用户提交时才读取当前 active card；切换卡片不会清空 Pending，提交内容始终作用于提交时选中的卡片。

STT 处于 `starting`、`listening` 或 `stopping` 时锁定面试模式，避免同一段识别结果在处理中改变业务语义；回到 `idle` 后允许切换模式。模式或卡片切换都不主动清空 Pending，由用户自行确认或清理。

面试者模式下，remote STT 生成 `captureDraft(kind: question)`。点击发送后创建新卡，写入 `questionText`，并调用现有 QA 生成参考答案。

面试官模式下，remote STT 生成 `captureDraft(kind: candidate_answer)`。点击发送后写入当前卡的 `metadata.candidateAnswerText`，再触发面试官模式 AI 评分和下一题建议。

`pendingQuestion` 可以在兼容期由 `CaptureDraft` 映射出来供旧 UI 使用，但新逻辑不应继续把它作为唯一领域概念。

## 卡片事实结构

`InterviewCard` 继续表示一轮 exchange，不拆成问题卡和回答卡两类。

共享事实数据包括：

- `questionText`：本轮问题。
- `summary` / `keyPoints` / `explanation`：参考答案或建议答案。
- `metadata.candidateAnswerText`：候选人实际回答文本。
- `metadata.audioBindings`：本轮相关音频片段引用。

`reasoning` 只表示开启思考模式时的流式思考展示或记录，不属于参考答案事实结构。复盘和评分输入不得把 `reasoning` 作为参考答案依据，也不应要求 AI 生成业务 `reasoning` 字段。

## 音频绑定

音频绑定只记录事实，不直接触发业务评价。

建议在卡片 metadata 下新增 `audioBindings` 命名空间：

- `questionSource`：问题来源音频片段。
- `candidateAnswerSource`：候选人回答来源音频片段。
- 每个片段记录 `audioParty`、`semanticRole`、时长、有效语音时长、存储引用、绑定时间和采集配置摘要。

面试者模式中：

- remote 实时 STT 创建问题卡。
- local 音频绑定为该卡的候选人回答来源。
- 复盘时可选择将 local 音频转写为 `candidateAnswerText`。

面试官模式中：

- local 音频绑定为当前卡的问题来源。
- remote 实时 STT 生成候选人回答草稿。
- 发送后 remote 草稿写入当前卡的 `candidateAnswerText`。

没有当前卡时，音频片段不能静默写入上一张卡。应作为未绑定片段保留，并提供恢复入口。

## 面试者模式流程

1. remote 音频进入实时 STT。
2. STT 结果进入 `captureDraft(kind: question)`。
3. 用户点击发送。
4. 创建新卡，写入 `questionText`。
5. 通过现有 QA 链路生成参考答案。
6. local 音频静默绑定到当前 exchange，作为候选人回答来源。
7. 单卡复盘时，可基于 local 音频转写补充 `candidateAnswerText`。
8. 单卡复盘写入 `card.metadata.review`。
9. 整轮复盘写入 `session.metadata.review`。

## 面试官模式流程

面试官模式第一张卡必须先由用户创建或选择，不能自动写入上一张卡。

1. 用户创建或选择当前问题卡。
2. remote 音频进入实时 STT。
3. STT 结果进入 `captureDraft(kind: candidate_answer)`。
4. 用户点击发送。
5. 先持久化当前卡 `metadata.candidateAnswerText`。
6. 发起面试官模式 AI 请求。
7. AI 返回当前卡单题评分和下一题候选。
8. 当前卡评分写入 `card.metadata.interviewerAssessment`。
9. 下一题候选进入来源卡的 `card.metadata.nextQuestionDraft`，不直接创建卡。
10. 用户可以换题或重新生成下一题候选。
11. 用户确认后，才基于 `card.metadata.nextQuestionDraft` 创建下一张卡，并设为 active card。

无 active card 时：

- 候选人回答草稿可以保留。
- 发送按钮不落库、不发 AI。
- UI 提示先创建或选择问题卡。

## 评价数据边界

面试者复盘和面试官评价不共用同一组业务 schema。

| 数据 | 面试者模式 | 面试官模式 |
| --- | --- | --- |
| 单卡结果 | `card.metadata.review` | `card.metadata.interviewerAssessment` |
| 整轮结果 | `session.metadata.review` | `session.metadata.interviewerReview` |
| 下一题候选 | 不适用 | `card.metadata.nextQuestionDraft` |
| 展示层 | DisplayModel adapter | DisplayModel adapter |

`card.metadata.review` 回答“我有没有答好、哪里薄弱、怎么复习”。

`card.metadata.interviewerAssessment` 回答“候选人这题答得如何、风险点是什么、是否需要追问、下一步怎么考察”。

`session.metadata.interviewerReview` 聚合本候选人本场面试的所有单题评分，输出综合多维度评价、能力趋势、岗位匹配度、风险点和下一轮建议。

UI 组件可以复用，但必须通过 adapter 将不同领域结构映射为 DisplayModel。不要让 UI 直接依赖某个模式的原始 schema。

## 面试官 AI 任务

面试官模式至少包含三个任务语义：

- `candidateAssessment`：基于当前问题、参考答案、候选人回答和上下文生成单题评分。
- `nextQuestionSuggestion`：基于当前题表现、岗位 JD、候选人简历、历史摘要生成下一题候选。
- `interviewerSessionReview`：聚合本候选人的所有单题评分，生成整场综合评价。

阶段 2 可以把 `candidateAssessment` 和 `nextQuestionSuggestion` 放在一次 AI 请求中返回，但持久化边界仍应分开：

- 当前卡写 `interviewerAssessment`。
- 下一题写来源卡的 `card.metadata.nextQuestionDraft`。

整轮面试官评价只能聚合已存在的单题评分，不应跳过单题评分直接让 AI 脑补全场结论。

## UI 边界

页面不复制两套。复用当前 overlay 和卡片区域，但 ViewModel 要带模式语义。

面试者模式：

- 草稿区显示为问题草稿。
- 主按钮语义为生成答案。
- 卡片重点展示参考答案和面试者复盘。

面试官模式：

- 草稿区显示为候选人回答草稿。
- 主按钮语义为提交回答并评分。
- 当前卡展示候选人回答和单题评分。
- 悬浮窗展示下一题候选，支持换题、重新生成和确认创建下一卡。

下一题候选没有确认前不得出现在卡片列表。

## 错误处理

- 面试官模式没有 active card 时，不写入上一张卡，不发 AI。
- `candidateAnswerText` 必须先持久化，再发起 AI 评分。
- AI 评分成功但下一题生成失败时，当前卡评分仍然保留，下一题草稿进入错误状态，可重新生成。
- 下一题草稿未确认前不创建卡片。
- local 音频绑定失败不阻塞 remote STT 和发送主链路，但需要记录可恢复状态。
- 复盘或评分输入不得使用 `reasoning` 作为参考答案依据。
- 调试文件和日志不得记录敏感音频、完整密钥或不可控原始 provider 错误正文。

## 测试要求

实现时必须严格按 TDD 推进：先写或调整失败测试，确认失败原因命中目标行为，再写最小实现，最后在测试保持通过的前提下重构。任何无法被自动化测试证明的业务改动都不视为完成。

测试需要按层覆盖，避免只验证 happy path。

### 领域纯函数测试

- `InterviewMode` 能稳定映射 remote/local 的 `AudioSemanticRole`。
- 面试者模式下 remote STT 生成 `CaptureDraft(kind: question)`。
- 面试官模式下 remote STT 生成 `CaptureDraft(kind: candidate_answer)`。
- local 音频在面试者模式下解析为 `candidate_answer_source`。
- local 音频在面试官模式下解析为 `question_source`。
- 未知或缺失模式必须落入明确默认值或错误结果，不能静默使用上一轮模式。

### Application 和 action 测试

- `CaptureDraft(kind: question)` 在面试者模式下提交为新卡 `questionText`。
- 面试者模式提交问题后仍调用现有 QA 参考答案链路，旧行为不回归。
- 面试者模式发送时，现有 STT commit 结果仍可合并进问题文本。
- `CaptureDraft(kind: candidate_answer)` 在面试官模式下提交为当前卡 `metadata.candidateAnswerText`。
- 面试官模式提交候选人回答时不能调用现有 QA 参考答案链路。
- 面试官模式必须先持久化 `candidateAnswerText`，再发起面试官 AI 请求。
- `candidateAnswerText` 持久化失败时，不发起面试官 AI 请求。
- 面试官模式无 active card 时不会写入上一张卡，也不会发 AI。
- 面试官模式无 active card 时，候选人回答草稿保留为可恢复状态。
- 面试官模式提交成功后，当前卡仍保持 active，直到用户确认下一题草稿。

### Metadata 和持久化测试

- 面试官单题评分写入 `card.metadata.interviewerAssessment`，不污染 `card.metadata.review`。
- 面试者单卡复盘写入 `card.metadata.review`，不读取或覆盖 `interviewerAssessment`。
- 面试官整轮评价写入 `session.metadata.interviewerReview`，不污染 `session.metadata.review`。
- 面试者整轮复盘写入 `session.metadata.review`，不读取或覆盖 `interviewerReview`。
- 面试官整轮评价只聚合已有的 `interviewerAssessment`，不得直接读取面试者复盘 `review` 作为候选人评分来源。
- 更新候选人回答后，应让相关面试官单题评分进入 stale 或可重新生成状态。
- 删除卡片后，相关 `card.metadata.nextQuestionDraft` 或评分进行中状态随卡片一并删除，不能继续被确认。

### AI 输入构造测试

- 面试者单卡复盘输入只使用 `questionText`、`summary`、`keyPoints`、`explanation` 和 `candidateAnswerText`。
- 面试官单题评分输入只使用当前问题、参考答案摘要、候选人回答、简历、JD 和必要上下文。
- 复盘和评分输入构造器都不得把 `reasoning` 当作参考答案字段。
- 面试官整轮评价输入只能聚合单题评分摘要，不能跳过单题评分直接拼接全量卡片让 AI 脑补综合结论。
- `candidateAssessment` 和 `nextQuestionSuggestion` 同请求或分请求都必须能写入各自独立的持久化目标。
- AI 评分成功但下一题生成失败时，当前卡评分必须保留，`card.metadata.nextQuestionDraft` 进入 error 状态并允许重试。

### NextQuestionDraft 状态机测试

- 下一题候选先进入来源卡的 `card.metadata.nextQuestionDraft`，确认前不创建新卡。
- 确认 `card.metadata.nextQuestionDraft` 后才创建新卡，并将新卡设为 active card。
- 重新生成下一题会替换当前 draft，不创建卡片。
- 取消或关闭下一题 draft 不创建卡片。
- 下一题 draft 绑定来源卡 ID；来源卡变化或删除时不能被错误确认到新卡。
- 换题、重新生成和确认创建必须是幂等或有明确防重入保护。

### 音频绑定测试

- local 音频绑定只记录音频事实，不触发实时 STT。
- 面试者模式 local 音频绑定到 `audioBindings.candidateAnswerSource`。
- 面试官模式 local 音频绑定到 `audioBindings.questionSource`。
- 无 active card 时，local 音频进入 unbound 状态，不写入上一张卡。
- local 音频绑定失败不阻断 remote STT、提交草稿和 AI 请求主链路。
- 音频绑定记录必须包含 `audioParty`、`semanticRole`、时长、有效语音时长、存储引用、绑定时间和采集配置摘要。

### UI ViewModel 和 Storybook 测试

- UI ViewModel 在面试者模式下显示问题草稿和生成答案按钮语义。
- UI ViewModel 在面试官模式下显示候选人回答草稿和提交评分按钮语义。
- 面试官模式无 active card 时，发送入口禁用或进入明确错误提示状态。
- 面试官模式评分中、评分成功、下一题生成失败、下一题候选待确认都必须有 Storybook 状态。
- 面试者模式现有 Idle、Capturing、FinalizedQuestion、AwaitingAI、Generated、Error 状态不能回归。
- 展示组件通过 DisplayModel adapter 消费数据，不能直接依赖 `review` 或 `interviewerAssessment` 原始 schema。

## 分阶段交付

### 阶段 1：双模式双音频基础设施

- 新增 `InterviewMode`、`AudioSemanticRole`、`CaptureDraft` 和模式路由。
- 将 remote STT 的产物从问题专用概念逐步迁移到中性草稿。
- 支持面试官模式下将候选人回答草稿写入当前卡。
- 建立 local 音频绑定模型，复用已有音频优化能力，不做实时 STT。
- 保持现有面试者模式行为不回归。

### 阶段 2：面试官模式 AI 闭环

- 新增面试官单题评分任务和持久化结构。
- 新增下一题候选草稿和确认建卡流程。
- 新增面试官整轮评价任务和持久化结构。
- 通过 DisplayModel adapter 复用现有结构化展示组件。

### 阶段 3：复盘与评分体验增强

- 支持单卡从绑定音频转写生成缺失的 `candidateAnswerText` 或 `questionText`。
- 统一云端 STT、local 和 remote 的底层音频处理能力，并支持双方音频按提交边界
  保存和绑定；详细设计见
  `2026-07-15-unified-audio-processing-and-replay-transcription-design.md`。
- 优化面试者复盘和面试官评分 prompt。
- 增加图标、维度可视化和更丰富的状态展示。
- Prompt、五维评分、图表、Storybook 视觉门禁和分模块交付的详细设计见
  [复盘与评分 Prompt、五维评价及可视化设计](2026-07-17-replay-scoring-prompt-visualization-design.md)。

## 实现计划细化事项

- `audioBindings` 的底层音频存储引用需要在实现计划中结合现有 preload/main 音频管线选择最小接入点；设计边界固定为“绑定音频事实，不触发实时 local STT”。
- 面试官模式第一张问题卡的创建入口第一阶段采用手动创建或选择；题库或 AI 首题生成放到后续阶段。
- `candidateAssessment` 和 `nextQuestionSuggestion` 可以根据现有 AI 执行器边界决定同请求或分请求；设计边界固定为“当前卡评分和下一题草稿分开持久化”。
