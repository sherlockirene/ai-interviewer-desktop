# 卡片复习计划与长期成长实现计划

> **面向 AI 代理的执行者：** 严格使用
> `superpowers-zh:test-driven-development` 串行执行；每个验收门必须等待用户确认，
> 不得自动进入下一模块。完成或提交前使用
> `superpowers-zh:verification-before-completion`。

**目标：** 在现有一卡一问答模型上增加跨会话复习计划、科学排期、语音练习、成长记录和可恢复的计划调整流程。

**架构：** `Card` 保持唯一原子实体；业务 SQLite 保存计划、版本、练习和记忆状态，Renderer Application 层使用 LangGraph 编排长期策略，FSRS 负责确定性排期。UI 只消费带数据来源的 DisplayModel，并尽量扩展现有问答卡片和复盘组件。

**技术栈：** TypeScript、React、Storybook、Vitest、SQLite、现有 AI/STT/音频基础设施、`@langchain/langgraph`、`ts-fsrs`。

**设计规格：** [卡片复习计划与长期成长设计](../specs/2026-07-22-card-review-plan-design.md)

---

## 执行硬门禁

1. 先定义全部关键数据结构和参数；公共结构、公共 API、核心参数必须有中文注释。
2. 数据结构通过审查前，不制作复习 UI，不接业务。
3. 每个 UI 模块先只做正常态 Storybook；用户确认后再补非正常态。
4. 当前模块非正常态未确认，不得进入下一模块正常态。
5. 五个 UI 模块全部确认后，才允许接数据库、AI、Graph、FSRS、STT 等业务逻辑。
6. 每项业务逻辑先运行定向红测，再写最小实现，再运行绿测；禁止并行运行测试。
7. 不私自启动 Electron、打开页面或截图；Storybook 路径交给用户检查。
8. 每个功能模块独立提交，提交信息使用中文总结。

## 预定文件职责

### 公共契约

- 创建 `src/shared/review-plan/types.ts`：计划、版本、方向、阶段、卡片关系、Attempt、记忆状态、队列和 Graph 跨层契约。
- 创建 `src/shared/review-plan/ipc.ts`：复习计划 IPC channel 常量。
- 创建 `src/renderer/features/reviewPlan/model/reviewPlanDisplayModels.ts`：只供 UI 消费的展示模型。
- 创建对应 sibling `__test__`：类型约束、枚举和生产/展示边界测试。

### UI

- 创建 `src/renderer/features/reviewPlan/ui/directions/`：方向建议与创建/加入计划。
- 创建 `src/renderer/features/reviewPlan/ui/overview/`：计划报告、阶段、队列和调整摘要。
- 创建 `src/renderer/features/reviewPlan/ui/practice/`：现有问答卡片的 `practice` 组合模式。
- 创建 `src/renderer/features/reviewPlan/ui/growth/`：卡片成长概览与历次 Attempt。
- 创建 `src/renderer/features/reviewPlan/ui/adjustment/`：计划变更说明和重大变更确认。
- 每个目录使用 sibling `__storybooks__` 和 `__test__`，fixture 只依赖 DisplayModel。

### 业务与基础设施

- 创建 `src/main/reviewPlan/`、`src/preload/reviewPlan/`：SQLite、IPC 和 preload API。
- 创建 `src/renderer/facade/domain/ReviewPlanFacade.ts` 和 preload 适配器：IO 边界。
- 创建 `src/renderer/application/domain/reviewPlan/`：计划、版本、排期、Attempt 和 Graph 用例。
- 创建 `src/lib/ai/taskSpecs/reviewPlanTaskSpecs.ts`：完整计划、调整和新卡任务规格。
- 扩展 `src/lib/ai/taskSpecs/replayReviewTaskSpecs.ts`：整轮复盘方向建议。
- 扩展现有 `src/main/interviewReplay/`：解除卡片对会话的强归属并保持兼容。

文件达到 300 行时立即评估拆分；Graph、排期、持久化、STT 和 UI 不得混在同一文件。

---

## 阶段一：关键数据结构

### 任务 1：冻结领域、AI、展示和持久化契约

**主要文件：**
- `src/shared/review-plan/types.ts`
- `src/shared/review-plan/__test__/types.test.ts`
- `src/renderer/features/reviewPlan/model/reviewPlanDisplayModels.ts`
- `src/renderer/features/reviewPlan/model/__test__/reviewPlanDisplayModels.test.ts`

