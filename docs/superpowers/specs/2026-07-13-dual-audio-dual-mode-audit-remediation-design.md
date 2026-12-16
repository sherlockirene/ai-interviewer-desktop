# 双音频双模式审计修正设计

## 背景

现有双音频双模式实现已经完成阶段 1、阶段 2 的主要业务链路：

- 面试者模式下，remote 音频作为问题来源，local 音频作为候选人回答证据。
- 面试官模式下，remote 音频作为候选人回答来源，local 音频作为问题来源证据。
- 候选人回答先持久化，再生成单题评分和下一题草稿。
- 单题评分、整轮评分和面试者复盘使用相互隔离的 metadata。
- 下一题草稿确认前不创建卡片。

审计同时发现三个需要修正的边界：

1. STT 开启时仍允许切换面试模式，可能改变同一段 Pending 文本的实时语义。
2. 单题评分的迟到结果保护没有覆盖完整参考答案和面试上下文，状态变化也没有完整传播到卡片与整轮评分。
3. 下一题确认只有进程内防重入，部分持久化失败后仍可能重复创建卡片。

此外，`InterviewReplayService` 已承担过多职责，需要在不改变公共 API 的前提下进行针对性拆分。

## 目标

- STT 监听期间固定面试模式，避免一段实时音频跨模式解释。
- 保持 active card 为用户当前明确操作目标，不给 Pending 或 CaptureDraft 绑定卡片。
- 用完整输入指纹保护单题评分，统一传播 `stale` 状态。
- 让单题和整轮状态变化明确反映在对应卡片、卡片列表和详情区域。
- 让下一题确认具备跨重试、跨部分失败的持久化幂等能力。
- 将音频绑定、面试官评分和下一题确认从大门面中拆出，同时保持调用方接口稳定。

## 非目标

- 本轮不实现绑定音频自动转写。
- 本轮不修改 STT provider、AI provider、鉴权、计费或账户架构。
- 本轮不持久化面试模式到 session metadata。
- 本轮不重写 replay 页面、卡片仓库或完整事件流架构。
- 本轮不主动清空或迁移用户的 Pending 文本。

## 模式与 Pending 规则

### 模式锁定

- STT 状态为 listening、starting 或 stopping 时，模式切换入口禁用。
- STT 完全停止后，模式切换入口恢复。
- 禁用状态必须通过 ViewModel 暴露，UI 不自行读取 STT controller。
- UI 显示简短说明，明确需要停止 STT 后才能切换模式。

### Pending 所有权

- Pending 文本由用户控制。
- 模式切换、active card 切换和 session 内卡片浏览都不得主动清空 Pending。
- STT 停止后切换模式时，现有 Pending 按新模式解释。
- 卡片始终允许自由切换。

### 提交语义

- 面试者模式提交时，Pending 作为问题创建新卡并进入现有 QA 链路。
- 面试官模式提交时，Pending 写入提交瞬间的 active card。
- 面试官模式没有 active card 时，提交入口禁用；Pending 保留，不落库、不调用 AI。
- `CaptureDraft` 不再包含 `targetCardId`。
- 删除目标卡不匹配分支；active card 是提交目标的唯一事实来源。
- `CaptureDraft` 仅描述文本、来源、音频物理方和当前模式下的业务语义。

## 单题评分输入指纹

### 指纹字段

单题评分指纹必须覆盖所有会影响评分结论的稳定输入：

- `questionText`
- `summary`
- `keyPoints`
- `explanation`
- `candidateAnswerText`
- 面试上下文版本或稳定摘要，包括简历、岗位 JD 和 prompt context

`reasoning` 不得进入指纹或评分输入。

### 生成与迟到结果保护

1. 发起评分前读取完整卡片和会话上下文，生成 `inputHash`。
2. 将本次 `inputHash` 记录到 generating metadata。
3. AI 返回后重新读取最新完整输入并计算 hash。
4. hash 不一致时丢弃迟到结果，不覆盖最新状态。
5. hash 一致时写入 ready 结果，并保留生成使用的 `inputHash`。

### Stale 传播

以下输入变化时，当前卡片必须发生状态传播：

- `interviewerAssessment.status = stale`
- 保留旧 assessment result，供用户查看
- 清除该卡 `nextQuestionDraft`
- 卡片 ViewModel 显示“评分已过期”

任何 ready 单题评分发生变化或重新生成成功时：

- `session.metadata.interviewerReview.status = stale`
- 保留旧整轮评分 result
- 整轮区域显示“部分单题内容已变化，请重新生成”

整轮评分只聚合 `status = ready` 且当前输入指纹仍匹配的单题评分。

## 卡片和 UI 状态

### 单题状态

卡片列表和卡片详情必须统一展示：

- `generating`：评分生成中
- `ready`：评分可用
- `stale`：评分已过期，可重新生成
- `error`：评分失败并展示稳定错误码

### 整轮状态

整轮评分支持：

- `generating`
- `ready`
- `stale`
- `error`

ViewModel 负责把 metadata 映射为展示状态。UI 通过 ViewModel 和 DisplayModel adapter 消费数据，不直接访问持久化仓库。

Storybook 至少覆盖：

- STT 监听中模式切换禁用
- 单题评分 stale
- 单题评分重新生成中
- 单题评分变化导致整轮 stale
- 整轮 stale 且旧结果仍可见

## 下一题确认幂等

### Draft identity

