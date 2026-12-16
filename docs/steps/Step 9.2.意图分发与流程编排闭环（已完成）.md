### Step 9.2 — 意图分发与流程编排闭环（已完成）

#### Overview
在保持既有架构不变的前提下，将 Intent → 状态机 → UI 的流程编排拆解为多个可独立实现与验证的小步骤，
以降低规则密集区的一次性实现风险。

全局说明（重要约定）：
- 所有 STT / AI Intent 的“读/写对象”默认为当前 active Card
- Card index 由 UI 管理，不进入状态机
- Application 层仅通过 UI 提供的“当前 Card 内容快照”工作
- 本 Step 不引入记忆系统（留给 Step 9.3）

---

## Step 9.2.1 — Intent 列表与状态转移表（规则骨架）（已完成）

#### Goal
建立完整、明确的 Intent 列表与状态转移规则，但不实现任何副作用逻辑。

#### Scope
- 仅定义 Intent → allowed / ignored / state_transition
- 不调用 STT / AI / IPC
- 不写副作用代码

#### Intent 列表
- STT_START / STT_STOP / RESET_STT
- AI_REQUEST_ANSWER / AI_CANCEL_ANSWER / RESET_AI
- TOGGLE_QUESTION_FORMAT / RESET_ALL
- ACCEPT_PENDING_QUESTION / DISMISS_PENDING_QUESTION
- SET_PENDING_QUESTION（用户输入/清空）

#### Rules（仅规则，不实现）
- STT_START：
  - idle → listening
  - listening → ignored
- STT_STOP：
  - listening → idle
  - idle → allowed（不改变状态）
- RESET_STT：
  - stt.status → idle
  - 清空 stt.partialText / stt.finalText / stt.formattedText
- TOGGLE_QUESTION_FORMAT：
  - 仅在 finalText + formattedFinalText 同时存在时允许
  - 不改变 stt.status
- AI_REQUEST_ANSWER：
  - 前置条件：当前 Card.questionText 非空
  - ai.status generating → ignored
  - 其它状态 → waiting
- AI_CANCEL_ANSWER：
  - ai.status generating → idle
  - ai.status idle → ignored
  - 不清空已生成 answer
- RESET_AI：
  - ai.status → idle
  - 清空当前 Card.answer
- RESET_ALL：
  - 等价于 RESET_STT + RESET_AI
  - 不删除 Card 结构

#### Test Acceptance
- 单测覆盖每个 Intent 在不同状态下的 allowed / ignored 判定
- 不允许出现任何副作用调用

---

## Step 9.2.2 — STT Intent 落地（不涉及 AI）（已完成）

#### Goal
在既有 STT 控制器基础上，实现 STT 相关 Intent 的真实行为。

#### Scope
- 仅实现 STT_START / STT_STOP / RESET_STT / TOGGLE_QUESTION_FORMAT
- 不实现任何 AI 逻辑
- 不修改 Card.questionText

#### Implementation Notes
- STT_START / STOP 仅影响 stt.status
- idle 状态下 STT_STOP 只调用 stop streaming，不更新 UI
- RESET_STT 不影响 Card.questionText
- TOGGLE_QUESTION_FORMAT 仅影响展示格式

#### Test Acceptance
- STT_START when listening → ignored
- STT_STOP when idle → no UI/state change
- RESET_STT clears all STT text fields
- TOGGLE_QUESTION_FORMAT 不改变 stt.status

---

## Step 9.2.3 — AI Intent 落地（不涉及 STT）（已完成）

#### Goal
实现 AI 请求、取消与重置的完整流程，严格遵守前置条件与取消语义。

#### Scope
- 仅实现 AI_REQUEST_ANSWER / AI_CANCEL_ANSWER / RESET_AI
- 不写 STT 相关逻辑
- 不自动读取 stt.finalText

#### Implementation Notes
- AI_REQUEST_ANSWER：
  - 输入来源为当前 Card.questionText
  - stt.finalText 仅作为可选上下文
  - 允许在 ai.status=done/error 时再次请求
- AI_CANCEL_ANSWER：
  - 只终止正在进行的生成
  - 不清空已生成 answer
  - 不触发新的 AI_REQUEST_ANSWER
- RESET_AI：
  - 仅清空当前 Card.answer

#### Test Acceptance
- AI_REQUEST_ANSWER when questionText empty → ignored
- AI_REQUEST_ANSWER when ai.status != idle → ignored
- AI_CANCEL_ANSWER preserves answer
- RESET_AI clears answer and status

---