- [x] 先写失败的结构测试，锁定设计规格中的实体、状态、ID关系和数据来源字段。
- [x] 串行运行定向测试，确认因契约缺失而失败。
- [x] 仅实现类型、枚举、参数注释和 DisplayModel，不创建 UI 或业务服务。
- [x] 串行运行定向测试、typecheck 和结构检查。
- [x] 检查所有关键结构及参数均有中文注释。

**验收门 1：** 向用户交付完整契约文件、关系说明和测试结果；确认后才进入 Storybook。

---

## 阶段二：全部 UI 高保真确认

每个正常态任务只使用完整生产级 fixture；每个非正常态任务在相同布局上演化，不另做一套页面。

### 任务 2A：方向建议模块正常态

**主要文件：**
- `src/renderer/features/reviewPlan/ui/directions/ReviewDirectionSection.tsx`
- `src/renderer/features/reviewPlan/ui/directions/PlanDestinationDialog.tsx`
- `src/renderer/features/reviewPlan/ui/directions/__storybooks__/ReviewDirectionSection.stories.tsx`

- [x] 先写组件契约失败测试。
- [x] 实现完整方向、创建新计划和加入已有计划的正常态 Story。
- [x] 串行运行定向测试并交付 Story 路径。

**验收门 2A：** 用户确认正常态视觉、信息价值和交互层级。

### 任务 2B：方向建议模块非正常态

- [x] 先写无建议、部分缺失、过期、生成中、生成失败和版本冲突的失败测试。
- [x] 在正常态布局中补齐对应 Story 和恢复操作。
- [x] 串行运行定向测试并交付 Story 路径。

**验收门 2B：** 用户确认后才进入复习总览。

### 任务 3A：复习总览正常态

**主要文件：**
- `src/renderer/features/reviewPlan/ui/overview/ReviewPlanOverview.tsx`
- `src/renderer/features/reviewPlan/ui/overview/ReviewPlanReport.tsx`
- `src/renderer/features/reviewPlan/ui/overview/ReviewQueuePanel.tsx`
- `src/renderer/features/reviewPlan/ui/overview/__storybooks__/ReviewPlanOverview.stories.tsx`

- [x] 先写来源、指标口径、阶段、诊断和队列解释的失败测试。
- [x] 实现“先报告、后行动”的完整正常态及计划切换入口。
- [x] 串行运行定向测试并交付 Story 路径。

**验收门 3A：** 用户确认正常态后再补非正常态。

### 任务 3B：复习总览非正常态

- [x] 先写空计划、无今日任务、逾期、部分 AI 数据、暂停、完成和调整待确认的失败测试。
- [x] 复用正常布局补齐状态提示和恢复入口。
- [x] 串行运行定向测试并交付 Story 路径。

**验收门 3B：** 用户确认后才进入专注复习卡。

验收结论：状态语义未通过；暂停状态缺少进入操作，空计划与生成不完整混淆，转任务 3C 修正。

### 任务 3C：复习总览状态语义修正

- [x] 先写计划完整度常驻、关键缺口阻塞、非关键缺口可用、暂停/恢复闭环以及总览不接收空计划的失败测试。
- [x] 复用现有总览布局，补齐计划管理和安全重新生成入口，移除错误的空计划 Story。
- [x] 串行运行定向测试并交付修正后的全状态 Story 路径。

**验收门 3C：** 用户确认计划完整度和生命周期闭环后才进入专注复习卡。

### 任务 4A：问答卡片 Practice 模式正常态

**主要文件：**
- `src/renderer/features/reviewPlan/ui/practice/PracticeCard.tsx`
- `src/renderer/features/reviewPlan/ui/practice/PracticeSpeechControls.tsx`
- `src/renderer/features/reviewPlan/ui/practice/PracticeRatingControls.tsx`
- `src/renderer/features/reviewPlan/ui/practice/__storybooks__/PracticeCard.stories.tsx`
- 扩展现有 `CardViewport`、问题区、结构化答案区、回答编辑与音频证据组件，抽取共享展示原语，面试和 Practice 组合层分别注入动作。

- [x] 先写共享 QA 骨架复用、音频归属、揭晓、自评和推进的失败测试；红测必须证明独立复习卡结构不合格。
- [x] 抽取面试与 Practice 共用的纯展示原语，保持现有面试行为不变。
- [x] 用共享 QA 骨架重新组合 Practice；语音 UI 只展示 `continuous_session` 与 `buffered_submit` 能力，不展示 provider。
- [x] 串行运行面试回归、Practice 定向测试和 Storybook 构建并交付 Story 路径。

