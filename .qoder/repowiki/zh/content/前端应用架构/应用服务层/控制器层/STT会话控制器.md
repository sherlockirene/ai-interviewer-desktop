# STT会话控制器

<cite>
**本文引用的文件**
- [SttSessionController.ts](file://src/renderer/application/controllers/SttSessionController.ts)
- [sessionLifecycle.ts](file://src/renderer/application/controllers/sttSession/sessionLifecycle.ts)
- [stateMachine.ts](file://src/renderer/application/controllers/sttSession/stateMachine.ts)
- [eventReducer.ts](file://src/renderer/application/controllers/sttSession/eventReducer.ts)
- [providerPolicy.ts](file://src/renderer/application/controllers/sttSession/providerPolicy.ts)
- [eventGateway.ts](file://src/renderer/application/controllers/sttSession/eventGateway.ts)
- [InterviewApplicationTypes.ts](file://src/renderer/application/types/InterviewApplicationTypes.ts)
- [sttEventHandlers.ts](file://src/renderer/application/flows/stt/sttEventHandlers.ts)
- [interviewSttCoordinator.ts](file://src/renderer/application/domain/coordinator/handlers/interviewSttCoordinator.ts)
- [SttSessionController.test.ts](file://src/renderer/application/__test__/SttSessionController.test.ts)
</cite>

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
本文件面向STT（语音转写）会话控制器，系统性阐述其在面试应用中的职责边界、状态机设计、事件归并与规范化策略，以及与STT应用服务（流式监听、窗口提交、预览等）的协作方式。重点覆盖以下方面：
- 会话生命周期管理：开始、进行中、暂停、结束与重置
- 实时转写事件处理：部分文本与最终文本的去重、拼接与提交
- 窗口参数约束与显示模式切换
- 与STT应用服务的交互：音频捕获、实时转写与结果聚合
- 使用示例、错误处理策略、性能优化与调试方法

## 项目结构
STT会话控制器位于渲染层应用域的控制器目录下，围绕状态建模与事件归约展开，并通过流式处理模块与应用服务协同工作。

```mermaid
graph TB
subgraph "渲染层应用域"
A["SttSessionController<br/>会话控制器"]
B["sttSession/*<br/>状态构建/事件归约/策略"]
C["flows/stt/*<br/>STT事件处理器"]
D["domain/coordinator/handlers/interviewSttCoordinator.ts<br/>协调器"]
E["types/InterviewApplicationTypes.ts<br/>SttState 类型"]
end
A --> B
A --> E
C --> A
D --> C
D --> A
```

图表来源
- [SttSessionController.ts:1-254](file://src/renderer/application/controllers/SttSessionController.ts#L1-L254)
- [sessionLifecycle.ts:1-153](file://src/renderer/application/controllers/sttSession/sessionLifecycle.ts#L1-L153)
- [sttEventHandlers.ts:1-387](file://src/renderer/application/flows/stt/sttEventHandlers.ts#L1-L387)
- [interviewSttCoordinator.ts:40-254](file://src/renderer/application/domain/coordinator/handlers/interviewSttCoordinator.ts#L40-L254)
- [InterviewApplicationTypes.ts:54-77](file://src/renderer/application/types/InterviewApplicationTypes.ts#L54-L77)

章节来源
- [SttSessionController.ts:1-254](file://src/renderer/application/controllers/SttSessionController.ts#L1-L254)
- [InterviewApplicationTypes.ts:54-77](file://src/renderer/application/types/InterviewApplicationTypes.ts#L54-L77)

## 核心组件
- SttSessionController：负责STT会话状态的读取与更新，提供开始/停止监听、部分/最终文本设置、格式化文本切换、窗口参数设置、提交状态标记等操作。
- 会话生命周期构建器：将当前状态转换为“监听中/空闲/带部分/带最终”等目标状态，确保字段一致性与默认值填充。
- 事件归约器：对来自STT流的文本进行去重、拼接与规范化，避免重复与回溯带来的UI抖动。
- 提供商策略：对窗口时长与缓冲秒数进行范围约束，保证UI与业务策略一致。
- 应用服务事件处理器：封装STT启动/停止/窗口提交/预览/调试精修等动作，协调授权、降级与错误处理。

章节来源
- [SttSessionController.ts:23-254](file://src/renderer/application/controllers/SttSessionController.ts#L23-L254)
- [sessionLifecycle.ts:4-153](file://src/renderer/application/controllers/sttSession/sessionLifecycle.ts#L4-L153)
- [eventReducer.ts:9-104](file://src/renderer/application/controllers/sttSession/eventReducer.ts#L9-L104)
- [providerPolicy.ts:3-13](file://src/renderer/application/controllers/sttSession/providerPolicy.ts#L3-L13)
- [sttEventHandlers.ts:35-89](file://src/renderer/application/flows/stt/sttEventHandlers.ts#L35-L89)

## 架构总览
STT会话控制器作为渲染层状态中枢，向上游应用服务暴露统一的会话控制接口；向下游接收STT流事件并进行归约与规范化；同时与协调器配合，驱动流式监听、窗口提交与错误处理。

```mermaid
sequenceDiagram
participant UI as "界面/UI"
participant Coord as "协调器<br/>interviewSttCoordinator"
participant Flow as "事件处理器<br/>sttEventHandlers"
participant Ctrl as "会话控制器<br/>SttSessionController"
participant Facade as "STT门面/服务"
UI->>Coord : 用户动作(如开始/停止/提交窗口)
Coord->>Flow : 转发动作与依赖
Flow->>Ctrl : startListening()/stopListening()
Flow->>Facade : startListening()/stopListening()
Facade-->>Flow : 流式事件(部分/最终文本)
Flow->>Ctrl : setPartialText()/setFinalText()
Ctrl-->>UI : 更新SttState(状态/文本/窗口)
Flow->>Ctrl : commit/preview/debugRefine(必要时)
Ctrl-->>UI : 更新提交状态/窗口缓冲
```

图表来源
- [sttEventHandlers.ts:146-218](file://src/renderer/application/flows/stt/sttEventHandlers.ts#L146-L218)
- [sttEventHandlers.ts:238-271](file://src/renderer/application/flows/stt/sttEventHandlers.ts#L238-L271)
- [interviewSttCoordinator.ts:225-254](file://src/renderer/application/domain/coordinator/handlers/interviewSttCoordinator.ts#L225-L254)
- [SttSessionController.ts:41-128](file://src/renderer/application/controllers/SttSessionController.ts#L41-L128)

## 详细组件分析

### SttSessionController 类设计
- 角色定位：渲染层STT会话状态的唯一真相源，提供幂等的安全更新接口。
- 关键字段：
  - 当前状态：空闲/监听中
  - 文本缓存：最近部分文本、最近最终文本、部分缓冲
  - 显示模式：原始/格式化
  - 窗口参数：窗口时长、窗口内已缓冲秒数
  - 提交状态：提交中、提交失败、最后提交时间
- 核心方法：
  - 启动/停止监听：进入监听态或回到空闲态，清空临时文本
  - 设置部分/最终文本：进行去重与拼接，生成规范化文本
  - 切换显示模式：在有最终文本且存在格式化文本时切换
  - 窗口参数设置：时长与缓冲秒数的范围约束
  - 提交状态标记：提交中/失败/完成后的状态复位

```mermaid
classDiagram
class SttSessionController {
-state : SttState
-lastProviderFinalText : string?
-lastProviderPartialText : string?
-partialBuffer : string
+getState() : SttState
+startListening() : boolean
+stopListening() : boolean
+setPartialText(text) : boolean
+setFinalText(text) : boolean
+setFormattedFinalText(text?) : boolean
+toggleQuestionDisplayMode() : boolean
+reset() : void
+clearTranscript() : void
+setWindowDurationSec(value) : boolean
+setWindowBufferedSec(value) : boolean
+setCommitInFlight(value) : boolean
+setCommitFailed(value) : boolean
+markWindowCommitCompleted(timestamp?) : boolean
}
```

图表来源
- [SttSessionController.ts:23-254](file://src/renderer/application/controllers/SttSessionController.ts#L23-L254)
- [InterviewApplicationTypes.ts:56-77](file://src/renderer/application/types/InterviewApplicationTypes.ts#L56-L77)

章节来源
- [SttSessionController.ts:23-254](file://src/renderer/application/controllers/SttSessionController.ts#L23-L254)
- [InterviewApplicationTypes.ts:56-77](file://src/renderer/application/types/InterviewApplicationTypes.ts#L56-L77)

### 会话生命周期与状态机
- 状态构建器：根据当前状态生成目标状态，保留必要的字段（如最终文本、格式化文本、显示模式、窗口参数、提交状态等），确保状态迁移的幂等与一致性。
- 状态机桥接：将状态构建器导出为状态机接口，便于上层直接引用。

```mermaid
flowchart TD
S["当前状态"] --> L["buildListeningState"]
S --> I["buildIdleState"]
S --> LP["buildListeningPartialState"]
S --> LF["buildListeningFinalState"]
S --> R["buildResetState"]
S --> C["buildClearTranscriptState"]
L --> N["新状态(监听中)"]
I --> N2["新状态(空闲)"]
LP --> N3["新状态(监听中+部分文本)"]
LF --> N4["新状态(监听中+最终文本)"]
R --> N5["新状态(重置)"]
C --> N6["新状态(清除转写)"]
```

图表来源
- [sessionLifecycle.ts:4-153](file://src/renderer/application/controllers/sttSession/sessionLifecycle.ts#L4-L153)
- [stateMachine.ts:2-9](file://src/renderer/application/controllers/sttSession/stateMachine.ts#L2-L9)

章节来源
- [sessionLifecycle.ts:4-153](file://src/renderer/application/controllers/sttSession/sessionLifecycle.ts#L4-L153)
- [stateMachine.ts:2-9](file://src/renderer/application/controllers/sttSession/stateMachine.ts#L2-L9)

### 事件归约与文本规范化
- 归约目标：消除重复、处理回溯、拼接片段、保留语义连贯性。
- 关键算法：
  - 去重：基于前后文本后缀/前缀重叠计算，裁剪重复片段
  - 部分文本缓冲：维护部分缓冲区，结合前后文本重叠进行拼接
  - 最终文本提交：优先使用部分缓冲，否则使用最新最终文本
- 事件网关：对外暴露归约工具，供事件处理器调用。

```mermaid
flowchart TD
A["输入: 文本/上次最终/上次部分/缓冲"] --> B["去尾部空白"]
B --> C{"是否为空?"}
C -- 是 --> D["返回空/重置状态"]
C -- 否 --> E{"是否存在上次部分文本?"}
E -- 否 --> F["直接使用当前文本<br/>更新缓冲与上次部分"]
E -- 是 --> G["解析缓冲区与当前文本的重叠"]
G --> H{"重叠长度"}
H -- 全包含 --> I["返回当前文本"]
H -- 部分重叠 --> J["拼接非重叠后缀"]
H -- 无重叠 --> K["简单拼接"]
F --> L["输出规范化文本与新状态"]
I --> L
J --> L
K --> L
```

图表来源
- [eventReducer.ts:9-104](file://src/renderer/application/controllers/sttSession/eventReducer.ts#L9-L104)
- [eventGateway.ts:2-6](file://src/renderer/application/controllers/sttSession/eventGateway.ts#L2-L6)

章节来源
- [eventReducer.ts:9-104](file://src/renderer/application/controllers/sttSession/eventReducer.ts#L9-L104)
- [eventGateway.ts:2-6](file://src/renderer/application/controllers/sttSession/eventGateway.ts#L2-L6)

### 提供商策略与窗口约束
- 窗口时长约束：限制在合理区间，向下取整，避免极端值影响UI与策略
- 窗口缓冲约束：确保缓冲秒数不超过窗口时长，防止越界

章节来源
- [providerPolicy.ts:3-13](file://src/renderer/application/controllers/sttSession/providerPolicy.ts#L3-L13)

### 与STT应用服务的交互
- 启动监听：先由控制器进入监听态，再启动流式监听；异常时尝试降级或错误映射
- 停止监听：停止流式监听，控制器回到空闲态并清空临时文本
- 窗口提交/预览/调试精修：根据控制器当前状态与能力进行条件提交，期间设置提交中/失败标志，成功后标记完成并复位缓冲
- 错误处理：统一解析错误并映射到产品状态，必要时触发通知中心

```mermaid
sequenceDiagram
participant Flow as "事件处理器"
participant Ctrl as "会话控制器"
participant Facade as "STT门面"
participant Coord as "协调器"
Flow->>Ctrl : startListening()
Flow->>Facade : startListening(config)
Facade-->>Flow : 流事件(部分/最终)
Flow->>Ctrl : setPartialText()/setFinalText()
Flow->>Ctrl : setCommitInFlight(true)
Flow->>Facade : commitWindowNow()
Facade-->>Flow : 成功/失败
Flow->>Ctrl : setCommitInFlight(false)/setCommitFailed(true)
Flow->>Ctrl : markWindowCommitCompleted()
```

图表来源
- [sttEventHandlers.ts:146-218](file://src/renderer/application/flows/stt/sttEventHandlers.ts#L146-L218)
- [sttEventHandlers.ts:238-271](file://src/renderer/application/flows/stt/sttEventHandlers.ts#L238-L271)
- [interviewSttCoordinator.ts:225-254](file://src/renderer/application/domain/coordinator/handlers/interviewSttCoordinator.ts#L225-L254)

章节来源
- [sttEventHandlers.ts:146-218](file://src/renderer/application/flows/stt/sttEventHandlers.ts#L146-L218)
- [sttEventHandlers.ts:238-271](file://src/renderer/application/flows/stt/sttEventHandlers.ts#L238-L271)
- [interviewSttCoordinator.ts:225-254](file://src/renderer/application/domain/coordinator/handlers/interviewSttCoordinator.ts#L225-L254)

## 依赖关系分析
- 控制器依赖类型：SttState（状态契约）、生命周期构建器（状态迁移）、事件归约器（文本规范化）、提供商策略（窗口约束）
- 上游依赖：事件处理器与协调器通过依赖注入提供启动/停止/提交/预览等动作
- 下游依赖：STT门面负责实际的音频捕获与转写服务

```mermaid
graph LR
Ctrl["SttSessionController"] --> Types["SttState 类型"]
Ctrl --> Life["sessionLifecycle"]
Ctrl --> Reducer["eventReducer"]
Ctrl --> Policy["providerPolicy"]
Flow["sttEventHandlers"] --> Ctrl
Coord["interviewSttCoordinator"] --> Flow
```

图表来源
- [SttSessionController.ts:1-20](file://src/renderer/application/controllers/SttSessionController.ts#L1-L20)
- [InterviewApplicationTypes.ts:56-77](file://src/renderer/application/types/InterviewApplicationTypes.ts#L56-L77)
- [sttEventHandlers.ts:35-89](file://src/renderer/application/flows/stt/sttEventHandlers.ts#L35-L89)
- [interviewSttCoordinator.ts:62-85](file://src/renderer/application/domain/coordinator/handlers/interviewSttCoordinator.ts#L62-L85)

章节来源
- [SttSessionController.ts:1-20](file://src/renderer/application/controllers/SttSessionController.ts#L1-L20)
- [InterviewApplicationTypes.ts:56-77](file://src/renderer/application/types/InterviewApplicationTypes.ts#L56-L77)
- [sttEventHandlers.ts:35-89](file://src/renderer/application/flows/stt/sttEventHandlers.ts#L35-L89)
- [interviewSttCoordinator.ts:62-85](file://src/renderer/application/domain/coordinator/handlers/interviewSttCoordinator.ts#L62-L85)

## 性能考量
- 文本归约复杂度：去重与拼接主要依赖字符串重叠计算，整体复杂度与输入长度线性相关；建议在高频更新场景下合并多次调用，降低UI抖动。
- 窗口参数约束：通过范围钳制避免极端值导致的频繁重绘与策略波动。
- 提交状态管理：使用“提交中/失败”标志避免并发提交与重复触发，提升稳定性。
- UI渲染：仅在状态变化时触发通知，减少无效重渲染。

## 故障排查指南
- 启动失败：检查授权前置校验与权限状态；若异常可触发降级策略并映射产品状态。
- 停止异常：确保流式会话被取消/停止后再进入空闲态，避免资源泄漏。
- 窗口提交失败：设置提交失败标志并映射为可重试错误，必要时提示用户。
- 文本重复/回溯：确认事件处理器正确调用文本归约工具，避免直接透传原始文本。
- 窗口缓冲异常：检查窗口时长与缓冲秒数的约束逻辑，确保不越界。

章节来源
- [sttEventHandlers.ts:146-218](file://src/renderer/application/flows/stt/sttEventHandlers.ts#L146-L218)
- [sttEventHandlers.ts:238-271](file://src/renderer/application/flows/stt/sttEventHandlers.ts#L238-L271)
- [eventReducer.ts:9-104](file://src/renderer/application/controllers/sttSession/eventReducer.ts#L9-L104)
- [providerPolicy.ts:3-13](file://src/renderer/application/controllers/sttSession/providerPolicy.ts#L3-L13)

## 结论
SttSessionController以类型安全的状态模型为核心，结合生命周期构建器与事件归约器，实现了稳定、可预测的STT会话管理。通过与事件处理器和协调器的协作，控制器在保证UI一致性的同时，兼顾了实时性与健壮性。建议在实际使用中遵循本文的使用示例与最佳实践，持续关注性能与错误处理细节。

## 附录

### 使用示例（步骤说明）
- 启动转写会话
  - 通过事件处理器触发启动动作，控制器进入监听态
  - 启动流式监听，开始接收音频与转写事件
  - 示例路径参考：[sttEventHandlers.ts:146-218](file://src/renderer/application/flows/stt/sttEventHandlers.ts#L146-L218)
- 处理转写事件
  - 设置部分文本：去重与拼接后更新监听态的部分文本
  - 设置最终文本：解析提交来源，规范化后更新最终文本
  - 示例路径参考：[SttSessionController.ts:72-128](file://src/renderer/application/controllers/SttSessionController.ts#L72-L128)
- 管理会话生命周期
  - 停止监听：回到空闲态并清空临时文本
  - 重置：回到空闲基线并清除提交状态
  - 清除转写：保留状态但清空文本与缓冲
  - 示例路径参考：[SttSessionController.ts:58-186](file://src/renderer/application/controllers/SttSessionController.ts#L58-L186)
- 窗口参数与提交
  - 设置窗口时长与缓冲秒数：进行范围约束
  - 提交窗口：设置提交中标志，捕获异常并标记失败
  - 示例路径参考：[SttSessionController.ts:188-252](file://src/renderer/application/controllers/SttSessionController.ts#L188-L252)，[sttEventHandlers.ts:238-271](file://src/renderer/application/flows/stt/sttEventHandlers.ts#L238-L271)

### 测试参考
- 单元测试覆盖了启动/停止、窗口缓冲清零、转写清除等关键行为
- 示例路径参考：[SttSessionController.test.ts:1-47](file://src/renderer/application/__test__/SttSessionController.test.ts#L1-L47)