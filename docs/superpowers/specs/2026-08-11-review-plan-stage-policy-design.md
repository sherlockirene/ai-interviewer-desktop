# 复习计划阶段策略与生命周期设计

日期：2026-08-11

状态：阶段策略基线与 review-plan-generation 兜底、重生成、严格策略读取及总览提示均已实现；任务 8–15 已完成。任务 15 通过定向串行回归验证，本轮未运行全量测试

## 1. 目标

本规格解决复习计划中“阶段既像卡片分组、又像复习节奏”的职责混乱问题。

目标是：

- 阶段表达用户整体复习进展和训练节奏；
- AI 负责个性化训练语义，程序负责可执行事实和状态；
- 阶段解锁不依赖运行时 AI 请求；
- 新计划采用新的阶段策略，旧计划保持旧逻辑兼容；
- 不改动单卡复盘、PracticeAttempt、音频、FSRS 算法和 Provider Adapter。

## 2. 当前实现审查结论

现有计划生成链路已经具备以下基础设施：

- [reviewPlanTaskSpecs.ts](../../../src/lib/ai/taskSpecs/reviewPlanTaskSpecs.ts) 统一计划 AI 请求、结构化输出和上下文预算；
- [normalizeReviewPlanProposal.ts](../../../src/renderer/application/domain/reviewPlan/normalizeReviewPlanProposal.ts) 对弱模型产物进行确定性恢复；
- [ReviewPlanGraphRunner.ts](../../../src/renderer/application/domain/reviewPlan/ReviewPlanGraphRunner.ts) 编排生成、校验、一次修复和 checkpoint；
- [ReviewPlanStageEvaluator.ts](../../../src/renderer/application/domain/reviewPlan/ReviewPlanStageEvaluator.ts) 根据练习事实计算阶段规则；
- [ReviewQueueService.ts](../../../src/renderer/application/domain/reviewPlan/ReviewQueueService.ts) 合并新卡、重点卡和 FSRS 到期卡。

当前的主要偏差是：

1. prompt 允许 AI 自由生成 1–5 个阶段，并要求证据卡在阶段间唯一分配；
2. AI 返回的 `successCriteria` 在归一化后直接成为阶段执行规则；
3. 阶段评估和新卡排队都按 `ReviewPlanCard.stageId` 工作；
4. 程序只校验字段完整性，不能判断 AI 的阶段划分是否具有学习意义。

因此现有阶段是“卡片分组 + 顺序门控”，不是整体掌握度驱动的复习阶段。

## 3. 术语和真相源

### 3.1 阶段骨架

程序根据计划配置预先生成的阶段模板、顺序和是否启用信息。阶段骨架不含 AI 文案。

### 3.2 AI 阶段语义提案

AI 根据方向和短证据生成的标题、目标、重点和解释。它是建议产物，不是运行时真相源。

### 3.3 阶段执行策略

程序根据阶段模板和固定策略生成的覆盖度、掌握度、弱卡比例和间隔复习条件。它是新计划阶段解锁的唯一真相源。

### 3.4 重点卡

AI 建议优先处理的卡片。重点卡影响排序、强化和诊断，不代表卡片永久只属于一个阶段。

### 3.5 旧计划

没有阶段执行策略字段的历史计划。旧计划继续按创建时的阶段卡片范围计算，避免历史进度改变。

## 4. 职责边界

| 内容 | AI | 程序 | 运行时是否直接执行 |
| --- | --- | --- | --- |
| 阶段数量和模板 | 提供语义建议 | 根据计划预算决定 | 程序执行 |
| 阶段标题、目标、重点 | 负责 | 提供默认值 | 仅展示 |
| 重点卡建议 | 负责 | 校验真实 ID | 影响优先级 |
| 解锁阈值 | 可提供解释性建议 | 固定策略生成 | 程序执行 |
| 卡片覆盖度 | 不负责计算 | 从练习记录计算 | 程序执行 |
| 整体掌握度 | 不负责计算 | 从自评和 AI 复盘计算 | 程序执行 |
| FSRS 到期时间 | 不负责计算 | FSRS 调度器计算 | 程序执行 |
| 每日队列 | 不负责生成 | 合并阶段和 FSRS 事实 | 程序执行 |
| 阶段阻塞解释 | 可选生成 | 提供固定兜底解释 | AI 只改善表达 |
| 新卡主题建议 | 负责 | 校验和等待用户确认 | 不自动加入 |

原则：AI 不能直接修改阶段状态、阈值、FSRS 时间或今日队列。

## 5. 阶段创建

### 5.1 程序先生成阶段骨架

阶段骨架只由程序生成，输入为：

- 用户选择的卡片数量；
- `durationDays`；
- `dailyMinutes`；
- `intensity`；
- 现有单卡优先级和基线分数。

