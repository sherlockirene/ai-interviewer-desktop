# AI 错误处理

<cite>
**本文档引用的文件**
- [src/shared/appError.ts](file://src/shared/appError.ts)
- [src/preload/ai/core/aiErrorMapper.ts](file://src/preload/ai/core/aiErrorMapper.ts)
- [src/renderer/application/mapping/InterviewErrorMapper.ts](file://src/renderer/application/mapping/InterviewErrorMapper.ts)
- [src/renderer/application/flows/ai/aiErrorNormalizer.ts](file://src/renderer/application/flows/ai/aiErrorNormalizer.ts)
- [src/renderer/application/flows/ai/__test__/aiErrorNormalizer.test.ts](file://src/renderer/application/flows/ai/__test__/aiErrorNormalizer.test.ts)
- [src/renderer/application/domain/notification/mappings/shared/notificationMappings.ts](file://src/renderer/application/domain/notification/mappings/shared/notificationMappings.ts)
- [src/renderer/application/domain/notification/mappings/ai/notificationMappings.ai.ts](file://src/renderer/application/domain/notification/mappings/ai/notificationMappings.ai.ts)
- [src/renderer/application/domain/notification/mappings/shared/notificationMappingCatalog.ts](file://src/renderer/application/domain/notification/mappings/shared/notificationMappingCatalog.ts)
- [src/preload/ai/request/aiGenerateAnswerExecutionFailure.ts](file://src/preload/ai/request/aiGenerateAnswerExecutionFailure.ts)
- [src/preload/ai/request/aiGenerateAnswerFailure.ts](file://src/preload/ai/request/aiGenerateAnswerFailure.ts)
- [src/preload/ai/request/aiRequestHelpers.ts](file://src/preload/ai/request/aiRequestHelpers.ts)
- [src/preload/ai/request/aiGenerateAnswerFinalize.ts](file://src/preload/ai/request/aiGenerateAnswerFinalize.ts)
- [src/preload/ai/request/__test__/aiGenerateAnswerFinalize.test.ts](file://src/preload/ai/request/__test__/aiGenerateAnswerFinalize.test.ts)
- [src/preload/ai/usage/aiUsageSettlementOutbox.ts](file://src/preload/ai/usage/aiUsageSettlementOutbox.ts)
- [src/preload/ai/usage/aiUsageSettleClient.ts](file://src/preload/ai/usage/aiUsageSettleClient.ts)
- [src/preload/utils/formatPreloadError.ts](file://src/preload/utils/formatPreloadError.ts)
- [src/preload/logger.ts](file://src/preload/logger.ts)
- [src/lib/logger/pinoLogger.ts](file://src/lib/logger/pinoLogger.ts)
- [src/lib/logger/Logger.ts](file://src/lib/logger/Logger.ts)
- [src/renderer/features/settings/hooks/validation/provider/validateRunner.ts](file://src/renderer/features/settings/hooks/validation/provider/validateRunner.ts)
- [src/renderer/application/domain/notification/core/NotificationCenter.ts](file://src/renderer/application/domain/notification/core/NotificationCenter.ts)
- [src/renderer/application/domain/notification/mappings/shared/notificationProductStates.ts](file://src/renderer/application/domain/notification/mappings/shared/notificationProductStates.ts)
- [src/lib/ai/providers/ollama/ollamaProvider.io.ts](file://src/lib/ai/providers/ollama/ollamaProvider.io.ts)
</cite>

## 更新摘要
**所做更改**
- 扩展AI错误规范化框架，更好地处理Ollama特定错误条件
- 新增连接被拒、模型未找到、JSON解析错误的专门处理逻辑
- 增强统一空内容验证错误检测机制，支持五种常见错误模式
- 新增全面测试覆盖，确保Ollama错误处理的稳定性
- 更新通知系统，为OLLAMA相关错误提供更长显示时长（10秒）
- 完善Ollama错误映射，支持服务不可达、模型不存在、聊天能力不支持等场景

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构概览](#架构概览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能考虑](#性能考虑)
8. [故障排除指南](#故障排除指南)
9. [结论](#结论)

## 简介

本文件详细分析了 AI 面试应用中的错误处理机制。该系统采用分层架构设计，通过统一的错误模型、标准化的错误映射和通知机制，实现了从底层 AI 服务到用户界面的完整错误处理闭环。

系统的核心特点包括：
- 统一的应用级错误代码定义
- 多层次的错误归一化处理
- 智能的通知映射和用户提示
- 完善的使用量结算错误处理
- 可观测性和调试支持
- **新增** 增强的Ollama错误处理框架，支持连接被拒、模型未找到、JSON解析错误等本地部署场景
- **新增** 统一的空内容验证错误检测机制，支持五种常见空内容错误模式
- **新增** 全面的测试覆盖，确保Ollama错误处理的稳定性和可靠性
- **更新** 通知系统改进对AI错误处理的影响：OLLAMA相关错误通知现在具有更长的显示时长（10秒）

## 项目结构

AI 错误处理系统按照功能和层次进行组织，主要分为以下几个层次：

```mermaid
graph TB
subgraph "共享层"
Shared[共享错误模型<br/>appError.ts]
end
subgraph "预加载层 (Preload)"
Core[核心错误映射<br/>aiErrorMapper.ts]
Request[请求错误处理<br/>aiGenerateAnswerFailure.ts]
Finalize[最终化处理<br/>aiGenerateAnswerFinalize.ts]
Usage[使用量结算<br/>aiUsageSettlementOutbox.ts]
Helpers[辅助工具<br/>formatPreloadError.ts]
Logger[日志系统<br/>preload/logger.ts]
end
subgraph "渲染器层 (Renderer)"
ErrorMap[错误映射<br/>InterviewErrorMapper.ts]
Normalizer[错误归一化<br/>aiErrorNormalizer.ts]
Notification[通知映射<br/>notificationMappings.ts]
Catalog[通知模板<br/>notificationMappingCatalog.ts]
Test[测试覆盖<br/>aiErrorNormalizer.test.ts]
EndTest[空内容验证测试<br/>aiGenerateAnswerFinalize.test.ts]
end
Shared --> Core
Shared --> ErrorMap
Shared --> Normalizer
Core --> Request
Request --> Finalize
ErrorMap --> Notification
Normalizer --> Notification
Finalize --> Notification
Notification --> Catalog
Logger --> Finalize
Test --> Normalizer
EndTest --> Finalize
```

**图表来源**
- [src/shared/appError.ts:1-35](file://src/shared/appError.ts#L1-L35)
- [src/preload/ai/core/aiErrorMapper.ts:1-107](file://src/preload/ai/core/aiErrorMapper.ts#L1-L107)
- [src/renderer/application/mapping/InterviewErrorMapper.ts:1-37](file://src/renderer/application/mapping/InterviewErrorMapper.ts#L1-L37)
- [src/preload/logger.ts:1-21](file://src/preload/logger.ts#L1-L21)
- [src/renderer/application/flows/ai/__test__/aiErrorNormalizer.test.ts:1-284](file://src/renderer/application/flows/ai/__test__/aiErrorNormalizer.test.ts#L1-L284)
- [src/preload/ai/request/aiGenerateAnswerFinalize.ts:1-278](file://src/preload/ai/request/aiGenerateAnswerFinalize.ts#L1-L278)
- [src/preload/ai/request/__test__/aiGenerateAnswerFinalize.test.ts:1-141](file://src/preload/ai/request/__test__/aiGenerateAnswerFinalize.test.ts#L1-L141)

## 核心组件

### 应用级错误模型

系统定义了统一的应用级错误代码，确保跨层一致性：

```mermaid
classDiagram
class AppError {
+string code
+string reason
+string message
+number retryAfterSeconds
+string retryAfterMode
+string retryAt
+string limitCategory
+object limitSnapshot
+string limitPolicy
+string limitReason
+string planId
}
class AppErrorCode {
<<enumeration>>
permission_denied
provider_not_configured
invalid_ai_result
retryable
timeout
fatal
}
AppError --> AppErrorCode : 使用
```

**图表来源**
- [src/shared/appError.ts:6-34](file://src/shared/appError.ts#L6-L34)

### 错误映射器集合

系统提供了针对不同 AI 供应商的专用错误映射器，**新增** Ollama 特定的错误处理逻辑：

| 供应商 | 映射器 | 特殊处理 |
|--------|--------|----------|
| OpenAI | `mapOpenAiError` | 401/403 权限错误，429/5xx 重试 |
| **Ollama** | `mapOllamaError` | **新增：模型能力检测，连接拒绝处理，404 模型未找到** |
| Claude | `mapClaudeError` | 401/403 权限错误，429/5xx 重试 |
| Volcengine | `mapVolcengineError` | 401/403 权限错误，429/5xx 重试 |
| Aliyun | `mapAliyunError` | 401/403 权限错误，429/5xx 重试 |

**章节来源**
- [src/preload/ai/core/aiErrorMapper.ts:25-100](file://src/preload/ai/core/aiErrorMapper.ts#L25-L100)

### 空内容验证错误检测

**新增** 在finalize阶段统一处理空内容验证错误的核心组件：

```mermaid
flowchart TD
Start([开始错误处理]) --> CheckError{"检查错误对象"}
CheckError --> ExtractMessage["提取错误消息并转为小写"]
ExtractMessage --> CheckPatterns{"检查包含以下模式？"}
CheckPatterns --> |是| ReturnEmptyResponse["返回 { code: 'invalid_ai_result', reason: 'empty_response' }"]
CheckPatterns --> |否| CheckProviderError{"检查是否为AppError"}
CheckProviderError --> |是| ReturnAsIs["直接返回原错误"]
CheckProviderError --> |否| CallProviderMapper["调用提供商错误映射器"]
CallProviderMapper --> ReturnMapped["返回映射后的错误"]
ReturnEmptyResponse --> End([结束])
ReturnAsIs --> End
ReturnMapped --> End
```

**图表来源**
- [src/preload/ai/request/aiGenerateAnswerFinalize.ts:31-46](file://src/preload/ai/request/aiGenerateAnswerFinalize.ts#L31-L46)
- [src/preload/ai/request/aiGenerateAnswerFinalize.ts:219-222](file://src/preload/ai/request/aiGenerateAnswerFinalize.ts#L219-L222)

**章节来源**
- [src/preload/ai/request/aiGenerateAnswerFinalize.ts:31-46](file://src/preload/ai/request/aiGenerateAnswerFinalize.ts#L31-L46)
- [src/preload/ai/request/aiGenerateAnswerFinalize.ts:219-222](file://src/preload/ai/request/aiGenerateAnswerFinalize.ts#L219-L222)

## 架构概览

AI 错误处理系统采用分层架构，每层都有明确的职责分工：

```mermaid
sequenceDiagram
participant Client as 客户端
participant Preload as 预加载层
participant Finalize as 最终化处理
participant Renderer as 渲染器层
participant UI as 用户界面
Client->>Preload : 发起 AI 请求
Preload->>Preload : 执行请求
Preload->>Preload : 捕获错误
alt 成功
Preload->>Finalize : 调用成功处理
Finalize->>Finalize : 处理使用量结算
Finalize->>Renderer : 返回成功结果
Renderer->>UI : 更新界面状态
else 失败
Preload->>Finalize : 调用失败处理
Finalize->>Finalize : 统一空内容验证
Finalize->>Finalize : 调用提供商错误映射
Finalize->>Renderer : 返回标准化错误
Renderer->>Renderer : 映射产品状态
Renderer->>Renderer : 生成通知
Renderer->>UI : 显示用户友好提示
Note over Finalize : **新增** 统一空内容验证错误检测
Note over Renderer : **新增** 空响应错误专用通知模板
Note over UI : **更新** OLLAMA相关错误通知具有更长显示时长10秒
end
```

**图表来源**
- [src/preload/ai/request/aiGenerateAnswerExecutionFailure.ts:23-65](file://src/preload/ai/request/aiGenerateAnswerExecutionFailure.ts#L23-L65)
- [src/renderer/application/mapping/InterviewErrorMapper.ts:26-34](file://src/renderer/application/mapping/InterviewErrorMapper.ts#L26-L34)
- [src/preload/ai/request/aiGenerateAnswerFinalize.ts:104-277](file://src/preload/ai/request/aiGenerateAnswerFinalize.ts#L104-L277)

## 详细组件分析

### 增强的AI错误归一化框架

**新增** 增强的AI错误归一化框架，扩展了对Ollama本地模型的支持：

```mermaid
flowchart TD
Start([开始错误归一化]) --> CheckObject{"检查错误对象"}
CheckObject --> HasCode{"有 code 字段？"}
HasCode --> |是| CheckMessage{"有 message 字段？"}
HasCode --> |否| CheckMessageDirect{"有 message 字段？"}
CheckMessage --> |是| AnalyzeMessage["分析消息内容"]
CheckMessageDirect --> |是| AnalyzeMessage
CheckMessage --> |否| PreserveError["保留原始错误结构"]
CheckMessageDirect --> |否| DefaultRetry["返回 { code: 'retryable' }"]
AnalyzeMessage --> CheckEmptyContent{"检测空内容错误？"}
CheckEmptyContent --> |是| ReturnEmptyResponse["返回 invalid_ai_result<br/>reason: empty_response"]
CheckEmptyContent --> |否| CheckOllamaErrors{"检测Ollama特定错误？"}
CheckOllamaErrors --> |是| ReturnOllamaError["返回对应的Ollama错误"]
CheckOllamaErrors --> |否| CheckJsonError{"检测JSON解析错误？"}
CheckJsonError --> |是| ReturnJsonError["返回 invalid_ai_result<br/>reason: json_parse_error"]
CheckJsonError --> |否| CheckTimeout{"检测超时错误？"}
CheckTimeout --> |是| ReturnTimeout["返回 timeout 错误"]
CheckTimeout --> |否| CheckAuth{"检测认证错误？"}
CheckAuth --> |是| ReturnAuth["返回 permission_denied 错误"]
CheckAuth --> |否| CheckRateLimit{"检测限流错误？"}
CheckRateLimit --> |是| ReturnRateLimit["返回 retryable 错误"]
CheckRateLimit --> |否| LogUnknown["记录未知错误结构"]
ReturnEmptyResponse --> End([结束])
ReturnOllamaError --> End
ReturnJsonError --> End
ReturnTimeout --> End
ReturnAuth --> End
ReturnRateLimit --> End
PreserveError --> End
DefaultRetry --> End
LogUnknown --> End
```

**图表来源**
- [src/renderer/application/flows/ai/aiErrorNormalizer.ts:11-185](file://src/renderer/application/flows/ai/aiErrorNormalizer.ts#L11-L185)

**章节来源**
- [src/renderer/application/flows/ai/aiErrorNormalizer.ts:11-185](file://src/renderer/application/flows/ai/aiErrorNormalizer.ts#L11-L185)

### Ollama错误处理增强

**新增** 专门的Ollama错误处理逻辑，支持连接被拒、模型未找到、JSON解析错误等场景：

```mermaid
flowchart TD
Start([开始Ollama错误处理]) --> CheckConnectionRefused{"检测连接被拒？"}
CheckConnectionRefused --> |是| ReturnConnectionRefused["返回 provider_not_configured<br/>reason: ollama_connection_refused"]
CheckConnectionRefused --> |否| CheckModelNotFound{"检测模型未找到？"}
CheckModelNotFound --> |是| ReturnModelNotFound["返回 provider_not_configured<br/>reason: ollama_model_not_found"]
CheckModelNotFound --> |否| CheckJsonError{"检测JSON解析错误？"}
CheckJsonError --> |是| ReturnJsonError["返回 invalid_ai_result<br/>reason: json_parse_error"]
CheckJsonError --> |否| CheckSyntaxError{"检测语法错误？"}
CheckSyntaxError --> |是| ReturnSyntaxError["返回 invalid_ai_result<br/>reason: json_parse_error"]
CheckSyntaxError --> |否| CheckOtherErrors{"检测其他Ollama错误？"}
CheckOtherErrors --> |是| ReturnOtherError["返回相应的Ollama错误"]
CheckOtherErrors --> |否| ReturnDefault["返回 retryable"]
ReturnConnectionRefused --> End([结束])
ReturnModelNotFound --> End
ReturnJsonError --> End
ReturnSyntaxError --> End
ReturnOtherError --> End
ReturnDefault --> End
```

**图表来源**
- [src/renderer/application/flows/ai/aiErrorNormalizer.ts:71-91](file://src/renderer/application/flows/ai/aiErrorNormalizer.ts#L71-L91)
- [src/renderer/application/flows/ai/aiErrorNormalizer.ts:143-163](file://src/renderer/application/flows/ai/aiErrorNormalizer.ts#L143-L163)

**章节来源**
- [src/renderer/application/flows/ai/aiErrorNormalizer.ts:71-91](file://src/renderer/application/flows/ai/aiErrorNormalizer.ts#L71-L91)
- [src/renderer/application/flows/ai/aiErrorNormalizer.ts:143-163](file://src/renderer/application/flows/ai/aiErrorNormalizer.ts#L143-L163)

### 产品状态映射

将技术错误映射为用户可理解的产品状态：

```mermaid
classDiagram
class ErrorMapper {
+mapErrorToProductStatus(error, fallback) ProductStatus
-PRODUCT_STATUS_BY_ERROR : Record
-isAppError(error) boolean
}
class ProductStatus {
<<enumeration>>
permission_denied
provider_not_configured
retryable_error
fatal_error
}
ErrorMapper --> ProductStatus : 映射
```

**图表来源**
- [src/renderer/application/mapping/InterviewErrorMapper.ts:5-34](file://src/renderer/application/mapping/InterviewErrorMapper.ts#L5-L34)

**章节来源**
- [src/renderer/application/mapping/InterviewErrorMapper.ts:26-34](file://src/renderer/application/mapping/InterviewErrorMapper.ts#L26-L34)

### 通知系统集成

**更新** 完整的通知映射系统，支持多种错误类型的用户友好提示，**新增** 空响应错误的专门通知模板：

```mermaid
graph LR
subgraph "错误类型"
A[权限错误]
B[提供方未配置]
C[重试错误]
D[超时错误]
E[无效AI结果]
F[空响应错误]
G[JSON解析错误]
H[Ollama连接被拒]
I[Ollama模型未找到]
J[其他AI错误]
end
subgraph "通知模板"
A1[权限提示]
B1[配置提示]
C1[重试提示]
D1[超时提示]
E1[结果错误提示]
F1[空响应提示]
G1[JSON解析错误提示]
H1[Ollama连接被拒提示]
I1[Ollama模型未找到提示]
J1[AI错误提示]
end
subgraph "用户界面"
U1[警告消息]
U2[操作按钮]
U3[自动重试]
end
A --> A1 --> U1
B --> B1 --> U1
C --> C1 --> U1
D --> D1 --> U1
E --> E1 --> U1
F --> F1 --> U1
G --> G1 --> U1
H --> H1 --> U1
I --> I1 --> U1
J --> J1 --> U1
U1 --> U2
U1 --> U3
```

**更新** **新增** 空响应错误的专门通知模板，设置了`ttlMs: 10_000`确保用户有足够时间阅读错误消息和建议解决方案：

- **空响应错误通知**：`OLLAMA_EMPTY_RESPONSE_NOTIFICATION` - 设置`ttlMs: 10_000`，消息为"AI 返回内容不完整，可能是模型格式输出异常。建议切换到更大的模型（如 deepseek-r1:14b）或重试。"
- **JSON解析错误通知**：`OLLAMA_JSON_PARSE_ERROR_NOTIFICATION` - 设置`ttlMs: 10_000`，消息为"AI 返回的内容格式不正确，可能是模型输出被截断。建议切换到更大的模型（如 deepseek-r1:14b）或重试。"
- **首次响应超时通知**：`OLLAMA_FIRST_TOKEN_TIMEOUT_NOTIFICATION` - 设置`ttlMs: 10_000`，消息为"AI 首次响应超时，当前模型需要更长时间生成回答。建议在设置中增加 AI 超时时间（如 30-60 秒）。"

这些专门的通知模板确保用户能够充分理解问题并采取适当的解决措施，而不是快速消失的临时提示。**更新** 通知系统经过重大改进，OLLAMA相关错误通知现在具有更长的显示时长（10秒），确保用户能够充分理解AI模型输出异常、首次响应超时和空响应等问题的根本原因，并获得相应的解决方案建议。

**图表来源**
- [src/renderer/application/domain/notification/mappings/ai/notificationMappings.ai.ts:228-250](file://src/renderer/application/domain/notification/mappings/ai/notificationMappings.ai.ts#L228-L250)
- [src/renderer/application/domain/notification/mappings/shared/notificationMappingCatalog.ts:271-284](file://src/renderer/application/domain/notification/mappings/shared/notificationMappingCatalog.ts#L271-L284)

**章节来源**
- [src/renderer/application/domain/notification/mappings/ai/notificationMappings.ai.ts:228-250](file://src/renderer/application/domain/notification/mappings/ai/notificationMappings.ai.ts#L228-L250)
- [src/renderer/application/domain/notification/mappings/shared/notificationMappingCatalog.ts:271-284](file://src/renderer/application/domain/notification/mappings/shared/notificationMappingCatalog.ts#L271-L284)

### 使用量结算错误处理

专门处理 AI 使用量结算的错误处理机制：

```mermaid
stateDiagram-v2
[*] --> Pending
Pending --> ReconcilePending : 标记协调中
ReconcilePending --> Pending : 重新排队
Pending --> Completed : 成功结算
Pending --> Failed : 结算失败
state Pending {
[*] --> Enqueue
Enqueue --> Attempt1 : 第一次尝试
Attempt1 --> Attempt2 : 重试
Attempt2 --> Attempt3 : 最终重试
}
state ReconcilePending {
[*] --> WaitSync
WaitSync --> SyncComplete : 同步完成
}
```

**图表来源**
- [src/preload/ai/usage/aiUsageSettlementOutbox.ts:8-313](file://src/preload/ai/usage/aiUsageSettlementOutbox.ts#L8-L313)

**章节来源**
- [src/preload/ai/usage/aiUsageSettlementOutbox.ts:126-215](file://src/preload/ai/usage/aiUsageSettlementOutbox.ts#L126-L215)

### 错误阶段化处理

为 AI 生成答案过程提供阶段化的错误处理：

```mermaid
sequenceDiagram
participant Selection as 选择阶段
participant ControlPlane as 控制平面
participant Provider as 提供商调用
participant Handler as 错误处理器
Selection->>Handler : createGenerateAnswerStageError(selection, error)
ControlPlane->>Handler : createGenerateAnswerStageError(control_plane, error)
Provider->>Handler : createGenerateAnswerStageError(provider_call, error)
Handler->>Handler : unwrapGenerateAnswerStageError()
Handler->>Handler : 记录失败阶段
Handler->>Handler : 执行清理逻辑
Handler->>Handler : 抛出最终错误
```

**图表来源**
- [src/preload/ai/request/aiGenerateAnswerFailure.ts:17-49](file://src/preload/ai/request/aiGenerateAnswerFailure.ts#L17-L49)
- [src/preload/ai/request/aiGenerateAnswerExecutionFailure.ts:23-65](file://src/preload/ai/request/aiGenerateAnswerExecutionFailure.ts#L23-L65)

**章节来源**
- [src/preload/ai/request/aiGenerateAnswerFailure.ts:17-49](file://src/preload/ai/request/aiGenerateAnswerFailure.ts#L17-L49)
- [src/preload/ai/request/aiGenerateAnswerExecutionFailure.ts:23-65](file://src/preload/ai/request/aiGenerateAnswerExecutionFailure.ts#L23-L65)

### 测试覆盖增强

**新增** 完善的单元测试套件，覆盖所有新增的空内容验证错误处理逻辑：

```mermaid
graph TB
subgraph "测试套件"
A[aiGenerateAnswerFinalize.test.ts]
B[空摘要测试]
C[空要点测试]
D[空解释测试]
E[无答案测试]
F[无效要点测试]
G[非空内容回退测试]
H[aiErrorNormalizer.test.ts]
I[JSON解析错误测试]
J[连接被拒测试]
K[模型未找到测试]
L[空响应通知测试]
end
subgraph "测试场景"
B1["AI provider returned empty summary."]
C1["AI provider returned empty key points."]
D1["AI provider returned empty explanation."]
E1["AI provider returned no answer."]
F1["AI provider returned invalid key points."]
G1["Some other network error"]
H1["连接被拒绝测试"]
H2["模型未找到测试"]
I1["SyntaxError with JSON message"]
J1["Ollama JSON parse error"]
K1["Connection refused error"]
L1["Empty response notification"]
end
A --> B
A --> C
A --> D
A --> E
A --> F
A --> G
B --> B1
C --> C1
D --> D1
E --> E1
F --> F1
G --> G1
A --> H
H --> H1
H --> H2
H --> I1
H --> J1
H --> K1
H --> L1
```

**图表来源**
- [src/preload/ai/request/__test__/aiGenerateAnswerFinalize.test.ts:21-139](file://src/preload/ai/request/__test__/aiGenerateAnswerFinalize.test.ts#L21-L139)
- [src/renderer/application/flows/ai/__test__/aiErrorNormalizer.test.ts:216-268](file://src/renderer/application/flows/ai/__test__/aiErrorNormalizer.test.ts#L216-L268)

**章节来源**
- [src/preload/ai/request/__test__/aiGenerateAnswerFinalize.test.ts:21-139](file://src/preload/ai/request/__test__/aiGenerateAnswerFinalize.test.ts#L21-L139)
- [src/renderer/application/flows/ai/__test__/aiErrorNormalizer.test.ts:216-268](file://src/renderer/application/flows/ai/__test__/aiErrorNormalizer.test.ts#L216-L268)

## 依赖关系分析

系统各组件之间的依赖关系清晰明确：

```mermaid
graph TB
subgraph "核心依赖"
Shared[shared/appError.ts] --> Core[aiErrorMapper.ts]
Shared --> ErrorMap[InterviewErrorMapper.ts]
Shared --> Normalizer[aiErrorNormalizer.ts]
end
subgraph "错误处理链"
Core --> Request[aiGenerateAnswerFailure.ts]
Request --> Finalize[aiGenerateAnswerFinalize.ts]
Finalize --> ExecutionFail[aiGenerateAnswerExecutionFailure.ts]
Normalizer --> Notification[notificationMappings.ts]
ErrorMap --> Notification
end
subgraph "通知系统"
Notification --> Catalog[notificationMappingCatalog.ts]
Catalog --> UI[用户界面]
end
subgraph "使用量结算"
UsageOutbox[aiUsageSettlementOutbox.ts] --> UsageClient[aiUsageSettleClient.ts]
UsageOutbox --> UI
end
subgraph "辅助工具"
FormatError[formatPreloadError.ts] --> UI
Logger[preload/logger.ts] --> Finalize
Test[aiErrorNormalizer.test.ts] --> Normalizer
FinalizeTest[aiGenerateAnswerFinalize.test.ts] --> Finalize
end
subgraph "Ollama 特定处理"
OllamaRunner[validateRunner.ts] --> Notification
OllamaRunner --> Catalog
OllamaIO[ollamaProvider.io.ts] --> Normalizer
end
```

**图表来源**
- [src/shared/appError.ts:1-35](file://src/shared/appError.ts#L1-L35)
- [src/preload/ai/core/aiErrorMapper.ts:1-107](file://src/preload/ai/core/aiErrorMapper.ts#L1-L107)
- [src/renderer/application/flows/ai/aiErrorNormalizer.ts:1-185](file://src/renderer/application/flows/ai/aiErrorNormalizer.ts#L1-L185)
- [src/renderer/features/settings/hooks/validation/provider/validateRunner.ts:185-207](file://src/renderer/features/settings/hooks/validation/provider/validateRunner.ts#L185-L207)

**章节来源**
- [src/shared/appError.ts:1-35](file://src/shared/appError.ts#L1-L35)
- [src/preload/ai/core/aiErrorMapper.ts:1-107](file://src/preload/ai/core/aiErrorMapper.ts#L1-L107)

## 性能考虑

系统在设计时充分考虑了性能和用户体验：

### 错误处理性能优化

1. **延迟初始化**: 使用队列和监听器模式，避免不必要的内存分配
2. **批量处理**: 使用量结算采用批量处理机制，减少 I/O 操作
3. **缓存策略**: 通知模板采用单例模式，避免重复创建
4. **异步处理**: 所有错误处理都是异步的，不影响主线程性能
5. **智能日志**: **新增** 调试日志仅在开发环境下输出，生产环境禁用 debug 级别
6. **早期短路**: **新增** 空内容验证使用早期短路机制，避免不必要的处理
7. **通知持久化**: **新增** OLLAMA相关错误通知设置`ttlMs: 10_000`，确保用户有足够时间阅读

### 内存管理

- 使用弱引用和及时释放机制
- 避免循环引用
- 提供清理函数用于资源回收

### Ollama 特定优化

**新增** 针对 Ollama 本地模型的性能优化：
- 连接拒绝检测避免不必要的重试
- 模型未找到检测提前终止无效请求
- **新增** 空内容验证统一处理减少重试成本
- JSON 解析错误分类减少重试成本
- **新增** 专门的通知模板确保用户有足够时间阅读错误消息

**更新** 通知系统经过重大改进，OLLAMA相关错误通知现在具有更长的显示时长（10秒），确保用户能够充分理解AI模型输出异常、首次响应超时和空响应等问题的根本原因，并获得相应的解决方案建议。这种改进特别适用于深度学习模型如deepseek-r1:14b，这些模型可能需要更长的首次响应时间。

### 通知系统性能优化

**更新** 通知中心的 TTL 处理机制：
- `resolveTtlMs` 函数支持三种 TTL 类型：`null`（永久显示）、数字（毫秒）、默认值
- 当 `ttlMs === null` 时，通知不会自动消失，直到用户手动关闭
- 当 `ttlMs` 为数字时，通知在指定时间后自动消失
- 默认情况下，不同类型的通知有不同的显示时长

**章节来源**
- [src/renderer/application/domain/notification/core/NotificationCenter.ts:50-58](file://src/renderer/application/domain/notification/core/NotificationCenter.ts#L50-L58)
- [src/renderer/application/domain/notification/core/NotificationCenter.ts:206-216](file://src/renderer/application/domain/notification/core/NotificationCenter.ts#L206-L216)

## 故障排除指南

### 常见错误类型及解决方案

| 错误类型 | 可能原因 | 解决方案 |
|----------|----------|----------|
| `permission_denied` | 权限未授权或过期 | 引导用户重新授权，检查权限状态 |
| `provider_not_configured` | API 密钥或配置错误 | 检查配置，重新设置凭据 |
| **Ollama 连接被拒** | Ollama 服务未启动 | 启动 Ollama 服务，检查端口 11434 |
| **Ollama 模型未找到** | 模型未下载 | 运行 `ollama pull <model>` 下载模型 |
| **空响应错误** | AI模型返回内容为空或格式不正确 | **新增** 切换到更大模型，检查输入数据格式，查看空响应错误通知 |
| `retryable` | 网络问题或临时故障 | 自动重试，检查网络连接 |
| `timeout` | 服务器响应超时 | 增加超时时间，检查服务器状态 |
| `invalid_ai_result` | 模型输出格式错误 | **新增** 统一显示'AI返回内容不完整'提示，查看通知中的建议解决方案 |

### 调试技巧

1. **启用详细日志**: 使用 `preloadLogger` 获取详细的错误追踪信息
2. **检查错误映射**: 验证错误代码是否正确映射到产品状态
3. **验证通知显示**: 确认用户界面是否正确显示错误提示
4. **监控使用量结算**: 检查结算队列状态和重试次数
5. **Ollama 调试**: **新增** 检查 Ollama 服务状态和模型可用性
6. **空内容验证调试**: **新增** 查看空内容验证错误检测日志
7. **通知持久化调试**: **新增** 检查 OLLAMA相关错误通知的`ttlMs: 10_000`设置
8. **超时问题调试**: **新增** 检查首次响应超时通知的显示时长和用户反馈

**更新** **新增** OLLAMA相关错误通知的调试方法：
- 检查通知中心的 TTL 处理逻辑，确认`ttlMs: 10_000`设置生效
- 验证用户界面是否正确显示10秒的错误消息
- 确认用户是否有足够时间阅读解决方案建议
- 检查通知模板是否正确映射到相应的错误类型

**章节来源**
- [src/preload/utils/formatPreloadError.ts:6-26](file://src/preload/utils/formatPreloadError.ts#L6-L26)
- [src/preload/logger.ts:14-21](file://src/preload/logger.ts#L14-L21)

## 结论

AI 错误处理系统通过分层架构设计，实现了从底层技术错误到用户友好提示的完整处理链路。系统的主要优势包括：

1. **统一性**: 通过共享的错误模型确保跨层一致性
2. **智能化**: 自动检测和归一化各种格式的错误，**新增** 对 Ollama 本地模型的专门处理和统一的空内容验证错误检测
3. **用户友好**: 提供清晰的错误提示和解决方案，**新增** 针对 Ollama 的具体指导和统一的空响应错误提示
4. **可扩展性**: 支持新的 AI 供应商和错误类型，**新增** 完善的测试覆盖和空内容验证机制
5. **可观测性**: 完善的日志记录和调试支持，**新增** 开发环境下的详细调试信息和空内容验证日志
6. **用户体验优化**: **新增** 专门的空响应错误通知模板，设置`ttlMs: 10_000`确保用户有足够时间阅读错误消息和建议解决方案

**更新** 该系统为 AI 面试应用提供了可靠的错误处理基础，能够有效提升用户体验和系统的稳定性。新增的 Ollama 错误检测功能和统一的空内容验证错误检测机制特别有助于本地 AI 模型的部署和使用，减少了用户在配置本地模型时的困惑和挫败感，同时确保了所有AI提供商都能提供一致的用户体验。专门的空响应错误通知模板进一步增强了用户的信息获取体验，确保用户能够充分理解问题并采取适当的解决措施。

**更新** 通知系统经过重大改进，OLLAMA相关错误通知现在具有更长的显示时长（10秒），这一改进特别重要，因为：
- 深度学习模型如deepseek-r1:14b可能需要更长的首次响应时间
- 用户需要足够的时间来理解复杂的错误信息和解决方案
- 更长的显示时长提高了用户的学习效果和问题解决效率
- 通知系统现在能够更好地支持本地AI模型的使用场景

这些改进共同构成了一个更加健壮、用户友好的AI错误处理系统，为AI面试应用的成功运行提供了坚实的技术保障。