## Step 9.2.4 — RESET_ALL 组合语义与边界验证（已完成）

#### Goal
验证 RESET_ALL 在 Card 化 UI 前提下的组合行为是否正确。

#### Scope
- 组合调用 RESET_STT + RESET_AI
- 不删除 Card
- 不影响 Card 切换

#### Test Acceptance
- RESET_ALL clears all STT fields
- RESET_ALL clears ai.status and answer
- Card 列表与 activeCardIndex 保持不变

---

## Step 9.2.5 — Logging 与可观测闭环（已完成）

#### Goal
为所有 Intent 建立统一、可测试的日志事件。

#### Required Logs
- intent_received (intentName, prevState)
- state_transition (from, to)
- ignored_intent (intentName, reason)
- 新增 Intent（含 SET_PENDING_QUESTION）需进入上述日志链路

#### Constraints
- 不记录敏感文本内容
- 日志不触发业务副作用

#### Test Acceptance
- 每个 Intent 至少触发一条日志
- ignored Intent 必须有 reason

---

## Step 9.2.6 — 集成回归测试（Intent 级）（已完成）

### Goal
验证 Intent 组合顺序下的稳定性与幂等性，确保各状态机分支和 UI/ViewState 一致。

### Scenarios & Acceptance Criteria

#### 1. STT 基础稳定性

##### 1.1 STT_START → STT_STOP → STT_STOP
- GIVEN 初始状态  
- WHEN Dispatch STT_START, STT_STOP, STT_STOP  
- THEN sttStatus 最终为 idle  
- AND 无非法状态  
- AND UI 视图与 state 一致  

##### 1.2 STT_START → RESET_STT
- GIVEN 初始状态  
- WHEN Dispatch STT_START, RESET_STT  
- THEN sttStatus 为 idle  
- AND liveTranscript 清空  
- AND pendingQuestion 不变  

##### 1.3 STT_STOP → RESET_STT
- GIVEN sttStatus = listening  
- WHEN Dispatch STT_STOP, RESET_STT  
- THEN sttStatus 为 idle  
- AND 无错误  

---

#### 2. AI 请求稳定性

##### 2.1 AI_REQUEST_ANSWER → AI_CANCEL_ANSWER → AI_REQUEST_ANSWER
- GIVEN 当前 activeCard.questionText 不变  
- WHEN Dispatch AI_REQUEST_ANSWER, AI_CANCEL_ANSWER, AI_REQUEST_ANSWER  
- THEN aiStatus = generating / done 顺序如期  
- AND 无非法状态  

##### 2.2 AI_REQUEST_ANSWER → RESET_ALL → AI_REQUEST_ANSWER
- GIVEN 当前卡片  
- WHEN Dispatch AI_REQUEST_ANSWER, RESET_ALL, AI_REQUEST_ANSWER  
- THEN RESET_ALL 清理 stt/ai/pendingQuestion  
- AND 第二次 AI_REQUEST_ANSWER 可正常执行  

##### 2.3 RESET_ALL → AI_REQUEST_ANSWER
- GIVEN 初始状态  
- WHEN Dispatch RESET_ALL, AI_REQUEST_ANSWER  
- THEN aiStatus 从 idle 进入生成  
- AND 无非法状态  

##### 2.4 AI_REQUEST_ANSWER → AI_REQUEST_ANSWER
- GIVEN 当前卡片  
- WHEN Dispatch AI_REQUEST_ANSWER twice  
- THEN 第二次在第一次完成前被 ignore 或 queue  
- AND 不进入非法状态  

---

#### 3. PendingQuestion 基本 Intent 序列

##### 3.1 STT_START → STT_STOP → overwrite
- GIVEN STT_START → STT_STOP 出现 final  
- WHEN Dispatch overwrite  
- THEN pendingQuestion.text = latest liveTranscript  

##### 3.2 STT_START → STT_STOP → merge
- GIVEN STT_START → STT_STOP 出现 final  
- WHEN Dispatch merge  
- THEN pendingQuestion.text = baseline + liveTranscript  

##### 3.3 STT_START → STT_STOP → ignore
- GIVEN STT_START → STT_STOP  
- WHEN Dispatch ignore  
- THEN liveTranscript 清空  
- AND pendingQuestion.text 不变  

##### 3.4 STT_START → STT_STOP → clear
- GIVEN STT_START → STT_STOP 产生过 final  
- WHEN Dispatch clear  
- THEN pendingQuestion.text = ''  
- AND liveTranscript 保持不变  

---