复用现有 `ReviewPlanPacingService` 的单卡 4 分钟估算：

```text
dailyCapacity = max(1, floor(dailyMinutes / 4))
baselineDays = ceil(cardCount / dailyCapacity)
remainingDays = durationDays - baselineDays
```

模板启用规则：

- `baseline` 始终启用；
- `stabilize` 在 `remainingDays >= 1` 时启用；
- `transfer` 在 `remainingDays >= 2` 时启用；
- 如果 `durationDays < baselineDays`，仍只创建基线阶段，并保留未排期事实。

该规则只决定阶段是否有足够时间，不保证阶段一定在计划截止前完成。

### 5.2 阶段模板

| 模板 | 训练意义 | 默认目标 |
| --- | --- | --- |
| `baseline` | 建立整体基线 | 有效覆盖计划卡片并识别缺口 |
| `stabilize` | 稳定掌握 | 降低低分卡比例，完成间隔后回忆 |
| `transfer` | 迁移验证 | 通过综合、变式或高风险场景验证 |

### 5.3 程序策略结构

```ts
/** 程序编译后的阶段执行策略，不由 AI 直接决定。 */
interface ReviewPlanStagePolicy {
  /** 策略版本，用于未来变更和历史解释。 */
  policyVersion: 'stage-policy-v1';
  /** 阶段采用的固定训练模板。 */
  template: 'baseline' | 'stabilize' | 'transfer';
  /** 新计划默认评估全部计划卡片。 */
  scope: 'all_cards' | 'focus_cards';
  /** 阶段要求的最低有效练习覆盖率。 */
  minCoverage: number;
  /** 阶段要求的最低整体掌握度。 */
  minMastery: number;
  /** 允许的低掌握卡片最大比例。 */
  maxWeakCardRate: number;
  /** 间隔后再次回忆的最低卡片覆盖率。 */
  minSpacedRecallCoverage: number;
  /** 高风险卡最近一次是否必须达到掌握。 */
  requireRecentPassForRiskCards: boolean;
  /** 策略来源，旧计划使用 legacy。 */
  provenance: 'system_policy' | 'legacy';
}
```

`stage-policy-v1` 的标准策略为：

| 模板 | 最低覆盖率 | 最低掌握度 | 低掌握卡上限 | 间隔回忆覆盖率 | 高风险卡最近一次达标 |
| --- | ---: | ---: | ---: | ---: | --- |
| `baseline` | 卡片数不超过 10 张时为 100%，否则为 80% | 55 | 不设门槛 | 0% | 否 |
| `stabilize` | 100% | 75 | 25% | 60% | 是 |
| `transfer` | 100% | 85 | 10% | 80% | 是 |

本版本不把 `intensity` 重新解释为阶段严格度；`intensity` 继续控制 FSRS 目标保持率，避免一个设置同时改变两个业务含义。

## 6. AI 计划请求

### 6.1 输入

继续复用现有 `ReviewPlanGenerationTaskInput`，增加程序生成的阶段骨架：

```ts
/** 发送给 AI 的程序阶段骨架。 */
interface ReviewPlanStageSkeleton {
  /** 稳定阶段顺序。 */
  order: number;
  /** 程序确定的阶段模板。 */
  template: 'baseline' | 'stabilize' | 'transfer';
  /** 给 AI 解释程序策略的简短摘要。 */
  policySummary: string;
}
```

输入仍然只选择高价值短证据，不加入完整历史、音频和 FSRS 日志。

### 6.2 输出

AI 输出的 `stages` 数量和顺序必须与骨架一致，字段仍可复用：

- `title`；
- `objective`；
- `focusAreas`；
- `relatedEvidenceIds`，语义改为重点卡建议；
- `successCriteria`，仅保留在 AI 产物中追溯，不作为执行真相。

AI 不得：

- 新增程序未启用的阶段；
- 要求每个证据 ID 唯一分配；
- 输出真实卡片 ID；
- 修改程序传入的策略阈值；
- 直接生成新卡正文。

### 6.3 编译

程序编译时：

1. 使用程序生成的阶段骨架和策略；
2. 读取 AI 标题、目标、重点和解释；
3. 丢弃未知或重复的重点证据 ID并记录警告；
4. 对所有用户确认卡片各持久化一次；
5. 将 AI 重点卡映射到现有 `ReviewPlanCard.stageId`，新计划中解释为重点阶段提示；
6. 将 `ReviewPlanStagePolicy` 写入阶段；
7. 不把 AI `successCriteria` 作为执行规则。

## 7. 掌握度与阶段解锁

### 7.1 有效练习

完成态 Attempt 必须包含回答文本或音频，草稿、空回答和放弃记录不计入覆盖度。

### 7.2 单卡掌握度

自评映射由程序固定：

```text
again = 20
hard  = 50
good  = 75
easy  = 90
```

