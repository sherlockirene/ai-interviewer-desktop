# 提取提示系统

<cite>
**本文档引用的文件**
- [src/shared/ai/systemPrompt.ts](file://src/shared/ai/systemPrompt.ts)
- [src/shared/ai/types.ts](file://src/shared/ai/types.ts)
- [src/lib/ai/aiRequestEnvelope.ts](file://src/lib/ai/aiRequestEnvelope.ts)
- [src/lib/ai/aiRequestEnvelopeSystemPrompt.ts](file://src/lib/ai/aiRequestEnvelopeSystemPrompt.ts)
- [src/lib/ai/requestComposers/composeRawExtractionRequest.ts](file://src/lib/ai/requestComposers/composeRawExtractionRequest.ts)
- [src/lib/ai/requestComposers/composeStructuredAnswerRequest.ts](file://src/lib/ai/requestComposers/composeStructuredAnswerRequest.ts)
- [src/preload/ai/request/aiGenerateAnswerRequestContext.ts](file://src/preload/ai/request/aiGenerateAnswerRequestContext.ts)
- [src/preload/ai/request/aiGenerateAnswerExecution.ts](file://src/preload/ai/request/aiGenerateAnswerExecution.ts)
- [src/preload/ai/request/aiGenerateAnswerExecutionCore.ts](file://src/preload/ai/request/aiGenerateAnswerExecutionCore.ts)
- [src/preload/ai/request/aiGenerateAnswerProviderCall.ts](file://src/preload/ai/request/aiGenerateAnswerProviderCall.ts)
- [src/preload/ai/request/aiGenerateAnswerFinalize.ts](file://src/preload/ai/request/aiGenerateAnswerFinalize.ts)
- [src/main/ai/registerAiUsageSettlementIpc.ts](file://src/main/ai/registerAiUsageSettlementIpc.ts)
- [src/shared/ai/settlementOutbox.ts](file://src/shared/ai/settlementOutbox.ts)
</cite>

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

提取提示系统是AI面试系统中的核心组件，负责构建和管理AI请求的提示模板，特别是针对数据提取任务的特殊需求。该系统通过标准化的提示格式、灵活的请求组合器和强大的上下文管理机制，确保AI模型能够准确理解和执行各种提取任务。

系统支持两种主要的响应模式：
- **结构化答案模式**：用于面试问答，要求特定的JSON字段格式
- **原始结果模式**：用于数据提取，直接返回原始文本内容

## 项目结构

提取提示系统在代码库中采用分层架构设计，主要分布在以下目录：

```mermaid
graph TB
subgraph "共享层"
SP[systemPrompt.ts]
AT[types.ts]
SO[settlementOutbox.ts]
end
subgraph "库层"
ARS[aiRequestEnvelopeSystemPrompt.ts]
ARE[aiRequestEnvelope.ts]
CER[composeRawExtractionRequest.ts]
CSAR[composeStructuredAnswerRequest.ts]
end
subgraph "预加载层"
GARC[aiGenerateAnswerRequestContext.ts]
GAEC[aiGenerateAnswerExecution.ts]
GAECO[aiGenerateAnswerExecutionCore.ts]
GAPC[aiGenerateAnswerProviderCall.ts]
GAF[aiGenerateAnswerFinalize.ts]
end
subgraph "主进程层"
RAIUS[registerAiUsageSettlementIpc.ts]
end
SP --> ARS
AT --> GAEC
ARS --> ARE
ARE --> CER
ARE --> CSAR
GARC --> ARE
GAEC --> GARC
GAECO --> GAPC
GAF --> RAIUS
```

**图表来源**
- [src/shared/ai/systemPrompt.ts:1-8](file://src/shared/ai/systemPrompt.ts#L1-L8)
- [src/lib/ai/aiRequestEnvelope.ts:1-37](file://src/lib/ai/aiRequestEnvelope.ts#L1-L37)
- [src/preload/ai/request/aiGenerateAnswerRequestContext.ts:1-101](file://src/preload/ai/request/aiGenerateAnswerRequestContext.ts#L1-L101)

**章节来源**
- [src/shared/ai/systemPrompt.ts:1-8](file://src/shared/ai/systemPrompt.ts#L1-L8)
- [src/lib/ai/aiRequestEnvelope.ts:1-37](file://src/lib/ai/aiRequestEnvelope.ts#L1-L37)
- [src/preload/ai/request/aiGenerateAnswerRequestContext.ts:1-101](file://src/preload/ai/request/aiGenerateAnswerRequestContext.ts#L1-L101)

## 核心组件

### 系统提示管理器

系统提示管理器负责维护默认的AI系统提示模板，为不同类型的AI任务提供基础指导。

**章节来源**
- [src/shared/ai/systemPrompt.ts:1-8](file://src/shared/ai/systemPrompt.ts#L1-L8)

### 请求组合器

请求组合器是系统的核心，负责根据不同的响应合同类型生成相应的提示模板：

1. **原始提取请求组合器**：专为数据提取任务设计，绕过结构化格式要求
2. **结构化答案请求组合器**：为面试问答提供严格的格式规范

**章节来源**
- [src/lib/ai/requestComposers/composeRawExtractionRequest.ts:1-79](file://src/lib/ai/requestComposers/composeRawExtractionRequest.ts#L1-L79)
- [src/lib/ai/requestComposers/composeStructuredAnswerRequest.ts:1-130](file://src/lib/ai/requestComposers/composeStructuredAnswerRequest.ts#L1-L130)

### 请求上下文构建器

请求上下文构建器负责整合所有必要的信息，包括系统提示、用户问题、上下文信息和令牌估算。

**章节来源**
- [src/preload/ai/request/aiGenerateAnswerRequestContext.ts:1-101](file://src/preload/ai/request/aiGenerateAnswerRequestContext.ts#L1-L101)

## 架构概览

提取提示系统采用分层架构，确保了高度的模块化和可扩展性：

```mermaid
sequenceDiagram
participant Client as 客户端
participant RequestContext as 请求上下文
participant Envelope as 请求信封
participant Composer as 请求组合器
participant Provider as AI提供者
participant Settle as 结算系统
Client->>RequestContext : 创建AI请求
RequestContext->>Envelope : 构建请求信封
Envelope->>Composer : 选择合适的组合器
Composer-->>Envelope : 返回提示模板
Envelope->>Provider : 发送AI请求
Provider-->>Envelope : 返回响应
Envelope->>Settle : 处理结算
Settle-->>Client : 返回最终结果
```

**图表来源**
- [src/preload/ai/request/aiGenerateAnswerRequestContext.ts:59-100](file://src/preload/ai/request/aiGenerateAnswerRequestContext.ts#L59-L100)
- [src/lib/ai/aiRequestEnvelope.ts:11-37](file://src/lib/ai/aiRequestEnvelope.ts#L11-L37)
- [src/preload/ai/request/aiGenerateAnswerProviderCall.ts:57-154](file://src/preload/ai/request/aiGenerateAnswerProviderCall.ts#L57-L154)

## 详细组件分析

### 系统提示解析器

系统提示解析器负责根据响应合同类型和用户输入确定最终的有效系统提示。

```mermaid
flowchart TD
Start([开始解析]) --> CheckRequest{"检查请求系统提示"}
CheckRequest --> |存在| UseRequest["使用请求系统提示"]
CheckRequest --> |不存在| CheckContract{"检查响应合同"}
CheckContract --> |raw_result| UseEmpty["使用空提示"]
CheckContract --> |structured_answer| UseDefault["使用默认系统提示"]
UseRequest --> End([结束])
UseEmpty --> End
UseDefault --> End
```

**图表来源**
- [src/lib/ai/aiRequestEnvelopeSystemPrompt.ts:8-22](file://src/lib/ai/aiRequestEnvelopeSystemPrompt.ts#L8-L22)

**章节来源**
- [src/lib/ai/aiRequestEnvelopeSystemPrompt.ts:1-23](file://src/lib/ai/aiRequestEnvelopeSystemPrompt.ts#L1-L23)

### 原始提取请求组合器

原始提取请求组合器专门为数据提取任务设计，具有以下特点：

1. **简洁性**：不包含结构化格式要求
2. **灵活性**：支持自定义消息覆盖
3. **上下文感知**：智能处理上下文信息

**章节来源**
- [src/lib/ai/requestComposers/composeRawExtractionRequest.ts:1-79](file://src/lib/ai/requestComposers/composeRawExtractionRequest.ts#L1-L79)

### 结构化答案请求组合器

结构化答案请求组合器为面试问答提供严格的格式规范：

```mermaid
classDiagram
class 结构化答案请求组合器 {
+FORMAT_REQUIREMENTS : 字符串数组
+buildStructuredSystemPrompt() : 字符串
+buildStructuredUserPrompt() : 字符串
+composeOverrideMessages() : AiMessage[]
+composeStructuredAnswerRequest() : ComposedAiRequest
}
class 格式要求 {
+summary : 简洁句子
+keyPoints : 3-5个要点
+explanation : 仅包含可复制的代码/公式/命令/配置
+语言限制 : 仅中文
+代码规范 : 必须包含代码块
}
结构化答案请求组合器 --> 格式要求 : "强制执行"
```

**图表来源**
- [src/lib/ai/requestComposers/composeStructuredAnswerRequest.ts:9-20](file://src/lib/ai/requestComposers/composeStructuredAnswerRequest.ts#L9-L20)

**章节来源**
- [src/lib/ai/requestComposers/composeStructuredAnswerRequest.ts:1-130](file://src/lib/ai/requestComposers/composeStructuredAnswerRequest.ts#L1-L130)

### 请求执行流水线

完整的请求执行流水线包括多个阶段的处理和验证：

```mermaid
flowchart TD
Input[输入处理] --> Selection[提供者选择]
Selection --> Context[构建请求上下文]
Context --> Telemetry[令牌估算]
Telemetry --> Provider[AI提供者调用]
Provider --> Validation[结果验证]
Validation --> Settlement[使用量结算]
Settlement --> Output[输出结果]
Selection --> Error[错误处理]
Context --> Error
Provider --> Error
Validation --> Error
Error --> Output
```

**图表来源**
- [src/preload/ai/request/aiGenerateAnswerExecution.ts:85-164](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L85-L164)
- [src/preload/ai/request/aiGenerateAnswerExecutionCore.ts:46-150](file://src/preload/ai/request/aiGenerateAnswerExecutionCore.ts#L46-L150)

**章节来源**
- [src/preload/ai/request/aiGenerateAnswerExecution.ts:1-202](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L1-L202)
- [src/preload/ai/request/aiGenerateAnswerExecutionCore.ts:1-150](file://src/preload/ai/request/aiGenerateAnswerExecutionCore.ts#L1-L150)

## 依赖关系分析

提取提示系统的关键依赖关系如下：

```mermaid
graph LR
subgraph "外部依赖"
Types[类型定义]
Logger[日志系统]
Config[配置管理]
end
subgraph "内部模块"
SystemPrompt[系统提示]
RequestEnvelope[请求信封]
RequestComposers[请求组合器]
Execution[执行引擎]
Settlement[结算系统]
end
Types --> SystemPrompt
Logger --> Execution
Config --> Execution
SystemPrompt --> RequestEnvelope
RequestComposers --> RequestEnvelope
RequestEnvelope --> Execution
Execution --> Settlement
```

**图表来源**
- [src/shared/ai/types.ts:17-32](file://src/shared/ai/types.ts#L17-L32)
- [src/preload/ai/request/aiGenerateAnswerExecution.ts:1-31](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L1-L31)

**章节来源**
- [src/shared/ai/types.ts:1-33](file://src/shared/ai/types.ts#L1-L33)
- [src/preload/ai/request/aiGenerateAnswerExecution.ts:1-41](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L1-L41)

## 性能考虑

提取提示系统在设计时充分考虑了性能优化：

1. **缓存友好**：结构化答案请求采用缓存友好的消息格式
2. **令牌估算**：精确的令牌使用估算减少重试次数
3. **流式处理**：支持流式响应处理大文本内容
4. **资源管理**：及时清理临时资源避免内存泄漏

## 故障排除指南

### 常见问题及解决方案

1. **空响应错误**
   - 检查AI模型是否正确返回结构化数据
   - 验证系统提示是否包含必要的格式要求

2. **令牌估算不准确**
   - 检查输入文本长度计算
   - 验证模型参数配置

3. **请求超时**
   - 检查网络连接状态
   - 调整超时参数设置

**章节来源**
- [src/preload/ai/request/aiGenerateAnswerFinalize.ts:31-46](file://src/preload/ai/request/aiGenerateAnswerFinalize.ts#L31-L46)

## 结论

提取提示系统通过其精心设计的架构和组件，为AI面试应用提供了强大而灵活的数据提取能力。系统的核心优势包括：

- **模块化设计**：清晰的分层架构便于维护和扩展
- **类型安全**：完整的TypeScript类型定义确保代码质量
- **灵活配置**：支持多种响应模式和自定义提示
- **性能优化**：高效的令牌估算和缓存机制

该系统为未来的功能扩展奠定了坚实的基础，能够适应不断变化的AI应用需求。