验收记录：首次实现仅复用了数据语义与视觉风格，未真正复用 QA 组件，且把 provider 暴露为产品概念，未通过 4A。

**验收门 4A：** 用户确认卡片复用方式和正常交互。

验收结论：第二版仍只复用了音频胶囊外观，没有接入删除、转写等生产能力；Docker 也错误地允许打乱计划队列。转任务 4A.1 修正。

### 任务 4A.1：Practice 音频、揭晓与历次回答闭环

**主要文件：**
- `src/renderer/features/reviewPlan/model/display/practiceCardDisplayModel.ts`
- `src/renderer/features/reviewPlan/ui/practice/PracticeCard.tsx`
- `src/renderer/features/reviewPlan/ui/practice/__storybooks__/PracticeCard.stories.tsx`
- `src/renderer/features/interview/ui/interviewOverlay/CardViewport.tsx`
- 复用 `CardAudioBindingsSummary` 与 `ReplayReviewPanel`，不复制其生产行为；通过归属适配区分原卡和 Attempt。

- [x] 先写音频完整能力复用、默认勾选 AI 复盘、立即揭晓、生成中占位、历次 Attempt 联动和历史只读的失败测试。
- [x] 让未揭晓态隐藏 Docker，仅保留不可切换的计划进度；揭晓后 Docker 只切换历次回答。
- [x] 用生产音频绑定和单卡复盘组件重组正常态，并补齐当前 Attempt 与历史 Attempt 的生产级 fixture。
- [x] 串行运行 Practice、音频、单卡复盘与 CardViewport 回归；通过类型、结构 lint 和 Storybook 构建。
- [x] 提交代码并交付未揭晓、复盘生成中、复盘 Ready、历史回答四个正常态 Story。

**验收门 4A.1：** 用户确认正常态后才进入 Practice 非正常态。

### 任务 4B：Practice 模式非正常态

- [x] 先写 STT 不可用、设备缺失、识别失败但有音频、AI 复盘失败、复盘生成中保存门禁和实时 STT 占用的失败测试。
- [x] 在同一卡片布局中补齐通知、降级、重试和继续下一张行为。
- [x] 串行运行定向测试并交付 Story 路径。

**验收门 4B：** 用户确认后才进入成长详情。

### 任务 5A：卡片成长详情正常态

**主要文件：**
- `src/renderer/features/reviewPlan/ui/growth/CardGrowthDetail.tsx`
- `src/renderer/features/reviewPlan/ui/practice/PracticeAttemptReviewItem.tsx`
- `src/renderer/features/reviewPlan/ui/growth/__storybooks__/CardGrowthDetail.stories.tsx`
- 复用 `src/renderer/features/interview/ui/reviewInsights/CandidateCardReviewInsight.tsx`

- [x] 先写同卡概览、Practice Docker 切换、音频、内容快照和单卡复盘复用的失败测试。
- [x] 实现完整多次练习正常态 Story。
- [x] 让 Growth 持有会话栏并直接组合 PracticeCard，补齐揭晓前后过渡 Story。
- [x] 串行运行定向测试并交付 Story 路径。

**验收门 5A：** 用户确认正常态后再补非正常态。

### 任务 5B：卡片成长详情非正常态

- [x] 只为成长概览新增部分评分、单点、无有效评分和未排期的失败测试；Practice 内部状态仍归 Practice。
- [x] 保持 Ready 布局和下方 Practice 揭晓态不变，概览按真实数据有多少展示多少。
- [x] 串行运行定向测试并交付 Story 路径。

**验收门 5B：** 用户确认后才进入计划调整。

### 任务 6A：计划调整正常态

**主要文件：**
- `src/renderer/features/reviewPlan/ui/adjustment/PlanAdjustmentSummary.tsx`
- `src/renderer/features/reviewPlan/ui/adjustment/PlanChangeApproval.tsx`
- `src/renderer/features/reviewPlan/ui/adjustment/__storybooks__/PlanAdjustment.stories.tsx`

- [x] 先写小调整、重大调整差异和计划版本来源的失败测试。
- [x] 实现已自动应用与等待确认的正常态 Story。
- [x] 串行运行定向测试并交付 Story 路径。

