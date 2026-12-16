### Step 9.5 — 日志与可观测闭环（Logging & Observability）

#### Overview
在不泄露用户隐私、不暴露 prompt 原文的前提下，为 STT、记忆检索、AI 调用与状态机提供可定位、可追溯、可调参的日志与观测能力，支撑调试、回归与性能分析。

---

#### Goal
- 明确关键链路的日志触发点与最小字段集合
- 支持生产环境安全定位问题（不记录敏感文本）
- 支持通过日志与指标观测 memory / prompt / AI 行为变化
- 为 Prompt / Memory 策略调优提供数据基础

---

#### Core Principles
- 禁止记录全文 prompt / 用户输入 / 转写文本
- 日志以结构化元信息（metadata）为主
- Prompt 可观测 ≠ Prompt 明文日志
- 所有日志必须可通过 requestId / cardId 串联
- Debug 能力必须显式开启，默认安全

---

#### Required Logging Boundaries

##### STT
- stt.start
- stt.stop
- stt.final
- stt.error

##### Memory
- memory.search.start
- memory.search.end
- memory.search.degraded

##### AI
- ai.request.start
- ai.request.end
- ai.request.timeout
- ai.request.error

##### State
- state.transition

---

#### Prompt Observability

##### Level 1：结构级日志（默认开启）

在 AI 请求前必须记录（不包含任何 prompt / memory / question 原文）：

ai.prompt.assembled {
  requestId
  cardId
  systemPromptId
  shortTermEnabled
  shortTermN
  shortTermCardIds
  longTermEnabled
  longTermTopK
  longTermResultCount
  contextCharLength
  totalPromptCharLength
}

---

##### Level 2：摘要级日志（debug）

ai.prompt.digest {
  requestId
  systemPromptHash
  shortTermHashes
  longTermHashes
}

约束：
- Hash 必须不可逆
- 不允许写入原文
- 仅 debug 级别输出

---

##### Level 3：全文 Prompt Dump（仅限显式开启）

仅在以下条件之一满足时允许：
- 本地开发环境
- 显式 DEBUG_PROMPT=true
- requestId 在白名单中

ai.prompt.full {
  requestId
  systemPrompt
  context
  question
}

禁止进入生产默认日志。

---

#### Memory Observability

- memory.search.start
  - requestId
  - cardId
  - topK
- memory.search.end
  - requestId
  - resultCount
  - durationMs
- memory.search.degraded
  - requestId
  - reason

禁止字段：
- memory 原文
- embedding
- 用户输入

---

#### AI Failure / Timeout Observability

在以下场景必须记录：
- AI_TIMEOUT_ERROR
- provider 抛异常
- explanation 校验失败

ai.request.error {
  requestId
  cardId
  errorType
  retryable
}

并确保：
- AiState 保留 question
- ProductStatus 映射为 retryable_error（如适用）

---

#### Metrics（可选）

- ai.request.durationMs
- memory.search.durationMs
- prompt.totalChars
- prompt.contextChars
- ai.timeout.count
- memory.degraded.count

---

#### Test Acceptance

- 使用 mock logger 验证：
  - 各边界日志必然触发
  - debug / info / error 级别正确
- 验证日志字段：
  - 不包含 prompt / question / memory 原文
  - 包含 requestId / cardId
- 覆盖场景：
  - memory search 正常 / 异常
  - AI timeout / error
  - 配置切换导致 prompt 变化

---

#### Constraints & Assumptions

- 禁止使用 console.log
- 禁止记录以下内容：
  - 音频数据
  - STT 全文转写
  - OCR 原文
  - 用户原始输入
  - Prompt 原文（除非 Level 3 显式开启）
- 所有日志统一走 Logger 接口

---

#### Notes
- 本 Step 仅引入观测能力，不引入业务逻辑变更
- 后续 Prompt / Memory 调优必须依赖本 Step 提供的日志与指标