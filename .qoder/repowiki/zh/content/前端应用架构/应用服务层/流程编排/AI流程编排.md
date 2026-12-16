# AI流程编排

<cite>
**本文引用的文件**   
- [src/renderer/application/flows/ai/executeAiTask.ts](file://src/renderer/application/flows/ai/executeAiTask.ts)
- [src/lib/ai/taskSpecs/AiTaskSpec.ts](file://src/lib/ai/taskSpecs/AiTaskSpec.ts)
- [src/preload/ai/request/aiRequestLifecycle.ts](file://src/preload/ai/request/aiRequestLifecycle.ts)
- [src/preload/ai/request/aiGenerateAnswerExecution.ts](file://src/preload/ai/request/aiGenerateAnswerExecution.ts)
- [src/preload/ai/request/aiGenerateAnswerExecutionCore.ts](file://src/preload/ai/request/aiGenerateAnswerExecutionCore.ts)
- [src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts](file://src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts)
- [src/preload/ai/request/aiGenerateAnswerExecutionSelection.ts](file://src/preload/ai/request/aiGenerateAnswerExecutionSelection.ts)
- [src/preload/ai/request/aiGenerateAnswerProviderCall.ts](file://src/preload/ai/request/aiGenerateAnswerProviderCall.ts)
- [src/preload/ai/request/aiGenerateAnswerFinalize.ts](file://src/preload/ai/request/aiGenerateAnswerFinalize.ts)
- [src/preload/ai/request/aiRequestManager.ts](file://src/preload/ai/request/aiRequestManager.ts)
- [src/preload/ai/request/aiGenerateAnswerRequestContext.ts](file://src/preload/ai/request/aiGenerateAnswerRequestContext.ts)
- [src/lib/ai/types.ts](file://src/lib/ai/types.ts)
- [src/renderer/application/flows/ai/__test__/executeAiTask.test.ts](file://src/renderer/application/flows/ai/__test__/executeAiTask.test.ts)
- [src/renderer/application/flows/ai/__test__/aiRequestExecution.interviewContext.test.ts](file://src/renderer/application/flows/ai/__test__/aiRequestExecution.interviewContext.test.ts)
- [src/renderer/application/flows/ai/__test__/aiFlow.error.test.ts](file://src/renderer/application/flows/ai/__test__/aiFlow.error.test.ts)
- [src/renderer/application/flows/shared/streamingFlow.ts](file://src/renderer/application/flows/shared/streamingFlow.ts)
- [src/lib/ai/aiServiceProviderExecution.ts](file://src/lib/ai/aiServiceProviderExecution.ts)
- [src/lib/ai/AiService.ts](file://src/lib/ai/AiService.ts)
- [src/renderer/application/controllers/AiSessionController.ts](file://src/renderer/application/controllers/AiSessionController.ts)
- [src/renderer/application/state/aiStreamState.ts](file://src/renderer/application/state/aiStreamState.ts)
- [src/renderer/application/domain/ai/answerSemantics.ts](file://src/renderer/application/domain/ai/answerSemantics.ts)
- [src/renderer/application/flows/ai/executeInterviewAnswerTask.ts](file://src/renderer/application/flows/ai/executeInterviewAnswerTask.ts)
- [src/renderer/application/flows/ai/aiFallbackPolicy.ts](file://src/renderer/application/flows/ai/aiFallbackPolicy.ts)
- [src/renderer/application/flows/__test__/aiFlow.timeout.test.ts](file://src/renderer/application/flows/__test__/aiFlow.timeout.test.ts)
- [src/renderer/application/flows/__test__/AiSessionController.test.ts](file://src/renderer/application/flows/__test__/AiSessionController.test.ts)
- [docs/refactor/plans/ai/ai-task-spec-composer-interpreter-plan.md](file://docs/refactor/plans/ai/ai-task-spec-composer-interpreter-plan.md)
- [docs/refactor/plans/ai/ai-request-concurrency-telemetry-model-routing-plan.md](file://docs/refactor/plans/ai/ai-request-concurrency-telemetry-model-routing-plan.md)
- [src/renderer/application/domain/notification/formatters/notificationRateLimitFormatter.ts](file://src/renderer/application/domain/notification/formatters/notificationRateLimitFormatter.ts)
- [docs/steps/Step 10.1.消息通知系统（Notification.Center）.md](file://docs/steps/Step 10.1.消息通知系统（Notification.Center）.md)
</cite>

## 更新摘要
**所做更改**   
- 增强了AI流程编排中的错误处理能力，增加了流式错误时保留部分内容的逻辑
- 新增了流式错误处理与部分答案保留机制的详细说明
- 更新了错误处理策略，提升用户体验和数据完整性
- 完善了流式处理的降级策略和用户界面反馈机制
- 新增了智能部分答案保留的技术实现细节和测试验证

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能考量](#性能考量)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本技术文档面向AI流程编排系统，聚焦"AI问答流程"的完整实现，涵盖流程步骤定义、任务执行机制、错误处理策略、请求生命周期管理、重试与超时处理、错误归一化、以及测试策略与性能优化建议。文档以"任务规格（AiTaskSpec）+ 通用执行器（executeAiTask）+ 预载层（preload）执行编排"为核心，结合渲染层（renderer）的意图与状态管理，提供可扩展、可观测、可治理的AI流程框架。

**更新** 本版本重点增强了流式错误处理能力，实现了在流式过程中发生错误时保留已接收部分内容的机制，显著提升了用户体验和数据完整性保护。新增的智能部分答案保留功能通过AiSessionController的stopWithPartialAnswer方法实现，确保用户不会因为流式错误而失去已经接收的内容。

## 项目结构
AI流程编排涉及三层协作：
- 渲染层（renderer）：意图识别、状态机、UI卡片与流式展示；通过统一的AI任务执行器封装调用。
- 预载层（preload）：请求生命周期、并发与取消、计费结算、流式事件桥接、错误归一化与上报。
- 库层（lib）：类型定义、任务规格接口、请求信封与提示词策略等共享能力。

```mermaid
graph TB
subgraph "渲染层renderer"
R_Flows["应用流flows/ai"]
R_TaskSpec["任务规格AiTaskSpec"]
R_Execute["通用执行器executeAiTask"]
R_Controller["AI会话控制器AiSessionController"]
R_StreamState["流式状态aiStreamState"]
R_AnswerSemantics["答案语义answerSemantics"]
R_FallbackPolicy["降级策略aiFallbackPolicy"]
end
subgraph "预载层preload"
P_Exec["生成回答执行aiGenerateAnswerExecution"]
P_Core["执行核心aiGenerateAnswerExecutionCore"]
P_Provider["提供商调用aiGenerateAnswerProviderCall"]
P_Finalize["成功/失败收尾aiGenerateAnswerFinalize"]
P_Lifecycle["生命周期aiRequestLifecycle"]
P_Manager["请求管理aiRequestManager"]
P_Context["请求上下文aiGenerateAnswerRequestContext"]
P_FailureHandling["失败处理aiGenerateAnswerExecutionFailureHandling"]
end
subgraph "库层lib"
L_Types["AI类型与契约types.ts"]
L_TaskSpec["任务规格接口AiTaskSpec.ts"]
L_Service["AI服务AiService"]
L_ServiceProvider["服务提供者执行aiServiceProviderExecution"]
end
R_Flows --> R_Execute
R_Execute --> P_Exec
P_Exec --> P_Core
P_Core --> P_Provider
P_Provider --> P_Finalize
P_Finalize --> P_Lifecycle
P_Exec --> P_Manager
P_Exec --> P_Context
P_Exec --> P_FailureHandling
R_TaskSpec --> L_TaskSpec
R_Execute --> L_Types
R_Controller --> R_StreamState
R_StreamState --> R_AnswerSemantics
R_FallbackPolicy --> R_Controller
P_Exec --> L_Types
P_Core --> L_Types
P_Provider --> L_Types
P_Finalize --> L_Types
P_Manager --> L_Types
P_Context --> L_Types
P_FailureHandling --> L_Types
L_Service --> L_ServiceProvider
```

**图表来源**
- [src/renderer/application/flows/ai/executeAiTask.ts:1-21](file://src/renderer/application/flows/ai/executeAiTask.ts#L1-L21)
- [src/lib/ai/taskSpecs/AiTaskSpec.ts:1-15](file://src/lib/ai/taskSpecs/AiTaskSpec.ts#L1-L15)
- [src/preload/ai/request/aiGenerateAnswerExecution.ts:1-202](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L1-L202)
- [src/preload/ai/request/aiGenerateAnswerExecutionCore.ts:1-150](file://src/preload/ai/request/aiGenerateAnswerExecutionCore.ts#L1-L150)
- [src/preload/ai/request/aiGenerateAnswerProviderCall.ts:1-154](file://src/preload/ai/request/aiGenerateAnswerProviderCall.ts#L1-L154)
- [src/preload/ai/request/aiGenerateAnswerFinalize.ts:1-254](file://src/preload/ai/request/aiGenerateAnswerFinalize.ts#L1-L254)
- [src/preload/ai/request/aiRequestLifecycle.ts:1-117](file://src/preload/ai/request/aiRequestLifecycle.ts#L1-L117)
- [src/preload/ai/request/aiRequestManager.ts:1-126](file://src/preload/ai/request/aiRequestManager.ts#L1-L126)
- [src/preload/ai/request/aiGenerateAnswerRequestContext.ts:1-101](file://src/preload/ai/request/aiGenerateAnswerRequestContext.ts#L1-L101)
- [src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts:1-66](file://src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts#L1-L66)
- [src/lib/ai/types.ts:1-212](file://src/lib/ai/types.ts#L1-L212)
- [src/renderer/application/controllers/AiSessionController.ts:1-165](file://src/renderer/application/controllers/AiSessionController.ts#L1-L165)
- [src/renderer/application/state/aiStreamState.ts:1-63](file://src/renderer/application/state/aiStreamState.ts#L1-L63)
- [src/renderer/application/domain/ai/answerSemantics.ts:1-68](file://src/renderer/application/domain/ai/answerSemantics.ts#L1-L68)
- [src/renderer/application/flows/ai/aiFallbackPolicy.ts:1-19](file://src/renderer/application/flows/ai/aiFallbackPolicy.ts#L1-L19)
- [src/lib/ai/AiService.ts:1-189](file://src/lib/ai/AiService.ts#L1-L189)
- [src/lib/ai/aiServiceProviderExecution.ts:1-169](file://src/lib/ai/aiServiceProviderExecution.ts#L1-L169)

**章节来源**
- [src/renderer/application/flows/ai/executeAiTask.ts:1-21](file://src/renderer/application/flows/ai/executeAiTask.ts#L1-L21)
- [src/lib/ai/taskSpecs/AiTaskSpec.ts:1-15](file://src/lib/ai/taskSpecs/AiTaskSpec.ts#L1-L15)
- [src/preload/ai/request/aiGenerateAnswerExecution.ts:1-202](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L1-L202)
- [src/preload/ai/request/aiGenerateAnswerExecutionCore.ts:1-150](file://src/preload/ai/request/aiGenerateAnswerExecutionCore.ts#L1-L150)
- [src/preload/ai/request/aiGenerateAnswerProviderCall.ts:1-154](file://src/preload/ai/request/aiGenerateAnswerProviderCall.ts#L1-L154)
- [src/preload/ai/request/aiGenerateAnswerFinalize.ts:1-254](file://src/preload/ai/request/aiGenerateAnswerFinalize.ts#L1-L254)
- [src/preload/ai/request/aiRequestLifecycle.ts:1-117](file://src/preload/ai/request/aiRequestLifecycle.ts#L1-L117)
- [src/preload/ai/request/aiRequestManager.ts:1-126](file://src/preload/ai/request/aiRequestManager.ts#L1-L126)
- [src/preload/ai/request/aiGenerateAnswerRequestContext.ts:1-101](file://src/preload/ai/request/aiGenerateAnswerRequestContext.ts#L1-L101)
- [src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts:1-66](file://src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts#L1-L66)
- [src/lib/ai/types.ts:1-212](file://src/lib/ai/types.ts#L1-L212)

## 核心组件
- 任务规格（AiTaskSpec）：以"任务类型 + 响应契约 + 请求组合器 + 结果解释器"描述场景，隔离业务与执行细节。
- 通用执行器（executeAiTask）：按任务规格顺序执行 compose -> execute -> interpret，屏蔽provider/model差异。
- 预载层执行编排：在preload中完成选择、上下文构建、流式事件桥接、计费结算与生命周期收尾。
- 请求管理（AiRequestManager）：按scopeKey注册与取消请求，支持"覆盖"或"并行"取消策略。
- 生命周期与结算（aiRequestLifecycle）：成功/失败/取消的egress报告与usage settle上报。
- 错误归一化与通知：失败阶段、证据级别、错误映射与产品化提示。
- **增强的流式错误处理**：在流式过程中发生错误时，智能检测并保留已接收的部分内容，避免用户看到空白或错误状态。
- **智能部分答案保留机制**：通过AiSessionController的stopWithPartialAnswer方法实现，结合answerSemantics的hasMeaningfulAnswer函数确保保留的内容具有实际意义。

**更新** 新增了智能部分答案保留机制，通过AiSessionController的stopWithPartialAnswer方法实现，确保用户不会因为流式错误而失去已经接收的内容。

**章节来源**
- [src/lib/ai/taskSpecs/AiTaskSpec.ts:1-15](file://src/lib/ai/taskSpecs/AiTaskSpec.ts#L1-L15)
- [src/renderer/application/flows/ai/executeAiTask.ts:1-21](file://src/renderer/application/flows/ai/executeAiTask.ts#L1-L21)
- [src/preload/ai/request/aiRequestManager.ts:1-126](file://src/preload/ai/request/aiRequestManager.ts#L1-L126)
- [src/preload/ai/request/aiRequestLifecycle.ts:1-117](file://src/preload/ai/request/aiRequestLifecycle.ts#L1-L117)
- [src/preload/ai/request/aiGenerateAnswerFinalize.ts:1-254](file://src/preload/ai/request/aiGenerateAnswerFinalize.ts#L1-L254)
- [src/renderer/application/controllers/AiSessionController.ts:132-156](file://src/renderer/application/controllers/AiSessionController.ts#L132-L156)
- [src/renderer/application/domain/ai/answerSemantics.ts:6-27](file://src/renderer/application/domain/ai/answerSemantics.ts#L6-L27)

## 架构总览
AI问答流程自上而下的执行路径如下：

```mermaid
sequenceDiagram
participant UI as "渲染层UI"
participant Exec as "通用执行器<br/>executeAiTask"
participant Preload as "预载层执行编排<br/>aiGenerateAnswerExecution"
participant Core as "执行核心<br/>aiGenerateAnswerExecutionCore"
participant Prov as "提供商调用<br/>aiGenerateAnswerProviderCall"
participant Fin as "收尾与结算<br/>aiGenerateAnswerFinalize/Lifecycle"
participant Controller as "AI会话控制器<br/>AiSessionController"
participant FailureHandler as "失败处理<br/>aiGenerateAnswerExecutionFailureHandling"
UI->>Exec : "传入spec与输入"
Exec->>Exec : "composeRequest()"
Exec->>Preload : "execute(preparedInput)"
Preload->>Preload : "选择provider/model/构建上下文"
Preload->>Core : "执行核心reserve/控制平面"
Core->>Prov : "调用提供商流式/降级"
Prov-->>Core : "返回原始结果/usage"
Core->>Fin : "成功：egress报告 + usage settle"
Core-->>Preload : "返回providerCall"
Preload->>FailureHandler : "失败：阶段化错误处理"
FailureHandler-->>Controller : "流式错误：检查部分答案"
Controller-->>UI : "返回结构化答案或保留的部分内容"
Note over Preload,Fin : "失败/取消：根据阶段与证据级别上报/结算"
Note over Controller : "流式错误时：保留已接收的部分内容"
```

**更新** 新增了AI会话控制器在流式错误处理中的作用，确保在错误发生时能够智能保留用户可见的部分内容。

**图表来源**
- [src/renderer/application/flows/ai/executeAiTask.ts:1-21](file://src/renderer/application/flows/ai/executeAiTask.ts#L1-L21)
- [src/preload/ai/request/aiGenerateAnswerExecution.ts:1-202](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L1-L202)
- [src/preload/ai/request/aiGenerateAnswerExecutionCore.ts:1-150](file://src/preload/ai/request/aiGenerateAnswerExecutionCore.ts#L1-L150)
- [src/preload/ai/request/aiGenerateAnswerProviderCall.ts:1-154](file://src/preload/ai/request/aiGenerateAnswerProviderCall.ts#L1-L154)
- [src/preload/ai/request/aiGenerateAnswerFinalize.ts:1-254](file://src/preload/ai/request/aiGenerateAnswerFinalize.ts#L1-L254)
- [src/preload/ai/request/aiRequestLifecycle.ts:1-117](file://src/preload/ai/request/aiRequestLifecycle.ts#L1-L117)
- [src/renderer/application/controllers/AiSessionController.ts:132-156](file://src/renderer/application/controllers/AiSessionController.ts#L132-L156)
- [src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts:1-66](file://src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts#L1-L66)

## 详细组件分析

### 任务规格与通用执行器
- AiTaskSpec定义了任务类型、响应契约、请求组合器与结果解释器，使不同场景（如面试问答、简历/职位上下文抽取）通过同一执行器编排。
- executeAiTask以"compose -> execute -> interpret"串联，输入为spec与原始输入，输出为最终结果，屏蔽provider差异。

```mermaid
flowchart TD
Start(["开始"]) --> Compose["请求组合器<br/>composeRequest(input)"]
Compose --> Prepared["得到已准备输入"]
Prepared --> Execute["外部执行函数<br/>execute(preparedInput)"]
Execute --> Raw["原始结果"]
Raw --> Interpret["结果解释器<br/>interpretResult(raw)"]
Interpret --> End(["结束"])
```

**图表来源**
- [src/lib/ai/taskSpecs/AiTaskSpec.ts:1-15](file://src/lib/ai/taskSpecs/AiTaskSpec.ts#L1-L15)
- [src/renderer/application/flows/ai/executeAiTask.ts:1-21](file://src/renderer/application/flows/ai/executeAiTask.ts#L1-L21)

**章节来源**
- [src/lib/ai/taskSpecs/AiTaskSpec.ts:1-15](file://src/lib/ai/taskSpecs/AiTaskSpec.ts#L1-L15)
- [src/renderer/application/flows/ai/executeAiTask.ts:1-21](file://src/renderer/application/flows/ai/executeAiTask.ts#L1-L21)
- [src/renderer/application/flows/ai/__test__/executeAiTask.test.ts:1-49](file://src/renderer/application/flows/ai/__test__/executeAiTask.test.ts#L1-L49)

### 预载层执行编排与生命周期
- aiGenerateAnswerExecution：规范化输入、解析任务元信息、创建请求管理器、构建执行遥测、包装流事件回调，然后调用执行核心，并在finally中清理。
- aiGenerateAnswerExecutionCore：获取控制平面（reserve/请求URL/模型/运行时配置）、调用提供商、成功后完成遥测与结算，失败则抛出阶段化错误。
- aiGenerateAnswerProviderCall：创建运行时提供商实例，构造AiService，转发流事件（delta/text-delta/fallback），返回answer/rawText/usage等。
- aiGenerateAnswerFinalize：根据失败阶段与是否观察到流输出决定证据级别，进行egress报告与usage settle；必要时取消预留并二次结算。
- aiRequestLifecycle：封装usage settle与egress outcome上报，记录finishReason/cancelReason等关键指标。
- aiRequestManager：按scopeKey注册请求，支持"覆盖（supersede）"或"并行（parallel）"取消策略，维护最新scopeKey与AbortController。
- aiGenerateAnswerExecutionFailureHandling：集中处理阶段化失败，根据失败阶段与证据级别决定后续处理策略。

```mermaid
classDiagram
class AiRequestManager {
+prepareRequest(options)
+getRequest(scopeKey)
+setRequestContext(ctx)
+cancelRequest(input)
+clearRequestContext(scopeKey)
+getLatestScopeKey()
}
class AiGenerateAnswerExecution {
+createGenerateAnswerInternal()
+createGenerateAnswerResultInternal()
}
class AiGenerateAnswerExecutionCore {
+executeGenerateAnswerExecutionCore(input)
}
class AiGenerateAnswerProviderCall {
+executeGenerateAnswerProviderCall(input)
}
class AiGenerateAnswerFinalize {
+finalizeGenerateAnswerSuccess(input)
+finalizeGenerateAnswerFailure(input)
}
class AiRequestLifecycle {
+finalizeUsageSettle(input)
+finalizeEgressReport(input)
}
class AiGenerateAnswerExecutionFailureHandling {
+handleGenerateAnswerExecutionFailure(input)
}
AiGenerateAnswerExecution --> AiRequestManager : "注册/取消"
AiGenerateAnswerExecution --> AiGenerateAnswerExecutionCore : "调用"
AiGenerateAnswerExecutionCore --> AiGenerateAnswerProviderCall : "调用提供商"
AiGenerateAnswerProviderCall --> AiGenerateAnswerFinalize : "成功/失败收尾"
AiGenerateAnswerFinalize --> AiRequestLifecycle : "结算/上报"
AiGenerateAnswerExecution --> AiGenerateAnswerExecutionFailureHandling : "失败处理"
```

**图表来源**
- [src/preload/ai/request/aiRequestManager.ts:1-126](file://src/preload/ai/request/aiRequestManager.ts#L1-L126)
- [src/preload/ai/request/aiGenerateAnswerExecution.ts:1-202](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L1-L202)
- [src/preload/ai/request/aiGenerateAnswerExecutionCore.ts:1-150](file://src/preload/ai/request/aiGenerateAnswerExecutionCore.ts#L1-L150)
- [src/preload/ai/request/aiGenerateAnswerProviderCall.ts:1-154](file://src/preload/ai/request/aiGenerateAnswerProviderCall.ts#L1-L154)
- [src/preload/ai/request/aiGenerateAnswerFinalize.ts:1-254](file://src/preload/ai/request/aiGenerateAnswerFinalize.ts#L1-L254)
- [src/preload/ai/request/aiRequestLifecycle.ts:1-117](file://src/preload/ai/request/aiRequestLifecycle.ts#L1-L117)
- [src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts:1-66](file://src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts#L1-L66)

**章节来源**
- [src/preload/ai/request/aiGenerateAnswerExecution.ts:1-202](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L1-L202)
- [src/preload/ai/request/aiGenerateAnswerExecutionCore.ts:1-150](file://src/preload/ai/request/aiGenerateAnswerExecutionCore.ts#L1-L150)
- [src/preload/ai/request/aiGenerateAnswerProviderCall.ts:1-154](file://src/preload/ai/request/aiGenerateAnswerProviderCall.ts#L1-L154)
- [src/preload/ai/request/aiGenerateAnswerFinalize.ts:1-254](file://src/preload/ai/request/aiGenerateAnswerFinalize.ts#L1-L254)
- [src/preload/ai/request/aiRequestLifecycle.ts:1-117](file://src/preload/ai/request/aiRequestLifecycle.ts#L1-L117)
- [src/preload/ai/request/aiRequestManager.ts:1-126](file://src/preload/ai/request/aiRequestManager.ts#L1-L126)
- [src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts:1-66](file://src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts#L1-L66)

### 请求上下文与令牌遥测
- aiGenerateAnswerRequestContext：规范化输入、解析任务元信息、构建系统提示词、请求信封与估计token遥测，并通过流式聚合器持续更新。
- 类型系统（types.ts）：定义AiQuestionInput、AiAnswer、AiProviderResult、AiTokenTelemetry、AiRequestEnvelope等契约，确保跨层一致性。

```mermaid
flowchart TD
N(["规范化输入"]) --> M["解析任务元信息"]
M --> S["解析系统提示词"]
S --> E["构建请求信封"]
E --> T["估计token遥测"]
T --> G["流式聚合器"]
G --> Out(["返回上下文"])
```

**图表来源**
- [src/preload/ai/request/aiGenerateAnswerRequestContext.ts:1-101](file://src/preload/ai/request/aiGenerateAnswerRequestContext.ts#L1-L101)
- [src/lib/ai/types.ts:1-212](file://src/lib/ai/types.ts#L1-L212)

**章节来源**
- [src/preload/ai/request/aiGenerateAnswerRequestContext.ts:1-101](file://src/preload/ai/request/aiGenerateAnswerRequestContext.ts#L1-L101)
- [src/lib/ai/types.ts:1-212](file://src/lib/ai/types.ts#L1-L212)

### 错误处理与归一化
- 阶段化错误：选择阶段（selection）、控制平面（control_plane）、提供商调用（provider_call）分别捕获与映射。
- 失败收尾：根据是否观察到流输出、失败阶段与证据级别，决定egress报告、usage settle或取消预留。
- 错误映射：将提供商错误映射为产品化错误，便于统一通知与提示。
- **增强的流式错误处理**：在流式过程中发生错误时，智能检测并保留已接收的部分内容，避免用户看到空白或错误状态。

**更新** 新增了流式错误处理机制，通过AiSessionController的stopWithPartialAnswer方法实现，确保用户不会因为流式错误而失去已经接收的内容。

```mermaid
flowchart TD
Try["执行核心"] --> |异常| Stage["解包阶段错误"]
Stage --> CheckPartial{"检查是否有部分答案？"}
CheckPartial --> |是| StopPartial["停止生成并保留部分答案"]
StopPartial --> UpdateState["更新状态为done并标记cancelled_partial"]
UpdateState --> KeepContent["UI显示保留的部分内容"]
CheckPartial --> |否| Decide{"是否需要取消预留？"}
Decide --> |是| Egress["egress报告"]
Egress --> Cancel["取消预留"]
Cancel --> Settle["usage settle"]
Decide --> |否| Egress2["egress报告"]
Egress2 --> Settle2["usage settle"]
Settle --> Map["错误映射"]
Settle2 --> Map
Map --> Throw["抛出产品化错误"]
```

**图表来源**
- [src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts:1-66](file://src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts#L1-L66)
- [src/preload/ai/request/aiGenerateAnswerFinalize.ts:1-254](file://src/preload/ai/request/aiGenerateAnswerFinalize.ts#L1-L254)
- [src/renderer/application/controllers/AiSessionController.ts:132-156](file://src/renderer/application/controllers/AiSessionController.ts#L132-L156)

**章节来源**
- [src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts:1-66](file://src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts#L1-L66)
- [src/preload/ai/request/aiGenerateAnswerFinalize.ts:1-254](file://src/preload/ai/request/aiGenerateAnswerFinalize.ts#L1-L254)
- [src/renderer/application/controllers/AiSessionController.ts:132-156](file://src/renderer/application/controllers/AiSessionController.ts#L132-L156)

### 智能部分答案保留机制
- **流式错误检测**：通过AiSessionController的stopWithPartialAnswer方法检测是否可以保留部分答案。
- **部分答案语义检查**：使用hasMeaningfulAnswer函数确保保留的内容具有实际意义，支持summary、keyPoints、explanation和reasoning字段。
- **状态更新**：将流式状态标记为'cancelled_partial'，确保UI正确显示部分答案。
- **用户体验优化**：避免用户看到空白或错误状态，提升整体使用体验。
- **测试验证**：通过AiSessionController.test.ts和aiFlow.error.test.ts验证流式错误处理的正确性。

**更新** 新增了完整的流式错误处理机制，确保在流式过程中发生错误时能够智能保留用户可见的部分内容。

**章节来源**
- [src/renderer/application/controllers/AiSessionController.ts:132-156](file://src/renderer/application/controllers/AiSessionController.ts#L132-L156)
- [src/renderer/application/domain/ai/answerSemantics.ts:6-27](file://src/renderer/application/domain/ai/answerSemantics.ts#L6-L27)
- [src/renderer/application/state/aiStreamState.ts:36-62](file://src/renderer/application/state/aiStreamState.ts#L36-L62)
- [src/renderer/application/flows/ai/__test__/aiFlow.error.test.ts:239-283](file://src/renderer/application/flows/ai/__test__/aiFlow.error.test.ts#L239-L283)
- [src/renderer/application/flows/__test__/AiSessionController.test.ts:130-162](file://src/renderer/application/flows/__test__/AiSessionController.test.ts#L130-L162)

### 面试上下文注入与禁用策略
- 当启用面试上下文且promptContext非空时，才向提供商注入；否则不注入，避免污染与语义漂移。
- 测试覆盖了禁用与空上下文两种边界情况，确保行为符合预期。

**章节来源**
- [src/renderer/application/flows/ai/__test__/aiRequestExecution.interviewContext.test.ts:117-151](file://src/renderer/application/flows/ai/__test__/aiRequestExecution.interviewContext.test.ts#L117-L151)

### 流式错误处理与部分答案保留
- **默认流式回退策略**：通过defaultAiServiceStreamFallbackPolicy函数判断何时应该回退到一次性请求模式。
- **传输失败信号检测**：智能识别网络连接拒绝、超时等传输层错误，避免不必要的回退。
- **流式事件钩子**：通过AiServiceStreamHooks接口处理流式事件，包括增量更新、文本增量和回退事件。
- **AI服务执行器**：在流式调用失败时自动应用回退策略，确保请求的最终成功完成。
- **降级策略通知**：通过aiFallbackPolicy构建友好的用户通知，解释流式降级的原因。

**更新** 新增了流式错误处理的技术实现细节，展示了底层机制如何支持增强的错误处理能力。

**章节来源**
- [src/lib/ai/aiServiceProviderExecution.ts:42-66](file://src/lib/ai/aiServiceProviderExecution.ts#L42-L66)
- [src/lib/ai/AiService.ts:13-20](file://src/lib/ai/AiService.ts#L13-L20)
- [src/lib/ai/AiService.ts:54-62](file://src/lib/ai/AiService.ts#L54-L62)
- [src/renderer/application/flows/ai/executeInterviewAnswerTask.ts:69-76](file://src/renderer/application/flows/ai/executeInterviewAnswerTask.ts#L69-L76)
- [src/renderer/application/flows/ai/aiFallbackPolicy.ts:1-19](file://src/renderer/application/flows/ai/aiFallbackPolicy.ts#L1-L19)

## 依赖关系分析
- 渲染层依赖任务规格与通用执行器，通过spec隔离业务场景，降低分支与耦合。
- 预载层内部依赖：执行编排 → 执行核心 → 提供商调用 → 成功/失败收尾 → 生命周期结算。
- 类型与契约贯穿三层，确保跨层一致性与可测试性。
- **增强的错误处理依赖**：AI会话控制器依赖流式状态和答案语义检查来实现部分答案保留功能。
- **流式错误处理依赖**：aiGenerateAnswerExecutionFailureHandling依赖AiSessionController进行部分答案保留决策。

**更新** 新增了AI会话控制器与相关依赖的关系，体现了增强错误处理能力的架构变化。

```mermaid
graph LR
Renderer["渲染层"] --> Spec["AiTaskSpec"]
Renderer --> Exec["executeAiTask"]
Exec --> PreloadExec["aiGenerateAnswerExecution"]
PreloadExec --> Core["aiGenerateAnswerExecutionCore"]
Core --> Provider["aiGenerateAnswerProviderCall"]
Provider --> Finalize["aiGenerateAnswerFinalize"]
Finalize --> Lifecycle["aiRequestLifecycle"]
PreloadExec --> Manager["aiRequestManager"]
PreloadExec --> Context["aiGenerateAnswerRequestContext"]
PreloadExec --> FailureHandling["aiGenerateAnswerExecutionFailureHandling"]
Renderer --> Controller["AiSessionController"]
Controller --> StreamState["aiStreamState"]
Controller --> AnswerSemantics["answerSemantics"]
Renderer --> FallbackPolicy["aiFallbackPolicy"]
Types["types.ts"] --> Renderer
Types --> Exec
Types --> PreloadExec
Types --> Core
Types --> Provider
Types --> Finalize
Types --> Manager
Types --> Context
Types --> FailureHandling
Controller --> Types
StreamState --> Types
AnswerSemantics --> Types
FallbackPolicy --> Types
FailureHandling --> Types
```

**图表来源**
- [src/renderer/application/flows/ai/executeAiTask.ts:1-21](file://src/renderer/application/flows/ai/executeAiTask.ts#L1-L21)
- [src/lib/ai/taskSpecs/AiTaskSpec.ts:1-15](file://src/lib/ai/taskSpecs/AiTaskSpec.ts#L1-L15)
- [src/preload/ai/request/aiGenerateAnswerExecution.ts:1-202](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L1-L202)
- [src/preload/ai/request/aiGenerateAnswerExecutionCore.ts:1-150](file://src/preload/ai/request/aiGenerateAnswerExecutionCore.ts#L1-L150)
- [src/preload/ai/request/aiGenerateAnswerProviderCall.ts:1-154](file://src/preload/ai/request/aiGenerateAnswerProviderCall.ts#L1-L154)
- [src/preload/ai/request/aiGenerateAnswerFinalize.ts:1-254](file://src/preload/ai/request/aiGenerateAnswerFinalize.ts#L1-L254)
- [src/preload/ai/request/aiRequestLifecycle.ts:1-117](file://src/preload/ai/request/aiRequestLifecycle.ts#L1-L117)
- [src/preload/ai/request/aiRequestManager.ts:1-126](file://src/preload/ai/request/aiRequestManager.ts#L1-L126)
- [src/preload/ai/request/aiGenerateAnswerRequestContext.ts:1-101](file://src/preload/ai/request/aiGenerateAnswerRequestContext.ts#L1-L101)
- [src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts:1-66](file://src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts#L1-L66)
- [src/lib/ai/types.ts:1-212](file://src/lib/ai/types.ts#L1-L212)
- [src/renderer/application/controllers/AiSessionController.ts:1-165](file://src/renderer/application/controllers/AiSessionController.ts#L1-L165)
- [src/renderer/application/state/aiStreamState.ts:1-63](file://src/renderer/application/state/aiStreamState.ts#L1-L63)
- [src/renderer/application/domain/ai/answerSemantics.ts:1-68](file://src/renderer/application/domain/ai/answerSemantics.ts#L1-L68)
- [src/renderer/application/flows/ai/aiFallbackPolicy.ts:1-19](file://src/renderer/application/flows/ai/aiFallbackPolicy.ts#L1-L19)

**章节来源**
- [src/renderer/application/flows/ai/executeAiTask.ts:1-21](file://src/renderer/application/flows/ai/executeAiTask.ts#L1-L21)
- [src/lib/ai/taskSpecs/AiTaskSpec.ts:1-15](file://src/lib/ai/taskSpecs/AiTaskSpec.ts#L1-L15)
- [src/preload/ai/request/aiGenerateAnswerExecution.ts:1-202](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L1-L202)
- [src/preload/ai/request/aiGenerateAnswerExecutionCore.ts:1-150](file://src/preload/ai/request/aiGenerateAnswerExecutionCore.ts#L1-L150)
- [src/preload/ai/request/aiGenerateAnswerProviderCall.ts:1-154](file://src/preload/ai/request/aiGenerateAnswerProviderCall.ts#L1-L154)
- [src/preload/ai/request/aiGenerateAnswerFinalize.ts:1-254](file://src/preload/ai/request/aiGenerateAnswerFinalize.ts#L1-L254)
- [src/preload/ai/request/aiRequestLifecycle.ts:1-117](file://src/preload/ai/request/aiRequestLifecycle.ts#L1-L117)
- [src/preload/ai/request/aiRequestManager.ts:1-126](file://src/preload/ai/request/aiRequestManager.ts#L1-L126)
- [src/preload/ai/request/aiGenerateAnswerRequestContext.ts:1-101](file://src/preload/ai/request/aiGenerateAnswerRequestContext.ts#L1-L101)
- [src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts:1-66](file://src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts#L1-L66)
- [src/lib/ai/types.ts:1-212](file://src/lib/ai/types.ts#L1-L212)

## 性能考量
- 令牌遥测：在请求上下文构建时估算输入/输出token，流式聚合器持续更新，支持请求级/组级/全局活跃聚合，便于UI与计费。
- 并发与取消：通过scopeKey与取消策略（覆盖/并行）控制请求生命周期，避免竞态与资源浪费。
- 流式降级：当流式失败时触发降级事件，保障用户体验与数据完整性。
- 计费与结算：预留/取消/结算分离，失败阶段与证据级别决定上报策略，减少重复结算与对账成本。
- **流式错误处理优化**：智能检测和保留部分答案，减少用户重新等待的时间，提升整体性能感知。
- **内存管理**：部分答案保留机制仅在检测到有意义内容时生效，避免不必要的内存占用。

**更新** 新增了流式错误处理对性能的影响分析，强调了智能保留部分答案对用户体验的积极影响。

## 故障排查指南
- 阶段定位：通过阶段化错误（selection/control_plane/provider_call）快速定位失败环节。
- 取消与超时：检查cancelReason（user_interrupt/timeout/superseded），确认请求管理器的latestScopeKey与AbortController状态。
- 速率限制与配额：参考通知归一化策略，结合retryAfterSeconds与limitCategory判断恢复时机。
- 日志与上报：关注生命周期日志（egress_report/usage_settle），核对finishReason与证据级别，确保结算闭环。
- **流式错误排查**：检查stopWithPartialAnswer方法的调用情况，验证部分答案的保留逻辑是否正常工作。
- **部分答案质量检查**：通过hasMeaningfulAnswer函数验证保留内容的有效性，确保用户看到的是有意义的答案片段。

**更新** 新增了流式错误排查的具体指导，帮助开发者定位和解决部分答案保留相关的问题。

**章节来源**
- [src/preload/ai/request/aiGenerateAnswerFinalize.ts:1-254](file://src/preload/ai/request/aiGenerateAnswerFinalize.ts#L1-L254)
- [src/preload/ai/request/aiRequestManager.ts:1-126](file://src/preload/ai/request/aiRequestManager.ts#L1-L126)
- [src/renderer/application/domain/notification/formatters/notificationRateLimitFormatter.ts:102-170](file://src/renderer/application/domain/notification/formatters/notificationRateLimitFormatter.ts#L102-L170)
- [src/preload/ai/request/aiRequestLifecycle.ts:1-117](file://src/preload/ai/request/aiRequestLifecycle.ts#L1-L117)
- [src/renderer/application/controllers/AiSessionController.ts:132-156](file://src/renderer/application/controllers/AiSessionController.ts#L132-L156)
- [src/renderer/application/domain/ai/answerSemantics.ts:6-27](file://src/renderer/application/domain/ai/answerSemantics.ts#L6-L27)

## 结论
本编排体系以AiTaskSpec与executeAiTask为核心，将"场景定义"与"执行细节"解耦；在预载层完成选择、上下文、流式事件、计费与生命周期收尾，形成可扩展、可观测、可治理的AI流程框架。通过严格的错误归一化与证据级别策略，确保产品化体验与运营可控性。

**更新** 本版本通过增强流式错误处理能力，实现了在流式过程中发生错误时保留部分答案的功能，显著提升了用户体验和数据完整性保护。新的架构能够在保证系统稳定性的同时，最大化地保护用户的已有输入和部分生成内容。智能部分答案保留机制通过AiSessionController的stopWithPartialAnswer方法和answerSemantics的hasMeaningfulAnswer函数协同工作，确保用户不会因为流式错误而失去已经接收的内容。

## 附录

### AI流程实现示例（面试答案生成）
- 任务规格：定义面试问答的任务类型、响应契约、请求组合器与结果解释器。
- 输入构建：规范化question、context、messages与requestMeta，构建系统提示词与请求信封。
- 执行器模式：composeRequest → execute（预载层执行编排）→ interpretResult。
- 流式处理：onStreamEvent接收delta/text-delta/fallback事件，UI增量渲染。
- 结算与上报：成功/失败/取消路径分别上报egress与usage settle，记录finishReason与证据级别。
- **增强的错误处理**：流式错误时自动保留部分答案，避免用户看到空白状态。
- **智能降级策略**：当流式调用失败时，自动回退到一次性请求模式，确保最终成功完成。

**更新** 新增了流式错误处理和智能降级策略的实现细节，展示了如何在面试答案生成过程中应用增强的错误处理能力。

**章节来源**
- [src/renderer/application/flows/ai/executeAiTask.ts:1-21](file://src/renderer/application/flows/ai/executeAiTask.ts#L1-L21)
- [src/preload/ai/request/aiGenerateAnswerRequestContext.ts:1-101](file://src/preload/ai/request/aiGenerateAnswerRequestContext.ts#L1-L101)
- [src/preload/ai/request/aiGenerateAnswerProviderCall.ts:1-154](file://src/preload/ai/request/aiGenerateAnswerProviderCall.ts#L1-L154)
- [src/preload/ai/request/aiGenerateAnswerFinalize.ts:1-254](file://src/preload/ai/request/aiGenerateAnswerFinalize.ts#L1-L254)
- [src/renderer/application/controllers/AiSessionController.ts:132-156](file://src/renderer/application/controllers/AiSessionController.ts#L132-L156)
- [src/lib/ai/aiServiceProviderExecution.ts:42-66](file://src/lib/ai/aiServiceProviderExecution.ts#L42-L66)

### 测试策略
- 单元测试：覆盖executeAiTask的compose/execute/interpret链路，断言调用顺序与结果。
- 集成测试：覆盖面试上下文注入/禁用、流式事件、错误阶段与证据级别。
- **流式错误测试**：专门测试流式错误时保留部分答案的场景，确保stopWithPartialAnswer方法正确工作。
- **部分答案语义测试**：验证hasMeaningfulAnswer函数对不同字段组合的正确判断。
- **降级策略测试**：验证流式调用失败时的自动降级行为和通知机制。
- 红蓝测试：按重构计划补充新场景（如resume/job抽取）与模型路由策略的测试。

**更新** 新增了流式错误处理和部分答案语义的专门测试策略，确保增强的错误处理能力得到充分验证。

**章节来源**
- [src/renderer/application/flows/ai/__test__/executeAiTask.test.ts:1-49](file://src/renderer/application/flows/ai/__test__/executeAiTask.test.ts#L1-L49)
- [src/renderer/application/flows/ai/__test__/aiRequestExecution.interviewContext.test.ts:117-151](file://src/renderer/application/flows/ai/__test__/aiRequestExecution.interviewContext.test.ts#L117-L151)
- [src/renderer/application/flows/ai/__test__/aiFlow.error.test.ts:239-283](file://src/renderer/application/flows/ai/__test__/aiFlow.error.test.ts#L239-L283)
- [src/renderer/application/flows/__test__/AiSessionController.test.ts:130-162](file://src/renderer/application/flows/__test__/AiSessionController.test.ts#L130-L162)
- [src/renderer/application/domain/ai/__test__/answerSemantics.test.ts:1-49](file://src/renderer/application/domain/ai/__test__/answerSemantics.test.ts#L1-L49)
- [docs/refactor/plans/ai/ai-task-spec-composer-interpreter-plan.md:255-320](file://docs/refactor/plans/ai/ai-task-spec-composer-interpreter-plan.md#L255-L320)
- [docs/refactor/plans/ai/ai-request-concurrency-telemetry-model-routing-plan.md:185-245](file://docs/refactor/plans/ai/ai-request-concurrency-telemetry-model-routing-plan.md#L185-L245)

### 重试机制、超时处理与错误归一化
- 重试：通过通知归一化策略（retryAfterSeconds/retryAfterMode/limitCategory）指导用户等待与恢复。
- 超时：请求管理器支持timeout取消，finishReason标记为timeout。首次令牌超时有特殊处理逻辑。
- 归一化：失败阶段与证据级别决定上报策略，错误映射为产品化错误，统一通知中心展示。
- **流式错误处理**：智能检测流式错误，根据是否有部分答案决定是否保留内容或直接报错。
- **智能降级策略**：通过defaultAiServiceStreamFallbackPolicy判断流式调用失败时的处理方式。

**更新** 新增了流式错误处理的重试和超时策略说明，体现了增强错误处理能力的完整实现。

**章节来源**
- [src/renderer/application/domain/notification/formatters/notificationRateLimitFormatter.ts:102-170](file://src/renderer/application/domain/notification/formatters/notificationRateLimitFormatter.ts#L102-L170)
- [src/preload/ai/request/aiGenerateAnswerFinalize.ts:1-254](file://src/preload/ai/request/aiGenerateAnswerFinalize.ts#L1-L254)
- [src/renderer/application/controllers/AiSessionController.ts:132-156](file://src/renderer/application/controllers/AiSessionController.ts#L132-L156)
- [src/renderer/application/flows/__test__/aiFlow.timeout.test.ts:34-103](file://src/renderer/application/flows/__test__/aiFlow.timeout.test.ts#L34-L103)
- [src/lib/ai/aiServiceProviderExecution.ts:42-66](file://src/lib/ai/aiServiceProviderExecution.ts#L42-L66)
- [docs/steps/Step 10.1.消息通知系统（Notification.Center）.md:1-48](file://docs/steps/Step 10.1.消息通知系统（Notification.Center）.md#L1-L48)

### 流式错误处理实现细节
- **默认流式回退策略**：通过defaultAiServiceStreamFallbackPolicy函数判断何时应该回退到一次性请求模式。
- **传输失败信号检测**：智能识别网络连接拒绝、超时等传输层错误，避免不必要的回退。
- **流式事件钩子**：通过AiServiceStreamHooks接口处理流式事件，包括增量更新、文本增量和回退事件。
- **AI服务执行器**：在流式调用失败时自动应用回退策略，确保请求的最终成功完成。
- **部分答案保留决策**：通过AiSessionController的stopWithPartialAnswer方法和answerSemantics的hasMeaningfulAnswer函数协同工作。

**更新** 新增了流式错误处理的技术实现细节，展示了底层机制如何支持增强的错误处理能力。

**章节来源**
- [src/lib/ai/aiServiceProviderExecution.ts:42-66](file://src/lib/ai/aiServiceProviderExecution.ts#L42-L66)
- [src/lib/ai/AiService.ts:13-20](file://src/lib/ai/AiService.ts#L13-L20)
- [src/lib/ai/AiService.ts:54-62](file://src/lib/ai/AiService.ts#L54-L62)
- [src/renderer/application/flows/ai/executeInterviewAnswerTask.ts:69-76](file://src/renderer/application/flows/ai/executeInterviewAnswerTask.ts#L69-L76)
- [src/renderer/application/controllers/AiSessionController.ts:132-156](file://src/renderer/application/controllers/AiSessionController.ts#L132-L156)
- [src/renderer/application/domain/ai/answerSemantics.ts:6-27](file://src/renderer/application/domain/ai/answerSemantics.ts#L6-L27)