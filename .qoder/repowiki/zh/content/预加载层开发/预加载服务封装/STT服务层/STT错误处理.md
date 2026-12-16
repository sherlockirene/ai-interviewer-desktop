# STT错误处理

<cite>
**本文引用的文件**
- [errorMapper.ts](file://src/preload/stt/errors/errorMapper.ts)
- [appError.ts](file://src/shared/appError.ts)
- [types.ts](file://src/shared/stt/types.ts)
- [InterviewErrorMapper.ts](file://src/renderer/application/mapping/InterviewErrorMapper.ts)
- [sttErrorHandler.ts](file://src/renderer/application/flows/stt/sttErrorHandler.ts)
- [sttFallbackStrategy.ts](file://src/renderer/application/flows/stt/sttFallbackStrategy.ts)
- [sttFlowErrors.ts](file://src/renderer/application/flows/stt/sttFlowErrors.ts)
- [sttErrorMapper.test.ts](file://src/preload/stt/errors/__test__/sttErrorMapper.test.ts)
- [sttErrorHandler.test.ts](file://src/renderer/application/flows/__test__/sttErrorHandler.test.ts)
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
本文件系统性梳理并说明 STT（语音转文本）错误处理模块的设计与实现，重点覆盖：
- 错误映射器的设计架构与错误分类机制
- 各类 STT 错误的识别规则、错误码定义与错误信息格式化
- 错误处理策略选择、重试机制与降级方案
- 错误日志记录、错误传播与用户体验优化策略
- 最佳实践、调试技巧与故障排除指南
- 错误处理的完整实现代码路径与自定义错误类型扩展指导

## 项目结构
STT 错误处理涉及三层：
- 预加载层（preload）：对底层捕获与外部服务返回的错误进行归一化与初步分类
- 共享层（shared）：定义应用级错误码与 STT 事件/错误数据结构
- 渲染层（renderer）：将技术错误映射为产品状态，执行通知、停止会话、降级策略等

```mermaid
graph TB
subgraph "预加载层(preload)"
PM["预加载错误映射器<br/>mapOpenAiError/mapCaptureError"]
end
subgraph "共享层(shared)"
AE["应用错误码 AppErrorCode"]
STT_TYPES["STT 类型与事件定义<br/>SttStreamingError/SttStreamingEvent"]
end
subgraph "渲染层(renderer)"
IH["错误解析 parseSttFlowError"]
EH["错误处理器 SttErrorHandler"]
EM["产品状态映射 InterviewErrorMapper"]
FS["降级策略 SttFallbackStrategy"]
end
PM --> AE
PM --> STT_TYPES
IH --> EH
EH --> EM
EH --> FS
FS --> EH
```

图表来源
- [errorMapper.ts:1-144](file://src/preload/stt/errors/errorMapper.ts#L1-L144)
- [appError.ts:1-35](file://src/shared/appError.ts#L1-L35)
- [types.ts:132-158](file://src/shared/stt/types.ts#L132-L158)
- [sttFlowErrors.ts:1-25](file://src/renderer/application/flows/stt/sttFlowErrors.ts#L1-L25)
- [sttErrorHandler.ts:1-189](file://src/renderer/application/flows/stt/sttErrorHandler.ts#L1-L189)
- [InterviewErrorMapper.ts:1-37](file://src/renderer/application/mapping/InterviewErrorMapper.ts#L1-L37)
- [sttFallbackStrategy.ts:1-260](file://src/renderer/application/flows/stt/sttFallbackStrategy.ts#L1-L260)

章节来源
- [errorMapper.ts:1-144](file://src/preload/stt/errors/errorMapper.ts#L1-L144)
- [appError.ts:1-35](file://src/shared/appError.ts#L1-L35)
- [types.ts:132-158](file://src/shared/stt/types.ts#L132-L158)
- [sttFlowErrors.ts:1-25](file://src/renderer/application/flows/stt/sttFlowErrors.ts#L1-L25)
- [sttErrorHandler.ts:1-189](file://src/renderer/application/flows/stt/sttErrorHandler.ts#L1-L189)
- [InterviewErrorMapper.ts:1-37](file://src/renderer/application/mapping/InterviewErrorMapper.ts#L1-L37)
- [sttFallbackStrategy.ts:1-260](file://src/renderer/application/flows/stt/sttFallbackStrategy.ts#L1-L260)

## 核心组件
- 应用错误码与结构
  - 应用级错误码集合用于 UI 展示与产品状态映射
  - 错误结构支持 code/reason/message/限流相关字段
- 预加载错误映射器
  - OpenAI 错误映射：根据 HTTP 状态与错误对象字段进行分类
  - 捕获错误映射：针对浏览器/桌面捕获场景，依据 DOMException 名称与消息关键字进行分类
- 渲染层错误解析与处理
  - 统一解析错误为 {code, reason, message}
  - 错误处理器负责日志、通知、停止会话、降级策略与产品状态映射
- 降级策略
  - 在 macOS x64 且原生语音权限被拒绝时，自动尝试切换到服务端 STT 提供商
- 产品状态映射
  - 将应用错误码映射为 UI 可读的产品状态

章节来源
- [appError.ts:6-34](file://src/shared/appError.ts#L6-L34)
- [errorMapper.ts:15-35](file://src/preload/stt/errors/errorMapper.ts#L15-L35)
- [errorMapper.ts:37-143](file://src/preload/stt/errors/errorMapper.ts#L37-L143)
- [sttFlowErrors.ts:3-24](file://src/renderer/application/flows/stt/sttFlowErrors.ts#L3-L24)
- [sttErrorHandler.ts:37-55](file://src/renderer/application/flows/stt/sttErrorHandler.ts#L37-L55)
- [sttErrorHandler.ts:99-187](file://src/renderer/application/flows/stt/sttErrorHandler.ts#L99-L187)
- [sttFallbackStrategy.ts:165-258](file://src/renderer/application/flows/stt/sttFallbackStrategy.ts#L165-L258)
- [InterviewErrorMapper.ts:5-34](file://src/renderer/application/mapping/InterviewErrorMapper.ts#L5-L34)

## 架构总览
下图展示 STT 错误从底层到 UI 的传播路径与处理节点。

```mermaid
sequenceDiagram
participant Provider as "STT 提供商"
participant Preload as "预加载错误映射器"
participant Renderer as "渲染层错误解析"
participant Handler as "错误处理器"
participant Fallback as "降级策略"
participant UI as "产品状态映射/UI"
Provider-->>Preload : "原始错误(含HTTP状态/捕获异常)"
Preload-->>Renderer : "AppError 或标准化错误"
Renderer->>Handler : "parseSttFlowError(error)"
Handler->>Handler : "日志记录/判断是否可降级"
alt "可降级(如macOS x64权限问题)"
Handler->>Fallback : "tryFallback(error)"
Fallback-->>Handler : "recovered/handled/not_applicable"
Handler->>UI : "继续监听/提示"
else "标准错误"
Handler->>UI : "通知+停止会话+映射产品状态"
end
```

图表来源
- [errorMapper.ts:15-35](file://src/preload/stt/errors/errorMapper.ts#L15-L35)
- [errorMapper.ts:37-143](file://src/preload/stt/errors/errorMapper.ts#L37-L143)
- [sttFlowErrors.ts:3-24](file://src/renderer/application/flows/stt/sttFlowErrors.ts#L3-L24)
- [sttErrorHandler.ts:114-187](file://src/renderer/application/flows/stt/sttErrorHandler.ts#L114-L187)
- [sttFallbackStrategy.ts:175-258](file://src/renderer/application/flows/stt/sttFallbackStrategy.ts#L175-L258)
- [InterviewErrorMapper.ts:26-34](file://src/renderer/application/mapping/InterviewErrorMapper.ts#L26-L34)

## 详细组件分析

### 预加载错误映射器
- OpenAI 错误映射
  - 若输入已是字符串错误码，则直接视为应用错误码
  - 若为 AbortError，标记为可重试
  - 若存在 status 字段：
    - 401/403：未正确配置提供商
    - 429 或 5xx：可重试
  - 默认兜底为可重试
- 捕获错误映射
  - 优先识别为应用错误码对象
  - 从 Error 对象或字符串/对象中提取 name/message
  - 基于 DOMException 名称与消息关键字进行分类：
    - 权限类：NotAllowedError、SecurityError → 权限不足
    - 设备类：NotFoundError、OverconstrainedError、NotReadableError → 可重试
    - 消息关键字匹配：包含“permission”、“denied”、“no desktop sources”、“capture unavailable”、“could not start”等 → 可重试或权限不足
  - 未知错误统一标记为可重试并携带“capture_unknown”

```mermaid
flowchart TD
Start(["进入 mapCaptureError"]) --> CheckObj["是否为带 code 的对象?"]
CheckObj --> |是| ReturnObj["返回该对象(AppError)"]
CheckObj --> |否| Extract["提取 name/message(含序列化兜底)"]
Extract --> Normalize["大小写归一化"]
Normalize --> Perm{"name=NotAllowedError/SecurityError 或 message 包含 permission/denied?"}
Perm --> |是| Ret1["返回 {code:'permission_denied', reason:'capture_permission_denied'}"]
Perm --> |否| Device{"name=NotFoundError/OverconstrainedError/NotReadableError?"}
Device --> |是| Ret2["返回 {code:'retryable', reason:'...'}"]
Device --> |否| MsgMatch{"message 关键字匹配"}
MsgMatch --> |是| Ret3["返回 {code:'retryable', reason:'capture_...'}"]
MsgMatch --> |否| Ret4["返回 {code:'retryable', reason:'capture_unknown'}"]
```

图表来源
- [errorMapper.ts:37-143](file://src/preload/stt/errors/errorMapper.ts#L37-L143)

章节来源
- [errorMapper.ts:15-35](file://src/preload/stt/errors/errorMapper.ts#L15-L35)
- [errorMapper.ts:37-143](file://src/preload/stt/errors/errorMapper.ts#L37-L143)

### 渲染层错误解析与处理
- 错误解析
  - 支持字符串、对象与嵌套 details 结构，统一抽取 code/reason/message
- 错误处理器
  - 日志记录：记录提供商、模式、错误码与原因
  - 运行时降级评估：当 provider=macos、架构为 x64、错误为 speech 权限拒绝时，触发 tryFallback 回调
  - 空音频特殊处理：仅清空提交状态，不中断监听
  - 标准错误处理：发出通知、映射产品状态、停止监听、取消流式会话、刷新 UI
- 产品状态映射
  - 将应用错误码映射为 UI 可读状态：权限不足、提供商未配置、可重试、致命错误等

```mermaid
classDiagram
class SttErrorHandler {
+deps : SttErrorHandlerDeps
+tryFallback? : (error) => Promise
+handle(error) : Promise~SttErrorHandlerResult~
}
class SttErrorHandlerDeps {
+getSttProviderId()
+getSttSessionMode()
+getRuntimeArch()
+logger
+notificationCenter
+setProductStatusOverride(status)
+setLastAutoTriggeredFinalText(null)
+notify()
+sttController.stopListening()
+cancelStreamingSession()
}
class SttErrorHandlerResult {
+action : "notify_and_continue"|"notify_and_stop"|"stop_only"
+productStatus? : InterviewProductStatus
}
SttErrorHandler --> SttErrorHandlerDeps : "依赖"
SttErrorHandler --> SttErrorHandlerResult : "返回"
```

图表来源
- [sttErrorHandler.ts:10-24](file://src/renderer/application/flows/stt/sttErrorHandler.ts#L10-L24)
- [sttErrorHandler.ts:99-187](file://src/renderer/application/flows/stt/sttErrorHandler.ts#L99-L187)

章节来源
- [sttFlowErrors.ts:3-24](file://src/renderer/application/flows/stt/sttFlowErrors.ts#L3-L24)
- [sttErrorHandler.ts:37-55](file://src/renderer/application/flows/stt/sttErrorHandler.ts#L37-L55)
- [sttErrorHandler.ts:114-187](file://src/renderer/application/flows/stt/sttErrorHandler.ts#L114-L187)
- [InterviewErrorMapper.ts:5-34](file://src/renderer/application/mapping/InterviewErrorMapper.ts#L5-L34)

### 降级策略（macOS x64 自动切换）
- 触发条件
  - 当前提供商为 macOS
  - 运行架构为 x64
  - 错误为权限不足且原因指向 speech 权限被拒绝
- 执行流程
  - 解析候选服务端提供商列表（排除 macOS）
  - 依次尝试启动候选提供商，记录每次尝试的日志
  - 成功则持久化选择并通知用户；若均失败：
    - 若需要登录或未认证，提示登录
    - 否则提示启动失败并引导设置
- 失败回退
  - 将提供商恢复为 macOS，并输出 Exhausted 日志

```mermaid
flowchart TD
S(["开始 tryFallback"]) --> Check1{"provider == 'macos'?"}
Check1 --> |否| NA["返回 not_applicable"]
Check1 --> |是| Check2{"isX64Runtime()?"}
Check2 --> |否| NA
Check2 --> |是| Check3{"permission_denied && reason='speech_permission_denied'?"}
Check3 --> |否| NA
Check3 --> |是| Candidates["解析候选服务端提供商(不含macOS)"]
Candidates --> Loop{"遍历候选提供商"}
Loop --> TryStart["尝试启动 startListening(...)"]
TryStart --> Ok{"成功?"}
Ok --> |是| Persist["持久化选择并通知用户"]
Ok --> |否| Next["记录失败并继续下一个"]
Next --> Loop
Persist --> R1["返回 recovered"]
NA --> R2["返回 not_applicable/handled"]
```

图表来源
- [sttFallbackStrategy.ts:175-258](file://src/renderer/application/flows/stt/sttFallbackStrategy.ts#L175-L258)

章节来源
- [sttFallbackStrategy.ts:47-68](file://src/renderer/application/flows/stt/sttFallbackStrategy.ts#L47-L68)
- [sttFallbackStrategy.ts:165-258](file://src/renderer/application/flows/stt/sttFallbackStrategy.ts#L165-L258)

### 错误码与事件模型
- 应用错误码（AppErrorCode）
  - 权限不足、提供商未配置、无效 AI 结果、可重试、超时、致命错误
- STT 流式错误（SttStreamingError）
  - code: interrupted | provider_error | invalid_audio | unknown
  - message: 错误描述
  - retryable?: 是否可重试
  - appCode?: 映射的应用错误码
- STT 流式事件（SttStreamingEvent）
  - partial/final/error 三类事件，其中 error 包含上述错误结构

章节来源
- [appError.ts:6-34](file://src/shared/appError.ts#L6-L34)
- [types.ts:132-158](file://src/shared/stt/types.ts#L132-L158)

## 依赖关系分析
- 预加载错误映射器依赖共享错误类型，向渲染层输出标准化错误
- 渲染层错误解析与处理依赖产品状态映射与降级策略
- 降级策略依赖配置解析与通知中心，同时回切到错误处理器以完成 UI 更新

```mermaid
graph LR
ERR_PRE["预加载错误映射器"] --> APPERR["AppError/AppErrorCode"]
ERR_PRE --> TYPES["SttStreamingError/SttStreamingEvent"]
PARSER["parseSttFlowError"] --> HANDLER["SttErrorHandler"]
HANDLER --> MAPPER["InterviewErrorMapper"]
HANDLER --> FALLBACK["SttFallbackStrategy"]
FALLBACK --> HANDLER
```

图表来源
- [errorMapper.ts:1-144](file://src/preload/stt/errors/errorMapper.ts#L1-L144)
- [appError.ts:1-35](file://src/shared/appError.ts#L1-L35)
- [types.ts:132-158](file://src/shared/stt/types.ts#L132-L158)
- [sttFlowErrors.ts:1-25](file://src/renderer/application/flows/stt/sttFlowErrors.ts#L1-L25)
- [sttErrorHandler.ts:1-189](file://src/renderer/application/flows/stt/sttErrorHandler.ts#L1-L189)
- [InterviewErrorMapper.ts:1-37](file://src/renderer/application/mapping/InterviewErrorMapper.ts#L1-L37)
- [sttFallbackStrategy.ts:1-260](file://src/renderer/application/flows/stt/sttFallbackStrategy.ts#L1-L260)

章节来源
- [sttErrorHandler.ts:1-189](file://src/renderer/application/flows/stt/sttErrorHandler.ts#L1-L189)
- [sttFallbackStrategy.ts:1-260](file://src/renderer/application/flows/stt/sttFallbackStrategy.ts#L1-L260)

## 性能考量
- 错误映射与解析采用轻量字符串匹配与对象字段访问，复杂度近似 O(1)，对实时性影响极小
- 降级策略在首次失败时进行多次尝试，建议结合指数退避与最大重试次数控制
- 日志记录应避免高频重复，建议使用去重键与 TTL 控制通知频率
- UI 状态更新与会话停止操作需在渲染线程异步执行，避免阻塞主线程

## 故障排除指南
- 常见问题定位
  - 预加载阶段：确认错误是否被正确归一化为 AppError；检查 status/name/message 提取逻辑
  - 渲染阶段：确认 parseSttFlowError 是否正确抽取 code/reason/message；核对产品状态映射
  - 降级阶段：确认 isX64Runtime 与 isSpeechDeniedAtRuntime 判断是否命中；检查候选提供商列表与启动日志
- 单元测试参考
  - 预加载捕获错误映射测试：覆盖权限、无源、不可读、过约束、启动失败与未知错误
  - 渲染错误处理器测试：覆盖权限不足、可重试、日志参数、产品状态映射
- 调试技巧
  - 使用日志键 stt.runtime.error/stt.runtime.fallback.* 追踪错误与降级路径
  - 在本地开启 AUTH_LOG_VERBOSE 观察鉴权相关细节
  - 通过通知中心的去重键与 TTL 验证 UI 表现一致性

章节来源
- [sttErrorMapper.test.ts:1-71](file://src/preload/stt/errors/__test__/sttErrorMapper.test.ts#L1-L71)
- [sttErrorHandler.test.ts:44-86](file://src/renderer/application/flows/__test__/sttErrorHandler.test.ts#L44-L86)

## 结论
本模块通过“预加载归一化—渲染层解析—产品状态映射—降级策略”的分层设计，实现了对 STT 错误的快速识别、稳定传播与优雅降级。OpenAI 与捕获场景的错误映射覆盖了主流异常路径，渲染层的错误处理器与降级策略确保在关键平台（macOS x64）上具备高可用性，配合产品状态映射与通知机制，显著提升了用户体验与可观测性。

## 附录

### 错误处理最佳实践
- 归一化优先：尽量在预加载层完成错误对象标准化，减少渲染层分支
- 明确可重试：对网络抖动与资源受限类错误标记 retryable，并提供合理的重试策略
- 用户感知：对权限类错误给出明确指引；对降级场景主动提示并提供跳转入口
- 可观测性：围绕 stt.runtime.error 与 stt.runtime.fallback.* 记录关键上下文，便于回溯

### 自定义错误类型扩展指导
- 新增应用错误码
  - 在共享层 AppErrorCode 中添加新枚举值
  - 在渲染层产品状态映射中补充对应 UI 状态
- 新增预加载映射规则
  - 在预加载错误映射器中增加新的识别分支，返回标准化 AppError
  - 补充单元测试覆盖新场景
- 新增降级策略
  - 在降级策略中增加触发条件与回退动作
  - 记录日志并通知用户，确保 UI 一致反馈

章节来源
- [appError.ts:6-12](file://src/shared/appError.ts#L6-L12)
- [InterviewErrorMapper.ts:5-12](file://src/renderer/application/mapping/InterviewErrorMapper.ts#L5-L12)
- [errorMapper.ts:15-35](file://src/preload/stt/errors/errorMapper.ts#L15-L35)
- [sttFallbackStrategy.ts:175-258](file://src/renderer/application/flows/stt/sttFallbackStrategy.ts#L175-L258)