# 复习计划 AI 诊断与动态调整设计

**日期：** 2026-08-10  
**状态：** 已确认

**关联设计：**

- [卡片复习计划与长期成长设计](./2026-07-22-card-review-plan-design.md)
- [AI 任务策略与 Provider 适配统一设计](./2026-08-09-unified-ai-task-policy-and-provider-adaptation-design.md)
- [复盘与评分体验增强设计](./2026-07-16-stage3-review-optimization-design.md)

## 结论

复习计划的动态调整采用“两段式 AI”方案：

1. 客户端先从现有计划、练习、单卡复盘、FSRS 和队列中计算确定性事实；
2. `review-plan-diagnosis` 只解释跨卡片问题并给出行动意图，不直接修改计划；
3. 只有诊断明确建议调整，或用户主动要求调整时，才执行
   `review-plan-adjustment` 生成计划补丁；
4. LangGraph 负责节点编排、校验、幂等、自动应用小调整，以及暂停等待用户确认重大调整；
5. SQLite 业务数据仍是唯一真相源，Graph State 不保存正文、音频或完整 AI 结果。

本方案不把所有历史交给 AI，也不让 AI 重新计算 FSRS、阶段进度、完整度或队列。

## 当前基础与真实缺口

现有程序已经具备以下确定性能力：

- `ReviewPlanEvaluationService` 根据真实 Attempt 生成计划评估；
- `reviewPlanEvaluationFindings` 已覆盖连续困难、阶段停滞、队列顺延、AI 分数下降、
  AI 复盘覆盖不足和稳定推进六类诊断；
- `ReviewPlanStageEvaluator` 计算阶段规则、当前值、目标值和证据 Attempt；
- `reviewPlanProgressAggregation` 计算计划进度、阶段进度、今日完成、AI 覆盖、成长分数和
  FSRS 状态分布；
- `ReviewPlanGraphRunner` 已用于初始计划生成、校验、一次定向修复和版本提交；
- `ReviewPlanEvaluation.aiStatus`、`aiArtifactId` 和 `ai_insight` 已预留 AI 增强边界。

当前缺口是：AI 增强诊断尚未真正执行，Graph 的 `evaluate`、`adjust` 业务操作也没有接入。
因此不能直接让 LangGraph“分析全部历史”，而应先建立稳定、可测试的诊断快照。

## 目标

- 从多个卡片的练习与单卡复盘中发现确定性规则难以表达的共性问题；
- 告诉用户“发生了什么、为什么、优先做什么”，并引用可核对证据；
- 根据当前模型的实际上下文预算选择最有价值的完整证据；
- 允许 AI 能力不足或返回不完整时保留确定性诊断和部分有效结果；
- 动态调整必须生成新计划版本，不覆盖历史版本；
- 自动调整范围有限且可审计，重大变化必须由用户确认。

## 非目标

- 不改变 FSRS 的记忆状态计算和下次到期时间；
- 不在每次保存卡片时都调用计划诊断 AI；
- 不发送原始音频、完整历史回答、完整参考答案或所有卡片；
- 不用 AI 重新计算阶段规则、计划完整度和当日队列；
- 不重新设计已经确认的“当前诊断”和“计划调整”UI；
- 不建立第二套 AI 请求、解析、debug、Provider 或计费链路。

## 方案选择

### 采用：诊断与调整分成两个 AI 任务

优点：职责清楚；普通诊断不会误改计划；弱模型输出更稳定；只有必要时才产生第二次请求；
诊断和补丁可以分别校验、重试和审计。

代价：真正调整计划时会比单请求多一次 AI 调用。该成本只在风险触发或用户主动请求时发生，
不会占用实时面试资源。

### 不采用：一次请求同时诊断并返回完整计划

请求数量少，但模型需要同时解释问题、重构阶段、分配卡片并处理权限边界，容易出现“诊断合理、
补丁错误”或无理由大改计划，也无法独立重试其中一部分。

### 不采用：只保留确定性规则

最稳定且没有额外 AI 成本，但只能报告预先编码的六类情况，无法识别多张卡共同缺少的表达结构、
证据模式或内容主题，无法实现用户期望的动态计划。

## 职责边界