- 同时有 AI 分数和自评：AI 分数 60%，自评 40%；
- 只有一个来源：使用该来源并标记低置信度；
- 没有来源：卡片未评估。

### 7.3 聚合指标

- `coverage`：产生有效练习的卡片比例；
- `mastery`：所有已评估卡片掌握度的平均值；
- `weakCardRate`：掌握度低于 60 的卡片比例；
- `spacedRecallCoverage`：完成过间隔后再次回忆的卡片比例；
- `riskCard`：最近一次为 `again`，或掌握度低于 60 的卡片。

间隔后回忆以 FSRS `CardReviewLog` 判断：卡片存在上一次复习记录，且本次复习时间达到上一次状态的到期时间之后。

### 7.4 解锁规则

阶段规则全部使用 AND：

- `baseline` → `stabilize`：达到基线覆盖率和最低掌握度；
- `stabilize` → `transfer`：达到 100% 覆盖、稳定掌握度、低掌握卡上限和间隔回忆覆盖率，并满足高风险卡最近一次达标；
- `transfer` → 计划完成：达到迁移掌握度、低掌握卡上限、间隔回忆覆盖率、高风险卡最近一次达标，并完成当前评估范围内全部到期卡。

其中“完成当前评估范围内全部到期卡”是 `transfer` 模板的固定程序门控
`due_completion`：评估时没有到期卡视为满足；有到期卡时，只有完成数等于到期数才满足。
它不修改 FSRS 到期时间，只决定迁移阶段是否可以完成。

未来仍可由 `policyVersion` 增加策略版本，但不能让 AI 在运行时修改当前策略。

## 8. 队列和 FSRS

阶段评估范围为全部卡片，不代表每天强制练习全部卡片。

每日队列合并：

1. 当前阶段尚未有效练习的新卡；
2. AI 建议的重点卡和程序识别的风险卡（仅作为 `stage_priority` 原因和排序信号）；
3. 所有计划中 FSRS 已到期或逾期的卡片；
4. 用户确认的新强化卡。

重点和风险信号不能绕过 FSRS：已练习卡只有在到期/临近到期时才进入队列；
未练习的高重点卡仍按新卡容量进入，不会被强制重复加入。

FSRS 仍然按卡片独立计算下次时间。阶段变化不会重置或覆盖 FSRS 状态。

## 9. 阶段演变和管理

### 9.1 练习后推进

每次保存正式练习后，程序重新计算阶段指标并刷新队列，不调用 AI。

### 9.2 AI 诊断

程序先生成紧凑快照，再由 AI解释：

```json
{
  "stageTemplate": "stabilize",
  "coverage": 0.8,
  "mastery": 68,
  "weakCardRate": 0.4,
  "spacedRecallCoverage": 0.2,
  "blockers": [
    { "cardId": "card-2", "reasonCode": "repeated_difficulty" }
  ]
}
```

AI 可输出阻塞解释、下一步建议、重点卡和调整提案，但不能直接改变阶段状态或队列。

### 9.3 计划调整

继续复用 `PendingReviewPlanPatch` 和 `ReviewPlanAdjustmentService`：

- AI 生成调整提案；
- 程序校验变更等级；
- 用户确认后生成新的不可变版本；
- 旧版本、练习和 FSRS 日志不被修改。

### 9.4 LangGraph 边界

现有 [ReviewPlanGraphRunner.ts](../../../src/renderer/application/domain/reviewPlan/ReviewPlanGraphRunner.ts) 继续只负责：

- 计划 AI 生成；
- 结构化校验；
- 一次定向修复；
- checkpoint 和失败恢复。

阶段运行时推进由程序确定性服务完成，不在每次复习时调用 AI。计划生成链路本批只增加一个显式 `create_fallback_plan` Graph 分支，用于一次修复仍 blocked 的新建计划；不增加其他阶段运行节点。

## 10. 兼容与失败处理

- 新阶段有 `stagePolicy` 时使用整体掌握度模型；
- 旧阶段没有 `stagePolicy` 时继续使用现有阶段卡片模型；
- AI 阶段语义缺失时使用程序默认标题、目标和说明；
- AI 重点 ID 不存在或重复时丢弃并记录诊断警告；
- AI 没有 `cardAssignments` 时，程序仍将用户确认的全部卡片各写入一次；
- AI 返回的 `successCriteria` 不合规时不阻止程序策略执行；
- AI 诊断失败只影响解释，不影响阶段推进、FSRS 或队列；
- 真正进入 provider 请求或结构化解析阶段的新计划 AI 硬失败时，按第 14 节创建确定性的系统兜底版本；Provider/模型选择与配置的执行前错误按第 19 节分类，不创建兜底。Artifact 保存、数据库读写、策略读取和版本提交异常仍然是失败，不得伪装成兜底成功。
- 已有计划的合并硬失败保留当前版本和练习进度，不自动合并部分候选。
- 重生成期间已有 active bundle 继续可复习；排队、生成中或失败 Job 只作为非阻塞提示。

