# 简历Schema定义

<cite>
**本文档引用的文件**
- [resumeSchema.ts](file://src/lib/ai/extraction/schemas/resumeSchema.ts)
- [resumeAdapter.ts](file://src/lib/ai/extraction/adapters/resumeAdapter.ts)
- [resumePrompt.ts](file://src/lib/ai/extraction/prompts/resumePrompt.ts)
- [types.ts](file://src/shared/interview-context/types.ts)
- [resumeSchema.test.ts](file://src/lib/ai/extraction/schemas/__test__/resumeSchema.test.ts)
- [index.ts](file://src/lib/ai/extraction/index.ts)
- [interviewContextSessionState.ts](file://src/renderer/features/interview/hooks/interviewContextSessionState.ts)
- [createExtractionProvider.ts](file://src/renderer/application/runtime/factories/createExtractionProvider.ts)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构概览](#项目结构概览)
3. [核心组件分析](#核心组件分析)
4. [架构概览](#架构概览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能考虑](#性能考虑)
8. [故障排除指南](#故障排除指南)
9. [结论](#结论)

## 简介

本文件详细介绍了AI面试系统中的简历Schema定义体系。该系统采用Scheme C标准化字段设计，通过结构化的Schema定义、适配器转换和提示工程，实现了对简历文本的智能解析和结构化提取。

系统的核心价值在于提供了一套完整的简历信息抽取解决方案，包括字段标准化、数据清洗、上下文构建等功能，为后续的AI面试对话提供了丰富的候选人背景信息。

## 项目结构概览

简历Schema系统由四个主要层次组成：

```mermaid
graph TB
subgraph "Schema定义层"
A[ResumeSchema.ts<br/>字段定义]
B[SchemaGroups<br/>分组结构]
end
subgraph "适配器层"
C[resumeAdapter.ts<br/>数据转换]
D[字段映射<br/>兼容性处理]
end
subgraph "提示工程层"
E[resumePrompt.ts<br/>提取提示]
F[系统提示<br/>指令规范]
end
subgraph "类型定义层"
G[types.ts<br/>数据类型]
H[ExtractedResumeInfo<br/>动态字段]
end
A --> C
C --> E
E --> G
B --> D
D --> F
```

**图表来源**
- [resumeSchema.ts:1-459](file://src/lib/ai/extraction/schemas/resumeSchema.ts#L1-L459)
- [resumeAdapter.ts:1-349](file://src/lib/ai/extraction/adapters/resumeAdapter.ts#L1-L349)
- [resumePrompt.ts:1-183](file://src/lib/ai/extraction/prompts/resumePrompt.ts#L1-L183)
- [types.ts:1-66](file://src/shared/interview-context/types.ts#L1-L66)

**章节来源**
- [resumeSchema.ts:1-50](file://src/lib/ai/extraction/schemas/resumeSchema.ts#L1-L50)
- [resumeAdapter.ts:1-98](file://src/lib/ai/extraction/adapters/resumeAdapter.ts#L1-L98)
- [resumePrompt.ts:1-107](file://src/lib/ai/extraction/prompts/resumePrompt.ts#L1-L107)

## 核心组件分析

### 字段类型系统

简历Schema定义了完整的字段类型系统，支持多种数据类型的标准化处理：

```mermaid
classDiagram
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
class ResumeFieldDefinition {
+string key
+string label
+FieldType type
+boolean required
+string description
+string[] options
+DisplayMode displayMode
+ResumeFieldDefinition[] fields
}
class SchemaGroup {
+string key
+string label
+string description
}
ResumeFieldDefinition --> FieldType
ResumeFieldDefinition --> DisplayMode
SchemaGroup --> ResumeFieldDefinition
```

**图表来源**
- [resumeSchema.ts:4-22](file://src/lib/ai/extraction/schemas/resumeSchema.ts#L4-L22)

### 分组架构

系统采用10个逻辑分组来组织简历字段，每个分组都有明确的业务含义：

| 分组键 | 中文标签 | 描述 | 字段数量 |
|--------|----------|------|----------|
| core | 核心信息 | 简历最关键的基础信息 | 4 |
| profile | 个人信息 | 候选人的基本个人信息 | 7 |
| contact | 联系方式 | 联系方式和社交网络 | 6 |
| currentStatus | 当前状态 | 求职状态和可用性 | 3 |
| education | 教育背景 | 学历和学术经历 | 3 |
| workExperience | 工作经历 | 过往工作经历 | 9 |
| projectExperience | 项目经历 | 重要项目经验 | 7 |
| jobIntention | 求职意向 | 期望职位和工作方向 | 5 |
| selfEvaluation | 自我评价 | 个人优势和特点 | 3 |
| professional | 专业能力 | 专业技能和认证 | 5 |

**章节来源**
- [resumeSchema.ts:38-50](file://src/lib/ai/extraction/schemas/resumeSchema.ts#L38-L50)
- [resumeSchema.ts:52-380](file://src/lib/ai/extraction/schemas/resumeSchema.ts#L52-L380)

## 架构概览

简历Schema系统的整体架构采用分层设计，确保了系统的可维护性和扩展性：

```mermaid
sequenceDiagram
participant Client as 客户端
participant Prompt as 提示工程
participant Adapter as 数据适配器
participant Types as 类型系统
participant UI as 用户界面
Client->>Prompt : 输入简历文本
Prompt->>Prompt : 构建提取提示
Prompt->>Adapter : 发送AI响应
Adapter->>Adapter : 字段映射和清洗
Adapter->>Types : 转换为结构化数据
Types->>UI : 提供标准化字段
UI->>UI : 渲染简历信息
```

**图表来源**
- [resumePrompt.ts:60-107](file://src/lib/ai/extraction/prompts/resumePrompt.ts#L60-L107)
- [resumeAdapter.ts:182-218](file://src/lib/ai/extraction/adapters/resumeAdapter.ts#L182-L218)
- [types.ts:19-32](file://src/shared/interview-context/types.ts#L19-L32)

## 详细组件分析

### 字段定义组件

每个字段都具有完整的元数据定义，支持复杂的业务场景：

```mermaid
flowchart TD
Start([字段定义开始]) --> DefineKey["定义字段键值<br/>唯一标识符"]
DefineKey --> DefineLabel["设置显示标签<br/>用户可见名称"]
DefineLabel --> DefineType["确定数据类型<br/>text/array/enum/date"]
DefineType --> CheckType{"是否为数组类型?"}
CheckType --> |是| DefineDisplay["设置显示模式<br/>chips/list/collapsible"]
CheckType --> |否| CheckRequired{"是否必需字段?"}
DefineDisplay --> CheckRequired
CheckRequired --> |是| MarkRequired["标记为必需"]
CheckRequired --> |否| AddOptions["添加枚举选项<br/>如适用"]
MarkRequired --> AddOptions
AddOptions --> End([字段定义完成])
```

**图表来源**
- [resumeSchema.ts:7-16](file://src/lib/ai/extraction/schemas/resumeSchema.ts#L7-L16)

### 数据适配器组件

适配器负责处理AI响应的标准化转换，确保数据质量和一致性：

```mermaid
flowchart TD
Input[AI响应输入] --> SplitFields["分离映射字段<br/>和未映射字段"]
SplitFields --> ProcessUnmapped["处理未映射字段<br/>优先级更高"]
ProcessUnmapped --> ProcessMapped["处理映射字段"]
ProcessMapped --> NormalizeKey["规范化字段键<br/>应用映射规则"]
NormalizeKey --> TrimValue["清理值内容<br/>去除空白字符"]
TrimValue --> MergeValues["合并重复值<br/>数组字段去重"]
MergeValues --> Deduplicate["数组去重处理"]
Deduplicate --> Output[标准化输出]
```

**图表来源**
- [resumeAdapter.ts:182-218](file://src/lib/ai/extraction/adapters/resumeAdapter.ts#L182-L218)
- [resumeAdapter.ts:100-117](file://src/lib/ai/extraction/adapters/resumeAdapter.ts#L100-L117)

### 提示工程组件

提示工程模块负责构建高质量的AI提取指令：

```mermaid
classDiagram
class ResumeExtractionPrompt {
+buildResumeExtractionPrompt(text) string
+buildResumeExtractionSystemPrompt() string
+buildResumeExtractionExamples() Example[]
+getResumeFieldPromptDescription(key) string
}
class Example {
+string input
+string output
}
class FieldDescription {
+string name
+string description
+string type
}
ResumeExtractionPrompt --> Example
ResumeExtractionPrompt --> FieldDescription
```

**图表来源**
- [resumePrompt.ts:60-107](file://src/lib/ai/extraction/prompts/resumePrompt.ts#L60-L107)
- [resumePrompt.ts:156-182](file://src/lib/ai/extraction/prompts/resumePrompt.ts#L156-L182)

**章节来源**
- [resumeAdapter.ts:107-218](file://src/lib/ai/extraction/adapters/resumeAdapter.ts#L107-L218)
- [resumePrompt.ts:13-55](file://src/lib/ai/extraction/prompts/resumePrompt.ts#L13-L55)

## 依赖关系分析

简历Schema系统与其他模块的依赖关系如下：

```mermaid
graph LR
subgraph "外部依赖"
A[TypeScript]
B[Vitest]
C[Zustand]
end
subgraph "内部模块"
D[resumeSchema.ts]
E[resumeAdapter.ts]
F[resumePrompt.ts]
G[types.ts]
H[interviewContextSessionState.ts]
end
subgraph "渲染层"
I[useInterviewContextSessionController.ts]
J[createExtractionProvider.ts]
end
A --> D
A --> E
A --> F
A --> G
B --> D
B --> E
C --> H
D --> E
E --> F
F --> G
G --> H
H --> I
I --> J
```

**图表来源**
- [resumeSchema.ts:1-459](file://src/lib/ai/extraction/schemas/resumeSchema.ts#L1-L459)
- [resumeAdapter.ts:1-349](file://src/lib/ai/extraction/adapters/resumeAdapter.ts#L1-L349)
- [resumePrompt.ts:1-183](file://src/lib/ai/extraction/prompts/resumePrompt.ts#L1-L183)
- [types.ts:1-66](file://src/shared/interview-context/types.ts#L1-L66)

**章节来源**
- [index.ts:1-15](file://src/lib/ai/extraction/index.ts#L1-L15)
- [createExtractionProvider.ts:90-126](file://src/renderer/application/runtime/factories/createExtractionProvider.ts#L90-L126)

## 性能考虑

### 数据处理优化

系统在数据处理方面采用了多项优化策略：

1. **字段映射缓存**：使用预定义映射表避免运行时字符串匹配开销
2. **数组去重算法**：采用Set数据结构实现O(n)去重复杂度
3. **条件处理**：仅对有意义的值进行处理，跳过空值和无效数据
4. **内存管理**：及时释放中间处理结果，避免内存泄漏

### 扩展性设计

- **模块化架构**：各组件职责清晰，便于独立测试和维护
- **类型安全**：完整的TypeScript类型定义确保编译时错误检测
- **测试覆盖**：全面的单元测试保证代码质量
- **向后兼容**：字段映射机制支持历史数据迁移

## 故障排除指南

### 常见问题及解决方案

| 问题类型 | 症状 | 可能原因 | 解决方案 |
|----------|------|----------|----------|
| 字段缺失 | 某些字段为空 | AI提取不完整 | 检查提示工程配置 |
| 数据类型错误 | 字段类型不符合预期 | 类型转换失败 | 验证字段定义 |
| 性能问题 | 处理速度慢 | 数据量过大 | 优化批处理策略 |
| 兼容性问题 | 旧版本数据无法处理 | 字段映射缺失 | 更新映射表 |

### 调试建议

1. **启用详细日志**：在开发环境中开启详细的字段处理日志
2. **单元测试**：运行完整的测试套件验证功能正确性
3. **数据验证**：检查输入数据的完整性和格式正确性
4. **性能监控**：监控关键路径的执行时间和内存使用

**章节来源**
- [resumeSchema.test.ts:1-228](file://src/lib/ai/extraction/schemas/__test__/resumeSchema.test.ts#L1-L228)
- [resumeAdapter.ts:334-349](file://src/lib/ai/extraction/adapters/resumeAdapter.ts#L334-L349)

## 结论

简历Schema定义系统通过标准化的字段设计、智能的数据适配和完善的类型系统，为AI面试系统提供了强大的简历信息抽取能力。系统的模块化设计确保了良好的可维护性和扩展性，而全面的测试覆盖保证了代码质量。

该系统的核心优势在于：

1. **标准化程度高**：统一的字段定义和数据类型确保了数据的一致性
2. **智能化处理**：自动化的字段映射和数据清洗减少了人工干预
3. **可扩展性强**：模块化架构支持新字段和新功能的快速添加
4. **性能优化**：多层优化策略确保了系统的高效运行

未来的发展方向包括：增强多语言支持、扩展更多字段类型、优化AI模型集成以及提升用户体验等方面。