#### 4. PendingQuestion 与 AI 的组合

##### 4.1 STT_START → STT_STOP → overwrite → AI_REQUEST_ANSWER
- GIVEN pendingQuestion.text 已由 overwrite 设定  
- WHEN Dispatch AI_REQUEST_ANSWER  
- THEN AI 请求使用 pendingQuestion.text  

##### 4.2 STT_START → STT_STOP → merge → AI_REQUEST_ANSWER
- GIVEN pendingQuestion.text 已由 merge 设定  
- WHEN Dispatch AI_REQUEST_ANSWER  
- THEN AI 请求使用 merge 后的文本  

##### 4.3 STT_START → STT_STOP → clear → AI_REQUEST_ANSWER
- GIVEN pendingQuestion.text 清空  
- WHEN Dispatch AI_REQUEST_ANSWER  
- THEN AI 请求忽略  
- AND 无副作用  

##### 4.4 No pendingQuestion → AI_REQUEST_ANSWER
- GIVEN 没有 overwrite / merge  
- WHEN Dispatch AI_REQUEST_ANSWER  
- THEN 提示无问题或 ignore  
- AND 不进入未知状态  

---

#### 5. Ignore 行为边界条件

##### 5.1 STT_START → STT_STOP → ignore → STT_START → STT_STOP → overwrite
- GIVEN first ignore  
- WHEN 新一轮 STT final 与 overwrite  
- THEN pendingQuestion.text = 新 final  

##### 5.2 STT_START → STT_STOP → ignore → STT_START → STT_STOP → merge
- GIVEN first ignore  
- WHEN 新一轮 STT final 与 merge  
- THEN pendingQuestion.text = 新文本追加  

---

#### 6. Clear Question 与 STT/AI 组合

##### 6.1 STT_START → STT_STOP → clear → STT_START → STT_STOP → overwrite
- GIVEN 清空 pendingQuestion  
- WHEN 新一轮 STT final 与 overwrite  
- THEN pendingQuestion.text = 新 final  

##### 6.2 STT_START → STT_STOP → clear → AI_REQUEST_ANSWER
- GIVEN 清空 pendingQuestion  
- WHEN Dispatch AI_REQUEST_ANSWER  
- THEN AI 请求忽略  
- AND 无副作用  

---

#### 7. 幂等性测试（重复 Intent）

##### 7.1 STT_START → STT_START
- GIVEN 初始  
- WHEN Dispatch STT_START twice  
- THEN 只有一次生效  
- AND 无非法状态  

##### 7.2 AI_CANCEL_ANSWER → AI_CANCEL_ANSWER
- GIVEN 初始 aiStatus  
- WHEN Dispatch AI_CANCEL_ANSWER twice  
- THEN 第二次无副作用  
- AND aiStatus 不变  

##### 7.3 RESET_ALL → RESET_ALL
- GIVEN 任何状态  
- WHEN Dispatch RESET_ALL twice  
- THEN state 与 UI 一致  
- AND 无副作用  

##### 7.4 clear → clear
- GIVEN pendingQuestion.text  
- WHEN Dispatch clear twice  
- THEN pendingQuestion.text 保持 ''  
- AND 无副作用  

##### 7.5 ignore → ignore
- GIVEN liveTranscript  
- WHEN Dispatch ignore twice  
- THEN liveTranscript 仍 ''  
- AND pendingQuestion 不变  

---

#### 8. 多 Intent 混合场景

##### 8.1 STT_START → STT_STOP → merge → clear → STT_START → STT_STOP → overwrite
- GIVEN 复杂组合  
- WHEN Dispatch Sequence  
- THEN 所有分支按规则执行  
- AND ViewState 与 state 保持一致  

##### 8.2 STT_START → RESET_STT → AI_REQUEST_ANSWER
- GIVEN STT interrupted  
- WHEN AI_REQUEST_ANSWER  
- THEN aiStatus 处理正确  
- AND state 一致  

---

### Acceptance Criteria

- 状态机无非法状态  
- viewState 与 InterviewViewState 保持一致  
- 所有 Intent 级组合无隐式副作用  
- 所有分支行为被明确验证  

---

### Notes

- UI 不直接调用流程/控制器  
- Card index 不进入状态机  
- 本 Step 不引入记忆系统  

---

## Step 9.2.7 — Pending Question（输入缓冲）补丁规则（已完成）

#### Overview
在不破坏既有 Intent / 状态机 / Card 语义的前提下，引入 Pending Question 作为
STT 输入流 → Card 内容单元 之间的缓冲层，避免新问题打断用户当前卡片阅读与作答。

