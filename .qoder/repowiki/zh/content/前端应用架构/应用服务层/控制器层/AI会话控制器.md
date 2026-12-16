# AI会话控制器

<cite>
**本文引用的文件**
- [AiSessionController.ts](file://src/renderer/application/controllers/AiSessionController.ts)
- [InterviewApplicationTypes.ts](file://src/renderer/application/types/InterviewApplicationTypes.ts)
- [aiStreamState.ts](file://src/renderer/application/state/aiStreamState.ts)
- [answerSemantics.ts](file://src/renderer/application/domain/ai/answerSemantics.ts)
- [InterviewApplicationService.ts](file://src/renderer/application/domain/interview/InterviewApplicationService.ts)
- [aiGenerateAnswerExecution.ts](file://src/preload/ai/request/aiGenerateAnswerExecution.ts)
- [aiStreamSession.ts](file://src/preload/ai/stream/aiStreamSession.ts)
- [aiRequestLifecycle.ts](file://src/preload/ai/request/aiRequestLifecycle.ts)
- [AiSessionController.test.ts](file://src/renderer/application/__test__/AiSessionController.test.ts)
- [InterviewApplicationService.ai.test.ts](file://src/renderer/application/__test__/InterviewApplicationService.ai.test.ts)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖分析](#依赖分析)
7. [性能考虑](#性能考虑)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本文件为“AI会话控制器”的技术文档，聚焦于其在面试应用中的职责与实现细节。AI会话控制器负责管理AI请求的生命周期状态机，包括从“等待”到“生成中”再到“完成或错误”的状态转换；支持流式响应的增量合并与回退模式标记；并在必要时保留部分答案作为最终输出。本文将结合类型定义、状态管理、与AI应用服务的协作关系，给出使用示例、错误恢复策略、超时与重试机制说明，并提供可视化图示帮助理解。

## 项目结构
AI会话控制器位于渲染层应用域，与类型定义、流式状态管理、答案语义处理以及AI应用服务紧密协作。preload层提供AI请求执行、流式会话封装与生命周期收尾（用量结算、出口上报）等能力。

```mermaid
graph TB
subgraph "渲染层"
A["AiSessionController<br/>管理AI状态机"]
B["InterviewApplicationTypes<br/>状态/视图类型"]
C["aiStreamState<br/>增量合并/初始状态"]
D["answerSemantics<br/>部分答案判定/格式化"]
end
subgraph "应用层"
E["InterviewApplicationService<br/>编排/订阅/策略"]
end
subgraph "预加载层"
F["aiGenerateAnswerExecution<br/>请求执行/选择/遥测"]
G["aiStreamSession<br/>流会话封装/取消"]
H["aiRequestLifecycle<br/>用量结算/出口上报"]
end
A --> C
A --> D
A --> B
E --> A
E --> F
F --> G
F --> H
```

图表来源
- [AiSessionController.ts:1-165](file://src/renderer/application/controllers/AiSessionController.ts#L1-L165)
- [InterviewApplicationTypes.ts:82-157](file://src/renderer/application/types/InterviewApplicationTypes.ts#L82-L157)
- [aiStreamState.ts:30-62](file://src/renderer/application/state/aiStreamState.ts#L30-L62)
- [answerSemantics.ts:6-27](file://src/renderer/application/domain/ai/answerSemantics.ts#L6-L27)
- [InterviewApplicationService.ts:48-82](file://src/renderer/application/domain/interview/InterviewApplicationService.ts#L48-L82)
- [aiGenerateAnswerExecution.ts:43-165](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L43-L165)
- [aiStreamSession.ts:25-64](file://src/preload/ai/stream/aiStreamSession.ts#L25-L64)
- [aiRequestLifecycle.ts:32-70](file://src/preload/ai/request/aiRequestLifecycle.ts#L32-L70)

章节来源
- [AiSessionController.ts:1-165](file://src/renderer/application/controllers/AiSessionController.ts#L1-L165)
- [InterviewApplicationTypes.ts:1-211](file://src/renderer/application/types/InterviewApplicationTypes.ts#L1-L211)
- [aiStreamState.ts:1-63](file://src/renderer/application/state/aiStreamState.ts#L1-L63)
- [answerSemantics.ts:1-68](file://src/renderer/application/domain/ai/answerSemantics.ts#L1-L68)
- [InterviewApplicationService.ts:1-200](file://src/renderer/application/domain/interview/InterviewApplicationService.ts#L1-L200)
- [aiGenerateAnswerExecution.ts:1-200](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L1-L200)
- [aiStreamSession.ts:1-117](file://src/preload/ai/stream/aiStreamSession.ts#L1-L117)
- [aiRequestLifecycle.ts:1-117](file://src/preload/ai/request/aiRequestLifecycle.ts#L1-L117)

## 核心组件
- AI会话控制器：维护AI状态机，提供请求登记、开始生成、应用增量、标记回退、完成、错误、取消、停止保留部分答案、重置等方法。
- 类型系统：定义AiState、AiStreamState、AnswerViewModel等，确保状态与视图一致性。
- 流式状态管理：提供初始状态创建与增量合并，记录阶段、字段状态、首包时间、最后增量时间等。
- 答案语义：判断部分答案是否具有意义，用于停止保留部分答案的决策。
- 应用服务编排：将控制器与AI/STT门面、订阅管理、策略管理、协调器组合，统一处理用户动作与异步流程。
- 预加载执行与流会话：封装请求执行、流事件转发、硬取消、用量结算与出口上报。

章节来源
- [AiSessionController.ts:16-165](file://src/renderer/application/controllers/AiSessionController.ts#L16-L165)
- [InterviewApplicationTypes.ts:82-157](file://src/renderer/application/types/InterviewApplicationTypes.ts#L82-L157)
- [aiStreamState.ts:30-62](file://src/renderer/application/state/aiStreamState.ts#L30-L62)
- [answerSemantics.ts:6-27](file://src/renderer/application/domain/ai/answerSemantics.ts#L6-L27)
- [InterviewApplicationService.ts:48-82](file://src/renderer/application/domain/interview/InterviewApplicationService.ts#L48-L82)
- [aiGenerateAnswerExecution.ts:43-165](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L43-L165)
- [aiStreamSession.ts:25-64](file://src/preload/ai/stream/aiStreamSession.ts#L25-L64)
- [aiRequestLifecycle.ts:32-70](file://src/preload/ai/request/aiRequestLifecycle.ts#L32-L70)

## 架构总览
AI会话控制器处于渲染层应用域，是AI请求生命周期的状态中枢。它通过AI应用服务与预加载层的AI执行管线协作，接收流式事件并更新内部状态，最终驱动视图状态变化。

```mermaid
sequenceDiagram
participant UI as "界面"
participant App as "InterviewApplicationService"
participant Ctrl as "AiSessionController"
participant Exec as "aiGenerateAnswerExecution"
participant Stream as "aiStreamSession"
UI->>App : "AI_REQUEST_ANSWER"
App->>Ctrl : "requestAnswer(question)"
Ctrl-->>App : "状态=waiting"
App->>Exec : "执行请求(结构化/流式)"
Exec->>Stream : "创建流会话"
Stream-->>Ctrl : "onEvent(delta/done/error)"
Ctrl->>Ctrl : "applyStreamDelta()/markStreamFallback()"
Ctrl-->>App : "状态=generating/done"
App-->>UI : "视图状态更新"
```

图表来源
- [InterviewApplicationService.ts:148-164](file://src/renderer/application/domain/interview/InterviewApplicationService.ts#L148-L164)
- [AiSessionController.ts:29-100](file://src/renderer/application/controllers/AiSessionController.ts#L29-L100)
- [aiGenerateAnswerExecution.ts:43-165](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L43-L165)
- [aiStreamSession.ts:25-64](file://src/preload/ai/stream/aiStreamSession.ts#L25-L64)

## 详细组件分析

### AI会话控制器类图
```mermaid
classDiagram
class AiSessionController {
-state : AiState
+getState() AiState
+requestAnswer(question, cardId?) boolean
+beginGenerating() boolean
+applyStreamDelta(delta) boolean
+markStreamFallback(reason?) boolean
+completeAnswer(answer) boolean
+setError() boolean
+cancel() boolean
+stopWithPartialAnswer() boolean
+reset() void
}
class AiState {
<<union>>
"idle"
"waiting"
"generating"
"done"
"error"
}
class AiStreamState {
+phase : AiStreamPhase
+partialAnswer : AnswerViewModel
+fieldStatus : Record<AiAnswerField,AiAnswerFieldPhase>
+firstTokenAt?
+lastDeltaAt?
+fallbackReason?
}
class AnswerViewModel {
+summary : string
+keyPoints : string[]
+explanation : string
+reasoning? : string
}
AiSessionController --> AiState : "维护"
AiSessionController --> AiStreamState : "更新"
AiStreamState --> AnswerViewModel : "承载"
```

图表来源
- [AiSessionController.ts:16-165](file://src/renderer/application/controllers/AiSessionController.ts#L16-L165)
- [InterviewApplicationTypes.ts:82-157](file://src/renderer/application/types/InterviewApplicationTypes.ts#L82-L157)
- [InterviewApplicationTypes.ts:4-9](file://src/renderer/application/types/InterviewApplicationTypes.ts#L4-L9)
- [aiStreamState.ts:30-62](file://src/renderer/application/state/aiStreamState.ts#L30-L62)

章节来源
- [AiSessionController.ts:16-165](file://src/renderer/application/controllers/AiSessionController.ts#L16-L165)
- [InterviewApplicationTypes.ts:82-157](file://src/renderer/application/types/InterviewApplicationTypes.ts#L82-L157)
- [aiStreamState.ts:30-62](file://src/renderer/application/state/aiStreamState.ts#L30-L62)

### 状态转换流程图
```mermaid
flowchart TD
S["初始: idle"] --> R["requestAnswer()<br/>状态=waiting"]
R --> BG["beginGenerating()<br/>状态=generating<br/>初始化AiStreamState"]
BG --> DG["applyStreamDelta()<br/>phase=streaming<br/>合并增量"]
DG --> |正常结束| CD["completeAnswer()<br/>状态=done"]
DG --> |发生错误| SE["setError()<br/>状态=error"]
DG --> |标记回退| FB["markStreamFallback()<br/>phase=fallback_batch"]
BG --> |用户取消| CN["cancel()<br/>回到idle"]
BG --> |停止且有有意义部分答案| SP["stopWithPartialAnswer()<br/>状态=done, phase=cancelled_partial"]
```

图表来源
- [AiSessionController.ts:29-156](file://src/renderer/application/controllers/AiSessionController.ts#L29-L156)
- [aiStreamState.ts:30-62](file://src/renderer/application/state/aiStreamState.ts#L30-L62)
- [answerSemantics.ts:6-27](file://src/renderer/application/domain/ai/answerSemantics.ts#L6-L27)

章节来源
- [AiSessionController.ts:29-156](file://src/renderer/application/controllers/AiSessionController.ts#L29-L156)
- [aiStreamState.ts:30-62](file://src/renderer/application/state/aiStreamState.ts#L30-L62)
- [answerSemantics.ts:6-27](file://src/renderer/application/domain/ai/answerSemantics.ts#L6-L27)

### 请求执行与流式会话序列
```mermaid
sequenceDiagram
participant App as "InterviewApplicationService"
participant Exec as "aiGenerateAnswerExecution"
participant Facade as "AI门面"
participant Stream as "aiStreamSession"
App->>Exec : "executeGenerateAnswerInternal(input)"
Exec->>Facade : "generateAnswer()/startGenerateAnswerStream()"
Facade-->>Stream : "返回流会话"
Stream-->>App : "onEvent(delt/done/error)"
App->>App : "分发事件至控制器/视图"
```

图表来源
- [InterviewApplicationService.ts:148-164](file://src/renderer/application/domain/interview/InterviewApplicationService.ts#L148-L164)
- [aiGenerateAnswerExecution.ts:43-165](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L43-L165)
- [aiStreamSession.ts:25-64](file://src/preload/ai/stream/aiStreamSession.ts#L25-L64)

章节来源
- [InterviewApplicationService.ts:148-164](file://src/renderer/application/domain/interview/InterviewApplicationService.ts#L148-L164)
- [aiGenerateAnswerExecution.ts:43-165](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L43-L165)
- [aiStreamSession.ts:25-64](file://src/preload/ai/stream/aiStreamSession.ts#L25-L64)

### 使用示例与最佳实践
- 初始化AI会话
  - 在应用服务构造时注入AiSessionController实例，由应用服务进行编排与订阅管理。
  - 参考：[InterviewApplicationService.ts:57-82](file://src/renderer/application/domain/interview/InterviewApplicationService.ts#L57-L82)
- 发送AI请求
  - UI派发“AI_REQUEST_ANSWER”，应用服务将其转换为内部意图并交由控制器登记请求，随后进入等待/生成阶段。
  - 参考：[InterviewApplicationService.ai.test.ts:115-153](file://src/renderer/application/__test__/InterviewApplicationService.ai.test.ts#L115-L153)
- 处理流式响应
  - 当收到流事件时，控制器应用增量并更新阶段与字段状态；若出现异常可标记回退批次。
  - 参考：[AiSessionController.ts:53-83](file://src/renderer/application/controllers/AiSessionController.ts#L53-L83)
- 完成与错误处理
  - 正常完成后进入done；若在等待或生成阶段出错则进入error；必要时可取消或停止并保留有意义的部分答案。
  - 参考：[AiSessionController.ts:88-127](file://src/renderer/application/controllers/AiSessionController.ts#L88-L127)
- 超时与重试
  - 应用服务可设置AI请求超时，超时后取消请求并将状态标记为可重试错误。
  - 参考：[InterviewApplicationService.ai.test.ts:73-113](file://src/renderer/application/__test__/InterviewApplicationService.ai.test.ts#L73-L113)

章节来源
- [InterviewApplicationService.ts:57-82](file://src/renderer/application/domain/interview/InterviewApplicationService.ts#L57-L82)
- [InterviewApplicationService.ai.test.ts:73-153](file://src/renderer/application/__test__/InterviewApplicationService.ai.test.ts#L73-L153)
- [AiSessionController.ts:53-127](file://src/renderer/application/controllers/AiSessionController.ts#L53-L127)

## 依赖分析
- 控制器对类型系统的依赖：AiState/AiStreamState/AnswerViewModel用于强类型状态表达。
- 控制器对流式状态管理的依赖：createInitialAiStreamState与mergeAiStreamDelta保证增量合并的一致性。
- 控制器对答案语义的依赖：hasMeaningfulAnswer决定停止保留部分答案的条件。
- 应用服务对控制器的依赖：通过控制器暴露的方法驱动状态机，配合订阅管理对外输出视图状态。
- 预加载层对控制器的间接影响：通过流事件与完成回调驱动控制器状态推进。

```mermaid
graph LR
Types["InterviewApplicationTypes"] --> Ctrl["AiSessionController"]
StreamState["aiStreamState"] --> Ctrl
Semantics["answerSemantics"] --> Ctrl
Ctrl --> AppSvc["InterviewApplicationService"]
AppSvc --> Exec["aiGenerateAnswerExecution"]
Exec --> Stream["aiStreamSession"]
```

图表来源
- [InterviewApplicationTypes.ts:82-157](file://src/renderer/application/types/InterviewApplicationTypes.ts#L82-L157)
- [aiStreamState.ts:30-62](file://src/renderer/application/state/aiStreamState.ts#L30-L62)
- [answerSemantics.ts:6-27](file://src/renderer/application/domain/ai/answerSemantics.ts#L6-L27)
- [AiSessionController.ts:16-165](file://src/renderer/application/controllers/AiSessionController.ts#L16-L165)
- [InterviewApplicationService.ts:48-82](file://src/renderer/application/domain/interview/InterviewApplicationService.ts#L48-L82)
- [aiGenerateAnswerExecution.ts:43-165](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L43-L165)
- [aiStreamSession.ts:25-64](file://src/preload/ai/stream/aiStreamSession.ts#L25-L64)

章节来源
- [InterviewApplicationTypes.ts:82-157](file://src/renderer/application/types/InterviewApplicationTypes.ts#L82-L157)
- [aiStreamState.ts:30-62](file://src/renderer/application/state/aiStreamState.ts#L30-L62)
- [answerSemantics.ts:6-27](file://src/renderer/application/domain/ai/answerSemantics.ts#L6-L27)
- [AiSessionController.ts:16-165](file://src/renderer/application/controllers/AiSessionController.ts#L16-L165)
- [InterviewApplicationService.ts:48-82](file://src/renderer/application/domain/interview/InterviewApplicationService.ts#L48-L82)
- [aiGenerateAnswerExecution.ts:43-165](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L43-L165)
- [aiStreamSession.ts:25-64](file://src/preload/ai/stream/aiStreamSession.ts#L25-L64)

## 性能考虑
- 增量合并复杂度：每次applyStreamDelta对固定字段集合进行合并，时间复杂度近似O(1)，空间复杂度与字段数量线性相关。
- 首包与增量时间戳：利用firstTokenAt与lastDeltaAt便于统计延迟与吞吐，建议在预加载层进行轻量级遥测聚合。
- 回退批次：当检测到流异常时标记fallback_batch，避免阻塞UI渲染，同时保留部分答案作为最终输出。
- 取消策略：硬取消（hard cancel）立即终止底层请求，降低资源占用；停止保留部分答案时需确保答案语义判定通过，避免空输出。

## 故障排查指南
- 状态机异常
  - 若在非生成态调用completeAnswer或applyStreamDelta，控制器会拒绝并保持原状态；检查应用服务是否正确先beginGenerating。
  - 参考：[AiSessionController.ts:88-100](file://src/renderer/application/controllers/AiSessionController.ts#L88-L100)、[AiSessionController.ts:53-65](file://src/renderer/application/controllers/AiSessionController.ts#L53-L65)
- 错误处理
  - 在waiting或generating阶段调用setError会进入error状态；检查上游是否正确捕获异常并调用setError。
  - 参考：[AiSessionController.ts:105-116](file://src/renderer/application/controllers/AiSessionController.ts#L105-L116)
- 超时与取消
  - 若出现超时，应用服务会取消请求并将状态置为可重试错误；确认超时阈值与取消回调是否生效。
  - 参考：[InterviewApplicationService.ai.test.ts:73-113](file://src/renderer/application/__test__/InterviewApplicationService.ai.test.ts#L73-L113)
- 部分答案保留
  - stopWithPartialAnswer仅在存在有意义的部分答案时生效；检查答案语义判定逻辑与增量内容。
  - 参考：[AiSessionController.ts:132-156](file://src/renderer/application/controllers/AiSessionController.ts#L132-L156)、[answerSemantics.ts:6-27](file://src/renderer/application/domain/ai/answerSemantics.ts#L6-L27)

章节来源
- [AiSessionController.ts:53-156](file://src/renderer/application/controllers/AiSessionController.ts#L53-L156)
- [answerSemantics.ts:6-27](file://src/renderer/application/domain/ai/answerSemantics.ts#L6-L27)
- [InterviewApplicationService.ai.test.ts:73-113](file://src/renderer/application/__test__/InterviewApplicationService.ai.test.ts#L73-L113)

## 结论
AI会话控制器以确定性的状态机为核心，串联起请求登记、生成启动、流式增量、回退标记、完成与错误处理等关键环节。通过与AI应用服务、预加载层的协同，实现了面试场景下稳定、可观测且可恢复的AI问答体验。建议在实际集成中关注状态转换的前置条件、流式事件的及时处理与答案语义的边界情况，以获得更佳的用户体验。

## 附录
- 关键API与行为
  - requestAnswer：登记新请求，进入waiting。
  - beginGenerating：启动生成，初始化流状态。
  - applyStreamDelta：合并增量，推进phase=streaming。
  - markStreamFallback：标记回退批次，保留部分状态。
  - completeAnswer：完成生成，进入done。
  - setError：在等待或生成阶段记录错误，进入error。
  - cancel：取消活动请求，回到idle。
  - stopWithPartialAnswer：停止并保留有意义的部分答案，进入done。
  - reset：清空到idle基线。
- 相关类型与状态
  - AiState/AiStreamState/AnswerViewModel用于描述渲染所需的数据结构。
  - 参考：[InterviewApplicationTypes.ts:82-157](file://src/renderer/application/types/InterviewApplicationTypes.ts#L82-L157)

章节来源
- [AiSessionController.ts:29-163](file://src/renderer/application/controllers/AiSessionController.ts#L29-L163)
- [InterviewApplicationTypes.ts:82-157](file://src/renderer/application/types/InterviewApplicationTypes.ts#L82-L157)