| 模块 | 负责 | 不负责 |
| --- | --- | --- |
| 确定性评估 | 规则触发、聚合指标、阶段进度、FSRS 和队列事实 | 生成跨卡片语义结论 |
| 诊断快照构建 | 短编号、证据选择、上下文预算、输入完整度 | 调用 Provider |
| 诊断 TaskSpec | Prompt、JSON Schema、解析恢复、业务最低结构 | 修改计划 |
| 调整 TaskSpec | 基于已确认诊断生成声明式候选补丁 | 直接写数据库 |
| 调整校验器 | 引用、范围、完整性和冲突校验 | 推测 AI 意图 |
| LangGraph | 编排、重放、路由、中断和恢复 | 保存业务正文 |
| 版本提交服务 | 事务创建新版本并写审计事实 | 调用 AI |
| UI | 展示来源、证据、完整度和确认动作 | 自行计算诊断或计划状态 |

## AI 诊断输入

诊断输入不是新真相源，而是从现有结构生成的一次性快照。所有真实 ID 在进入 Prompt 前映射为
`S1`、`C1`、`A1`、`M1` 等短编号；映射表不进入 AI 正文。

```ts
export interface ReviewPlanDiagnosisTaskInput {
  /** 当前计划的稳定目标和投入约束。 */
  plan: {
    /** 当前计划标题。 */ title: string;
    /** 当前计划目标。 */ goal: string;
    /** 当前计划持续天数。 */ durationDays: number;
    /** 用户计划的每日投入分钟数。 */ dailyMinutes: number;
    /** 用户选择的复习强度。 */ intensity: 'light' | 'standard' | 'intensive';
    /** 由客户端日期计算得到的已进行天数。 */ elapsedDays: number;
    /** 由客户端日期计算得到的剩余天数。 */ remainingDays: number;
  };
  /** 客户端已确定性计算的计划执行摘要。 */
  execution: {
    /** 计划卡片至少练习过一次的比例。 */ planProgress: number;
    /** 当前全部阶段规则的达成比例。 */ stageTargetProgress: number;
    /** 今日正式安排的卡片数量。 */ todayScheduledCount: number;
    /** 今日已完成的正式卡片数量。 */ todayCompletedCount: number;
    /** 完成态练习中可用 AI 单卡复盘的比例。 */ aiReviewCoverage: number;
    /** 当前卡片在 FSRS 四种记忆状态中的数量。 */
    memoryCounts: Record<'new' | 'learning' | 'review' | 'relearning', number>;
    /** 当前计划相关的队列数量摘要。 */
    queue: {
      /** 当前即可练习的卡片数。 */ readyCount: number;
      /** 今天稍后到期的卡片数。 */ laterCount: number;
      /** 因每日预算而顺延的卡片数。 */ deferredCount: number;
      /** 已超过正式到期时间的卡片数。 */ overdueCount: number;
    };
  };
  /** 当前版本全部阶段及其确定性规则结果。 */
  stages: ReviewPlanDiagnosisStageInput[];
  /** 触发本次评估的确定性事实。 */
  triggers: ReviewPlanDiagnosisTriggerInput[];
  /** 按触发原因和任务预算选择的完整卡片证据。 */
  evidenceCards: ReviewPlanDiagnosisCardInput[];
  /** 本次快照实际保留的数据覆盖情况。 */
  inputCompleteness: {
    /** 可用计划卡片数量。 */ availableCardCount: number;
    /** 实际进入请求的卡片数量。 */ includedCardCount: number;
    /** 可用完成态练习数量。 */ availableAttemptCount: number;
    /** 实际进入请求的练习数量。 */ includedAttemptCount: number;
    /** 是否因任务输入预算舍弃了低优先级证据。 */ budgetLimited: boolean;
  };
}

export interface ReviewPlanDiagnosisStageInput {
  /** 本次请求内的阶段短编号。 */ stageRef: string;
  /** 阶段标题。 */ title: string;
  /** 阶段目标。 */ objective: string;
  /** 主阶段或短期补救阶段。 */ kind: 'main' | 'remedial';
  /** 完成、当前或等待状态。 */ status: 'completed' | 'active' | 'pending';
  /** 阶段确定性进度。 */ progressPercent: number;
  /** 每条退出规则的当前值、目标值和是否达成。 */
  rules: Array<{
    /** 客户端支持的规则类型。 */ type: string;
    /** 当前确定性数值。 */ currentValue: number;
    /** 计划要求的目标数值。 */ targetValue: number;
    /** 当前规则是否达成。 */ satisfied: boolean;
  }>;
}

export interface ReviewPlanDiagnosisTriggerInput {
  /** 现有确定性诊断的稳定原因码。 */ code: string;
  /** 重点处理、持续观察或稳定推进。 */ tone: 'focus' | 'watch' | 'stable';
  /** 支撑触发的短编号或聚合指标。 */ evidenceRefs: string[];
}

export interface ReviewPlanDiagnosisCardInput {
  /** 本次请求内的卡片短编号。 */ cardRef: string;
  /** 所属阶段短编号。 */ stageRef: string;
  /** 卡片当前优先级。 */ priority: 'high' | 'medium' | 'low';
  /** 完整保留的题目文本；预算不足时舍弃整张证据卡，不截断 JSON。 */ questionTitle: string;
  /** 卡片进入计划时冻结的单卡总分。 */ baselineScore?: number;
  /** 已有单卡复盘确定的复习重点。 */ reviewFocus?: string;
  /** 当前 FSRS 记忆状态摘要。 */
  memory?: {
    /** 当前记忆阶段。 */ state: 'new' | 'learning' | 'review' | 'relearning';
    /** 当前稳定度。 */ stability: number;
    /** 当前难度。 */ difficulty: number;
    /** 累计遗忘次数。 */ lapses: number;
  };
  /** 按触发类型选择的最近少量练习证据。 */
  attempts: ReviewPlanDiagnosisAttemptInput[];
}

export interface ReviewPlanDiagnosisAttemptInput {
  /** 本次请求内的练习短编号。 */ attemptRef: string;
  /** 正式排期或额外强化。 */ mode: 'scheduled' | 'reinforcement';
  /** 用户最终自评。 */ selfRating?: 'again' | 'hard' | 'good' | 'easy';
  /** 已有单卡复盘的确定性总分。 */ aiTotalScore?: number;
  /** 已有单卡复盘的五维合法分数。 */
  dimensionScores?: Partial<
    Record<
      'relevance' | 'reliability' | 'coverage' | 'substantiation' | 'clarity',
      number
    >
  >;
  /** 已有单卡复盘给出的简短全局结论。 */ reviewSummary?: string;
  /** 已有单卡复盘中按维度提取的缺口。 */ gaps?: string[];
  /** 已有单卡复盘中按维度提取的可执行动作。 */ improvementActions?: string[];
}
```