**验收门 6A：** 用户确认正常态后再补非正常态。

### 任务 6B：计划调整非正常态

- [x] 先写冲突、拒绝、超时、恢复和 checkpoint 异常的失败测试。
- [x] 补齐不覆盖当前版本的恢复操作和状态说明。
- [x] 串行运行定向测试并交付 Story 路径。

**验收门 6B：** 五个 UI 模块全部通过。未取得用户明确确认，禁止进入业务阶段。

### 任务 6C：关键页面联动 Story

- [x] 先写双入口、方向确认、总览、复习揭晓、成长详情和计划调整返回的联动红测。
- [x] 复用五个已确认模块与 fixture，以 Story 本地状态协调页面，不连接真实服务。
- [x] 串行完成静态检查和 Storybook 构建并交付联动 Story 路径。

**验收门 6C：** 用户确认入口、关键跳转和整体布局后，才进入业务阶段。

---

## 阶段三：业务基础与方向/计划模块

### 任务 7：卡片迁移、计划存储和跨层端口

**主要文件：**
- `src/main/interviewReplay/replayDbInit.ts`
- `src/main/reviewPlan/ReviewPlanStore.ts`
- `src/main/reviewPlan/reviewPlanDbInit.ts`
- `src/main/reviewPlan/registerReviewPlanIpc.ts`
- `src/preload/reviewPlan/reviewPlanAPI.ts`
- `src/renderer/facade/domain/ReviewPlanFacade.ts`
- 对应 sibling `__test__`

- [x] 先写卡片解除强归属、不可变计划版本、Attempt、记忆状态、队列和 checkpoint 的迁移/存储失败测试。
- [x] 串行确认红测后实现最小 SQLite、IPC、preload 和 Facade 闭环。
- [x] 证明现有面试卡、复盘、metadata 和音频绑定不丢失。
- [x] 本内部任务不单独停下，继续完成任务 8 的用户可见闭环。

### 任务 8：方向建议、完整计划和初始 Graph

**主要文件：**
- `src/lib/ai/taskSpecs/replayReviewTaskSpecs.ts`
- `src/lib/ai/taskSpecs/reviewPlanTaskSpecs.ts`
- `src/renderer/application/domain/reviewPlan/ReviewPlanService.ts`
- `src/renderer/application/domain/reviewPlan/ReviewPlanGraphRunner.ts`
- `src/renderer/application/domain/reviewPlan/graph/`
- 对应 sibling `__test__`

- [x] 先写方向短证据映射、完整计划独立请求、弱模型修复、幂等和失败不激活的红测。
- [x] 引入并锁定兼容版本的 LangGraph，复用现有 AI 请求、解析、debug、计费和通知链路。
- [x] 实现创建新计划和加入已有计划的串行生产闭环。
- [x] 将已确认 UI 接入真实 ViewState，不改变 Storybook 展示契约。
- [x] 串行运行相关测试、typecheck、lint 和结构检查。

**验收门 8：** 用户可从真实整轮复盘方向创建或加入计划，失败时原数据不受影响。

### 任务 8A：计划生成状态流加固

- [x] 以红测复现单阶段误判、相同输入盲重试和失败后无法恢复任务。
- [x] 增加持久化计划生成任务，并由全局复习页读取真实生成状态。
- [x] 允许单证据单阶段计划，并把确定性缺失项注入一次串行修复请求。
- [x] 在状态栏增加常驻复习入口，生成失败保留计划重试操作。
- [x] 串行完成定向回归、全量测试和静态检查。

### 任务 8B：创建流程、页面外壳和完整度修正

- [ ] 先写确认后原位生成、失败原位重试、成功才跳转、无计划可退出和路由切换无页面滚动的红测。
- [ ] 让方向确认区域持有生成任务状态，复习页改为固定视口与紧凑工具栏，并补齐可退出空状态。
- [ ] 以红测锁定成功规则的百分制阈值和必需覆盖率，禁止缺失参数被静默补零后得到 100% 完整度。
- [ ] 串行运行方向、生成任务、路由与页面布局定向测试。

**验收门 8B：** 计划创建在原页面显示进度，失败可原地重试，成功才进入无页面级滚动的全局复习页。

---

## 阶段四：复习总览与科学排期业务

### 任务 9：FSRS、今日队列、顶层入口和新卡意图