## 11. 测试范围

增加领域、持久化和最小 UI 状态测试；测试按文件串行运行：

1. 根据卡片数量、每日时间和计划天数生成 1/2/3 阶段骨架；
2. 阶段策略阈值和模板稳定，不受 AI 返回内容改变；
3. AI 缺失、重复或未知重点 ID 时仍生成可执行计划；
4. 用户确认的全部卡片始终各持久化一次；
5. 新计划按全部卡片计算阶段掌握度；
6. 重点卡只改变优先级，不改变阶段评估范围；
7. 阶段 1、2、3 按整体指标独立解锁，迁移阶段额外验证到期卡处理门控；
8. 同一时间窗口重复回答不能伪造间隔回忆；
9. FSRS 到期卡可跨阶段回队；
10. AI 诊断失败不影响阶段推进；
11. 旧计划继续使用旧逻辑；
12. 调整产生新版本且不修改旧版本；
13. 阶段解锁不触发额外 AI 请求。

14. 仅没有 active bundle 的初次 `new_plan`、且已进入 provider 请求或结构化解析阶段的硬失败生成 `system_fallback`，且结果可提交；Provider/模型选择与配置的执行前错误、已有 bundle 的 regenerate、Artifact、数据库、策略读取或 commit 异常仍为失败。
15. 兜底版本包含全部确认卡、`newCardIntents=[]`、`createdBy='system'`；正常版本保持 `ai_generated`、`createdBy='ai'`。
16. 没有 active bundle 的初次新计划一次修复仍为 `blocked` 时，通过显式 Graph fallback 分支创建 system fallback；fallback 自身校验、Artifact 保存、DB 或 commit 失败时 Job 失败且不循环兜底，Graph 通用 catch 重新抛出系统异常。
17. `existing_plan` AI 硬失败不创建合并版本，旧版本和练习进度保持不变。
18. 同一 regenerate Job 的并发调用只发起一次生成并提交一次新版本；成功版本不可变，失败保留当前兜底版本。
19. `policyJson` 空值保持 legacy；非空 malformed、shape invalid 和未知版本分别抛稳定的 invalid/unsupported 错误，不静默回退。
20. active bundle 与 queued/generating/failed Job 同时存在时仍显示可复习内容，仅显示非阻塞提示；explicit Job 不能覆盖 active bundle。

本次修补已额外验证：

- 历史有效练习中的任一次到期后复习都能形成间隔回忆证据；
- 迁移阶段无到期卡、部分完成和全部完成三种门控结果；
- 修改计划预算导致程序编译出的策略阶段数量变化时，不会静默复用旧阶段骨架；
- 计划输出中的程序自有时长字段为可选兼容字段，不再阻塞结构化解析。

## 12. 不在范围内

- 重写 LangGraph；
- 修改 FSRS 算法本身；
- 修改单卡复盘和 PracticeAttempt；
- 自动生成并直接加入新卡；
- 让 AI 直接改变阶段阈值；
- 本轮 UI 重做。
- diagnosis、adjustment、card-review 的业务语义或错误策略改造。
- ReviewPlanService 和 ReviewPlanOverview 的大规模拆分；本批只允许新增小型纯 helper。

## 13. 验收标准

实现完成后必须能够证明：

- 新计划的阶段不是由 AI 任意分组决定；
- 阶段骨架和解锁规则可由程序独立生成；
- 真正进入 provider 请求或结构化解析阶段的 AI 失败时计划仍可执行；Provider/模型未配置时任务失败并提示设置入口，不伪装成 AI 请求失败；
- 新计划 provider 请求/解析硬失败时会生成带明确 warningCode 的系统兜底计划，系统持久化或策略读取异常不会被降级；
- 兜底 Job 为 `succeeded + resultMode='system_fallback'`，正常 Job 为 `succeeded + resultMode='ai_generated'`；版本创建者分别为 `system` 和 `ai`；
- 兜底会复用 skeleton、normalize、validate、commit，保留全部 confirmed cards 且 `newCardIntents=[]`；
- 修复输出仍 blocked 时会经过一次显式 Graph fallback 分支；fallback 自身失败不会再次兜底，Graph 不吞掉系统异常；
- regenerate 成功写入新的不可变版本，失败保留当前版本和进度；
- 阶段评估看整体卡片，重点卡只影响优先级；
- FSRS 到期卡不会因阶段变化丢失；
- 旧计划行为不改变；
- 全量核心业务测试串行通过。

## 14. review-plan-generation 硬失败兜底（已批准）

### 14.1 失败边界和状态转移

