# Provider注册与适配

<cite>
**本文引用的文件**
- [src/preload/ai/core/providerRegistry.ts](file://src/preload/ai/core/providerRegistry.ts)
- [src/preload/ai/core/providerRuntimeAdapters.ts](file://src/preload/ai/core/providerRuntimeAdapters.ts)
- [src/preload/ai/core/aiProviderFactory.ts](file://src/preload/ai/core/aiProviderFactory.ts)
- [src/preload/ai/core/providerValidationRegistry.shared.ts](file://src/preload/ai/core/providerValidationRegistry.shared.ts)
- [src/preload/ai/core/providerValidationRegistry.manifest.ts](file://src/preload/ai/core/providerValidationRegistry.manifest.ts)
- [src/preload/ai/core/aiConfig.ts](file://src/preload/ai/core/aiConfig.ts)
- [src/preload/ai/aiValidation.ts](file://src/preload/ai/aiValidation.ts)
- [src/shared/providers/types.ts](file://src/shared/providers/types.ts)
- [src/shared/providers/registry.ts](file://src/shared/providers/registry.ts)
- [src/shared/providers/manifests/index.ts](file://src/shared/providers/manifests/index.ts)
- [src/lib/ai/AiProvider.ts](file://src/lib/ai/AiProvider.ts)
- [src/lib/ai/providers/OpenAiProvider.ts](file://src/lib/ai/providers/OpenAiProvider.ts)
- [src/lib/ai/providers/AnthropicProvider.ts](file://src/lib/ai/providers/AnthropicProvider.ts)
- [src/lib/ai/providers/ollama/OllamaProvider.ts](file://src/lib/ai/providers/ollama/OllamaProvider.ts)
- [src/preload/ai/core/aiErrorMapper.ts](file://src/preload/ai/core/aiErrorMapper.ts)
</cite>

## 目录
1. [引言](#引言)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [组件详解](#组件详解)
6. [依赖关系分析](#依赖关系分析)
7. [性能考量](#性能考量)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 引言
本技术文档围绕“Provider注册与适配系统”展开，目标是帮助开发者快速理解并扩展AI Provider生态。内容涵盖：
- Provider注册表的设计原理与动态加载机制
- 运行时适配器的架构、接口转换与数据映射
- 验证注册表的实现、配置验证策略与兼容性检查
- AI Provider工厂的创建流程、实例化策略与依赖注入
- 扩展开发指南、自定义Provider实现与调试技巧

## 项目结构
该系统采用“清单驱动 + 运行时适配器”的双层抽象：
- 清单层（manifest）：描述Provider能力、请求策略、错误映射、UI元数据等
- 运行时层（adapter + registry + factory）：将清单转化为可执行的运行时Provider与验证器

```mermaid
graph TB
subgraph "清单层"
MTypes["shared/providers/types.ts<br/>清单类型与策略"]
MIndex["shared/providers/manifests/index.ts<br/>内置清单聚合"]
MReg["shared/providers/registry.ts<br/>清单注册表"]
end
subgraph "预加载运行时"
PR["preload/ai/core/providerRegistry.ts<br/>运行时注册表"]
RA["preload/ai/core/providerRuntimeAdapters.ts<br/>内置运行时适配器"]
AF["preload/ai/core/aiProviderFactory.ts<br/>Provider工厂"]
AV["preload/ai/aiValidation.ts<br/>验证原语"]
PVRShared["preload/ai/core/providerValidationRegistry.shared.ts<br/>验证注册表共享"]
PVMM["preload/ai/core/providerValidationRegistry.manifest.ts<br/>清单驱动验证适配器"]
AC["preload/ai/core/aiConfig.ts<br/>配置解析与默认值"]
ERR["preload/ai/core/aiErrorMapper.ts<br/>错误映射"]
end
subgraph "具体Provider实现"
AIP["lib/ai/AiProvider.ts<br/>Provider接口契约"]
OA["lib/ai/providers/OpenAiProvider.ts"]
CA["lib/ai/providers/AnthropicProvider.ts"]
OL["lib/ai/providers/ollama/OllamaProvider.ts"]
end
MTypes --> PR
MIndex --> PR
MReg --> PR
RA --> PR
PR --> AF
PR --> AC
PR --> ERR
PR --> PVMM
PVMM --> AV
AF --> OA
AF --> CA
AF --> OL
PR --> OA
PR --> CA
PR --> OL
```

图表来源
- [src/shared/providers/types.ts:153-166](file://src/shared/providers/types.ts#L153-L166)
- [src/shared/providers/manifests/index.ts:10-17](file://src/shared/providers/manifests/index.ts#L10-L17)
- [src/shared/providers/registry.ts:6-17](file://src/shared/providers/registry.ts#L6-L17)
- [src/preload/ai/core/providerRegistry.ts:192-257](file://src/preload/ai/core/providerRegistry.ts#L192-L257)
- [src/preload/ai/core/providerRuntimeAdapters.ts:51-117](file://src/preload/ai/core/providerRuntimeAdapters.ts#L51-L117)
- [src/preload/ai/core/aiProviderFactory.ts:11-32](file://src/preload/ai/core/aiProviderFactory.ts#L11-L32)
- [src/preload/ai/aiValidation.ts:18-26](file://src/preload/ai/aiValidation.ts#L18-L26)
- [src/preload/ai/core/providerValidationRegistry.shared.ts:40-71](file://src/preload/ai/core/providerValidationRegistry.shared.ts#L40-L71)
- [src/preload/ai/core/providerValidationRegistry.manifest.ts:177-189](file://src/preload/ai/core/providerValidationRegistry.manifest.ts#L177-L189)
- [src/preload/ai/core/aiConfig.ts:371-408](file://src/preload/ai/core/aiConfig.ts#L371-L408)
- [src/preload/ai/core/aiErrorMapper.ts:25-106](file://src/preload/ai/core/aiErrorMapper.ts#L25-L106)
- [src/lib/ai/AiProvider.ts:12-22](file://src/lib/ai/AiProvider.ts#L12-L22)
- [src/lib/ai/providers/OpenAiProvider.ts:50-97](file://src/lib/ai/providers/OpenAiProvider.ts#L50-L97)
- [src/lib/ai/providers/AnthropicProvider.ts:134-183](file://src/lib/ai/providers/AnthropicProvider.ts#L134-L183)
- [src/lib/ai/providers/ollama/OllamaProvider.ts:51-362](file://src/lib/ai/providers/ollama/OllamaProvider.ts#L51-L362)

章节来源
- [src/preload/ai/core/providerRegistry.ts:93-104](file://src/preload/ai/core/providerRegistry.ts#L93-L104)
- [src/preload/ai/core/providerRuntimeAdapters.ts:51-117](file://src/preload/ai/core/providerRuntimeAdapters.ts#L51-L117)
- [src/preload/ai/core/aiProviderFactory.ts:11-32](file://src/preload/ai/core/aiProviderFactory.ts#L11-L32)
- [src/preload/ai/core/providerValidationRegistry.shared.ts:40-71](file://src/preload/ai/core/providerValidationRegistry.shared.ts#L40-L71)
- [src/preload/ai/core/providerValidationRegistry.manifest.ts:177-189](file://src/preload/ai/core/providerValidationRegistry.manifest.ts#L177-L189)
- [src/preload/ai/core/aiConfig.ts:371-408](file://src/preload/ai/core/aiConfig.ts#L371-L408)
- [src/preload/ai/aiValidation.ts:18-26](file://src/preload/ai/aiValidation.ts#L18-L26)
- [src/shared/providers/types.ts:153-166](file://src/shared/providers/types.ts#L153-L166)
- [src/shared/providers/manifests/index.ts:10-17](file://src/shared/providers/manifests/index.ts#L10-L17)
- [src/shared/providers/registry.ts:6-17](file://src/shared/providers/registry.ts#L6-L17)
- [src/lib/ai/AiProvider.ts:12-22](file://src/lib/ai/AiProvider.ts#L12-L22)
- [src/lib/ai/providers/OpenAiProvider.ts:50-97](file://src/lib/ai/providers/OpenAiProvider.ts#L50-L97)
- [src/lib/ai/providers/AnthropicProvider.ts:134-183](file://src/lib/ai/providers/AnthropicProvider.ts#L134-L183)
- [src/lib/ai/providers/ollama/OllamaProvider.ts:51-362](file://src/lib/ai/providers/ollama/OllamaProvider.ts#L51-L362)
- [src/preload/ai/core/aiErrorMapper.ts:25-106](file://src/preload/ai/core/aiErrorMapper.ts#L25-L106)

## 核心组件
- 运行时Provider注册表：集中管理Provider ID、创建工厂、流回退策略、请求目标解析、配置校验、错误映射、服务端绑定等
- 运行时适配器：封装具体Provider的构造细节（如OpenAI、Anthropic、Ollama），统一错误映射与可选特性（如服务端源支持）
- Provider工厂：根据Provider ID解析运行时注册项并创建AiProvider实例
- 验证注册表（共享/清单驱动）：提供统一的验证适配器注册与派生逻辑
- 配置解析：从快照中解析运行时配置，支持schema覆盖、环境变量回退与默认值
- 错误映射：将HTTP状态码或异常归类为应用级错误码

章节来源
- [src/preload/ai/core/providerRegistry.ts:28-83](file://src/preload/ai/core/providerRegistry.ts#L28-L83)
- [src/preload/ai/core/providerRuntimeAdapters.ts:34-44](file://src/preload/ai/core/providerRuntimeAdapters.ts#L34-L44)
- [src/preload/ai/core/aiProviderFactory.ts:11-32](file://src/preload/ai/core/aiProviderFactory.ts#L11-L32)
- [src/preload/ai/core/providerValidationRegistry.shared.ts:27-35](file://src/preload/ai/core/providerValidationRegistry.shared.ts#L27-L35)
- [src/preload/ai/core/providerValidationRegistry.manifest.ts:143-174](file://src/preload/ai/core/providerValidationRegistry.manifest.ts#L143-L174)
- [src/preload/ai/core/aiConfig.ts:371-408](file://src/preload/ai/core/aiConfig.ts#L371-L408)
- [src/preload/ai/core/aiErrorMapper.ts:25-106](file://src/preload/ai/core/aiErrorMapper.ts#L25-L106)

## 架构总览
系统通过“清单 + 适配器 + 注册表 + 工厂”的组合，实现Provider的声明式注册与运行时动态装配。

```mermaid
classDiagram
class AiProvider {
+generateAnswer(request) Promise~AiProviderResult~
+generateAnswerStream(request, onDelta) Promise~AiProviderResult~
+generateRawResultStream(request, onDelta) Promise~AiProviderResult~
}
class OpenAiChatProvider {
-runner
+generateAnswer(request)
+generateAnswerStream(request, onDelta)
+generateRawResultStream(request, onDelta)
}
class AnthropicAiProvider {
-apiKey
-model
-baseUrl
+generateAnswer(request)
}
class OllamaAiProvider {
-baseUrl
-model
-apiKey
-reasoningStrategy
+generateAnswer(request)
+generateAnswerStream(request, onDelta)
+generateRawResultStream(request, onDelta)
}
AiProvider <|.. OpenAiChatProvider
AiProvider <|.. AnthropicAiProvider
AiProvider <|.. OllamaAiProvider
```

图表来源
- [src/lib/ai/AiProvider.ts:12-22](file://src/lib/ai/AiProvider.ts#L12-L22)
- [src/lib/ai/providers/OpenAiProvider.ts:50-97](file://src/lib/ai/providers/OpenAiProvider.ts#L50-L97)
- [src/lib/ai/providers/AnthropicProvider.ts:134-183](file://src/lib/ai/providers/AnthropicProvider.ts#L134-L183)
- [src/lib/ai/providers/ollama/OllamaProvider.ts:51-362](file://src/lib/ai/providers/ollama/OllamaProvider.ts#L51-L362)

## 组件详解

### Provider注册表与动态加载
- 设计要点
  - 使用泛型注册表条目，确保Provider ID与工厂签名一致
  - 支持流回退策略、请求目标解析、配置校验、错误映射、服务端绑定与BYOK密钥处理
  - 通过清单驱动构建注册表，避免在工厂层散落Provider特有逻辑
- 动态加载机制
  - 以内置Provider清单为输入，结合运行时适配器，批量生成注册项
  - 提供查询与列表能力，便于UI与业务层选择可用Provider
- 生命周期管理
  - 注册表在模块初始化时构建，后续只读访问
  - 通过工厂方法创建Provider实例，传入信号提供者以支持取消

```mermaid
sequenceDiagram
participant UI as "调用方"
participant Factory as "aiProviderFactory"
participant Registry as "providerRegistry"
participant Adapter as "providerRuntimeAdapters"
participant Provider as "具体Provider"
UI->>Factory : "createRuntimeProvider(providerId, config, signalProvider)"
Factory->>Registry : "resolveProviderRegistryItem(providerId)"
Registry-->>Factory : "返回注册项(createRuntimeProvider, mapProviderError...)"
Factory->>Adapter : "调用createProvider(config, signalProvider)"
Adapter-->>Factory : "返回AiProvider实例"
Factory-->>UI : "AiProvider"
UI->>Provider : "generateAnswer / generateAnswerStream"
```

图表来源
- [src/preload/ai/core/aiProviderFactory.ts:20-27](file://src/preload/ai/core/aiProviderFactory.ts#L20-L27)
- [src/preload/ai/core/providerRegistry.ts:226-229](file://src/preload/ai/core/providerRegistry.ts#L226-L229)
- [src/preload/ai/core/providerRuntimeAdapters.ts:55-63](file://src/preload/ai/core/providerRuntimeAdapters.ts#L55-L63)

章节来源
- [src/preload/ai/core/providerRegistry.ts:93-104](file://src/preload/ai/core/providerRegistry.ts#L93-L104)
- [src/preload/ai/core/providerRegistry.ts:192-257](file://src/preload/ai/core/providerRegistry.ts#L192-L257)
- [src/preload/ai/core/aiProviderFactory.ts:11-32](file://src/preload/ai/core/aiProviderFactory.ts#L11-L32)
- [src/preload/ai/core/providerRuntimeAdapters.ts:51-117](file://src/preload/ai/core/providerRuntimeAdapters.ts#L51-L117)

### 运行时适配器与接口转换
- 适配器职责
  - 封装Provider构造细节（如OpenAI、Anthropic、Ollama）
  - 统一错误映射策略
  - 可选能力：服务端源支持、服务端绑定端点、有效来源解析、BYOK密钥规范化
- 接口转换与数据映射
  - 将统一的请求对象转换为各Provider的请求格式
  - 将Provider响应映射为统一的答案结构（summary/keyPoints/explanation）
  - 流式场景下，将Provider原始增量转换为统一的增量事件

章节来源
- [src/preload/ai/core/providerRuntimeAdapters.ts:34-44](file://src/preload/ai/core/providerRuntimeAdapters.ts#L34-L44)
- [src/preload/ai/core/providerRuntimeAdapters.ts:51-117](file://src/preload/ai/core/providerRuntimeAdapters.ts#L51-L117)
- [src/lib/ai/providers/OpenAiProvider.ts:50-97](file://src/lib/ai/providers/OpenAiProvider.ts#L50-L97)
- [src/lib/ai/providers/AnthropicProvider.ts:134-183](file://src/lib/ai/providers/AnthropicProvider.ts#L134-L183)
- [src/lib/ai/providers/ollama/OllamaProvider.ts:51-362](file://src/lib/ai/providers/ollama/OllamaProvider.ts#L51-L362)

### 验证注册表与配置验证策略
- 共享注册表工厂
  - 负责去重与映射，避免重复注册
- 清单驱动验证适配器
  - 依据Provider清单中的验证策略，派生出validate/listModels/validateModel等方法
  - 支持不同认证头策略（Bearer/Optional-Bearer/Anthropic）、模型列表解析策略（OpenAI/Ollama）
  - 将HTTP状态映射为应用级错误码，支持取消、401/403/429等场景
- 兼容性检查
  - 通过模型列表拉取与存在性校验，确保所选模型可用
  - 对于需要模型选择的Provider，支持二次校验

```mermaid
flowchart TD
Start(["开始"]) --> LoadManifest["加载Provider清单"]
LoadManifest --> DeriveStrategy["派生验证策略<br/>认证头/模型解析/端点"]
DeriveStrategy --> ResolveConfig["解析运行时配置<br/>覆盖/环境变量/默认值"]
ResolveConfig --> FetchModels["拉取模型列表"]
FetchModels --> RespOK{"响应成功？"}
RespOK --> |否| MapErr["映射错误码"]
MapErr --> Fail["返回失败"]
RespOK --> |是| Normalize["标准化模型ID"]
Normalize --> HasModels{"是否有模型？"}
HasModels --> |否| Fail
HasModels --> |是| Done["返回成功"]
```

图表来源
- [src/preload/ai/core/providerValidationRegistry.manifest.ts:143-174](file://src/preload/ai/core/providerValidationRegistry.manifest.ts#L143-L174)
- [src/preload/ai/aiValidation.ts:36-89](file://src/preload/ai/aiValidation.ts#L36-L89)
- [src/preload/ai/core/aiErrorMapper.ts:25-106](file://src/preload/ai/core/aiErrorMapper.ts#L25-L106)

章节来源
- [src/preload/ai/core/providerValidationRegistry.shared.ts:40-71](file://src/preload/ai/core/providerValidationRegistry.shared.ts#L40-L71)
- [src/preload/ai/core/providerValidationRegistry.manifest.ts:124-174](file://src/preload/ai/core/providerValidationRegistry.manifest.ts#L124-L174)
- [src/preload/ai/aiValidation.ts:18-26](file://src/preload/ai/aiValidation.ts#L18-L26)
- [src/preload/ai/core/aiErrorMapper.ts:25-106](file://src/preload/ai/core/aiErrorMapper.ts#L25-L106)

### AI Provider工厂与依赖注入
- 工厂职责
  - 校验Provider ID是否为内置运行时Provider
  - 解析注册项并创建AiProvider实例
  - 提供流回退策略查询
- 依赖注入
  - 工厂不直接构造Provider，而是委托给运行时适配器
  - 通过signalProvider注入取消信号，支持跨Provider的一致取消语义

章节来源
- [src/preload/ai/core/aiProviderFactory.ts:11-32](file://src/preload/ai/core/aiProviderFactory.ts#L11-L32)
- [src/preload/ai/core/providerRegistry.ts:272-274](file://src/preload/ai/core/providerRegistry.ts#L272-L274)
- [src/preload/ai/core/providerRuntimeAdapters.ts:55-63](file://src/preload/ai/core/providerRuntimeAdapters.ts#L55-L63)

### 配置解析与默认值
- 快照归一化
  - 合并多来源字段（兼容历史字段）
  - 规范化Provider来源与最后验证时间
- 运行时配置解析
  - 支持schema覆盖、环境变量回退、内置默认值
  - 优先级：override > schema > env > defaults
- 环境变量回退
  - 为OpenAI/Anthropic/Ollama等提供环境变量回退值

章节来源
- [src/preload/ai/core/aiConfig.ts:230-260](file://src/preload/ai/core/aiConfig.ts#L230-L260)
- [src/preload/ai/core/aiConfig.ts:371-408](file://src/preload/ai/core/aiConfig.ts#L371-L408)
- [src/preload/ai/core/aiConfig.ts:293-322](file://src/preload/ai/core/aiConfig.ts#L293-L322)

### 错误映射与兼容性
- 统一错误映射
  - 将Abort/401/403/429/5xx等映射为应用级错误码
  - 为特定Provider定制错误语义（如Ollama模型不支持生成）
- 兼容性策略
  - 严格流回退策略（默认抛出而非降级）
  - 服务端源支持与有效来源解析，避免客户端不支持的服务端模式

章节来源
- [src/preload/ai/core/aiErrorMapper.ts:25-106](file://src/preload/ai/core/aiErrorMapper.ts#L25-L106)
- [src/preload/ai/core/providerRegistry.ts:133-133](file://src/preload/ai/core/providerRegistry.ts#L133-L133)
- [src/preload/ai/core/providerRegistry.ts:209-224](file://src/preload/ai/core/providerRegistry.ts#L209-L224)

## 依赖关系分析
- 清单到注册表
  - 清单类型与清单聚合 → 运行时注册表工厂 → 注册表实例
- 适配器到Provider
  - 运行时适配器 → Provider工厂 → 具体Provider实现
- 验证到配置
  - 清单验证策略 → 验证注册表 → 配置解析 → 实际调用

```mermaid
graph LR
Types["shared/providers/types.ts"] --> Reg["providerRegistry.ts"]
Index["shared/providers/manifests/index.ts"] --> Reg
Reg --> Factory["aiProviderFactory.ts"]
Reg --> ValReg["providerValidationRegistry.manifest.ts"]
Reg --> Config["aiConfig.ts"]
Reg --> Err["aiErrorMapper.ts"]
Adapters["providerRuntimeAdapters.ts"] --> Reg
Factory --> OA["OpenAiProvider.ts"]
Factory --> CA["AnthropicProvider.ts"]
Factory --> OL["OllamaProvider.ts"]
ValReg --> ValPrim["aiValidation.ts"]
```

图表来源
- [src/shared/providers/types.ts:153-166](file://src/shared/providers/types.ts#L153-L166)
- [src/shared/providers/manifests/index.ts:10-17](file://src/shared/providers/manifests/index.ts#L10-L17)
- [src/preload/ai/core/providerRegistry.ts:192-257](file://src/preload/ai/core/providerRegistry.ts#L192-L257)
- [src/preload/ai/core/providerRuntimeAdapters.ts:51-117](file://src/preload/ai/core/providerRuntimeAdapters.ts#L51-L117)
- [src/preload/ai/core/aiProviderFactory.ts:20-27](file://src/preload/ai/core/aiProviderFactory.ts#L20-L27)
- [src/preload/ai/core/providerValidationRegistry.manifest.ts:177-189](file://src/preload/ai/core/providerValidationRegistry.manifest.ts#L177-L189)
- [src/preload/ai/aiValidation.ts:18-26](file://src/preload/ai/aiValidation.ts#L18-L26)
- [src/preload/ai/core/aiConfig.ts:371-408](file://src/preload/ai/core/aiConfig.ts#L371-L408)
- [src/preload/ai/core/aiErrorMapper.ts:25-106](file://src/preload/ai/core/aiErrorMapper.ts#L25-L106)
- [src/lib/ai/providers/OpenAiProvider.ts:50-97](file://src/lib/ai/providers/OpenAiProvider.ts#L50-L97)
- [src/lib/ai/providers/AnthropicProvider.ts:134-183](file://src/lib/ai/providers/AnthropicProvider.ts#L134-L183)
- [src/lib/ai/providers/ollama/OllamaProvider.ts:51-362](file://src/lib/ai/providers/ollama/OllamaProvider.ts#L51-L362)

章节来源
- [src/preload/ai/core/providerRegistry.ts:192-257](file://src/preload/ai/core/providerRegistry.ts#L192-L257)
- [src/preload/ai/core/providerRuntimeAdapters.ts:51-117](file://src/preload/ai/core/providerRuntimeAdapters.ts#L51-L117)
- [src/preload/ai/core/aiProviderFactory.ts:20-27](file://src/preload/ai/core/aiProviderFactory.ts#L20-L27)
- [src/preload/ai/core/providerValidationRegistry.manifest.ts:177-189](file://src/preload/ai/core/providerValidationRegistry.manifest.ts#L177-L189)
- [src/preload/ai/aiValidation.ts:18-26](file://src/preload/ai/aiValidation.ts#L18-L26)
- [src/preload/ai/core/aiConfig.ts:371-408](file://src/preload/ai/core/aiConfig.ts#L371-L408)
- [src/preload/ai/core/aiErrorMapper.ts:25-106](file://src/preload/ai/core/aiErrorMapper.ts#L25-L106)
- [src/lib/ai/providers/OpenAiProvider.ts:50-97](file://src/lib/ai/providers/OpenAiProvider.ts#L50-L97)
- [src/lib/ai/providers/AnthropicProvider.ts:134-183](file://src/lib/ai/providers/AnthropicProvider.ts#L134-L183)
- [src/lib/ai/providers/ollama/OllamaProvider.ts:51-362](file://src/lib/ai/providers/ollama/OllamaProvider.ts#L51-L362)

## 性能考量
- 流式传输
  - 严格流回退策略避免降级带来的不可控行为
  - Provider侧应尽量减少不必要的缓冲与转换
- 请求合并与去重
  - 在上层调用处避免重复请求相同配置
- 配置缓存
  - 配置解析结果可在短期内复用，减少IPC与JSON解析开销
- 错误快速失败
  - 未配置模型或无效密钥时尽早返回，避免无意义的网络往返

## 故障排查指南
- 常见问题定位
  - “未配置Provider”：检查模型字段与BYOK密钥要求；确认清单中byokApiKeyRequired与实际配置
  - “401/403”：核对密钥有效性与权限范围；查看错误映射是否正确
  - “429/5xx”：区分可重试与不可重试错误，合理退避
  - “Ollama模型不支持生成”：确认模型具备聊天能力
- 调试建议
  - 开启Provider能力计划日志，观察推理字段提取策略
  - 使用验证注册表进行模型列表与单模型校验
  - 在工厂层注入AbortSignal，确保长耗时请求可取消

章节来源
- [src/preload/ai/core/aiErrorMapper.ts:25-106](file://src/preload/ai/core/aiErrorMapper.ts#L25-L106)
- [src/preload/ai/core/providerValidationRegistry.manifest.ts:143-174](file://src/preload/ai/core/providerValidationRegistry.manifest.ts#L143-L174)
- [src/preload/ai/aiValidation.ts:77-107](file://src/preload/ai/aiValidation.ts#L77-L107)
- [src/lib/ai/providers/ollama/OllamaProvider.ts:69-79](file://src/lib/ai/providers/ollama/OllamaProvider.ts#L69-L79)

## 结论
该系统通过“清单 + 适配器 + 注册表 + 工厂”的分层设计，实现了Provider的声明式注册、统一验证与可扩展的运行时装配。其核心优势在于：
- 清单驱动的可维护性与一致性
- 适配器层的隔离与可替换性
- 工厂与配置解析的清晰边界
- 验证与错误映射的策略化与可扩展

## 附录

### 扩展开发指南
- 新增Provider步骤
  - 在清单中添加Provider元数据（domains、requestPolicy、validationAdapter、errorMapper等）
  - 在运行时适配器中实现createProvider与错误映射
  - 在运行时注册表中导出Provider ID与适配器映射
  - 如需验证能力，补充验证策略并在验证注册表中启用
- 自定义Provider实现要点
  - 遵循AiProvider接口，支持generateAnswer与可选流式接口
  - 在适配器中处理认证头、模型参数与错误映射
  - 若支持服务端源或绑定端点，提供相应能力开关与解析逻辑
- 调试技巧
  - 使用验证注册表进行离线/半离线验证
  - 通过配置解析覆盖与环境变量回退快速切换后端
  - 在Provider内部记录能力计划与推理字段提取日志

章节来源
- [src/shared/providers/types.ts:153-166](file://src/shared/providers/types.ts#L153-L166)
- [src/shared/providers/manifests/index.ts:10-17](file://src/shared/providers/manifests/index.ts#L10-L17)
- [src/preload/ai/core/providerRuntimeAdapters.ts:51-117](file://src/preload/ai/core/providerRuntimeAdapters.ts#L51-L117)
- [src/preload/ai/core/providerRegistry.ts:192-257](file://src/preload/ai/core/providerRegistry.ts#L192-L257)
- [src/preload/ai/core/providerValidationRegistry.manifest.ts:177-189](file://src/preload/ai/core/providerValidationRegistry.manifest.ts#L177-L189)
- [src/preload/ai/core/aiConfig.ts:371-408](file://src/preload/ai/core/aiConfig.ts#L371-L408)
- [src/lib/ai/AiProvider.ts:12-22](file://src/lib/ai/AiProvider.ts#L12-L22)