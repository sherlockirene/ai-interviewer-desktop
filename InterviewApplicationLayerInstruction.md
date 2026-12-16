# Interview Application Layer 架构说明（双轨 STT + AI 推理）

本文档用于说明当前 Interview Renderer 应用层的核心架构设计、职责边界与演进原则。
目标读者：后续维护者 / 新加入工程师 / 架构评审。

---

一、设计目标（Design Goals）

1. 持续监听 STT（Speech-to-Text）
- 不因 AI 推理而中断
- 支持 partial / final transcript 持续更新

2. 支持 AI 推理并发执行
- 可在任意时刻发起 AI 请求
- AI 推理不阻断 STT

3. 严格分层
- UI 永远不包含业务流程逻辑
- 状态迁移与副作用分离
- 易测试、易推理、易扩展

---

二、总体架构概览

UI  
↓ InterviewViewState  
InterviewApplicationService（Orchestrator）  
↙︎                    ↘︎  
SttSessionController   AiSessionController  
↓                      ↓  
STT Facade            AI Facade  

---

三、轨道拆分原则（Why Dual Track）

1. 为什么不能使用单一状态机

传统串行状态机（如 idle → capturing → awaiting_ai → done）存在以下问题：
- AI 推理期间 STT 被迫停止
- 并发与重入难以处理
- 状态复杂度随需求快速失控

2. 双轨模型的核心思想

- STT 是持续感知流
- AI 是异步任务流
- 二者互不阻塞，仅通过数据关联

---

四、状态定义（Application Types）

1. STT 状态（SttState）

```ts
type SttState = {
  status: 'idle' | 'listening';
  partialText?: string;
  finalText?: string;
  errorType?: UiErrorType;
};
```

语义说明：
- STT 可以长期处于 listening
- error 仅用于 UI 提示，不会自动停止监听
- finalText 表示最近一次稳定识别结果

---

2. AI 状态（AiState）

```ts
type AiState =
  | { status: 'idle' }
  | { status: 'waiting'; question: string }
  | { status: 'generating'; question: string }
  | { status: 'done'; question: string; answer: AnswerViewModel }
  | { status: 'error'; errorType: UiErrorType; question: string };
```

说明：
- waiting 为预留状态（debounce / quota / queue）
- 当前实现中可能瞬时进入 generating
- AI 状态不依赖 STT 状态

---

五、用户意图（User Actions）

```ts
type InterviewUserAction =
  | { type: 'STT_START' }
  | { type: 'STT_STOP' }
  | { type: 'AI_REQUEST_ANSWER'; question: string }
  | { type: 'AI_CANCEL_ANSWER' }
  | { type: 'RESET_STT' }
  | { type: 'RESET_AI' }
  | { type: 'RESET_ALL' };
```

重要约定：
- AI_REQUEST_ANSWER.question 由 UI 决定
- STT 的 finalText 仅作为候选输入
- Application Layer 不自动绑定 STT → AI

---

六、Controller 职责边界

SttSessionController：
- 管理 listening / idle
- 接收 partial / final transcript
- 记录错误但不产生副作用
- 不调用 Facade
- 不控制 AI 行为
- 不抛出异常

AiSessionController：
- 管理 AI 请求生命周期
- 维护 question / answer / error
- 支持 cancel / reset
- 不读取 STT 状态
- 不处理并发或异步
- 不调用 Facade

---

七、ApplicationService（核心编排层）

InterviewApplicationService 是唯一允许产生副作用的层。

职责：
1. 接收 UI Action
2. 调用 Controller 进行状态迁移
3. 调用 Facade 执行异步操作
4. 处理并发与取消（requestId）
5. 通过 ViewModelAssembler 通知 UI

---

八、RESET 语义

RESET_STT：
- 停止监听
- 清空 STT 状态
- 不影响 AI

RESET_AI：
- 取消 AI 请求
- 清空 AI 状态
- 不影响 STT

RESET_ALL：
- 系统级强操作
- 停止 STT
- 取消 AI
- 重置所有状态

RESET_ALL 仅用于：
- 页面卸载
- 用户显式重新开始

禁止用于：
- retry
- error recovery

---

九、ViewModelAssembler 规则

- 仅做结构适配
- 不包含业务逻辑
- 不泄露 Domain 类型
- 对数组等引用类型做防御性拷贝

---

十、测试策略

单元测试覆盖：
- SttSessionController
- AiSessionController
- InterviewApplicationService

重点验证：
- 并发不互相污染
- RESET_STT / RESET_AI 边界
- 旧 AI 请求不会覆盖新状态
- STT 在 AI 期间持续更新

---

十一、扩展原则（Future-proof）

允许扩展：
- Streaming AI answer
- Auto-trigger AI（基于 STT finalText）
- 多轮 Question / Answer
- AI 任务队列

前提：
- 不合并 STT / AI 状态
- 不把流程逻辑下沉到 UI
- 不让 Controller 产生副作用

---

十二、一句话总结

这是一个为实时感知 + 异步推理场景设计的应用层架构，
以并发安全、状态可推理、长期可演进为第一目标。