#### Goal
- STT 可持续产生新问题而不抢占当前 Card
- Card 始终表示稳定的“问题 + 参考答案”学习单元
- 新问题是否进入 Card 由 用户或显式 Intent 决定

#### Core Concept（新增，UI / Application 层）
```
pendingQuestion?: {
  text: string
  source: 'stt' | 'user'
  timestamp: number
}
```

#### 约束
- pendingQuestion 不进入状态机
- pendingQuestion 不影响 stt.status / ai.status
- Card index 仍不进入状态机

#### Intent 变更（最小扩展）

新增 Intent
- ACCEPT_PENDING_QUESTION
- DISMISS_PENDING_QUESTION
- SET_PENDING_QUESTION（用户输入/清空）

#### STT 行为规则修订（关键）

原语义（废弃）
- ❌ STT finalText 直接写入当前 Card.questionText

新语义（生效）

STT finalText 到达时：
- 不修改任何 Card
- Live Transcript 仅显示最新 final
- pendingQuestion.text 追加（逗号分隔），不覆盖旧值

保持不变
- STT_START / STT_STOP 状态规则不变
- STT partialText 不用于 Live Transcript
- STT 不触发 AI

#### Pending Question Intent 规则

ACCEPT_PENDING_QUESTION

前置条件
- pendingQuestion 存在

行为
- mode=create：Application 层创建新 Card（生成 cardId）
- newCard.questionText = pendingQuestion.text
- newCard.answer = undefined
- 通过 ViewState.acceptedPendingQuestion 通知 UI 追加 Card 并切换 activeCardIndex
- 清空 pendingQuestion
- mode=reuse：仅清空 pendingQuestion，不创建新 Card

禁止行为
- 不触发 AI_REQUEST_ANSWER
- 不影响 stt.status / ai.status

DISMISS_PENDING_QUESTION

行为
- 清空 pendingQuestion

禁止行为
- 不影响 Card
- 不影响 STT / AI 状态

SET_PENDING_QUESTION

行为
- 直接写入 pendingQuestion.text（source=user）
- 用于手动编辑/清空

禁止行为
- 不影响 Card
- 不影响 STT / AI 状态

#### AI Intent 规则补充（语义澄清）

AI_REQUEST_ANSWER：
- 仅消费当前 active Card.questionText
- 不读取、不消费 pendingQuestion

#### RESET_ALL 规则补充

RESET_ALL：
- 等价于 RESET_STT + RESET_AI
- 不删除 Card
- 清空 pendingQuestion

#### PendingQuestionPanel UI 行为（补充）

- Live Transcript 仅显示最新 final
- Clear Transcript：仅清空 Live Transcript 显示，不影响 pendingQuestion
- Clear Question：触发 DISMISS_PENDING_QUESTION，仅清空 pendingQuestion，不清空 Live Transcript / STT 状态
- overwrite：pendingQuestion.text = latest Live Transcript
- merge：pendingQuestion.text = pendingQuestion.text + latest Live Transcript
- Get Answer：触发 ACCEPT_PENDING_QUESTION（mode 根据当前卡片是否复用）后立刻触发 AI_REQUEST_ANSWER

#### Logging（可选补充）

新增可选日志事件（不记录文本内容）：
- pending_question_created
- pending_question_accepted
- pending_question_dismissed

字段约束：
- event
- timestamp
- source（如 stt / user）

#### Test Acceptance（补充）
- STT final 不修改任何 Card.questionText
- STT final 追加 pendingQuestion（逗号分隔）
- Live Transcript 始终显示最新 final
- overwrite / merge / Clear Transcript / Clear Question 分支行为可测
- ACCEPT_PENDING_QUESTION 创建新 Card 并切换 activeCardIndex
- DISMISS_PENDING_QUESTION 不影响任何 Card
- RESET_ALL 清空 pendingQuestion

#### Non-goals（明确不做）
- 不引入 pendingQuestions 队列（仅单个缓冲）
- 不自动创建新 Card
- 不自动触发 AI
- 不将 pendingQuestion 纳入状态机

#### Design Rationale（一句话）
STT 是不稳定输入流，Card 是稳定学习单元；
Pending Question 是二者之间的必要缓冲。

---
以下是 基于你给出的 9.3 内容，按照颗粒度拆分成 9.3.1 ~ 9.3.7 子步骤 的 完整 Markdown 文档，可直接替换 plan.md 中的 9.3 部分（纯 MD，不渲染，可直接复制）：