**主要文件：**
- `src/renderer/application/domain/reviewPlan/CardMemoryService.ts`
- `src/renderer/application/domain/reviewPlan/ReviewQueueService.ts`
- `src/renderer/application/domain/reviewPlan/NewCardGenerationService.ts`
- `src/renderer/features/reviewPlan/ReviewPlan.container.tsx`
- `src/renderer/pages/ReviewPlanPage.container.tsx`
- `src/renderer/app/routes.tsx`
- `src/renderer/features/interview/container/page/mainModalRouting.ts`
- 对应 sibling `__test__`

- [ ] 先写四级评价、日志重放、多计划共享状态、保持率、首次激活旧卡入队、队列去重、交错和解释原因的红测。
- [ ] 引入并锁定兼容版本的 `ts-fsrs`，不自行复制调度算法。
- [ ] 实现顶层计划总览、持久化的确定性今日队列和独立新卡生成/预览/接受闭环；新卡意图不得直接入队。
- [ ] 串行验证无任务、逾期、暂停、完成和新卡失败降级。

**验收门 9：** 新计划至少能把当前阶段已有卡加入真实今日队列，用户可从“开始复习”进入生产 PracticeCard；新卡意图仍独立处理。

---

## 阶段五：专注复习业务

### 任务 10：PracticeAttempt、双语音模式与单卡复盘

**主要文件：**
- `src/renderer/application/domain/reviewPlan/PracticeAttemptService.ts`
- `src/renderer/application/domain/reviewPlan/PracticeSpeechService.ts`
- `src/renderer/features/reviewPlan/ui/practice/`
- `src/renderer/application/domain/replay/audioBindings.ts`
- `src/renderer/facade/preload/audioCaptureFacade.ts`
- `src/renderer/facade/preload/sttStreamingFacade.ts`
- `src/shared/stt/providerCapabilities.ts`
- `src/renderer/features/interview/ui/replayReview/ReplayCardAudioEvidence.tsx`
- 对应 sibling `__test__`

- [ ] 先写草稿 Attempt、音频绑定、揭晓后自评、幂等保存、长时会话、累积提交和实时 STT 互斥的红测。
- [ ] 复用底层 STT 和音频设施，禁止调用或停止实时面试 STT。
- [ ] 接通回答自动保存、可选 AI 深度复盘、卡片详情、四级自评和队列顺序推进；最后一张完成后返回总览。
- [ ] 补齐 macOS 顶部安全区、Practice 两侧留白、紧凑设备重检和返回复习总览入口。
- [ ] 串行运行相关测试和静态检查。

**验收门 10：** 用户可完成真实抽卡、录音、自评、保存和进入下一张，数据可重启恢复。

### 任务 10A：计划执行队列与行动总览闭环

**主要文件：**
- `src/shared/review-plan/`
- `src/renderer/application/domain/reviewPlan/`
- `src/renderer/features/reviewPlan/model/`
- `src/renderer/features/reviewPlan/ui/overview/`
- `src/renderer/features/reviewPlan/ReviewPracticeSession.container.tsx`
- `src/renderer/pages/ReviewPlanPage.container.tsx`
- 对应 sibling `__test__`

- [x] 以真实三卡多阶段计划写红测，锁定完成后不倒退、稍后到期不提前执行、重新进入恢复第一张未完成卡。
- [x] 实现共享阶段条件计算、软阶段补位、稳定执行快照和完成变化摘要；关键结构及参数使用中文注释。
- [x] 让总览、今日队列和 Practice 共同消费执行快照，修正覆盖率、阶段达成、成长趋势与下一步动作口径。
- [x] 扩展现有总览为行动优先控制台，展示本次变化、今日排期、安排依据、阶段缺口、FSRS 时间和未来负荷。
- [x] 串行运行队列、Attempt、总览、页面推进和持久化定向测试，并按功能提交。

**验收门 10A：** 用户可用真实三卡计划完成、返回、继续和重启恢复；总览能解释现在做什么、为什么这样安排以及刚才发生了什么。

### 任务 10B：行动驾驶舱正常态视觉

**主要文件：**
- `src/renderer/features/reviewPlan/model/display/`
- `src/renderer/features/reviewPlan/ui/overview/`
- `src/renderer/features/reviewPlan/ui/overview/__storybooks__/`
- 对应 sibling `__test__`