- ready 的 `NextQuestionDraft` 必须具有稳定 `draftId`。
- 新卡 metadata 记录 `sourceDraftId` 和 `sourceCardId`。
- 同一个 draft 在任意时刻最多对应一张新卡。

### 确认流程

1. 校验来源卡和 ready draft。
2. 按 `sourceDraftId` 查找已创建卡片。
3. 已存在时直接返回该卡，并再次尝试清理来源 draft。
4. 不存在时，通过一次持久化调用创建包含题目、参考答案和来源标识的完整卡片。
5. 创建成功后清理来源卡 draft。
6. 清理失败时保留可重试状态；再次确认必须命中已有卡片，不能重复创建。

现有进程内确认锁继续保留，用于快速阻止连续点击；`sourceDraftId` 负责跨重试和部分失败幂等。

## 音频绑定修正

- local 音频仍只做采集、VAD、有效语音累计、持久化引用和卡片绑定。
- local 音频不得进入实时 STT。
- `unboundAudioSegments` 按 `segmentId` 幂等合并。
- local 绑定失败不得阻塞 remote STT、Pending 提交或 AI 主链路。
- 阶段 3 的绑定音频自动转写继续作为独立任务。

## 服务拆分

### CaptureDraftCoordinator

负责：

- Pending 到 CaptureDraft 的模式路由
- 面试者模式创建问题卡
- 面试官模式保存候选人回答

不负责 UI、STT provider 或评分生成。

### ReplayAudioBindingService

负责：

- local 音频绑定
- unbound 保存、去重和恢复
- 已绑定音频删除协调

不触发实时 STT。

### InterviewerAssessmentService

负责：

- 完整评分输入指纹
- 单题 `generating/ready/stale/error`
- 下一题生成状态
- 整轮评分失效传播
- 迟到结果保护

### NextQuestionConfirmationService

负责：

- `draftId/sourceDraftId`
- 完整卡片原子创建
- 持久化幂等和部分失败恢复

### InterviewerSessionReviewService

负责：

- 聚合有效的 ready 单题评分
- 整轮 `generating/ready/stale/error`
- 保留 stale 历史结果

不得读取 `card.metadata.review` 作为候选人评分来源。

### InterviewReplayService

- 保留现有公共方法签名，作为兼容门面。
- 将音频绑定、评分、下一题确认和整轮评分委托给上述服务。
- 会话、卡片列表、订阅和已有调用方不整体迁移。
- 不在本轮拆分无关的 replay 查询、导出或普通面试者 QA 逻辑。

## 文档口径修正

`nextQuestionDraft` 保持存储在来源卡 metadata，而不是 session metadata。该实现能够天然绑定来源卡，并简化删除和多卡隔离。

需要同步更新早期阶段 2 计划中的旧描述：

- 单题评分：`card.metadata.interviewerAssessment`
- 下一题草稿：`card.metadata.nextQuestionDraft`
- 整轮评分：`session.metadata.interviewerReview`

## 错误处理

- 无 active card：保留 Pending，不写卡、不评分。
- 候选人回答持久化失败：不发起评分请求。
- 输入指纹变化：丢弃迟到结果，不写 error 覆盖新状态。
- 评分成功但下一题无效：保留评分，下一题进入 error。
- 下一题部分持久化失败：通过 `sourceDraftId` 恢复，不重复建卡。
- 音频绑定失败：记录安全错误和可恢复状态，不阻断主链路。
- 错误和日志不得记录原始音频、密钥或不可控 provider 错误正文。

## TDD 与验证要求

实现必须分四批严格执行红灯、绿灯和重构：

### 批次 1：模式锁定和草稿简化

- STT listening/starting/stopping 时模式入口禁用。
- STT 停止后可以切换模式。
- 模式和卡片切换不清空 Pending。
- 面试官提交使用提交瞬间 active card。
- 无 active card 时保留 Pending。
- 删除 `targetCardId` 相关测试和分支。

### 批次 2：评分指纹和 stale 传播

- 任一评分输入变化都会使当前单题评分 stale。
- 参考答案或上下文在请求期间变化时，迟到结果被丢弃。
- 单题评分变化使整轮评分 stale，并保留旧结果。
- 卡片 ViewModel、UI 和 Storybook 正确展示 stale。

### 批次 3：下一题持久化幂等

- 连续确认只创建一张卡。
- 创建成功但清理 draft 失败后重试，不重复创建。
- 模拟应用重新进入后，仍能通过 `sourceDraftId` 找回已创建卡。
- 新卡创建时题目、参考答案和来源标识一次写入。

### 批次 4：服务拆分和统一回归

- 门面公共 API 不变。
- audio、assessment、confirmation 和 session review 测试分别落到新服务。
- `unboundAudioSegments` 重复恢复不会产生重复记录。
- 面试者 QA、面试官评分、整轮复盘、整轮评分和 local 音频绑定回归通过。
- 所有测试禁止并行运行。
- 新增关键数据结构和参数必须有中文注释。

## 验收标准

- STT 运行期间无法切换面试模式，卡片仍可自由浏览。
- Pending 不会因模式或卡片切换被自动清空。
- 面试官提交始终操作提交瞬间的 active card。
- 评分不会覆盖更新后的问题、参考答案、候选人回答或上下文。
- stale 状态能够在对应卡片和整轮区域明确展示。
- 下一题确认在连续点击、部分失败和重新进入后都不会重复建卡。
- `InterviewReplayService` 保持兼容门面，核心职责迁移到独立服务。
- 阶段 3 音频自动转写不混入本轮范围。