本设计只把“没有任何 active bundle 的初次新建计划、且已经进入 provider 请求或结构化解析阶段的硬失败”视为可兜底故障。Provider/模型选择与配置的执行前错误（稳定错误码为 `provider_not_configured` 或 `provider_source_not_selected`，并带 selection 阶段标识）不属于兜底边界。`ReviewPlanService` 只在紧邻 `await deps.generateProposal(...)` 的 catch 中按实际错误结构分类；normalize、Artifact 保存、数据库读写、策略读取和 commit 均在 catch 外。若 `operation === 'initialize'` 且没有 `baseVersionId`，且错误不是执行前配置错误，catch 直接创建确定性 fallback Artifact 并把 Graph 状态标为 `fallbackApplied: true`；任何 regenerate（包括最初 `destination.kind='new_plan'` 但已有 fallback bundle 的 Job）和 `merge_direction` 都不自动创建第二个 fallback。

| 场景 | Job 结果 | 版本/计划结果 | 允许的用户动作 |
| --- | --- | --- | --- |
| 没有 active bundle 的初次 `new_plan`、已进入 provider 请求或结构化解析阶段的硬失败 | `succeeded`, `resultMode: 'system_fallback'`, `warningCode: 'review_plan_ai_generation_fallback'` | 提交一个 `createdBy: 'system'` 的新不可变版本 | 继续复习；点击“重新生成计划” |
| 初次或 regenerate 在 provider/model selection 阶段发现 `provider_not_configured` 或 `provider_source_not_selected` | `failed`，保留稳定配置错误码 | 不创建 system fallback；新计划保持 `generation_failed`，已有 bundle 与进度不变 | 通过持久通知“AI Provider 未配置，请前往设置完成配置”，执行“打开设置”；配置后用冻结输入 retry |
| 初次 fallback 的 Artifact 保存、DB 写入、策略读取、validate 或 commit 失败 | `failed`，保留稳定错误码 | 不返回成功；无旧版本则保持 `generation_failed`；不再次 fallback | 查看失败提示并重试 |
| AI 输出经过一次修复仍 `blocked` | 进入显式 `create_fallback_plan` Graph 分支 | 生成并持久化一次 system fallback，再复用 validate/commit；fallback 自身失败则 `failed` 且不循环 | 继续复习（若此前已有版本）或查看失败提示 |
| `existing_plan` AI 请求/解析硬失败 | `failed` | 旧 active 版本、练习记录和 FSRS 进度不变，不自动合并 | 用户显式重新生成 |
| 已有 bundle 的 regenerate AI 请求/解析硬失败 | `failed` | 当前版本（包括 system fallback）和练习/FSRS 进度不变 | 查看失败提示后再次重新生成 |

AI 请求失败与系统持久化失败必须使用不同的错误边界。Graph 的通用 `catch` 不得把 Artifact、数据库、策略读取或 commit 异常改写成兜底成功；系统异常在执行 `markGenerationFailed` 后继续向调用方传播，前端才能显示“未创建新版本”的明确失败提示。fallback Artifact 的 validate/save/commit 失败不能重新进入 fallback 分支，避免循环兜底。

修复输出仍 blocked 的 fallback 必须是显式 Graph 分支而不是通用 catch：只对 `operation === 'initialize'`、`baseVersionId === undefined` 且 `fallbackApplied !== true` 的状态添加 `create_fallback_plan` 节点。节点创建并持久化 fallback Artifact 后把 `fallbackApplied` 置为 true，再回到 `validate_plan`；如果该 Artifact 仍 blocked，条件边看到 `fallbackApplied` 后只能进入 `mark_generation_failed`。

Graph 的真实 checkpoint 状态定义在 [graphTypes.ts](../../../src/shared/review-plan/graphTypes.ts)，本批增加可选字段 `fallbackApplied?: boolean`，其他字段保持现状：`operation`、`baseVersionId`、`proposalArtifactId`、`retryCount`、`validationStatus`、`repairMissingLabels` 和 `errorCode`。旧 checkpoint 缺失该字段时按 `false` 读取；恢复仍从冻结 Job 输入重放，不要求 DB migration，当前固定 `graphSchemaVersion` 不因这个可选兼容字段升级。生成依赖返回 `{ proposalArtifactId, fallbackApplied? }`，显式 fallback 依赖返回新 Artifact id：

```ts
type GeneratedArtifactResult = {
  proposalArtifactId: string;
  fallbackApplied?: boolean;
};

const canFallback = (state: ReviewPlanGraphState) =>
  state.operation === 'initialize' &&
  state.baseVersionId === undefined &&
  state.fallbackApplied !== true;

// validate_plan 的条件边
if (state.validationStatus === 'valid') return 'persist_plan_version';
if (state.fallbackApplied) return 'mark_generation_failed';
if (state.retryCount < 1) return 'prepare_repair';
return canFallback(state) ? 'create_fallback_plan' : 'mark_generation_failed';

// create_fallback_plan 节点
const fallback = await deps.createAndPersistFallbackArtifact(state);
return {
  proposalArtifactId: fallback,
  fallbackApplied: true,
  validationStatus: 'pending',
};
```