- [ ] 先用生产同形 fixture 定义计划控制条、最近一次复习结果、统一复习入口、正式队列与强化建议、未来七天负荷、阶段、成长诊断和 FSRS 图文说明。
- [ ] “最近一次复习”仅报告结果；“今日安排”统一提供开始／继续正式复习与先选卡的自主强化入口。
- [ ] 严格按 TDD 重排总览正常态，复用现有图表原语并保持瀑布流紧凑层级。
- [ ] 串行运行组件测试、类型检查和 lint，提交正常态视觉。

**验收门 10B：** 用户在 Storybook 检查总览正常态，能直接看懂计划持续多久、今天做什么、任务何时出现、为什么这样排以及如何调整。

### 任务 10C：成长图、强化选择和计划调整正常态视觉

**主要文件：**
- `src/renderer/features/reviewPlan/model/display/`
- `src/renderer/features/reviewPlan/ui/growth/`
- `src/renderer/features/reviewPlan/ui/overview/`
- `src/renderer/features/reviewPlan/ui/adjustment/`
- 对应 `__storybooks__` 与 sibling `__test__`

- [ ] 先完成单卡成长正常态：入池基线、AI 折线、自评四档、联合 Tooltip 和缺失点断线。
- [ ] 完成额外强化选卡正常态，区分推荐卡与手动选择，并明确不改变正式排期。
- [ ] 完成调整计划正常态，展示结束日期、每日投入和变更影响预览。
- [ ] 每个模块分别串行验证、提交并停在可访问 Story 供用户验收。

**验收门 10C：** 用户依次确认成长图、强化选择和计划调整三个正常态视觉。

### 任务 10D：新增视觉异常态

**主要文件：**
- `src/renderer/features/reviewPlan/ui/overview/__storybooks__/`
- `src/renderer/features/reviewPlan/ui/growth/__storybooks__/`
- `src/renderer/features/reviewPlan/ui/adjustment/__storybooks__/`
- 对应 sibling `__test__`

- [ ] 在正常态布局原位补齐缺少基线、部分 AI 分数、无正式任务、仅稍后到期、计划暂停、目标到期和调整冲突。
- [ ] 异常态不得另做布局；缺什么就在对应区域说明，并保留可恢复操作。
- [ ] 串行运行组件测试、类型检查和 lint，提交异常态视觉。

**验收门 10D：** 用户确认异常态仍是正常态的连续演化，所有缺失和可执行动作清晰可见。

### 任务 10E：计划透明度与强化练习业务闭环

**主要文件：**
- `src/shared/review-plan/`
- `src/main/reviewPlan/`
- `src/preload/reviewPlan/`
- `src/renderer/application/domain/reviewPlan/`
- `src/renderer/features/reviewPlan/model/`
- `src/renderer/pages/ReviewPlanPage.container.tsx`
- 对应 sibling `__test__`

- [ ] 视觉全部通过后，先写卡片切换状态重置、双模式 Attempt、暂停顺延、计划调整、七天负荷和成长双序列红测。
- [ ] 定义带中文注释的计划运行时间、练习模式、成长点和负荷预测契约，并兼容旧数据。
- [x] 接通正式复习与强化练习：强化记录成长和阶段条件，但不更新 FSRS、不计正式到期完成率。
- [ ] 接通计划调整版本、暂停顺延、明确下一次正式复习时间和队列重新计算。
- [x] 修复下一张卡泄漏揭晓状态，保持设备与识别模式偏好。
- [ ] 串行运行定向测试、类型检查、lint 和结构检查，并按功能提交。

**验收门 10E：** 用户可真实完成正式复习、继续强化、调整周期、暂停恢复并看到一致的总览和成长数据。

### 任务 10F：最近结果与空回答闭环

- [x] 先写最近结果跨日常驻、强化不更新 FSRS、无指针仪表盘和空回答双路径红测。
- [x] 接通紧凑结果概览；无文本禁止 AI 复盘，“稍后再答”不推进排期，“标记未掌握”按 `Again` 推进但不伪造作答证据。
- [x] 补齐同布局 Story，并串行验证后停在可手测的完整流程。

**验收门 10F：** 用户可从正式或强化复习返回总览看到持久的最近结果，并可完整验证空回答、仅音频和正常回答三条路径。

### 任务 10G：阶段与七天负荷透明度

- [x] 校验阶段卡片唯一归属、新卡阶段归属和“覆盖 + 掌握”双类退出条件。
- [x] 展示阶段卡片、转换依据与当前进度；七天负荷区分确定到期和预计引入，不为锁定阶段编造日期。
- [x] 串行验证计划生成、队列、阶段和总览后停在可手测结果。

