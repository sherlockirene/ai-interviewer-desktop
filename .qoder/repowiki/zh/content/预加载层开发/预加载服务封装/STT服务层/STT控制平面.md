# STT控制平面

<cite>
**本文档引用的文件**
- [src/preload/stt/controlPlane/types.ts](file://src/preload/stt/controlPlane/types.ts)
- [src/preload/stt/controlPlane/lifecycle.ts](file://src/preload/stt/controlPlane/lifecycle.ts)
- [src/preload/stt/controlPlane/prepare.ts](file://src/preload/stt/controlPlane/prepare.ts)
- [src/preload/stt/controlPlane/finalize.ts](file://src/preload/stt/controlPlane/finalize.ts)
- [src/preload/stt/controlPlane/sttMeteringPolicy.ts](file://src/preload/stt/controlPlane/sttMeteringPolicy.ts)
- [src/preload/ai/controlPlane/controlPlanePayloadBuilder.ts](file://src/preload/ai/controlPlane/controlPlanePayloadBuilder.ts)
- [src/main/stt/MacSpeechSttService.ts](file://src/main/stt/MacSpeechSttService.ts)
- [src/main/stt/registerMacSpeechSttIpc.ts](file://src/main/stt/registerMacSpeechSttIpc.ts)
- [src/preload/stt/errors/errorMapper.ts](file://src/preload/stt/errors/errorMapper.ts)
- [src/renderer/application/flows/stt/sttFlowErrors.ts](file://src/renderer/application/flows/stt/sttFlowErrors.ts)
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
本文件面向STT（语音转文本）控制平面模块，系统性阐述其设计理念、生命周期管理机制、资源配置与初始化流程、依赖检查、最终阶段的资源清理与会话终止策略，以及计量策略的实现原理、使用量统计与计费机制。同时提供配置选项、监控指标与性能优化建议，并给出控制平面的完整实现代码路径与扩展开发指导。

## 项目结构
STT控制平面位于preload层，围绕“预留-授权-调用-上报-结算/取消”的控制平面生命周期展开，配合计量策略与错误映射，确保在云端与本地STT服务中实现一致的可观测、可计费与可恢复的调用体验。

```mermaid
graph TB
subgraph "预加载层(Preload)"
CP_TYPES["控制平面类型定义<br/>types.ts"]
CP_LIFECYCLE["生命周期编排<br/>lifecycle.ts"]
CP_PREPARE["准备阶段(预留/授权/构造Provider)<br/>prepare.ts"]
CP_FINALIZE["结束阶段(上报/结算/取消/错误映射)<br/>finalize.ts"]
CP_METER["计量策略(预留/最终用量)<br/>sttMeteringPolicy.ts"]
CP_PAYLOAD["控制平面载荷构建<br/>controlPlanePayloadBuilder.ts"]
ERR_MAP["错误映射(捕获/STT)<br/>errorMapper.ts"]
end
subgraph "主进程(Main)"
MAC_SERVICE["macOS语音服务封装<br/>MacSpeechSttService.ts"]
MAC_IPC["IPC注册与事件广播<br/>registerMacSpeechSttIpc.ts"]
end
subgraph "渲染层(Renderer)"
ERR_FLOW["STT流程错误解析<br/>sttFlowErrors.ts"]
end
CP_LIFECYCLE --> CP_PREPARE
CP_LIFECYCLE --> CP_FINALIZE
CP_PREPARE --> CP_METER
CP_FINALIZE --> CP_METER
CP_PREPARE --> CP_PAYLOAD
CP_FINALIZE --> CP_PAYLOAD
CP_PREPARE --> MAC_SERVICE
CP_FINALIZE --> ERR_MAP
ERR_FLOW --> ERR_MAP
MAC_IPC --> MAC_SERVICE
```

图表来源
- [src/preload/stt/controlPlane/lifecycle.ts:1-50](file://src/preload/stt/controlPlane/lifecycle.ts#L1-L50)
- [src/preload/stt/controlPlane/prepare.ts:1-152](file://src/preload/stt/controlPlane/prepare.ts#L1-L152)
- [src/preload/stt/controlPlane/finalize.ts:1-267](file://src/preload/stt/controlPlane/finalize.ts#L1-L267)
- [src/preload/stt/controlPlane/sttMeteringPolicy.ts:1-49](file://src/preload/stt/controlPlane/sttMeteringPolicy.ts#L1-L49)
- [src/preload/ai/controlPlane/controlPlanePayloadBuilder.ts:1-93](file://src/preload/ai/controlPlane/controlPlanePayloadBuilder.ts#L1-L93)
- [src/main/stt/MacSpeechSttService.ts:1-150](file://src/main/stt/MacSpeechSttService.ts#L1-L150)
- [src/main/stt/registerMacSpeechSttIpc.ts:1-111](file://src/main/stt/registerMacSpeechSttIpc.ts#L1-L111)
- [src/preload/stt/errors/errorMapper.ts:1-144](file://src/preload/stt/errors/errorMapper.ts#L1-L144)
- [src/renderer/application/flows/stt/sttFlowErrors.ts:1-25](file://src/renderer/application/flows/stt/sttFlowErrors.ts#L1-L25)

章节来源
- [src/preload/stt/controlPlane/types.ts:1-55](file://src/preload/stt/controlPlane/types.ts#L1-L55)
- [src/preload/stt/controlPlane/lifecycle.ts:1-50](file://src/preload/stt/controlPlane/lifecycle.ts#L1-L50)
- [src/preload/stt/controlPlane/prepare.ts:1-152](file://src/preload/stt/controlPlane/prepare.ts#L1-L152)
- [src/preload/stt/controlPlane/finalize.ts:1-267](file://src/preload/stt/controlPlane/finalize.ts#L1-L267)
- [src/preload/stt/controlPlane/sttMeteringPolicy.ts:1-49](file://src/preload/stt/controlPlane/sttMeteringPolicy.ts#L1-L49)
- [src/preload/ai/controlPlane/controlPlanePayloadBuilder.ts:1-93](file://src/preload/ai/controlPlane/controlPlanePayloadBuilder.ts#L1-L93)
- [src/main/stt/MacSpeechSttService.ts:1-150](file://src/main/stt/MacSpeechSttService.ts#L1-L150)
- [src/main/stt/registerMacSpeechSttIpc.ts:1-111](file://src/main/stt/registerMacSpeechSttIpc.ts#L1-L111)
- [src/preload/stt/errors/errorMapper.ts:1-144](file://src/preload/stt/errors/errorMapper.ts#L1-L144)
- [src/renderer/application/flows/stt/sttFlowErrors.ts:1-25](file://src/renderer/application/flows/stt/sttFlowErrors.ts#L1-L25)

## 核心组件
- 控制平面类型定义：定义腾讯STT临时凭证、服务端生命周期配置、请求上下文与默认操作等关键类型，确保跨模块契约一致。
- 生命周期编排：对外暴露一次性的转写入口，串联准备、调用与结束阶段，统一日志与错误处理。
- 准备阶段：负责用量预留、请求摘要生成、授权校验与Provider构造；失败时进行取消并上报。
- 结束阶段：成功路径上报与结算；失败路径根据传输错误特征决定取消或仅上报/结算；统一错误映射。
- 计量策略：按“单句”和“长会话”两种模式分别计算预留与最终用量，保证计费准确性。
- 载荷构建：标准化预留、上报与结算的请求载荷字段，便于服务端一致性处理。
- 错误映射：对网络/权限/传输类错误进行归类，区分可重试与不可重试场景。

章节来源
- [src/preload/stt/controlPlane/types.ts:1-55](file://src/preload/stt/controlPlane/types.ts#L1-L55)
- [src/preload/stt/controlPlane/lifecycle.ts:1-50](file://src/preload/stt/controlPlane/lifecycle.ts#L1-L50)
- [src/preload/stt/controlPlane/prepare.ts:1-152](file://src/preload/stt/controlPlane/prepare.ts#L1-L152)
- [src/preload/stt/controlPlane/finalize.ts:1-267](file://src/preload/stt/controlPlane/finalize.ts#L1-L267)
- [src/preload/stt/controlPlane/sttMeteringPolicy.ts:1-49](file://src/preload/stt/controlPlane/sttMeteringPolicy.ts#L1-L49)
- [src/preload/ai/controlPlane/controlPlanePayloadBuilder.ts:1-93](file://src/preload/ai/controlPlane/controlPlanePayloadBuilder.ts#L1-L93)
- [src/preload/stt/errors/errorMapper.ts:1-144](file://src/preload/stt/errors/errorMapper.ts#L1-L144)

## 架构总览
控制平面以“准备-调用-结束”三段式为核心，结合计量策略与错误映射，形成闭环的可观测与可计费链路。渲染层通过流式UI与意图编排驱动调用，主进程提供本地macOS语音能力，预加载层负责云端/外部Provider的统一控制。

```mermaid
sequenceDiagram
participant Renderer as "渲染层"
participant Lifecycle as "生命周期编排(lifecycle.ts)"
participant Prepare as "准备阶段(prepare.ts)"
participant Provider as "Provider(云/本地)"
participant Finalize as "结束阶段(finalize.ts)"
participant Meter as "计量策略(sttMeteringPolicy.ts)"
Renderer->>Lifecycle : 触发转写(音频输入)
Lifecycle->>Prepare : 准备请求(预留/授权/构造)
Prepare->>Meter : 计算预留用量
Prepare-->>Lifecycle : 返回上下文+Provider
Lifecycle->>Provider : 执行transcribe(音频)
Provider-->>Lifecycle : 返回结果(文本/用量)
Lifecycle->>Finalize : 成功路径(上报/结算)
Finalize->>Meter : 计算最终用量
Finalize-->>Renderer : 返回文本
Lifecycle->>Finalize : 失败路径(取消/上报/结算)
Finalize-->>Renderer : 抛出映射后的错误
```

图表来源
- [src/preload/stt/controlPlane/lifecycle.ts:14-49](file://src/preload/stt/controlPlane/lifecycle.ts#L14-L49)
- [src/preload/stt/controlPlane/prepare.ts:49-151](file://src/preload/stt/controlPlane/prepare.ts#L49-L151)
- [src/preload/stt/controlPlane/finalize.ts:111-266](file://src/preload/stt/controlPlane/finalize.ts#L111-L266)
- [src/preload/stt/controlPlane/sttMeteringPolicy.ts:17-47](file://src/preload/stt/controlPlane/sttMeteringPolicy.ts#L17-L47)

## 详细组件分析

### 类型与契约
- 腾讯临时凭证：包含临时密钥、token、过期时间、服务区域、端点、动作、版本等，用于安全访问第三方STT服务。
- 服务端生命周期配置：包含认证存储、预留API基础地址、预留金额、过期秒数、语言、操作类型、中断信号，以及Provider工厂函数。
- 请求上下文：包含用量意图ID、追踪ID、提供商类型/ID、操作、请求摘要、出口票据、随机数、过期时间、客户端追踪ID、提供商请求ID等。
- 默认提供商ID与默认操作：统一默认值，确保调用一致性。

```mermaid
classDiagram
class TencentTempCredential {
+string tmpSecretId
+string tmpSecretKey
+string token
+string expiredAt
+string service
+string region
+string endpoint
+string action
+string version
}
class TencentServerLifecycleConfig {
+AuthSessionStore authStore
+string reserveApiBaseUrl
+number reserveAmount
+number reserveExpiresInSeconds
+string language
+AbortSignal signal
+TencentSttOperation operation
+createProvider(input) Provider
}
class SttRequestContext {
+string usageIntentId
+string traceId
+string providerType
+string providerId
+TencentSttOperation operation
+string requestDigest
+string egressTicket
+string nonce
+string expiresAt
+string clientTraceId
+string providerRequestId
}
TencentServerLifecycleConfig --> TencentTempCredential : "使用"
TencentServerLifecycleConfig --> SttRequestContext : "生成"
```

图表来源
- [src/preload/stt/controlPlane/types.ts:6-55](file://src/preload/stt/controlPlane/types.ts#L6-L55)

章节来源
- [src/preload/stt/controlPlane/types.ts:1-55](file://src/preload/stt/controlPlane/types.ts#L1-L55)

### 生命周期编排
- 入口函数：接收生命周期配置与音频输入，依次执行准备、调用Provider、更新用量与提供商请求ID、成功路径上报与结算。
- 日志记录：在关键节点输出usageIntentId、traceId、providerId等上下文信息，便于追踪。
- 异常处理：捕获Provider调用异常，进入失败路径，返回映射后的应用错误。

```mermaid
flowchart TD
Start(["开始"]) --> Prepare["准备阶段"]
Prepare --> Call["调用Provider"]
Call --> Success{"调用成功?"}
Success -- 是 --> Update["更新用量/请求ID"]
Update --> FinalizeSuccess["成功结束(上报/结算)"]
Success -- 否 --> FinalizeFail["失败结束(取消/上报/结算)"]
FinalizeSuccess --> End(["结束"])
FinalizeFail --> Throw["抛出映射错误"] --> End
```

图表来源
- [src/preload/stt/controlPlane/lifecycle.ts:16-49](file://src/preload/stt/controlPlane/lifecycle.ts#L16-L49)

章节来源
- [src/preload/stt/controlPlane/lifecycle.ts:1-50](file://src/preload/stt/controlPlane/lifecycle.ts#L1-L50)

### 准备阶段
- 操作模式解析：若未指定，默认使用单句模式；否则按长会话模式估算用量。
- 用量估算：基于PCM字节长度、采样率与声道数估算音频秒数，最小为1秒。
- 预留用量计算：单句固定为1次调用；长会话按估算秒数取整且最小为1。
- 预留调用：向预留API发起调用，携带providerType/providerId/operation/usage等。
- 请求摘要：基于usageIntentId、providerType/providerId、operation、模型、APIURL与音频大小生成摘要。
- 授权校验：从授权响应中提取腾讯临时凭证，校验授权模式与凭证完整性。
- Provider构造：使用临时凭证、语言、信号等参数构造Provider实例。
- 失败回滚：若授权失败，立即取消预留；必要时直接上报结算失败，避免资源悬挂。

```mermaid
flowchart TD
P_Start(["准备开始"]) --> Op["解析操作模式"]
Op --> Est["估算用量(秒)"]
Est --> ReserveCalc["计算预留用量(单位/数量)"]
ReserveCalc --> Reserve["调用预留API"]
Reserve --> Digest["生成请求摘要"]
Digest --> Authorize["授权校验(提取临时凭证)"]
Authorize --> Valid{"凭证有效?"}
Valid -- 是 --> Build["构造Provider"]
Valid -- 否 --> Cancel["取消预留"]
Cancel --> Report["上报结算(失败)"]
Report --> P_Throw["抛出错误"]
Build --> P_End(["返回上下文+Provider"])
```

图表来源
- [src/preload/stt/controlPlane/prepare.ts:49-151](file://src/preload/stt/controlPlane/prepare.ts#L49-L151)

章节来源
- [src/preload/stt/controlPlane/prepare.ts:1-152](file://src/preload/stt/controlPlane/prepare.ts#L1-L152)

### 结束阶段
- 成功路径：
  - 解析成功证据级别，计算最终用量（单句固定为1，长会话按实际秒数取整且最小为1）。
  - 上报出口结果，记录上报结果与错误码。
  - 结算用量，记录结算结果与延迟状态；若既不成功也不延迟，则抛出可重试错误。
- 失败路径：
  - 传输失败特征识别：通过错误消息/cause中的网络相关关键词判断是否应取消。
  - 若应取消：优先尝试取消预留，成功后抛出映射错误；失败则继续后续上报/结算。
  - 非传输失败：根据错误类型确定完成原因（取消/失败），计算最终用量，上报出口结果与结算用量。
  - 统一错误映射：对AbortError、TypeError、HTTP状态码等进行分类，返回可重试或特定错误码。
- 日志记录：在上报/结算前后输出关键指标，便于监控与排障。

```mermaid
flowchart TD
F_Start(["结束开始"]) --> Mode{"成功/失败?"}
Mode -- 成功 --> S_Evidence["解析成功证据级别"]
S_Evidence --> S_Final["计算最终用量"]
S_Final --> S_Report["上报出口结果"]
S_Report --> S_Settle["结算用量"]
S_Settle --> S_Check{"ok或deferred?"}
S_Check -- 是 --> F_End(["结束"])
S_Check -- 否 --> F_Throw["抛出可重试错误"] --> F_End
Mode -- 失败 --> T_Features["检测传输失败特征"]
T_Features --> ShouldCancel{"需要取消预留?"}
ShouldCancel -- 是 --> TryCancel["尝试取消预留"]
TryCancel --> CancelOk{"取消成功?"}
CancelOk -- 是 --> MapErr["映射错误并抛出"] --> F_End
CancelOk -- 否 --> F_Continue["继续上报/结算"]
ShouldCancel -- 否 --> F_Continue
F_Continue --> F_Evidence["解析失败证据级别"]
F_Evidence --> F_Final["计算最终用量"]
F_Final --> F_Report["上报出口结果"]
F_Report --> F_Settle["结算用量"]
F_Settle --> F_Throw2["抛出映射错误"] --> F_End
```

图表来源
- [src/preload/stt/controlPlane/finalize.ts:111-266](file://src/preload/stt/controlPlane/finalize.ts#L111-L266)

章节来源
- [src/preload/stt/controlPlane/finalize.ts:1-267](file://src/preload/stt/controlPlane/finalize.ts#L1-L267)

### 计量策略
- 操作模式：
  - 单句：预留与最终用量均为1次调用。
  - 长会话：用量单位为秒，数量取自实际或估算用量的正整数，最小为1。
- 数值规范化：对传入数值进行非负与取整处理，确保计费粒度合理。

```mermaid
flowchart TD
M_Start(["计量开始"]) --> OpSel{"操作模式"}
OpSel -- 单句 --> OneCall["单位=call, 数量=1"]
OpSel -- 长会话 --> Seconds["单位=second, 数量=max(1, floor(秒数))"]
OneCall --> M_End(["结束"])
Seconds --> M_End
```

图表来源
- [src/preload/stt/controlPlane/sttMeteringPolicy.ts:17-47](file://src/preload/stt/controlPlane/sttMeteringPolicy.ts#L17-L47)

章节来源
- [src/preload/stt/controlPlane/sttMeteringPolicy.ts:1-49](file://src/preload/stt/controlPlane/sttMeteringPolicy.ts#L1-L49)

### 载荷构建
- 预留载荷：包含providerType/providerId/operation/model/reservedAmount/usage/令牌估算等字段。
- 上报载荷：包含usageIntentId/egressTicket/providerType/providerId/operation/requestDigest/providerRequestId/finishReason/evidenceLevel/usage等。
- 结算载荷：包含usageIntentId/provider/mode/providerRequestId/usage/finishReason/evidenceLevel等。

章节来源
- [src/preload/ai/controlPlane/controlPlanePayloadBuilder.ts:1-93](file://src/preload/ai/controlPlane/controlPlanePayloadBuilder.ts#L1-L93)

### 本地macOS语音服务
- 服务封装：提供授权状态查询、授权申请、启动/停止/更新配置、关闭等方法，内部协调权限探针与桥接运行时。
- IPC注册：在主进程中注册STT相关IPC通道，转发部分事件到所有窗口，支持设备列表查询、授权状态与授权请求。
- 事件广播：将部分事件通过IPC广播至渲染层，便于UI联动。

章节来源
- [src/main/stt/MacSpeechSttService.ts:1-150](file://src/main/stt/MacSpeechSttService.ts#L1-L150)
- [src/main/stt/registerMacSpeechSttIpc.ts:1-111](file://src/main/stt/registerMacSpeechSttIpc.ts#L1-L111)

### 错误映射与流程错误解析
- STT错误映射：对AbortError、HTTP状态码、类型错误等进行分类，返回可重试或特定错误码。
- 捕获错误映射：针对媒体捕获类错误进行细粒度归类，如权限拒绝、设备未找到、无法读取等。
- 渲染层错误解析：将未知错误标准化为包含code/reason/message的对象，便于UI展示与日志记录。

章节来源
- [src/preload/stt/errors/errorMapper.ts:1-144](file://src/preload/stt/errors/errorMapper.ts#L1-L144)
- [src/renderer/application/flows/stt/sttFlowErrors.ts:1-25](file://src/renderer/application/flows/stt/sttFlowErrors.ts#L1-L25)

## 依赖关系分析
- 模块内聚：控制平面各模块职责清晰，准备与结束分别承担“前置校验/构造”和“后置上报/结算/取消”，生命周期作为编排器串联两者。
- 外部依赖：
  - 预留/授权/上报/结算：依赖AI控制平面的通用载荷构建与证据策略。
  - Provider：由配置中的createProvider工厂注入，支持云/本地多种实现。
  - 日志：统一使用预加载日志器，便于集中观测。
- 循环依赖：无明显循环依赖，准备与结束均通过类型与契约间接协作。

```mermaid
graph LR
Lifecycle["lifecycle.ts"] --> Prepare["prepare.ts"]
Lifecycle --> Finalize["finalize.ts"]
Prepare --> Meter["sttMeteringPolicy.ts"]
Finalize --> Meter
Prepare --> Payload["controlPlanePayloadBuilder.ts"]
Finalize --> Payload
Prepare --> Types["types.ts"]
Finalize --> Types
Finalize --> ErrMap["errorMapper.ts"]
ErrFlow["sttFlowErrors.ts"] --> ErrMap
```

图表来源
- [src/preload/stt/controlPlane/lifecycle.ts:1-50](file://src/preload/stt/controlPlane/lifecycle.ts#L1-L50)
- [src/preload/stt/controlPlane/prepare.ts:1-152](file://src/preload/stt/controlPlane/prepare.ts#L1-L152)
- [src/preload/stt/controlPlane/finalize.ts:1-267](file://src/preload/stt/controlPlane/finalize.ts#L1-L267)
- [src/preload/stt/controlPlane/sttMeteringPolicy.ts:1-49](file://src/preload/stt/controlPlane/sttMeteringPolicy.ts#L1-L49)
- [src/preload/ai/controlPlane/controlPlanePayloadBuilder.ts:1-93](file://src/preload/ai/controlPlane/controlPlanePayloadBuilder.ts#L1-L93)
- [src/preload/stt/errors/errorMapper.ts:1-144](file://src/preload/stt/errors/errorMapper.ts#L1-L144)
- [src/renderer/application/flows/stt/sttFlowErrors.ts:1-25](file://src/renderer/application/flows/stt/sttFlowErrors.ts#L1-L25)

章节来源
- [src/preload/stt/controlPlane/types.ts:1-55](file://src/preload/stt/controlPlane/types.ts#L1-L55)
- [src/preload/stt/controlPlane/lifecycle.ts:1-50](file://src/preload/stt/controlPlane/lifecycle.ts#L1-L50)
- [src/preload/stt/controlPlane/prepare.ts:1-152](file://src/preload/stt/controlPlane/prepare.ts#L1-L152)
- [src/preload/stt/controlPlane/finalize.ts:1-267](file://src/preload/stt/controlPlane/finalize.ts#L1-L267)
- [src/preload/stt/controlPlane/sttMeteringPolicy.ts:1-49](file://src/preload/stt/controlPlane/sttMeteringPolicy.ts#L1-L49)
- [src/preload/ai/controlPlane/controlPlanePayloadBuilder.ts:1-93](file://src/preload/ai/controlPlane/controlPlanePayloadBuilder.ts#L1-L93)
- [src/preload/stt/errors/errorMapper.ts:1-144](file://src/preload/stt/errors/errorMapper.ts#L1-L144)
- [src/renderer/application/flows/stt/sttFlowErrors.ts:1-25](file://src/renderer/application/flows/stt/sttFlowErrors.ts#L1-L25)

## 性能考量
- 用量估算精度：基于PCM字节与采样参数估算秒数，建议在上游保证音频格式与采样率稳定，减少估算误差导致的计费抖动。
- 预留与结算异步：预留与结算可能异步完成，需关注延迟状态，避免阻塞主线程。
- 传输失败快速决策：通过错误消息关键词快速识别网络问题，及时取消预留，降低无效调用成本。
- 日志与指标：在关键节点输出usageIntentId/traceId/上报/结算结果，便于性能分析与告警。
- 本地STT优化：macOS语音服务在权限探针与桥接运行时上做二次探测与配置更新，减少启动失败与重试开销。

## 故障排查指南
- 授权失败：
  - 现象：准备阶段授权校验失败或凭证缺失。
  - 处理：检查凭据配置与授权模式；准备阶段会尝试取消预留并上报结算失败。
- 传输失败：
  - 现象：网络连接被拒、超时、主机不可达等。
  - 处理：结束阶段会识别此类错误并优先尝试取消预留；若取消成功则抛出可重试错误。
- HTTP状态错误：
  - 现象：401/403表示未配置或鉴权失败；429/5xx表示限流或服务端错误。
  - 处理：映射为不可重试或可重试错误，结合业务策略决定重试或降级。
- 中断与超时：
  - 现象：AbortError表示用户主动中断。
  - 处理：标记完成原因为cancelled，按取消流程处理。

章节来源
- [src/preload/stt/controlPlane/prepare.ts:84-150](file://src/preload/stt/controlPlane/prepare.ts#L84-L150)
- [src/preload/stt/controlPlane/finalize.ts:51-106](file://src/preload/stt/controlPlane/finalize.ts#L51-L106)
- [src/preload/stt/errors/errorMapper.ts:24-35](file://src/preload/stt/errors/errorMapper.ts#L24-L35)

## 结论
STT控制平面通过“准备-调用-结束”的三段式生命周期，结合计量策略与错误映射，实现了统一的可观测、可计费与可恢复的转写链路。其类型契约与载荷构建确保了跨模块一致性，而本地macOS语音服务与IPC机制提供了丰富的运行时能力。建议在生产环境中强化日志与监控，完善重试与降级策略，并持续优化用量估算与传输失败识别，以提升整体稳定性与用户体验。

## 附录
- 完整实现代码路径（按模块）
  - 类型与契约：[src/preload/stt/controlPlane/types.ts:1-55](file://src/preload/stt/controlPlane/types.ts#L1-L55)
  - 生命周期编排：[src/preload/stt/controlPlane/lifecycle.ts:1-50](file://src/preload/stt/controlPlane/lifecycle.ts#L1-L50)
  - 准备阶段：[src/preload/stt/controlPlane/prepare.ts:1-152](file://src/preload/stt/controlPlane/prepare.ts#L1-L152)
  - 结束阶段：[src/preload/stt/controlPlane/finalize.ts:1-267](file://src/preload/stt/controlPlane/finalize.ts#L1-L267)
  - 计量策略：[src/preload/stt/controlPlane/sttMeteringPolicy.ts:1-49](file://src/preload/stt/controlPlane/sttMeteringPolicy.ts#L1-L49)
  - 载荷构建：[src/preload/ai/controlPlane/controlPlanePayloadBuilder.ts:1-93](file://src/preload/ai/controlPlane/controlPlanePayloadBuilder.ts#L1-L93)
  - 本地macOS语音服务：[src/main/stt/MacSpeechSttService.ts:1-150](file://src/main/stt/MacSpeechSttService.ts#L1-L150)
  - IPC注册：[src/main/stt/registerMacSpeechSttIpc.ts:1-111](file://src/main/stt/registerMacSpeechSttIpc.ts#L1-L111)
  - 错误映射：[src/preload/stt/errors/errorMapper.ts:1-144](file://src/preload/stt/errors/errorMapper.ts#L1-L144)
  - 渲染层错误解析：[src/renderer/application/flows/stt/sttFlowErrors.ts:1-25](file://src/renderer/application/flows/stt/sttFlowErrors.ts#L1-L25)