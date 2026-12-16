# AI问答服务

<cite>
**本文引用的文件**
- [src/preload/ai/aiAPI.ts](file://src/preload/ai/aiAPI.ts)
- [src/preload/ai/core/aiProviderFactory.ts](file://src/preload/ai/core/aiProviderFactory.ts)
- [src/preload/ai/core/providerRegistry.ts](file://src/preload/ai/core/providerRegistry.ts)
- [src/preload/ai/request/aiRequestLifecycle.ts](file://src/preload/ai/request/aiRequestLifecycle.ts)
- [src/preload/ai/request/aiRequestManager.ts](file://src/preload/ai/request/aiRequestManager.ts)
- [src/preload/ai/request/aiGenerateAnswerExecution.ts](file://src/preload/ai/request/aiGenerateAnswerExecution.ts)
- [src/preload/ai/request/aiGenerateAnswerExecutionCore.ts](file://src/preload/ai/request/aiGenerateAnswerExecutionCore.ts)
- [src/preload/ai/stream/aiStreamSession.ts](file://src/preload/ai/stream/aiStreamSession.ts)
- [src/preload/ai/usage/aiUsageSettle.ts](file://src/preload/ai/usage/aiUsageSettle.ts)
- [src/preload/ai/usage/aiUsageSettleClient.ts](file://src/preload/ai/usage/aiUsageSettleClient.ts)
- [src/preload/ai/usage/aiUsageSettlementOutbox.ts](file://src/preload/ai/usage/aiUsageSettlementOutbox.ts)
- [src/preload/ai/egress/aiEgressReport.ts](file://src/preload/ai/egress/aiEgressReport.ts)
- [src/lib/ai/types.ts](file://src/lib/ai/types.ts)
- [src/shared/ai/types.ts](file://src/shared/ai/types.ts)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能考量](#性能考量)
8. [故障排除指南](#故障排除指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本技术文档面向AI问答服务的可插拔Provider架构与运行时实现，重点覆盖以下方面：
- Provider工厂模式与注册表：动态加载、配置验证、运行时适配与流降级策略
- 请求装配与适配：从输入到请求上下文构建、选择目标Provider与URL/模型解析
- 流式响应处理：会话封装、事件发射、取消与订阅管理
- 使用量结算系统：一次性上报、重试入队、持久化与状态监听
- 错误处理与超时控制：阶段化错误映射、致命与可重试错误分类、超时与中断传播
- 集成与配置：共享类型、运行时配置、控制面载荷构建

## 项目结构
AI相关能力主要位于preload层的ai子目录，采用“薄桥接API + 模块化执行管线”的组织方式：
- aiAPI.ts：渲染层对外API装配入口，组合运行时API、校验API与内部状态
- core：Provider工厂与注册表，负责运行时Provider解析与适配
- request：请求生命周期与执行编排，含选择、上下文构建、核心执行、失败处理、清理
- stream：流式会话封装，统一事件发射与取消语义
- usage：使用量结算，包含客户端、出站队列与调度器
- egress：后端出站上报（直接调用Provider后的结果报告）
- shared/lib：跨层共享类型与通用AI类型

```mermaid
graph TB
subgraph "渲染层"
Renderer["渲染器"]
end
subgraph "预加载层"
API["aiAPI.ts<br/>对外API装配"]
RT["aiRuntimeApi.ts<br/>运行时API"]
VAL["aiValidationApi.ts<br/>校验API"]
REQ["request/*<br/>请求执行管线"]
STR["stream/aiStreamSession.ts<br/>流会话"]
USE["usage/*<br/>使用量结算"]
EGR["egress/aiEgressReport.ts<br/>出站上报"]
CORE["core/*<br/>Provider工厂/注册表"]
end
Renderer --> API
API --> RT
API --> VAL
RT --> REQ
RT --> STR
REQ --> CORE
REQ --> USE
REQ --> EGR
```

**图表来源**
- [src/preload/ai/aiAPI.ts:38-102](file://src/preload/ai/aiAPI.ts#L38-L102)
- [src/preload/ai/stream/aiStreamSession.ts:25-64](file://src/preload/ai/stream/aiStreamSession.ts#L25-L64)
- [src/preload/ai/core/aiProviderFactory.ts:20-27](file://src/preload/ai/core/aiProviderFactory.ts#L20-L27)
- [src/preload/ai/request/aiGenerateAnswerExecution.ts:167-201](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L167-L201)
- [src/preload/ai/usage/aiUsageSettle.ts:22-43](file://src/preload/ai/usage/aiUsageSettle.ts#L22-L43)
- [src/preload/ai/egress/aiEgressReport.ts:113-181](file://src/preload/ai/egress/aiEgressReport.ts#L113-L181)

**章节来源**
- [src/preload/ai/aiAPI.ts:38-102](file://src/preload/ai/aiAPI.ts#L38-L102)

## 核心组件
- 外观API装配：在预加载层聚合运行时API、校验API与内部状态，向渲染层暴露稳定接口
- Provider工厂与注册表：解析运行时Provider、创建运行时Provider实例、流降级策略
- 请求执行管线：输入归一化、任务元解析、上下文构建、控制面预留、Provider调用、成功终局与失败处理
- 流式会话：Promise驱动的流封装，事件发射、硬取消、订阅管理
- 使用量结算：一次性上报、可重试错误入队、持久化与状态监听
- 出站上报：Provider直连后的结果上报，错误分类与超时控制

**章节来源**
- [src/preload/ai/aiAPI.ts:38-102](file://src/preload/ai/aiAPI.ts#L38-L102)
- [src/preload/ai/core/aiProviderFactory.ts:20-32](file://src/preload/ai/core/aiProviderFactory.ts#L20-L32)
- [src/preload/ai/request/aiGenerateAnswerExecution.ts:43-165](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L43-L165)
- [src/preload/ai/stream/aiStreamSession.ts:25-117](file://src/preload/ai/stream/aiStreamSession.ts#L25-L117)
- [src/preload/ai/usage/aiUsageSettle.ts:22-43](file://src/preload/ai/usage/aiUsageSettle.ts#L22-L43)
- [src/preload/ai/egress/aiEgressReport.ts:113-181](file://src/preload/ai/egress/aiEgressReport.ts#L113-L181)

## 架构总览
下图展示从渲染层到Provider的完整调用路径，以及使用量结算与出站上报的闭环。

```mermaid
sequenceDiagram
participant R as "渲染器"
participant API as "aiAPI.ts"
participant RT as "运行时API"
participant EX as "执行器(aiGenerateAnswerExecution)"
participant CORE as "核心执行(aiGenerateAnswerExecutionCore)"
participant REG as "注册表/工厂"
participant P as "Provider"
participant SET as "结算(aiUsageSettle)"
participant OUT as "出站队列(aiUsageSettlementOutbox)"
R->>API : 调用生成答案API
API->>RT : 组装运行时API
RT->>EX : 触发生成答案
EX->>CORE : 选择Provider/构建上下文
CORE->>REG : 解析运行时Provider
REG-->>CORE : 返回运行时Provider
CORE->>P : 发起Provider调用
P-->>CORE : 返回结果/用量
CORE->>SET : 上报使用量结算
SET->>OUT : 入队可重试项
SET-->>CORE : 结算结果
CORE-->>EX : 成功终局
EX-->>RT : 返回答案
RT-->>API : 返回结果
API-->>R : 返回答案
```

**图表来源**
- [src/preload/ai/aiAPI.ts:75-95](file://src/preload/ai/aiAPI.ts#L75-L95)
- [src/preload/ai/request/aiGenerateAnswerExecution.ts:49-164](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L49-L164)
- [src/preload/ai/request/aiGenerateAnswerExecutionCore.ts:67-149](file://src/preload/ai/request/aiGenerateAnswerExecutionCore.ts#L67-L149)
- [src/preload/ai/core/providerRegistry.ts:272-275](file://src/preload/ai/core/providerRegistry.ts#L272-L275)
- [src/preload/ai/usage/aiUsageSettle.ts:22-43](file://src/preload/ai/usage/aiUsageSettle.ts#L22-L43)
- [src/preload/ai/usage/aiUsageSettlementOutbox.ts:168-181](file://src/preload/ai/usage/aiUsageSettlementOutbox.ts#L168-L181)

## 详细组件分析

### Provider工厂与注册表
- 运行时Provider解析：根据Provider ID判断是否为内置运行时Provider，否则返回空
- 工厂创建：通过注册表项创建运行时Provider实例，注入Abort信号
- 流降级策略：注册表定义每Provider的流降级策略，默认严格策略（抛错）

```mermaid
classDiagram
class ProviderRegistry {
+createProviderRegistry(entries)
+listRuntimeProviders()
+isRuntimeProvider(value)
+resolveProviderRegistryItem(id)
}
class ProviderFactory {
+resolveRuntimeProvider(providerId)
+createRuntimeProvider(runtimeProvider, config, signalProvider)
+resolveRuntimeProviderStreamFallbackPolicy(runtimeProvider)
}
ProviderRegistry <.. ProviderFactory : "解析/创建"
```

**图表来源**
- [src/preload/ai/core/providerRegistry.ts:93-104](file://src/preload/ai/core/providerRegistry.ts#L93-L104)
- [src/preload/ai/core/providerRegistry.ts:272-275](file://src/preload/ai/core/providerRegistry.ts#L272-L275)
- [src/preload/ai/core/aiProviderFactory.ts:11-32](file://src/preload/ai/core/aiProviderFactory.ts#L11-L32)

**章节来源**
- [src/preload/ai/core/aiProviderFactory.ts:20-32](file://src/preload/ai/core/aiProviderFactory.ts#L20-L32)
- [src/preload/ai/core/providerRegistry.ts:272-275](file://src/preload/ai/core/providerRegistry.ts#L272-L275)

### 请求生命周期与执行编排
- 输入归一化与任务元解析：将字符串或结构化输入统一为规范化对象，解析scope/group/task等元信息
- 控制面预留：在执行前进行用量预留，失败则进入阶段化错误处理
- Provider调用：按选择的Provider与URL/模型发起调用
- 成功终局：记录用量、完成令牌遥测、上报结算
- 失败处理：按阶段（选择/控制面/Provider调用）映射错误，必要时取消请求并清理状态

```mermaid
flowchart TD
Start(["开始"]) --> Normalize["输入归一化"]
Normalize --> ResolveMeta["解析任务元信息"]
ResolveMeta --> FlushSettle["刷新待结算报告"]
FlushSettle --> Select["选择Provider与目标URL/模型"]
Select --> BuildCtx["构建请求上下文(envelope/tokenTelemetry)"]
BuildCtx --> Telemetry["创建执行遥测"]
Telemetry --> Reserve["控制面预留(用量)"]
Reserve --> Call["Provider调用"]
Call --> Success{"成功?"}
Success --> |是| Finalize["成功终局(用量/遥测/结算)"]
Success --> |否| Fail["阶段化错误处理(选择/控制面/调用)"]
Finalize --> Cleanup["清理请求状态"]
Fail --> Cleanup
Cleanup --> End(["结束"])
```

**图表来源**
- [src/preload/ai/request/aiGenerateAnswerExecution.ts:49-164](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L49-L164)
- [src/preload/ai/request/aiGenerateAnswerExecutionCore.ts:67-149](file://src/preload/ai/request/aiGenerateAnswerExecutionCore.ts#L67-L149)
- [src/preload/ai/request/aiRequestLifecycle.ts:32-70](file://src/preload/ai/request/aiRequestLifecycle.ts#L32-L70)

**章节来源**
- [src/preload/ai/request/aiGenerateAnswerExecution.ts:43-165](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L43-L165)
- [src/preload/ai/request/aiGenerateAnswerExecutionCore.ts:46-149](file://src/preload/ai/request/aiGenerateAnswerExecutionCore.ts#L46-L149)
- [src/preload/ai/request/aiRequestLifecycle.ts:32-70](file://src/preload/ai/request/aiRequestLifecycle.ts#L32-L70)

### 流式响应处理
- 会话封装：以Promise为基础，将Provider流事件包装为统一的流事件（delta/done/error/fallback）
- 取消与订阅：支持硬取消（用户中断），支持unsubscribe解除事件绑定
- 错误归一化：将底层错误转换为统一的流错误结构，携带可重试标记

```mermaid
sequenceDiagram
participant S as "流会话(createAiStreamSession)"
participant G as "generate(执行器)"
participant E as "onEvent(事件回调)"
S->>G : 传入输入与事件回调
G-->>S : 事件发射(delta/done/error/fallback)
S->>E : 分发事件
E-->>S : 用户取消/退订
S->>G : 触发硬取消(用户中断)
```

**图表来源**
- [src/preload/ai/stream/aiStreamSession.ts:25-64](file://src/preload/ai/stream/aiStreamSession.ts#L25-L64)
- [src/preload/ai/stream/aiStreamSession.ts:77-117](file://src/preload/ai/stream/aiStreamSession.ts#L77-L117)

**章节来源**
- [src/preload/ai/stream/aiStreamSession.ts:25-117](file://src/preload/ai/stream/aiStreamSession.ts#L25-L117)

### 使用量结算系统
- 一次性上报：尝试一次结算上报，成功则返回成功；失败则根据错误码决定是否入队重试
- 出站队列：内存队列+持久化，支持挂起/重试计数、所有者用户过滤、状态监听
- 调度器：提供刷新待结算报告的能力，确保应用退出前完成重试

```mermaid
flowchart TD
A["reportUsageSettle"] --> B{"上报成功?"}
B --> |是| C["返回成功(ok=true,deferred=false)"]
B --> |否| D{"错误码=retryable?"}
D --> |是| E["requeueUsageSettlement(入队)"]
E --> F["返回deferred(true)"]
D --> |否| G["返回error(fatal/retryable)"]
```

**图表来源**
- [src/preload/ai/usage/aiUsageSettle.ts:22-43](file://src/preload/ai/usage/aiUsageSettle.ts#L22-L43)
- [src/preload/ai/usage/aiUsageSettlementOutbox.ts:168-181](file://src/preload/ai/usage/aiUsageSettlementOutbox.ts#L168-L181)

**章节来源**
- [src/preload/ai/usage/aiUsageSettle.ts:22-43](file://src/preload/ai/usage/aiUsageSettle.ts#L22-L43)
- [src/preload/ai/usage/aiUsageSettlementOutbox.ts:126-157](file://src/preload/ai/usage/aiUsageSettlementOutbox.ts#L126-L157)

### 出站上报（Provider直连后）
- 构建上报载荷：包含用量意图ID、Provider标识、操作、摘要、Provider请求ID、完成原因、证据等级与用量
- 错误分类：根据HTTP状态与后端错误码区分致命与可重试；Abort/网络错误统一为可重试
- 超时控制：基于配置的超时时间Abort请求

**章节来源**
- [src/preload/ai/egress/aiEgressReport.ts:113-181](file://src/preload/ai/egress/aiEgressReport.ts#L113-L181)

### 类型与配置
- 共享类型：定义消息角色、任务类型、输入输出结构、流事件、令牌遥测、用量等
- 运行时配置：Provider运行时配置键值对，支持按运行时Provider ID映射

**章节来源**
- [src/lib/ai/types.ts:39-212](file://src/lib/ai/types.ts#L39-L212)
- [src/shared/ai/types.ts:17-32](file://src/shared/ai/types.ts#L17-L32)

## 依赖关系分析
- aiAPI.ts依赖运行时API、校验API、请求管理器、令牌遥测与使用量结算出站
- 执行器依赖注册表解析Provider、请求管理器管理作用域与取消、结算与出站上报
- 注册表与工厂解耦Provider实现细节，便于扩展新Provider
- 使用量结算与出站队列解耦上报逻辑与持久化，支持离线重试

```mermaid
graph LR
API["aiAPI.ts"] --> RTAPI["运行时API"]
API --> VAL["校验API"]
API --> REQ["请求执行器"]
API --> STR["流会话"]
API --> USE["使用量结算"]
REQ --> REG["注册表/工厂"]
REQ --> LIFE["请求生命周期"]
REQ --> EGR["出站上报"]
USE --> OUT["出站队列"]
```

**图表来源**
- [src/preload/ai/aiAPI.ts:38-102](file://src/preload/ai/aiAPI.ts#L38-L102)
- [src/preload/ai/request/aiGenerateAnswerExecution.ts:43-64](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L43-L64)
- [src/preload/ai/core/providerRegistry.ts:272-275](file://src/preload/ai/core/providerRegistry.ts#L272-L275)
- [src/preload/ai/usage/aiUsageSettlementOutbox.ts:126-157](file://src/preload/ai/usage/aiUsageSettlementOutbox.ts#L126-L157)

**章节来源**
- [src/preload/ai/aiAPI.ts:38-102](file://src/preload/ai/aiAPI.ts#L38-L102)
- [src/preload/ai/request/aiGenerateAnswerExecution.ts:43-64](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L43-L64)

## 性能考量
- 请求作用域与取消：通过请求管理器按scopeKey管理AbortController，支持“覆盖”或“并行”取消策略，避免竞态与资源泄漏
- 令牌遥测与流事件：在执行器与遥测中同步追踪估算与实际用量，减少二次计算成本
- 结算重试：对可重试错误入队重试，避免阻塞主线程；批量刷新待结算报告，降低频繁IO
- 超时与Abort：统一使用AbortController与超时定时器，防止长时间挂起
- 流降级策略：默认严格策略，可在注册表中为特定Provider定制降级行为，平衡稳定性与体验

[本节为通用指导，不直接分析具体文件]

## 故障排除指南
- 结算失败排查
  - 检查错误码：是否为可重试（如限流、服务端错误）或致命（会话无效、凭证问题）
  - 查看队列状态：使用状态快照与订阅监听确认待结算数量与重试状态
  - 确认持久化：确保出站队列已持久化，应用重启后可恢复
- 出站上报失败
  - 核对鉴权头：确认会话令牌有效、设备ID头存在
  - 校验票据/过期：票据失效或过期属于致命错误，需重新获取
- 流式异常
  - 硬取消：用户中断触发硬取消，确保事件回调不再处理
  - 降级事件：流失败时收到降级事件，检查Provider与网络状况
- 请求取消
  - 取消策略：确认当前作用域是否存在未取消的请求，必要时显式取消或等待覆盖

**章节来源**
- [src/preload/ai/usage/aiUsageSettleClient.ts:50-134](file://src/preload/ai/usage/aiUsageSettleClient.ts#L50-L134)
- [src/preload/ai/egress/aiEgressReport.ts:54-87](file://src/preload/ai/egress/aiEgressReport.ts#L54-L87)
- [src/preload/ai/stream/aiStreamSession.ts:40-49](file://src/preload/ai/stream/aiStreamSession.ts#L40-L49)
- [src/preload/ai/request/aiRequestManager.ts:94-113](file://src/preload/ai/request/aiRequestManager.ts#L94-L113)

## 结论
该AI问答服务通过可插拔的Provider架构、清晰的请求生命周期与流式处理机制，实现了稳定的多Provider支持与可靠的使用量结算闭环。工厂与注册表解耦了Provider实现，执行器与遥测保障了可观测性，出站队列与调度器提升了可靠性。结合超时与取消策略，系统在复杂场景下仍能保持良好的用户体验与工程可维护性。

[本节为总结，不直接分析具体文件]

## 附录

### 集成与配置指南
- 外观API创建
  - 通过装配函数创建对外API，传入认证存储、结算存储与预留参数
  - 获取运行时API、校验API与内部请求状态句柄
- Provider注册与选择
  - 通过注册表解析运行时Provider，创建运行时Provider实例
  - 依据任务类型与配置解析请求目标URL与模型
- 请求执行
  - 归一化输入，解析任务元信息，构建请求上下文
  - 执行控制面预留，发起Provider调用，完成结算与遥测
- 流式处理
  - 使用流会话封装生成函数，订阅事件并处理取消
- 使用量结算
  - 上报结算，失败则入队重试；应用退出前刷新待结算报告

**章节来源**
- [src/preload/ai/aiAPI.ts:38-102](file://src/preload/ai/aiAPI.ts#L38-L102)
- [src/preload/ai/core/providerRegistry.ts:272-275](file://src/preload/ai/core/providerRegistry.ts#L272-L275)
- [src/preload/ai/request/aiGenerateAnswerExecution.ts:49-164](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L49-L164)
- [src/preload/ai/stream/aiStreamSession.ts:25-64](file://src/preload/ai/stream/aiStreamSession.ts#L25-L64)
- [src/preload/ai/usage/aiUsageSettle.ts:22-43](file://src/preload/ai/usage/aiUsageSettle.ts#L22-L43)