### 字段来源

| 诊断输入 | 现有真相源 |
| --- | --- |
| 计划目标与投入 | `ReviewPlanVersion` |
| 阶段结构与成功规则 | `ReviewPlanVersionBundle.stages` |
| 计划和阶段进度 | `aggregateReviewPlanProgress`、`ReviewPlanStageEvaluator` |
| 六类触发事实 | `ReviewPlanEvaluation.triggerReasons` |
| 自评、时间和回答是否有效 | `PracticeAttempt` |
| 分数、五维、缺口和改进动作 | `CardReviewMetadata` |
| 记忆状态 | `CardMemoryState` |
| 今日队列和顺延 | `DailyQueueSnapshot` |

不新增与这些字段重复的长期状态。

## 上下文选择与防膨胀

不使用 `8192` 或其他固定模型窗口作为设计标准。诊断 TaskSpec 使用统一 AI 请求策略得到当前
Provider、模型和用户设置下的 `inputBudgetTokens`，再执行自己的选择规则。

固定保留顺序：

1. 计划目标、投入、执行摘要和输入完整度；
2. 全部阶段的确定性进度和规则结果；
3. 本次确定性触发事实；
4. 触发事实直接引用的卡片和 Attempt；
5. 当前阶段高优先级卡片；
6. 用于补充趋势解释的其他近期卡片。

具体选择规则：

- 连续困难：保留相关卡最近两次正式练习；
- AI 分数下降：保留参与前后窗口比较的四次已评分练习；
- 阶段停滞：保留当前阶段最近一次有效练习和阶段规则；
- 队列顺延：只保留队列聚合数量，不发送所有队列项；
- AI 覆盖不足：只发送覆盖指标，AI 只能建议补齐复盘，不能推断能力原因；
- 用户主动诊断：优先当前阶段、高优先级、近期困难和近期下降卡片；
- 所有条目按原子对象选择，预算不足时舍弃低优先级完整条目，不截断最终 JSON；
- 不发送音频正文、转写全文、原始回答全文、完整参考答案、简历、岗位或无关会话；
- `reviewSummary`、`gaps`、`improvementActions` 复用已有单卡复盘，不额外调用 AI 压缩。

当核心结构本身超过预算时，本次 AI 诊断不执行，确定性诊断继续显示，并记录稳定的
`diagnosis_input_budget_insufficient` 状态。

## AI 诊断输出

AI 只能返回解释和行动意图，不能返回新的 FSRS 时间、阶段进度、完整度或已生效计划。