`persistValidatedPlan(state)` 读取 `state.fallbackApplied` 决定 Job 的 `resultMode/warningCode` 与版本 `createdBy`；因此初次 request/parse fallback 和 repair exhausted fallback 都标记为 `system_fallback/system`，正常 AI 产物仍为 `ai_generated/ai`。

### 14.2 兜底产物和持久化字段

共享契约增加以下字段；旧数据库任务读取时字段可为空，所有新写入的终态任务必须显式填值：

```ts
type ReviewPlanGenerationResultMode = 'ai_generated' | 'system_fallback';
type ReviewPlanGenerationWarningCode =
  | 'review_plan_ai_generation_fallback';

interface ReviewPlanGenerationJob {
  // 既有字段省略
  resultMode?: ReviewPlanGenerationResultMode; // 旧任务缺失时保持兼容
  warningCode?: ReviewPlanGenerationWarningCode;
}
```

正常成功写入 `resultMode: 'ai_generated'`、版本 `createdBy: 'ai'`；兜底成功写入 `resultMode: 'system_fallback'`、`warningCode: 'review_plan_ai_generation_fallback'`、版本 `createdBy: 'system'`。warningCode 不保存底层异常正文。

兜底 proposal 由纯 helper 根据已冻结的方向、Service 已解析的 `durationDays/dailyMinutes`、confirmed cards 和程序阶段 skeleton 生成：阶段标题固定映射为 `baseline→建立基线`、`stabilize→稳定掌握`、`transfer→迁移验证`；目标、说明使用 skeleton 的稳定文案；阶段策略仍由程序编译；所有 `confirmedCards` 都逐一保留；`newCardIntents` 固定为空数组。helper 返回完整 `ReviewPlanProposal`（含 suggestedDurationDays/suggestedDailyMinutes、每阶段 relatedEvidenceIds、focusAreas、cardAssignments 和 successCriteria），不凭空生成卡片正文，不跳过 normalize、validate 或原子 commit。

```ts
interface SystemFallbackProposalInput {
  direction: Pick<
    ReviewPlanCreationDirection,
    'title' | 'reason' | 'expectedOutcome' | 'focusDimensions'
  >;
  stageSkeleton: [
    ReviewPlanStageSkeleton,
    ...ReviewPlanStageSkeleton[],
  ];
  confirmedCards: Array<{ priority: ReviewPriority; reviewFocus: string }>;
  goal?: string;
  durationDays: number;
  dailyMinutes: number;
}

const fallbackInput: SystemFallbackProposalInput = {
  direction: {
    title: resolvedDirection.direction.title,
    reason: resolvedDirection.direction.reason,
    expectedOutcome: resolvedDirection.direction.expectedOutcome,
    focusDimensions: resolvedDirection.direction.focusDimensions,
  },
  stageSkeleton,
  confirmedCards,
  goal: input.userOverrides?.goal,
  durationDays,
  dailyMinutes,
};
const proposal: ReviewPlanProposal =
  createSystemFallbackProposal(fallbackInput);
const normalized = normalizeReviewPlanProposal({
  proposal,
  evidence,
  direction: resolvedDirection.direction,
  userOverrides: input.userOverrides,
  stageSkeleton,
});
await facade.saveArtifact({ id: artifactId, kind: 'plan_proposal', payload: normalized, ... });
return { proposalArtifactId: artifactId, fallbackApplied: true };
// Graph 再顺序调用 validateArtifact 与 persistValidatedPlan
```

本次返修新增一个共享纯 predicate（Service 与实际 AI runtime 共用），只根据结构化 `code` 与执行阶段判断是否为 selection/configuration failure；不做 UI 静态 settings 预检，也不依赖 `instanceof` 或模糊 message。runtime 必须保留 selection/provider_call/parse 阶段与原始稳定错误码，Service 才能把 selection 配置错误排除在 fallback 外；进入 provider 请求或结构化解析阶段的其他 rejection 仍按本节既有兜底边界处理。

兜底成功的提示文案必须明确“AI 生成失败，已创建系统兜底计划；可重新生成计划”。Artifact 保存成功只是中间步骤，保存失败不得把 Job 标为 succeeded。

## 15. 已有版本、重生成和并发

### 15.1 active bundle 优先

