# AI API接口层

<cite>
**本文引用的文件**
- [aiAPI.ts](file://src/preload/ai/aiAPI.ts)
- [aiRuntimeApi.ts](file://src/preload/ai/aiRuntimeApi.ts)
- [aiValidation.ts](file://src/preload/ai/aiValidation.ts)
- [aiValidationApi.ts](file://src/preload/ai/aiValidationApi.ts)
- [aiGenerateAnswerExecution.ts](file://src/preload/ai/request/aiGenerateAnswerExecution.ts)
- [aiGenerateEmbedding.ts](file://src/preload/ai/request/aiGenerateEmbedding.ts)
- [aiRequestManager.ts](file://src/preload/ai/request/aiRequestManager.ts)
- [aiStreamSession.ts](file://src/preload/ai/stream/aiStreamSession.ts)
- [aiUsageSettlementOutbox.ts](file://src/preload/ai/usage/aiUsageSettlementOutbox.ts)
- [aiErrorMapper.ts](file://src/preload/ai/core/aiErrorMapper.ts)
- [aiProviderFactory.ts](file://src/preload/ai/core/aiProviderFactory.ts)
- [providerValidationRegistry.ts](file://src/preload/ai/core/providerValidationRegistry.ts)
- [types.ts（共享）](file://src/shared/ai/types.ts)
- [types.ts（lib）](file://src/lib/ai/types.ts)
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
本文件面向AI API接口层，系统性阐述preload侧AI能力的统一入口、运行时API实现、参数验证机制与响应格式规范；详述安全认证与计费结算、错误映射策略与异常处理流程；并给出扩展点设计、插件化架构与版本兼容性管理建议。文档同时提供API使用示例路径、最佳实践与性能优化建议，帮助开发者在渲染层以一致方式调用多提供商AI服务。

## 项目结构
AI API接口层位于preload层，围绕“统一入口 + 运行时执行 + 流式会话 + 计费结算 + 参数验证”五大子域构建，采用“薄入口、强组合”的设计：入口文件仅负责装配与导出，具体逻辑由专用facade与模块组合而成，确保对外API稳定、内部可演进。

```mermaid
graph TB
subgraph "preload/ai"
A["aiAPI.ts<br/>统一入口装配"]
B["aiRuntimeApi.ts<br/>运行时API门面"]
C["aiValidationApi.ts<br/>验证门面"]
D["request/*<br/>请求执行与生命周期"]
E["stream/*<br/>流式会话封装"]
F["usage/*<br/>计费结算与持久化"]
G["core/*<br/>错误映射与注册表"]
end
subgraph "lib/shared"
L["lib/ai/types.ts<br/>跨层类型"]
S["shared/ai/types.ts<br/>提供商标识与配置"]
end
A --> B
A --> C
B --> D
B --> E
B --> F
C --> G
D --> L
C --> L
B --> L
A --> L
A --> S
```

图表来源
- [aiAPI.ts:1-103](file://src/preload/ai/aiAPI.ts#L1-L103)
- [aiRuntimeApi.ts:1-185](file://src/preload/ai/aiRuntimeApi.ts#L1-L185)
- [aiValidationApi.ts:1-171](file://src/preload/ai/aiValidationApi.ts#L1-L171)
- [aiGenerateAnswerExecution.ts:1-202](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L1-L202)
- [aiStreamSession.ts:1-117](file://src/preload/ai/stream/aiStreamSession.ts#L1-L117)
- [aiUsageSettlementOutbox.ts:1-313](file://src/preload/ai/usage/aiUsageSettlementOutbox.ts#L1-L313)
- [aiErrorMapper.ts:1-107](file://src/preload/ai/core/aiErrorMapper.ts#L1-L107)
- [types.ts（lib）:1-212](file://src/lib/ai/types.ts#L1-L212)
- [types.ts（共享）:1-33](file://src/shared/ai/types.ts#L1-L33)

章节来源
- [aiAPI.ts:1-103](file://src/preload/ai/aiAPI.ts#L1-L103)
- [types.ts（lib）:1-212](file://src/lib/ai/types.ts#L1-L212)
- [types.ts（共享）:1-33](file://src/shared/ai/types.ts#L1-L33)

## 核心组件
- 统一入口与装配
  - 入口文件负责创建运行时API门面、验证API门面、请求状态与遥测存储，并将二者合并导出，形成稳定的对外API表面。
- 运行时API门面
  - 暴露生成答案、生成原始结果、生成嵌入、启动流式会话、取消请求、订阅计费结算状态、订阅令牌遥测等能力。
- 请求执行与生命周期
  - 负责输入归一化、任务选择、请求上下文构建、遥测、核心执行、失败处理与清理。
- 流式会话
  - 将Promise式执行包装为可取消的流式会话，屏蔽底层差异，向上游提供统一事件模型。
- 计费结算与持久化
  - 提供内存队列+持久化存储的“出站箱”模式，支持延迟上报、重试、恢复与监听。
- 参数验证
  - 提供按提供商的模型列表拉取、单模型校验、错误映射与日志记录。
- 错误映射与注册表
  - 针对不同提供商的HTTP状态与错误特征进行标准化映射，保证上层一致的错误语义。

章节来源
- [aiAPI.ts:35-102](file://src/preload/ai/aiAPI.ts#L35-L102)
- [aiRuntimeApi.ts:78-184](file://src/preload/ai/aiRuntimeApi.ts#L78-L184)
- [aiGenerateAnswerExecution.ts:43-165](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L43-L165)
- [aiStreamSession.ts:25-116](file://src/preload/ai/stream/aiStreamSession.ts#L25-L116)
- [aiUsageSettlementOutbox.ts:126-313](file://src/preload/ai/usage/aiUsageSettlementOutbox.ts#L126-L313)
- [aiValidation.ts:36-128](file://src/preload/ai/aiValidation.ts#L36-L128)
- [aiErrorMapper.ts:25-107](file://src/preload/ai/core/aiErrorMapper.ts#L25-L107)

## 架构总览
下图展示从渲染层到预加载层再到提供商的调用链路与关键节点。

```mermaid
sequenceDiagram
participant Renderer as "渲染层"
participant API as "aiAPI.ts"
participant Runtime as "aiRuntimeApi.ts"
participant Exec as "aiGenerateAnswerExecution.ts"
participant ReqMgr as "aiRequestManager.ts"
participant Stream as "aiStreamSession.ts"
participant Usage as "aiUsageSettlementOutbox.ts"
Renderer->>API : 创建AI API实例
API->>Runtime : 组装运行时API
API->>Exec : 组装生成答案内部执行器
API->>Usage : 初始化计费出站箱
Renderer->>Runtime : generateAnswer / startGenerateAnswerStream
Runtime->>ReqMgr : 准备作用域与AbortController
Runtime->>Exec : 执行请求含遥测、选择提供商
Exec-->>Runtime : 返回答案或流事件
Runtime->>Stream : 包装为可取消的流会话
Runtime-->>Renderer : 事件回调/会话句柄
Runtime->>Usage : 上报结算异步/延迟
```

图表来源
- [aiAPI.ts:38-101](file://src/preload/ai/aiAPI.ts#L38-L101)
- [aiRuntimeApi.ts:127-153](file://src/preload/ai/aiRuntimeApi.ts#L127-L153)
- [aiGenerateAnswerExecution.ts:49-164](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L49-L164)
- [aiRequestManager.ts:46-124](file://src/preload/ai/request/aiRequestManager.ts#L46-L124)
- [aiStreamSession.ts:25-64](file://src/preload/ai/stream/aiStreamSession.ts#L25-L64)
- [aiUsageSettlementOutbox.ts:168-215](file://src/preload/ai/usage/aiUsageSettlementOutbox.ts#L168-L215)

## 详细组件分析

### 统一入口与装配（aiAPI.ts）
- 职责
  - 组装运行时API门面与验证API门面，注入认证、计费结算、请求状态与令牌遥测。
  - 对外暴露稳定API，隐藏内部模块拆分细节。
- 关键点
  - 请求状态与最新作用域键管理。
  - 令牌遥测存储与订阅。
  - 计费出站箱初始化与状态订阅。
  - 将运行时与验证API合并导出。

章节来源
- [aiAPI.ts:35-102](file://src/preload/ai/aiAPI.ts#L35-L102)

### 运行时API门面（aiRuntimeApi.ts）
- 职责
  - 暴露生成答案、生成原始结果、生成嵌入、启动流式会话、取消请求、订阅计费与遥测。
- 关键点
  - 作用域键解析与请求取消策略。
  - 事件类型区分：答案流事件与提供商结果流事件。
  - 流会话包装：统一错误归一化与硬取消模式。

```mermaid
classDiagram
class AiRuntimeApi {
+generateAnswer(input) AiAnswer
+generateAnswerResult(input) AiProviderResult
+generateEmbedding(input) GenerateEmbeddingResult
+startGenerateAnswerStream(input, onEvent) AiAnswerStreamSession
+startGenerateAnswerResultStream(input, onEvent) AiProviderResultStreamSession
+cancelGenerateAnswer(reason, options) void
+getUsageSettlementState() Snapshot
+onUsageSettlementStateChange(fn) Unsubscribe
+getTokenTelemetryState(filter) Snapshot
+onTokenTelemetryStateChange(fn, filter) Unsubscribe
}
```

图表来源
- [aiRuntimeApi.ts:78-184](file://src/preload/ai/aiRuntimeApi.ts#L78-L184)

章节来源
- [aiRuntimeApi.ts:78-184](file://src/preload/ai/aiRuntimeApi.ts#L78-L184)

### 请求执行与生命周期（aiGenerateAnswerExecution.ts）
- 职责
  - 输入归一化、任务类型解析、请求上下文构建、提供商选择、遥测、核心执行、失败处理与清理。
- 关键点
  - 使用请求管理器维护作用域与AbortController。
  - 在执行前刷新待结算报告，避免资源不足导致的阻塞。
  - 失败路径通过遥测丢弃与失败处理模块统一收敛。

```mermaid
flowchart TD
Start(["开始"]) --> Normalize["输入归一化"]
Normalize --> Resolve["解析任务元数据"]
Resolve --> Select["选择提供商与URL/模型"]
Select --> BuildCtx["构建请求上下文与遥测"]
BuildCtx --> Reserve["预留用量/鉴权"]
Reserve --> Core["核心执行"]
Core --> Ok{"成功?"}
Ok --> |是| Return["返回结果"]
Ok --> |否| Fail["失败处理与遥测丢弃"]
Fail --> Cleanup["清理请求上下文"]
Return --> Cleanup
Cleanup --> End(["结束"])
```

图表来源
- [aiGenerateAnswerExecution.ts:49-164](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L49-L164)

章节来源
- [aiGenerateAnswerExecution.ts:43-165](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L43-L165)

### 流式会话（aiStreamSession.ts）
- 职责
  - 将Promise式生成函数包装为可取消的流会话，屏蔽底层差异。
- 关键点
  - 统一事件模型：delta/fallback/done/error。
  - 硬取消模式，确保上游能立即中断。

章节来源
- [aiStreamSession.ts:25-116](file://src/preload/ai/stream/aiStreamSession.ts#L25-L116)

### 计费结算与持久化（aiUsageSettlementOutbox.ts）
- 职责
  - 内存队列+持久化存储的“出站箱”，支持延迟上报、重试、恢复与监听。
- 关键点
  - 队列项包含尝试次数、状态（pending/reconcile_pending）、首次入队时间等。
  - 支持按用户维度过滤与订阅状态变化。
  - 提供入队、出队、重入队、标记“等待对账”等操作。

章节来源
- [aiUsageSettlementOutbox.ts:126-313](file://src/preload/ai/usage/aiUsageSettlementOutbox.ts#L126-L313)

### 参数验证（aiValidation.ts 与 aiValidationApi.ts）
- 职责
  - 提供商配置验证：拉取模型列表、校验单个模型是否可用、错误映射与日志记录。
- 关键点
  - 验证策略抽象：端点路径、头部构造、模型解析、是否需要API Key等。
  - 门面层根据提供商ID解析适配器，统一对外接口。

```mermaid
sequenceDiagram
participant UI as "渲染层"
participant VA as "aiValidationApi.ts"
participant Reg as "providerValidationRegistry.ts"
participant Core as "aiValidation.ts"
UI->>VA : validateProvider / listProviderModels / validateProviderModel
VA->>Reg : 解析验证适配器
Reg-->>VA : 返回适配器
VA->>Core : 调用具体验证策略
Core-->>VA : 返回验证结果
VA-->>UI : 返回标准化结果
```

图表来源
- [aiValidationApi.ts:93-170](file://src/preload/ai/aiValidationApi.ts#L93-L170)
- [providerValidationRegistry.ts:1-16](file://src/preload/ai/core/providerValidationRegistry.ts#L1-L16)
- [aiValidation.ts:36-128](file://src/preload/ai/aiValidation.ts#L36-L128)

章节来源
- [aiValidationApi.ts:93-170](file://src/preload/ai/aiValidationApi.ts#L93-L170)
- [aiValidation.ts:36-128](file://src/preload/ai/aiValidation.ts#L36-L128)

### 错误映射与提供商工厂（aiErrorMapper.ts 与 aiProviderFactory.ts）
- 职责
  - 不同提供商的HTTP状态与错误特征映射为统一的AppError语义。
  - 提供运行时提供商解析与创建能力。
- 关键点
  - 映射策略覆盖401/403、429、5xx等常见场景。
  - 工厂支持运行时提供商ID解析与回退策略。

章节来源
- [aiErrorMapper.ts:25-107](file://src/preload/ai/core/aiErrorMapper.ts#L25-L107)
- [aiProviderFactory.ts:11-33](file://src/preload/ai/core/aiProviderFactory.ts#L11-L33)

### 类型体系（lib/ai/types.ts 与 shared/ai/types.ts）
- 职责
  - 定义跨层的AI消息、任务类型、输入输出、流事件、令牌遥测、提供商配置等类型。
- 关键点
  - 结构化问题输入、标准化答案格式、流事件联合类型、取消原因与策略等。

章节来源
- [types.ts（lib）:1-212](file://src/lib/ai/types.ts#L1-L212)
- [types.ts（共享）:1-33](file://src/shared/ai/types.ts#L1-L33)

## 依赖关系分析
- 组件耦合
  - aiAPI.ts作为装配中心，低耦合地组合运行时API与验证API。
  - 运行时API依赖请求管理器、流会话与计费出站箱，保持高内聚。
  - 验证API依赖提供商注册表与验证策略，便于扩展新提供商。
- 外部依赖
  - fetch用于提供商调用与模型列表拉取。
  - Electron渲染/主进程IPC桥接（在更高层），此处聚焦preload API。

```mermaid
graph LR
aiAPI["aiAPI.ts"] --> runtime["aiRuntimeApi.ts"]
aiAPI --> validation["aiValidationApi.ts"]
runtime --> exec["aiGenerateAnswerExecution.ts"]
runtime --> reqmgr["aiRequestManager.ts"]
runtime --> stream["aiStreamSession.ts"]
runtime --> usage["aiUsageSettlementOutbox.ts"]
validation --> reg["providerValidationRegistry.ts"]
exec --> types["lib/ai/types.ts"]
runtime --> types
validation --> types
aiAPI --> types
aiAPI --> shared["shared/ai/types.ts"]
```

图表来源
- [aiAPI.ts:1-103](file://src/preload/ai/aiAPI.ts#L1-L103)
- [aiRuntimeApi.ts:1-185](file://src/preload/ai/aiRuntimeApi.ts#L1-L185)
- [aiValidationApi.ts:1-171](file://src/preload/ai/aiValidationApi.ts#L1-L171)
- [aiGenerateAnswerExecution.ts:1-202](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L1-L202)
- [aiRequestManager.ts:1-126](file://src/preload/ai/request/aiRequestManager.ts#L1-L126)
- [aiStreamSession.ts:1-117](file://src/preload/ai/stream/aiStreamSession.ts#L1-L117)
- [aiUsageSettlementOutbox.ts:1-313](file://src/preload/ai/usage/aiUsageSettlementOutbox.ts#L1-L313)
- [providerValidationRegistry.ts:1-16](file://src/preload/ai/core/providerValidationRegistry.ts#L1-L16)
- [types.ts（lib）:1-212](file://src/lib/ai/types.ts#L1-L212)
- [types.ts（共享）:1-33](file://src/shared/ai/types.ts#L1-L33)

## 性能考量
- 并发与取消
  - 使用作用域键与AbortController实现“超集替换/并行”两种取消策略，避免竞态与资源浪费。
- 流式降级
  - 流失败时自动降级为一次性结果，减少重试成本与复杂度。
- 遥测与估算
  - 令牌遥测支持“估算/提供商用量/仅总计”多种来源，兼顾准确性与性能。
- 延迟结算
  - 计费出站箱异步上报，降低请求路径开销，提升吞吐。

章节来源
- [aiRequestManager.ts:46-124](file://src/preload/ai/request/aiRequestManager.ts#L46-L124)
- [aiStreamSession.ts:25-64](file://src/preload/ai/stream/aiStreamSession.ts#L25-L64)
- [aiGenerateEmbedding.ts:38-43](file://src/preload/ai/request/aiGenerateEmbedding.ts#L38-L43)
- [aiUsageSettlementOutbox.ts:168-215](file://src/preload/ai/usage/aiUsageSettlementOutbox.ts#L168-L215)

## 故障排查指南
- 常见错误分类
  - 未配置提供商：401/403映射为“提供商未配置”，需检查配置与API Key。
  - 限流/服务端错误：429/5xx映射为“可重试”，建议指数退避。
  - 用户取消：AbortError映射为“可重试且已取消”，属于预期行为。
- 日志与追踪
  - 验证流程与执行流程均记录结构化日志，包含提供商ID、操作类型、错误码与模型数量等。
- 排查步骤
  - 使用验证API确认模型列表与单模型可用性。
  - 检查计费出站箱状态与监听回调，确认结算是否被延迟或重试。
  - 观察流事件中的fallback与error，定位降级与异常根因。

章节来源
- [aiErrorMapper.ts:25-107](file://src/preload/ai/core/aiErrorMapper.ts#L25-L107)
- [aiValidationApi.ts:36-64](file://src/preload/ai/aiValidationApi.ts#L36-L64)
- [aiGenerateAnswerExecution.ts:141-158](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L141-L158)
- [aiUsageSettlementOutbox.ts:119-124](file://src/preload/ai/usage/aiUsageSettlementOutbox.ts#L119-L124)

## 结论
AI API接口层通过“薄入口、强组合”的架构，实现了跨提供商的一致调用体验：统一的输入/输出契约、标准化的流事件模型、完善的错误映射与验证机制、以及可扩展的提供商注册表。配合流式降级、令牌遥测与计费出站箱，既保障了用户体验，又提供了可观测与可治理的能力。建议在渲染层以结构化输入为主，充分利用流式会话与作用域取消，结合验证API与遥测订阅，构建稳健的AI应用。

## 附录

### API使用示例（路径指引）
- 创建AI API实例
  - [aiAPI.ts:38-101](file://src/preload/ai/aiAPI.ts#L38-L101)
- 生成答案（Promise）
  - [aiRuntimeApi.ts:127-131](file://src/preload/ai/aiRuntimeApi.ts#L127-L131)
- 启动流式会话
  - [aiRuntimeApi.ts:136-153](file://src/preload/ai/aiRuntimeApi.ts#L136-L153)
- 取消请求
  - [aiRuntimeApi.ts:88-108](file://src/preload/ai/aiRuntimeApi.ts#L88-L108)
- 生成嵌入
  - [aiRuntimeApi.ts:132-135](file://src/preload/ai/aiRuntimeApi.ts#L132-L135)
- 订阅计费结算状态
  - [aiRuntimeApi.ts:173-174](file://src/preload/ai/aiRuntimeApi.ts#L173-L174)
- 订阅令牌遥测
  - [aiRuntimeApi.ts:177-182](file://src/preload/ai/aiRuntimeApi.ts#L177-L182)
- 验证提供商
  - [aiValidationApi.ts:94-112](file://src/preload/ai/aiValidationApi.ts#L94-L112)
- 列出模型
  - [aiValidationApi.ts:113-141](file://src/preload/ai/aiValidationApi.ts#L113-L141)
- 校验单模型
  - [aiValidationApi.ts:142-169](file://src/preload/ai/aiValidationApi.ts#L142-L169)

### 最佳实践
- 输入规范化
  - 优先使用结构化问题输入，包含systemPrompt、messages与context，便于复用与缓存。
- 流式优先
  - 默认使用流式会话，遇到网络波动自动降级，提升交互体验。
- 作用域与取消
  - 为高频交互设置明确的作用域键，必要时启用“超集替换”策略，避免竞态。
- 遥测与日志
  - 订阅令牌遥测与结算状态，结合日志定位性能瓶颈与错误根因。
- 验证前置
  - 在设置页或启动阶段调用验证API，提前发现配置问题。

### 版本兼容与扩展
- 扩展点
  - 提供商验证适配器注册表开放，新增提供商只需实现适配器并注册。
  - 运行时提供商工厂支持运行时ID解析与回退策略。
- 兼容性
  - 类型系统采用开放字符串联合，允许未来提供商ID无需修改共享类型。
  - 响应契约支持“结构化答案/原始结果”，便于平滑迁移。

章节来源
- [providerValidationRegistry.ts:8-16](file://src/preload/ai/core/providerValidationRegistry.ts#L8-L16)
- [aiProviderFactory.ts:11-33](file://src/preload/ai/core/aiProviderFactory.ts#L11-L33)
- [types.ts（共享）:7-33](file://src/shared/ai/types.ts#L7-L33)
- [types.ts（lib）:55-60](file://src/lib/ai/types.ts#L55-L60)