```ts
export interface ReviewPlanAiDiagnosisProposal {
  /** 本轮跨卡片诊断的一句话结论。 */
  summary: string;
  /** 根据实际输入覆盖得出的诊断置信度。 */
  confidence: {
    /** 高、中、低置信度。 */ level: 'high' | 'medium' | 'low';
    /** 说明影响置信度的证据覆盖，不得宣称模型自身概率。 */ reason: string;
  };
  /** 有真实短编号证据支撑的 AI 洞察。 */
  insights: Array<{
    /** 用户可快速理解的结论。 */ title: string;
    /** 解释跨卡片模式及其影响。 */ detail: string;
    /** 重点处理、持续观察或保持。 */ tone: 'focus' | 'watch' | 'stable';
    /** 只能引用输入中存在的阶段、卡片、练习或指标短编号。 */ evidenceRefs: string[];
  }>;
  /** 后续可能转化为计划补丁的声明式行动意图。 */
  actionIntents: Array<{
    /** 保持计划、调整优先级、短期补救、补齐复盘或提出新卡意图。 */
    kind:
      | 'keep_plan'
      | 'reprioritize_cards'
      | 'remedial_branch'
      | 'request_ai_reviews'
      | 'new_card_intent';
    /** 用户可理解的建议动作。 */ summary: string;
    /** 当前动作解决什么证据化问题。 */ rationale: string;
    /** 动作涉及的输入短编号。 */ targetRefs: string[];
  }>;
}
```

`ready` 的最低结构是非空 `summary`，以及至少一条带有效证据引用的 `insight`；行动意图可以为空。
如果只能恢复非空 `summary`，或部分洞察因非法引用被丢弃，仍保留为 `partial`，但不得触发计划调整。

## 计划调整输入与输出

第二次请求只在以下情况发生：

- 用户点击“根据诊断调整计划”；
- 有效诊断提出可执行行动意图，且客户端冷却与权限规则允许自动评估；
- 用户主动要求重新规划。

调整请求读取当前不可变版本、已持久化诊断产物、确定性规则结果和被引用的卡片，不重新发送
全部诊断历史。AI 返回声明式候选补丁，客户端校验后才能生成 `PendingReviewPlanPatch`。

允许的补丁动作：

- 调整当前版本中少量卡片的优先级；
- 在已有主阶段之间移动少量卡片；
- 创建最多三天、最多三张已有卡片的短期补救阶段；
- 增加经过约束的新卡意图；
- 建议改变目标、主阶段、持续时间、强度或大范围卡片关系。

AI 不得删除原子卡片、Attempt、音频、单卡复盘或 FSRS 状态。

客户端按确定性规则分类：

- **小调整：** 只涉及优先级、最多三张卡片移动、合规补救阶段或新卡意图；可以自动应用，
  但必须创建新版本并记录来源；
- **重大调整：** 改变目标、主阶段、明显周期、复习强度、大量增删卡片或计划合并；必须进入
  已确认的计划调整 UI，等待用户批准；
- **冲突：** 基础版本已变化时不应用，重新基于最新版本评估。

## LangGraph 流程

### 诊断

```text
LoadEvaluationFacts
  → RunDeterministicEvaluation
  → ShouldRequestAiDiagnosis
      ├─ 否 → PersistEvaluation → End
      └─ 是 → BuildBudgetedSnapshot
             → GenerateDiagnosis
             → ValidateDiagnosis
             → PersistDiagnosisArtifact
             → MergeEvaluationReference
             → End
```

### 调整

```text
LoadCurrentVersionAndDiagnosis
  → GenerateAdjustmentPatch
  → ValidatePatch
  → ClassifyChange
      ├─ 无有效变化 → End
      ├─ 小调整 → ApplyNewVersion → End
      └─ 重大调整 → PersistPendingPatch
                    → InterruptForUser
                    → ApplyApprovedPatch / RejectPatch
```

Graph State 只保存 `planId`、`baseVersionId`、`evaluationId`、`aiArtifactId`、
`pendingPatchId`、校验状态、重试次数和结构版本。业务正文继续通过 ID 从 SQLite 读取。

## 触发频率与并发

- 每次完成正式练习后刷新确定性评估，但不自动调用 AI；
- 只有风险触发、用户主动请求或跨过计划评估时间边界时才考虑 AI；
- 相同 `inputFingerprint` 复用已有 AI 诊断；
- 每个计划默认一天最多自动调用一次诊断 AI；用户主动请求不受自动冷却限制；
- 稳定推进结论默认不调用 AI；
- 诊断和调整属于事后任务，不占用实时面试回答优先资源；
- 正在实时 STT 或专注复习录音时不弹框打断，已产生的后台结果在返回总览后展示；
- 同一计划同时只允许一个 `evaluate` 或 `adjust` Graph 运行，其他请求按指纹复用或明确排队。