当计划已有 active bundle 时，`queued`、`generating`、`validating`、`repairing` 和 `failed` Job 都只是非阻塞提示。总览仍以 active bundle 的阶段、队列和进度为主；explicit `jobId` 不得用候选 Job 覆盖可复习 bundle。fallback 的 warningCode 在 `ui/overview/ReviewPlanCompleteness.tsx` 的完整度区域展示，不能依赖无 bundle 的生成遮罩。只有没有任何 bundle 的新计划才显示生成阻塞态；Overlay 只负责该无 bundle 状态。失败提示包含重生成入口但不禁用复习。

### 15.2 regenerate 语义

`regenerateGenerationJob(jobId)` 必须使用同一个持久化 Job 的冻结输入，并在 Job 级内存锁下只运行一个 Promise：重复调用返回同一 handle，不得产生两个 AI 请求或两个 commit。该锁是同一 Renderer 进程内的最小约束；跨进程分布式锁不在本批范围。

成功时 `commitPlanVersion` 使用当前 `version.id` 作为 `expectedBaseVersionId`，写入新的 `version.id/versionNumber`，`baseVersionId` 指向旧版本，旧版本不变。失败时不回滚或覆盖当前 bundle；如果当前版本是 system fallback，仍保留其卡片、阶段和练习/FSRS 进度。并发下第二次调用不能把第一次成功改写成失败；若持久化层返回版本冲突，Job 保持失败且当前旧版本仍可用，并显示明确重试提示。

## 16. policyJson 读取与错误承接

`ReviewPlanStages.policyJson` 的兼容规则只有一条合法降级路径：数据库值为 `NULL` 或空白字符串时返回 `undefined`，继续按历史 `legacy` 逻辑。其他输入不得静默变成 legacy：

| 输入 | 结果 | 稳定错误码 |
| --- | --- | --- |
| `NULL` 或空白 | `undefined`，legacy | 无 |
| 非空 JSON malformed | 抛 `ReviewPlanPolicyReadError` | `review_plan_policy_invalid` |
| JSON 可解析但根形状/字段/范围非法 | 抛 `ReviewPlanPolicyReadError` | `review_plan_policy_invalid` |
| `policyVersion` 不是已支持版本 | 抛 `ReviewPlanPolicyReadError` | `review_plan_policy_version_unsupported` |

纯 parser 先区分版本，再校验当前 `stage-policy-v1` 的字段和比例范围；错误只携带 planId/versionId/stageId 和稳定 code，不携带原始 JSON。Store catalog、facade、workspace load 和页面错误状态必须原样承接这两个错误码；ReviewPlanService 不得把它们识别成 AI hard failure，也不得创建兜底版本。

```ts
const parseStagePolicy = (value: unknown, context: PolicyReadContext) => {
  if (value == null || (typeof value === 'string' && value.trim() === '')) {
    return undefined; // 仅此处 legacy
  }
  if (typeof value !== 'string') {
    throw new ReviewPlanPolicyReadError('review_plan_policy_invalid', context);
  }
  let parsed: unknown;
  try { parsed = JSON.parse(value); }
  catch { throw new ReviewPlanPolicyReadError('review_plan_policy_invalid', context); }
  if (!isRecord(parsed)) {
    throw new ReviewPlanPolicyReadError('review_plan_policy_invalid', context);
  }
  if (typeof parsed.policyVersion !== 'string') {
    throw new ReviewPlanPolicyReadError('review_plan_policy_invalid', context);
  }
  if (parsed.policyVersion !== 'stage-policy-v1') {
    throw new ReviewPlanPolicyReadError(
      'review_plan_policy_version_unsupported', context
    );
  }
  if (!isReviewPlanStagePolicy(parsed)) {
    throw new ReviewPlanPolicyReadError('review_plan_policy_invalid', context);
  }
  return parsed;
};
```

未知版本与已知版本但字段非法必须分开测试；workspace 显示“复习计划策略损坏/版本不受支持，请修复数据或重新载入”，而不是“没有阶段策略”。

## 17. 阶段策略摘要的实际 coverage 与 due_completion

`createStagePolicySummary` 必须读取编译策略的真实 `minCoverage`，不能把 baseline 一律写成“全卡”。例如 `baseline` 在卡片数大于 10 时为 80%，摘要应显示“有效覆盖率至少 80%”；卡片数不超过 10 时显示 100%。`stabilize` 和 `transfer` 同样显示各自的 coverage、mastery、weak-card 与 spaced-recall 门槛。

`transfer` 摘要必须额外写明固定的 `due_completion` 门控：“当前评估范围内到期卡完成率达到 100%（无到期卡视为满足）”。该门控是程序固定规则，不从 AI `successCriteria` 或未定义的 policy 字段读取。摘要测试使用 80% baseline、100% stabilize/transfer 以及无到期卡/部分完成/全部完成三种 due 状态，确保文案与 evaluator 实际条件一致。

## 18. File Size and Split Recommendation