**验收门 10G：** 用户能看懂每张卡在哪个阶段、为何进入、怎样毕业，以及未来七天哪些安排确定、哪些只是预测。

### 任务 10H：计划创建幂等边界修复

- [x] 每次明确创建使用独立确认标识，失败重试仍恢复原任务。
- [x] 相同标识输入冲突时拒绝返回旧版本，合法恢复不污染计划状态。
- [x] 将百分比明确标记为结构字段完整度，并串行回归创建与总览链路。

**验收门 10H：** 再次选择同一方向创建计划仍会发起新 AI 请求，且不会返回不匹配的旧计划结构。

### 任务 10I：计划生成约束与统一结果页

- [x] 创建计划使用供应商 JSON Schema 和扩展上下文窗口。
- [x] 已创建任务无论成功或失败都进入计划总览，展示真实完整度与缺失项。
- [x] 总览常驻重新生成入口，已有版本在候选版本校验成功前保持可用。

**验收门 10I：** 用户完成确认后不再返回创建页；成功和失败均可在计划总览理解结果并重新生成。

### 任务 10J：弱模型计划归一化与部分结果恢复

- [x] 修复请求携带上一版候选，保留已正确语义并定向补缺。
- [x] 由阶段证据唯一派生卡片归属，程序补齐机械规则并标明系统策略。
- [x] 生成失败时继续展示部分候选，明确区分字段完整度与可执行性。

**验收门 10J：** 机械缺口不再浪费第二次 AI 请求；语义仍缺失时，用户能在总览看见可用部分、具体缺口与重新生成入口。

---

## 阶段六：成长详情业务

### 任务 11：历次 Attempt、音频和复盘联动

**主要文件：**
- `src/renderer/application/domain/reviewPlan/CardGrowthQueryService.ts`
- `src/renderer/features/reviewPlan/model/cardGrowthDisplayAdapter.ts`
- `src/renderer/features/reviewPlan/ui/growth/`
- 对应 sibling `__test__`

- [ ] 先写跨计划聚合、AI 覆盖率、内容版本、缺失音频和选中 Attempt 整体联动红测。
- [ ] 接入真实查询并复用现有单卡复盘、图表和音频组件。
- [ ] 串行运行相关测试和静态检查。

**验收门 11：** 用户可切换历次练习，试听对应音频并看到真实成长与完整复盘。

---

## 阶段七：动态调整与跨天恢复

### 任务 12：计划健康度、Graph 中断和版本恢复

**主要文件：**
- `src/lib/ai/taskSpecs/reviewPlanTaskSpecs.ts`
- `src/renderer/application/domain/reviewPlan/PlanHealthService.ts`
- `src/renderer/application/domain/reviewPlan/ReviewPlanGraphRunner.ts`
- `src/renderer/application/domain/reviewPlan/graph/`
- `src/renderer/features/reviewPlan/ui/adjustment/`
- 对应 sibling `__test__`

- [ ] 先写调整阈值、一天一次冷却、小调整、重大中断、拒绝、版本冲突、节点重放和幂等红测。
- [ ] 实现业务提交与 checkpoint 分离、无副作用中断和旧 Graph 版本恢复入口。
- [ ] 接入已经确认的调整 UI，并验证关闭后跨天恢复。
- [ ] 串行运行相关测试和静态检查。

**验收门 12：** 小调整可审计地自动应用，重大调整可跨关闭等待确认且不覆盖新版本。

---

## 阶段八：完整闭环验证

### 任务 13：回归、结构和文档收口

- [ ] 串行运行复习计划全部定向测试。
- [ ] 串行运行受影响的复盘、音频、STT、AI 和持久化回归测试。
- [ ] 运行 `pnpm typecheck`、`pnpm lint` 和 `pnpm lint:structure`。
- [ ] 运行 Storybook 测试和构建；不代替用户视觉验收。
- [ ] 检查 300/500 行文件拆分门禁、中文注释、日志脱敏和无 Story fixture 生产依赖。
- [ ] 检查最终 diff，按功能提交并记录红测到绿测证据。

**最终验收：** 三条路径均可恢复并保持同一真相源：整轮复盘创建计划、顶层创建计划、从今日队列完成多次卡片练习与成长查看。
