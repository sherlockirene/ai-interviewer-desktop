# Schema标准化框架

<cite>
**本文档引用的文件**
- [src/shared/providers/types.ts](file://src/shared/providers/types.ts)
- [src/shared/providers/registry.ts](file://src/shared/providers/registry.ts)
- [src/shared/providers/index.ts](file://src/shared/providers/index.ts)
- [src/shared/providers/manifests/index.ts](file://src/shared/providers/manifests/index.ts)
- [src/shared/providers/manifests/openaiManifest.ts](file://src/shared/providers/manifests/openaiManifest.ts)
- [src/shared/providers/nonAiManifests.ts](file://src/shared/providers/nonAiManifests.ts)
- [src/shared/secrets/providerCredentialSchema.ts](file://src/shared/secrets/providerCredentialSchema.ts)
- [src/shared/secrets/types.ts](file://src/shared/secrets/types.ts)
- [src/shared/stt/types.ts](file://src/shared/stt/types.ts)
- [src/shared/stt/providerCapabilities.ts](file://src/shared/stt/providerCapabilities.ts)
- [src/shared/stt/sttTuningConfig.ts](file://src/shared/stt/sttTuningConfig.ts)
- [src/shared/ai/types.ts](file://src/shared/ai/types.ts)
- [src/shared/settings/aiProviderConfigMigration.ts](file://src/shared/settings/aiProviderConfigMigration.ts)
- [src/lib/ai/extraction/schemas/resumeSchema.ts](file://src/lib/ai/extraction/schemas/resumeSchema.ts)
- [src/lib/ai/extraction/schemas/jobSchema.ts](file://src/lib/ai/extraction/schemas/jobSchema.ts)
- [src/lib/ai/extraction/adapters/resumeAdapter.ts](file://src/lib/ai/extraction/adapters/resumeAdapter.ts)
- [src/lib/ai/extraction/adapters/jobAdapter.ts](file://src/lib/ai/extraction/adapters/jobAdapter.ts)
- [src/lib/ai/extraction/prompts/resumePrompt.ts](file://src/lib/ai/extraction/prompts/resumePrompt.ts)
- [src/lib/ai/extraction/prompts/jobPrompt.ts](file://src/lib/ai/extraction/prompts/jobPrompt.ts)
- [src/lib/ai/extraction/ResumeExtractionService.ts](file://src/lib/ai/extraction/ResumeExtractionService.ts)
- [src/lib/ai/extraction/JobDescriptionExtractionService.ts](file://src/lib/ai/extraction/JobDescriptionExtractionService.ts)
- [src/lib/ai/extraction/index.ts](file://src/lib/ai/extraction/index.ts)
</cite>

## 更新摘要
**所做更改**
- 新增Schema C系统的完整实现说明
- 添加字段定义系统和适配器模式的详细分析
- 引入提示词构建系统的架构说明
- 更新架构概览以反映新的抽取服务集成
- 增强数据流序列以包含Schema C处理流程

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

Schema标准化框架是AI面试系统中的核心基础设施，负责统一管理各种外部服务提供商的配置、验证和运行时行为。该框架通过标准化的数据结构和契约，确保不同AI、STT、OCR等服务提供商能够在统一的架构下协同工作。

**更新** 框架现已集成了全新的Schema C系统，这是一个基于标准化字段定义的抽取框架，专门用于简历和岗位描述的结构化信息提取。该系统包括字段定义系统、适配器模式和提示词构建系统三个核心组件。

框架的核心目标包括：
- 提供统一的Provider Manifest标准
- 标准化凭据管理和验证流程
- 统一错误映射和降级策略
- 支持多域服务提供商（AI、STT、OCR等）
- 实现向后兼容的配置迁移机制
- **新增** 支持Schema C字段定义系统
- **新增** 实现适配器模式进行数据转换
- **新增** 构建Schema驱动的提示词系统

## 项目结构

Schema标准化框架主要分布在以下目录中：

```mermaid
graph TB
subgraph "共享类型定义"
A[src/shared/providers/types.ts]
B[src/shared/ai/types.ts]
C[src/shared/stt/types.ts]
D[src/shared/secrets/types.ts]
end
subgraph "Provider注册表"
E[src/shared/providers/registry.ts]
F[src/shared/providers/index.ts]
G[src/shared/providers/manifests/index.ts]
end
subgraph "具体Provider实现"
H[src/shared/providers/manifests/openaiManifest.ts]
I[src/shared/providers/nonAiManifests.ts]
end
subgraph "凭据管理"
J[src/shared/secrets/providerCredentialSchema.ts]
end
subgraph "STT配置"
K[src/shared/stt/providerCapabilities.ts]
L[src/shared/stt/sttTuningConfig.ts]
end
subgraph "配置迁移"
M[src/shared/settings/aiProviderConfigMigration.ts]
end
subgraph "Schema C系统"
N[src/lib/ai/extraction/schemas/]
O[src/lib/ai/extraction/adapters/]
P[src/lib/ai/extraction/prompts/]
Q[src/lib/ai/extraction/services/]
end
A --> E
B --> F
C --> G
D --> J
E --> F
F --> G
G --> H
G --> I
J --> H
K --> H
L --> H
M --> H
N --> O
O --> P
P --> Q
```

**图表来源**
- [src/shared/providers/types.ts:1-173](file://src/shared/providers/types.ts#L1-L173)
- [src/shared/providers/registry.ts:1-22](file://src/shared/providers/registry.ts#L1-L22)
- [src/shared/providers/index.ts:1-85](file://src/shared/providers/index.ts#L1-L85)
- [src/lib/ai/extraction/index.ts:1-15](file://src/lib/ai/extraction/index.ts#L1-L15)

**章节来源**
- [src/shared/providers/types.ts:1-173](file://src/shared/providers/types.ts#L1-L173)
- [src/shared/providers/registry.ts:1-22](file://src/shared/providers/registry.ts#L1-L22)
- [src/shared/providers/index.ts:1-85](file://src/shared/providers/index.ts#L1-L85)
- [src/lib/ai/extraction/index.ts:1-15](file://src/lib/ai/extraction/index.ts#L1-L15)

## 核心组件

### Provider Manifest标准

Provider Manifest是整个Schema标准化框架的核心，它定义了如何描述和配置不同的服务提供商。

```mermaid
classDiagram
class BuiltinAiProviderManifest {
+string id
+ProviderDomain[] domains
+ProviderSourceCapabilities sourceCapabilities
+ProviderRuntimeDefaults runtimeDefaults
+ProviderCapabilityDefaults capabilityDefaults
+ValidationAdapter validationAdapter
+RequestPolicy requestPolicy
+ErrorMapper errorMapper
+FallbackPolicy fallbackPolicy
+ProviderUiManifest ui
+SecretFieldsConfig secretFields
}
class ProviderDomain {
<<enumeration>>
+ai
+embedding
+stt
+ocr
}
class ProviderSourceCapabilities {
+boolean byok
+boolean server
}
class ValidationAdapter {
+validate : Validate
+listModels? : ListModels
+validateModel? : ValidateModel
+boolean modelListRequired
}
class RequestPolicy {
+string endpoint
+boolean byokApiKeyRequired
+StreamConfig stream
+ServerBinding serverBinding?
+ResponseFormat response_format?
}
BuiltinAiProviderManifest --> ProviderDomain : 使用
BuiltinAiProviderManifest --> ProviderSourceCapabilities : 包含
BuiltinAiProviderManifest --> ValidationAdapter : 包含
BuiltinAiProviderManifest --> RequestPolicy : 包含
```

**图表来源**
- [src/shared/providers/types.ts:14-166](file://src/shared/providers/types.ts#L14-L166)

### Schema C字段定义系统

**新增** Schema C系统引入了全新的字段定义系统，为简历和岗位描述提供标准化的结构化信息提取能力。

```mermaid
classDiagram
class SchemaDefinition {
+SchemaGroup[] groups
+FieldDefinition[] core
+FieldDefinition[] profile
+FieldDefinition[] contact
+FieldDefinition[] workExperience
+FieldDefinition[] projectExperience
+FieldDefinition[] jobIntention
}
class FieldDefinition {
+string key
+string label
+FieldType type
+boolean required
+string description
+string[] options
+DisplayMode displayMode
+FieldDefinition[] fields
}
class SchemaGroup {
+string key
+string label
+string description
}
class FieldType {
<<enumeration>>
+text
+array
+enum
+date
+number
+boolean
+nested
}
class DisplayMode {
<<enumeration>>
+chips
+list
+collapsible
+text
}
SchemaDefinition --> SchemaGroup : 组织
SchemaDefinition --> FieldDefinition : 包含
FieldDefinition --> FieldType : 使用
FieldDefinition --> DisplayMode : 使用
```

**图表来源**
- [src/lib/ai/extraction/schemas/resumeSchema.ts:4-36](file://src/lib/ai/extraction/schemas/resumeSchema.ts#L4-L36)
- [src/lib/ai/extraction/schemas/jobSchema.ts:6-28](file://src/lib/ai/extraction/schemas/jobSchema.ts#L6-L28)

### 凭据管理Schema

凭据管理框架提供了统一的凭据存储和验证机制：

```mermaid
classDiagram
class ByokCredentialProviderSchema {
+string providerId
+string[] requiredFields
+string[] optionalFields
+string defaultRevealField
+string legacySingleValueField
}
class ByokSecretSummary {
+string keyId
+string? label
+string displayMask
+number createdAt
+number updatedAt
+number? lastVerifiedAt
}
class ByokSecretCredentialSummary {
+string credentialId
+string? label
+string displayMask
+number createdAt
+number updatedAt
+number? lastVerifiedAt
}
ByokCredentialProviderSchema --> ByokSecretSummary : 生成
ByokCredentialProviderSchema --> ByokSecretCredentialSummary : 生成
```

**图表来源**
- [src/shared/secrets/providerCredentialSchema.ts:7-13](file://src/shared/secrets/providerCredentialSchema.ts#L7-L13)
- [src/shared/secrets/types.ts:6-25](file://src/shared/secrets/types.ts#L6-L25)

### STT配置Schema

STT（语音转文本）模块的配置标准化：

```mermaid
classDiagram
class SttProviderId {
<<enumeration>>
+macos
+openai
+tencent-asr
}
class SttListenConfig {
+SttBaseConfig
+VadConfig
+TencentSttConfig
}
class VadConfig {
+number? sentenceWindowSec
+boolean? sentenceTrimLeadingSilence
+number? sentenceMinSpeechMs
+string? vadEngine
+boolean? vadCompactEnabled
+SttTuningConfig? sttTuningConfig
}
class SttTuningConfig {
+boolean energyGateEnabled
+boolean windowingEnabled
+boolean sileroRefineEnabled
+number captureWindowSec
+number rightEdgeProtectionSec
+number preRollMs
+number hangoverMs
+number mergeGapMs
+number minSpeechMs
+boolean eventDrivenEnabled
+boolean adaptiveGateEnabled
+number sendRefineWaitMs
+number fallbackIntervalSec
+number refineSliceSec
+number minUnrefinedSec
+number maxQueuePending
+number degradeFailThreshold
+number recoverProbeSec
+number patchHighlightMs
+boolean showRefineDiagnostics
}
SttListenConfig --> SttBaseConfig : 组合
SttListenConfig --> VadConfig : 组合
SttListenConfig --> TencentSttConfig : 组合
VadConfig --> SttTuningConfig : 包含
```

**图表来源**
- [src/shared/stt/types.ts:9-79](file://src/shared/stt/types.ts#L9-L79)
- [src/shared/stt/sttTuningConfig.ts:3-24](file://src/shared/stt/sttTuningConfig.ts#L3-L24)

**章节来源**
- [src/shared/providers/types.ts:14-173](file://src/shared/providers/types.ts#L14-L173)
- [src/lib/ai/extraction/schemas/resumeSchema.ts:1-459](file://src/lib/ai/extraction/schemas/resumeSchema.ts#L1-L459)
- [src/lib/ai/extraction/schemas/jobSchema.ts:1-422](file://src/lib/ai/extraction/schemas/jobSchema.ts#L1-L422)
- [src/shared/secrets/providerCredentialSchema.ts:19-52](file://src/shared/secrets/providerCredentialSchema.ts#L19-L52)
- [src/shared/stt/types.ts:1-200](file://src/shared/stt/types.ts#L1-L200)
- [src/shared/stt/sttTuningConfig.ts:1-196](file://src/shared/stt/sttTuningConfig.ts#L1-L196)

## 架构概览

Schema标准化框架采用分层架构设计，通过Manifest注册表实现Provider的动态发现和配置管理。**更新** 新增的Schema C系统通过抽取服务、适配器和提示词构建器形成完整的数据处理流水线。

```mermaid
graph TB
subgraph "应用层"
A[UI界面]
B[业务逻辑层]
end
subgraph "Schema标准化层"
C[Provider注册表]
D[Manifest解析器]
E[凭据管理器]
F[配置验证器]
end
subgraph "Schema C系统"
G[抽取服务]
H[适配器层]
I[提示词构建器]
J[结果解释器]
end
subgraph "外部服务层"
K[AI服务提供商]
L[STT服务提供商]
M[OCR服务提供商]
N[其他服务提供商]
end
A --> B
B --> C
C --> D
D --> E
D --> F
E --> K
E --> L
E --> M
E --> N
G --> H
H --> I
I --> J
J --> K
F --> G
F --> H
F --> I
F --> J
```

**图表来源**
- [src/shared/providers/registry.ts:6-17](file://src/shared/providers/registry.ts#L6-L17)
- [src/shared/providers/index.ts:15-29](file://src/shared/providers/index.ts#L15-L29)
- [src/lib/ai/extraction/index.ts:8-15](file://src/lib/ai/extraction/index.ts#L8-L15)

### 数据流序列

**更新** 新增Schema C系统的数据处理流程，包括抽取、适配和提示词构建的完整序列。

```mermaid
sequenceDiagram
participant UI as 用户界面
participant REG as Provider注册表
participant MAN as Manifest解析器
participant SEC as 凭据管理器
participant SVC as 外部服务
participant EX as 抽取服务
participant AD as 适配器
participant PR as 提示词构建器
UI->>REG : 请求Provider列表
REG->>MAN : 解析Manifest
MAN-->>REG : 返回标准化配置
REG-->>UI : 返回可用Provider清单
UI->>SEC : 验证凭据
SEC->>SEC : 校验Schema
SEC->>SVC : 测试连接
SVC-->>SEC : 返回验证结果
UI->>EX : 提交文本进行抽取
EX->>PR : 构建Schema驱动的提示词
PR-->>EX : 返回优化后的提示词
EX->>SVC : 执行AI抽取
SVC-->>EX : 返回结构化结果
EX->>AD : 适配为内部格式
AD-->>UI : 返回标准化数据
UI->>SVC : 执行API调用
SVC-->>UI : 返回响应数据
```

**图表来源**
- [src/shared/providers/index.ts:27-29](file://src/shared/providers/index.ts#L27-L29)
- [src/shared/secrets/providerCredentialSchema.ts:19-52](file://src/shared/secrets/providerCredentialSchema.ts#L19-L52)
- [src/lib/ai/extraction/ResumeExtractionService.ts:46-85](file://src/lib/ai/extraction/ResumeExtractionService.ts#L46-L85)
- [src/lib/ai/extraction/adapters/resumeAdapter.ts:182-218](file://src/lib/ai/extraction/adapters/resumeAdapter.ts#L182-L218)

**章节来源**
- [src/shared/providers/registry.ts:1-22](file://src/shared/providers/registry.ts#L1-L22)
- [src/shared/providers/index.ts:1-85](file://src/shared/providers/index.ts#L1-L85)
- [src/lib/ai/extraction/index.ts:1-15](file://src/lib/ai/extraction/index.ts#L1-L15)

## 详细组件分析

### Provider注册表系统

Provider注册表系统负责管理所有内置Provider的Manifest，并提供查找和验证功能：

```mermaid
flowchart TD
A[创建注册表] --> B{验证Manifest唯一性}
B --> |重复ID| C[抛出错误]
B --> |唯一ID| D[添加到注册表]
D --> E[返回只读注册表]
F[查询Provider] --> G{检查ID存在}
G --> |不存在| H[抛出错误]
G --> |存在| I[返回Manifest]
J[列出Provider ID] --> K[遍历Manifest列表]
K --> L[提取ID字段]
L --> M[返回ID数组]
```

**图表来源**
- [src/shared/providers/registry.ts:6-17](file://src/shared/providers/registry.ts#L6-L17)
- [src/shared/providers/index.ts:27-29](file://src/shared/providers/index.ts#L27-L29)

### Schema C抽取服务系统

**新增** Schema C系统的核心组件，提供简历和岗位描述的结构化抽取能力。

```mermaid
flowchart TD
A[输入原始文本] --> B[构建Schema驱动提示词]
B --> C[发送到AI服务]
C --> D[接收结构化结果]
D --> E[适配器转换]
E --> F[生成标题和摘要]
F --> G[构建上下文提示]
G --> H[返回标准化结果]
I[缓存机制] --> A
J[错误处理] --> A
```

**图表来源**
- [src/lib/ai/extraction/ResumeExtractionService.ts:46-85](file://src/lib/ai/extraction/ResumeExtractionService.ts#L46-L85)
- [src/lib/ai/extraction/JobDescriptionExtractionService.ts:76-85](file://src/lib/ai/extraction/JobDescriptionExtractionService.ts#L76-L85)

### 凭据Schema构建流程

凭据Schema构建系统实现了从Manifest到实际Schema的转换：

```mermaid
flowchart TD
A[输入Provider ID] --> B[解析Manifest]
B --> C{检查byokAdd字段}
C --> |不存在| D[返回undefined]
C --> |存在| E[提取字段列表]
E --> F{处理特殊Provider}
F --> |Ollama| G[应用特殊规则]
F --> |其他| H[应用通用规则]
G --> I[分类必需/可选字段]
H --> I
I --> J[构建Schema对象]
J --> K[设置默认显示字段]
K --> L[返回Schema]
M[批量构建] --> N[遍历所有Manifest]
N --> O[逐个构建Schema]
O --> P[合并到结果对象]
P --> Q[添加遗留STT Provider]
Q --> R[返回完整Schema集合]
```

**图表来源**
- [src/shared/secrets/providerCredentialSchema.ts:19-52](file://src/shared/secrets/providerCredentialSchema.ts#L19-L52)
- [src/shared/secrets/providerCredentialSchema.ts:57-81](file://src/shared/secrets/providerCredentialSchema.ts#L57-L81)

### STT配置标准化

STT配置标准化系统确保不同Provider的配置参数能够统一处理：

```mermaid
flowchart TD
A[输入配置] --> B[应用默认值]
B --> C[数值范围限制]
C --> D[布尔值规范化]
D --> E[整数类型处理]
E --> F[边界条件检查]
F --> G[返回标准化配置]
H[配置验证] --> I{检查必填字段}
I --> |缺失| J[抛出验证错误]
I --> |完整| K[检查格式正确性]
K --> L{检查范围限制}
L --> |超出| M[使用默认值]
L --> |在范围内| N[使用输入值]
M --> O[继续验证]
N --> O
O --> P[返回验证结果]
```

**图表来源**
- [src/shared/stt/sttTuningConfig.ts:98-195](file://src/shared/stt/sttTuningConfig.ts#L98-L195)

**章节来源**
- [src/shared/providers/registry.ts:1-22](file://src/shared/providers/registry.ts#L1-L22)
- [src/lib/ai/extraction/schemas/resumeSchema.ts:397-459](file://src/lib/ai/extraction/schemas/resumeSchema.ts#L397-L459)
- [src/lib/ai/extraction/schemas/jobSchema.ts:363-422](file://src/lib/ai/extraction/schemas/jobSchema.ts#L363-L422)
- [src/shared/secrets/providerCredentialSchema.ts:1-126](file://src/shared/secrets/providerCredentialSchema.ts#L1-L126)
- [src/shared/stt/sttTuningConfig.ts:1-196](file://src/shared/stt/sttTuningConfig.ts#L1-L196)

### 具体Provider实现示例

以OpenAI为例，展示完整的Provider Manifest实现：

```mermaid
classDiagram
class OPENAI_MANIFEST {
+string id = "openai"
+string[] domains = ["ai", "embedding", "stt"]
+ProviderSourceCapabilities sourceCapabilities
+ProviderRuntimeDefaults runtimeDefaults
+ProviderCapabilityDefaults capabilityDefaults
+ValidationAdapter validationAdapter
+RequestPolicy requestPolicy
+ErrorMapper errorMapper
+FallbackPolicy fallbackPolicy
+ProviderUiManifest ui
}
class ProviderSourceCapabilities {
+boolean byok = true
+boolean server = false
}
class ProviderRuntimeDefaults {
+string baseUrl = "https : //api.openai.com/v1"
+string model = ""
+string[] defaultModels
}
class ValidationAdapter {
+Validate validate
+ListModels listModels
+ValidateModel validateModel
+boolean modelListRequired = true
}
OPENAI_MANIFEST --> ProviderSourceCapabilities : 包含
OPENAI_MANIFEST --> ProviderRuntimeDefaults : 包含
OPENAI_MANIFEST --> ValidationAdapter : 包含
```

**图表来源**
- [src/shared/providers/manifests/openaiManifest.ts:4-67](file://src/shared/providers/manifests/openaiManifest.ts#L4-L67)

**章节来源**
- [src/shared/providers/manifests/openaiManifest.ts:1-68](file://src/shared/providers/manifests/openaiManifest.ts#L1-L68)

## 依赖关系分析

Schema标准化框架的依赖关系呈现清晰的层次结构。**更新** 新增Schema C系统的依赖关系，展示从抽取服务到适配器再到提示词构建器的完整链路。

```mermaid
graph TB
subgraph "基础类型层"
A[providers/types.ts]
B[secrets/types.ts]
C[stt/types.ts]
D[ai/types.ts]
E[interview-context/types.ts]
end
subgraph "注册表层"
F[providers/registry.ts]
G[providers/index.ts]
H[providers/manifests/index.ts]
end
subgraph "实现层"
I[providers/manifests/*.ts]
J[secrets/providerCredentialSchema.ts]
K[stt/providerCapabilities.ts]
L[stt/sttTuningConfig.ts]
M[settings/aiProviderConfigMigration.ts]
end
subgraph "Schema C层"
N[extraction/schemas/*.ts]
O[extraction/adapters/*.ts]
P[extraction/prompts/*.ts]
Q[extraction/services/*.ts]
R[resultInterpreters/*.ts]
end
A --> F
B --> J
C --> K
C --> L
D --> G
E --> N
F --> G
G --> H
H --> I
J --> I
K --> I
L --> I
M --> I
N --> O
O --> P
P --> Q
Q --> R
```

**图表来源**
- [src/shared/providers/types.ts:1-173](file://src/shared/providers/types.ts#L1-L173)
- [src/shared/providers/registry.ts:1-22](file://src/shared/providers/registry.ts#L1-L22)
- [src/shared/providers/index.ts:1-85](file://src/shared/providers/index.ts#L1-L85)
- [src/lib/ai/extraction/index.ts:8-15](file://src/lib/ai/extraction/index.ts#L8-L15)

### 循环依赖检测

通过分析依赖关系，可以确认框架没有循环依赖：

- 类型定义文件之间无直接导入关系
- 注册表依赖于类型定义但不反向依赖
- 具体实现依赖于注册表但不反向依赖
- **新增** Schema C系统各层之间保持单向依赖关系
- 各层之间保持单向依赖关系

**章节来源**
- [src/shared/providers/types.ts:1-173](file://src/shared/providers/types.ts#L1-L173)
- [src/shared/providers/registry.ts:1-22](file://src/shared/providers/registry.ts#L1-L22)
- [src/shared/providers/index.ts:1-85](file://src/shared/providers/index.ts#L1-L85)
- [src/lib/ai/extraction/index.ts:1-15](file://src/lib/ai/extraction/index.ts#L1-L15)

## 性能考虑

Schema标准化框架在设计时充分考虑了性能优化。**更新** 新增Schema C系统的性能优化策略。

### 内存优化策略
- 使用只读注册表避免重复创建对象
- 缓存已解析的Manifest以减少重复计算
- 按需加载Provider实现，支持延迟初始化
- **新增** 抽取结果缓存机制，避免重复处理相同文本
- **新增** 字段定义缓存，减少重复的Schema解析开销

### 计算效率优化
- 数值范围验证使用快速边界检查而非复杂算法
- Schema构建采用一次性处理避免重复验证
- 配置归一化使用预分配内存减少GC压力
- **新增** 适配器使用映射表进行快速字段转换
- **新增** 提示词构建器缓存常用模板字符串

### 并发处理
- Provider查询操作支持并发访问
- 凭据验证采用异步非阻塞模式
- 配置缓存支持多线程安全访问
- **新增** 抽取服务支持并发处理多个文本
- **新增** 结果解释器采用流式处理减少内存占用

## 故障排除指南

### 常见问题及解决方案

**Provider ID重复错误**
- 症状：注册表创建时抛出重复ID错误
- 原因：多个Manifest使用相同ID
- 解决方案：检查Manifest ID唯一性，修改冲突ID

**凭据验证失败**
- 症状：凭据Schema构建返回undefined
- 原因：Manifest缺少byokAdd配置或字段类型不匹配
- 解决方案：检查Manifest的ui.byokAdd字段配置

**配置范围超界**
- 症状：STT配置归一化后使用默认值
- 原因：输入配置超出预定义范围
- 解决方案：调整配置值到允许范围内

**新增** Schema C系统相关问题
- **症状**：抽取结果为空或不完整
- **原因**：提示词构建失败或AI服务响应异常
- **解决方法**：检查Schema定义是否完整，验证适配器映射关系
- **症状**：适配器转换错误
- **原因**：字段映射表缺失或数据格式不匹配
- **解决方法**：更新字段映射表，确保数据类型一致性
- **症状**：提示词构建器报错
- **原因**：Schema定义格式错误或字段描述缺失
- **解决方法**：验证Schema定义的完整性和一致性

**章节来源**
- [src/shared/providers/registry.ts:11-13](file://src/shared/providers/registry.ts#L11-L13)
- [src/shared/secrets/providerCredentialSchema.ts:22-25](file://src/shared/secrets/providerCredentialSchema.ts#L22-L25)
- [src/shared/stt/sttTuningConfig.ts:32-38](file://src/shared/stt/sttTuningConfig.ts#L32-L38)

## 结论

Schema标准化框架为AI面试系统提供了强大的基础设施支持，通过统一的Manifest标准、标准化的凭据管理和配置验证机制，实现了多域服务提供商的无缝集成。**更新** 新增的Schema C系统进一步增强了框架的能力，提供了完整的结构化信息抽取解决方案。

该框架具有以下优势：

1. **高度标准化**：统一的数据结构和契约定义
2. **强扩展性**：支持新Provider的动态添加
3. **安全性**：完善的凭据管理和验证机制
4. **可靠性**：健壮的错误处理和降级策略
5. **性能优化**：高效的内存使用和计算优化
6. ****新增** 结构化抽取能力**：通过Schema C系统提供简历和岗位描述的标准化抽取
7. ****新增** 适配器模式**：实现不同数据格式间的无缝转换
8. ****新增** 提示词构建系统**：基于Schema的智能提示词生成机制

框架的设计充分体现了现代软件架构的最佳实践，为系统的长期发展奠定了坚实的基础。Schema C系统的引入标志着框架从简单的Provider管理扩展为完整的AI信息抽取平台，为AI面试系统的智能化发展提供了强有力的技术支撑。