`ReviewPlanService.ts` 和 `ReviewPlanOverview.container.tsx` 已同时承担编排、状态映射和 IO，属于需要持续留意的长文件；本批不做大拆，不移动 diagnosis、adjustment 或 card-review 逻辑。Service/Overview 只新增以下四个小型纯 helper，policyJson 另有一个独立的纯 parser：

- `src/renderer/application/domain/reviewPlan/reviewPlanGenerationFallback.ts`：确定性 fallback proposal 和 result metadata；不得执行异常分类或 IO。
- `src/renderer/features/reviewPlan/model/reviewPlanGenerationDisplay.ts`：active bundle 与 Job notice 的纯优先级/文案映射；不得启动请求或改变业务状态。
- `src/shared/review-plan/reviewPlanPolicyParser.ts`：只负责 policyJson 的 legacy/invalid/unsupported 解析和稳定错误，不执行数据库 IO。
- `src/shared/review-plan/reviewPlanGenerationErrorPolicy.ts`：只负责按结构化错误码与执行阶段识别 selection/configuration failure，不执行 settings 读取、通知或 IO。

若未来继续拆分，Service 的 fallback/commit 编排与 Overview 的 bundle/job 选择应分别抽到 application service 和 display model；该拆分不属于本批验收，避免把问题扩展到其他复习阶段。

## 19. 真实验收返修：Provider/模型配置错误与通知边界（已实现）

真实验收发现：清空数据后 `selectedProviderByDomain.ai` 与可用 Provider 为空，计划生成在 provider selection/configuration 阶段直接得到 `provider_not_configured`，没有进入 provider HTTP 请求，却被现有 Service catch 当成 AI hard failure 创建 `system_fallback`。本节定义返修后的错误分类与验收边界；返修已按本节实现。

### 19.1 按实际执行阶段分类

| 实际错误结构 | 处理 | 说明 |
| --- | --- | --- |
| `phase='selection'` 且 `code='provider_not_configured'` 或 `code='provider_source_not_selected'` | Job `failed`，不创建版本或 system fallback；保存稳定 `errorCode` | 这是 provider/model 未配置或来源未选择，通知由现有 `NotificationCenter`/`emitAiNotification` 映射并提供 `open_settings` |
| `phase='provider_call'` 的 provider HTTP/transport rejection（即使底层映射码为 `provider_not_configured`） | 保持第 14 节初次新计划 fallback 语义 | 已经真正发起 provider 请求，不能按 selection 配置错误处理 |
| `phase='parse'` 或结构化输出无效 | 保持第 14 节 parse fallback 语义 | 解析失败仍可生成确定性 system fallback |
| 未知/系统持久化/策略读取错误 | Job `failed` 并继续传播原异常 | 不得伪装为 AI fallback |

`isReviewPlanProviderConfigurationError(error)` 应是共享、无 IO、无 UI 依赖的纯 predicate：只接受结构化稳定错误码和 selection 阶段标识，可读取 runtime 的 stage wrapper；不得通过点击前读取 settings、`aiAvailableProviders` 静态快照或模糊错误 message 预判。这样本地 Ollama 等匿名可用 Provider 不会被“未登录”单独阻断；只有实际 execution error 才进入分类。

### 19.2 失败 Job、通知与重试

- 首次 `new_plan` 和后续 `regenerate` 都必须走同一个 selection/configuration predicate 与通知边界；两条路径都发送一次可去重的持久通知，通知文本沿用现有 `notification` namespace 的“AI Provider 未配置，请前往设置完成配置”，动作必须为 `open_settings`。
- Provider/model 未配置时保留 Job 的冻结 `direction/cards/userOverrides/optionalContext` 输入，Job 为 `failed`，新计划无 active bundle 时保持 `generation_failed`；不能创建 system fallback 版本。
- 配置完成后，`retryGenerationJob(jobId)` 使用原 Job 冻结输入重新执行；不要求重新选择方向或卡片。retry 成功时按正常 `ai_generated/ai` 提交，provider 请求/parse 再次硬失败时仍按第 14 节规则处理。
- 不新增登录前置判断。`permission_denied + auth_required` 不是本 predicate 的匹配项；本地 Provider 的匿名可用性由实际 runtime 决定。
- 不做 UI 静态 settings 预检，也不在点击“确定”时复制一套 Provider 判断；通知只由实际执行错误触发。

### 19.3 诊断记录边界

为便于确认“请求是否真正开始”，本次最小返修纳入 replay review debug 错误结构化保留：保存 `{name, message, code, reason, phase}`（不保存 API key、原始 prompt 或完整业务正文），而不是把对象降格为 `[object Object]`；必须增加对应 debug payload 单测。

本节返修已按上述边界实现；任务 15 的 TDD 红→绿证据、定向验证范围及全量测试状态记录在实施计划对应任务中。