## 结构化输出与弱模型降级

- 两个任务都通过现有 `AiTaskSpec` 声明完整 JSON Schema；
- Provider 支持时使用原生 `json_schema`，否则按现有能力协商降级为 `json_object` 或
  `prompt_only`；
- 所有返回继续经过公共 JSON 提取、畸形恢复、Schema 校验和任务解释器；
- 诊断内容不完整时保留有效洞察并显示输入/输出完整度；
- 模型已返回但内容不合格时不自动再次调用 AI；用户可以明确重试；
- 调整补丁若只有机械缺口，由客户端补齐；语义关键字段缺失时允许一次携带缺失项的定向修复；
- AI 失败不覆盖确定性诊断，也不阻止用户继续复习。

## UI 映射

沿用现有“当前诊断”和“计划调整”组件，不重新设计总览布局：

- 确定性诊断继续标记为“聚合”或“排期”；
- AI 洞察标记为“AI 分析”，并展示置信度与引用卡片数量；
- 诊断输入或输出不完整时，提示模型只分析了部分证据，可更换更强模型或重试；
- 有行动意图时展示统一的“根据诊断调整计划”入口；
- 小调整应用后展示版本变化摘要；
- 重大调整使用现有确认 UI，明确旧版本、新版本、变化原因和影响；
- AI 失败只在当前诊断区域显示重试，不把总览替换为错误页。

## 持久化与审计

- 原始 AI 诊断和调整结果写入现有 `ReviewPlanArtifact`；
- `ReviewPlanEvaluation` 只保存 `aiStatus`、`aiArtifactId` 和稳定错误码；
- 自动或用户批准的调整始终创建新的 `ReviewPlanVersion`；
- `PendingReviewPlanPatch` 保存基础版本、产物、摘要、理由、变更等级和处理状态；
- debug 记录任务类型、模型、实际预算、选择数量、结构化模式、完整度、指纹和错误码；
- debug、日志和 Graph checkpoint 不记录完整问题、回答、Prompt、音频或密钥。

## 错误与恢复

| 场景 | 行为 |
| --- | --- |
| 核心输入超过预算 | 不调用 AI，保留确定性诊断并提示预算不足 |
| AI 复盘覆盖不足 | AI 只能建议补齐复盘，不生成能力断言或补丁 |
| 诊断 Schema 部分有效 | 保存部分洞察，标记 `partial`，不自动调整 |
| 诊断完全失败 | 标记 `failed`，确定性诊断和复习流程继续可用 |
| 调整补丁校验失败 | 原计划不变，保存失败产物并允许定向重试 |
| 基础版本冲突 | 标记 `conflict`，必须基于最新版本重新评估 |
| 用户关闭程序 | 从业务任务和 Graph checkpoint 恢复，不重复应用副作用 |
| 用户拒绝重大调整 | 补丁标记 `rejected`，当前版本保持不变 |

## 测试与验收

### 数据选择

- 每种确定性触发选择正确的卡片和 Attempt；
- 不相关计划、自由练习、旧版本 Attempt 不进入输入；
- 预算变化只影响低优先级证据，核心摘要和直接证据保持稳定；
- 输入中不包含音频、完整原始回答、参考答案、简历和岗位；
- 不同模型预算通过统一策略生效，不出现任务级固定窗口。

### AI 契约

- JSON Schema、`json_object` 和 `prompt_only` 三种 Provider 能力均可解析；
- 完整、部分、非法引用、缺少行动和完全失败状态均有稳定结果；
- 不完整诊断不能触发调整；
- 相同指纹不重复调用 AI。

### Graph 与版本

- 自动冷却、用户主动请求、并发去重和跨关闭恢复正确；
- 小调整创建新版本且不覆盖旧版本；
- 重大调整可以暂停、批准、拒绝和处理版本冲突；
- 节点重放不会重复写产物、补丁或版本；
- AI 失败不影响 FSRS、队列和练习保存。

### 产品验收

实现期间不中途请求用户验收。诊断、动态调整、持久化恢复和全部自动化守门完成后，统一手测：

1. 总览“当前诊断”同时展示确定性结论和真实 AI 洞察；
2. AI 洞察能够下钻到引用卡片，并显示数据完整度；
3. 失败和弱模型结果不会破坏原有总览；
4. 小调整生成新版本，重大调整等待用户确认；
5. 关闭并重新打开后可以恢复待确认调整，版本冲突不会覆盖新计划；
6. AI 失败或用户拒绝后，原计划仍可继续正常复习。
