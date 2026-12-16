# 职位Schema定义

<cite>
**本文档引用的文件**
- [jobSchema.ts](file://src/lib/ai/extraction/schemas/jobSchema.ts)
- [jobAdapter.ts](file://src/lib/ai/extraction/adapters/jobAdapter.ts)
- [types.ts](file://src/shared/interview-context/types.ts)
- [JobInfoCard.tsx](file://src/renderer/features/interview/ui/interviewContext/JobInfoCard.tsx)
- [jobSchema.test.ts](file://src/lib/ai/extraction/schemas/__test__/jobSchema.test.ts)
- [schemaAdapter.test.ts](file://src/lib/ai/extraction/adapters/__test__/schemaAdapter.test.ts)
- [resumeSchema.ts](file://src/lib/ai/extraction/schemas/resumeSchema.ts)
- [interviewContextStructuredInfo.ts](file://src/renderer/features/interview/hooks/interviewContextStructuredInfo.ts)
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

职位Schema定义是AI面试系统中用于标准化职位描述提取的核心组件。该系统通过Scheme C标准化字段设计，提供了一套完整的职位信息提取、转换和展示机制。该Schema定义支持从非结构化的职位描述文本中提取结构化的职位信息，并将其映射到统一的字段体系中。

系统采用模块化设计，包含Schema定义、字段映射适配器、UI展示组件等多个层次，确保了数据的一致性和用户体验的统一性。

## 项目结构概览

职位Schema系统在代码库中的组织结构如下：

```mermaid
graph TB
subgraph "Schema定义层"
A[jobSchema.ts<br/>职位Schema定义]
B[resumeSchema.ts<br/>简历Schema定义]
end
subgraph "适配器层"
C[jobAdapter.ts<br/>职位适配器]
D[resumeAdapter.ts<br/>简历适配器]
end
subgraph "类型定义层"
E[types.ts<br/>核心类型定义]
end
subgraph "UI展示层"
F[JobInfoCard.tsx<br/>职位信息卡片]
G[interviewContextStructuredInfo.ts<br/>显示模式选择]
end
subgraph "测试层"
H[jobSchema.test.ts<br/>Schema测试]
I[schemaAdapter.test.ts<br/>适配器测试]
end
A --> C
B --> D
C --> F
D --> F
E --> C
E --> F
F --> G
H --> A
I --> C
```

**图表来源**
- [jobSchema.ts:1-422](file://src/lib/ai/extraction/schemas/jobSchema.ts#L1-L422)
- [jobAdapter.ts:1-362](file://src/lib/ai/extraction/adapters/jobAdapter.ts#L1-L362)
- [types.ts:1-66](file://src/shared/interview-context/types.ts#L1-L66)

**章节来源**
- [jobSchema.ts:1-422](file://src/lib/ai/extraction/schemas/jobSchema.ts#L1-L422)
- [jobAdapter.ts:1-362](file://src/lib/ai/extraction/adapters/jobAdapter.ts#L1-L362)
- [types.ts:1-66](file://src/shared/interview-context/types.ts#L1-L66)

## 核心组件分析

### Schema定义核心概念

职位Schema系统采用Scheme C标准化设计，提供了以下核心概念：

1. **字段定义**：每个字段都有明确的键名、标签、类型和显示模式
2. **分组结构**：将相关字段按业务逻辑分组管理
3. **类型安全**：通过TypeScript确保字段定义的类型安全
4. **向后兼容**：支持从旧版本字段名到新版本字段名的映射

### 字段类型系统

系统支持多种字段类型，每种类型都有特定的用途和显示方式：

| 字段类型 | 用途 | 显示模式 | 示例 |
|---------|------|----------|------|
| text | 文本信息 | text | 职位名称、公司名称 |
| array | 列表信息 | chips/list/collapsible | 技能要求、工作职责 |
| enum | 枚举类型 | text | 工作模式、公司阶段 |
| date | 日期信息 | text | 入职时间 |
| number | 数字信息 | text | 招聘人数 |
| boolean | 布尔值 | text | 是否需要加班 |

**章节来源**
- [jobSchema.ts:6-28](file://src/lib/ai/extraction/schemas/jobSchema.ts#L6-L28)
- [jobSchema.ts:4-15](file://src/lib/ai/extraction/schemas/jobSchema.ts#L4-L15)

## 架构概览

职位Schema系统的整体架构采用分层设计，确保了各层之间的职责分离和松耦合：

```mermaid
sequenceDiagram
participant User as 用户
participant UI as UI组件
participant Adapter as 适配器
participant Schema as Schema定义
participant Types as 类型定义
User->>UI : 输入职位描述文本
UI->>Adapter : 调用适配器处理
Adapter->>Adapter : 字段映射和规范化
Adapter->>Schema : 获取字段定义
Schema-->>Adapter : 返回字段元数据
Adapter->>Types : 创建结构化数据
Types-->>Adapter : 返回类型安全的数据
Adapter-->>UI : 返回处理后的数据
UI-->>User : 展示职位信息卡片
```

**图表来源**
- [jobAdapter.ts:201-227](file://src/lib/ai/extraction/adapters/jobAdapter.ts#L201-L227)
- [jobSchema.ts:350-361](file://src/lib/ai/extraction/schemas/jobSchema.ts#L350-L361)
- [types.ts:34-50](file://src/shared/interview-context/types.ts#L34-L50)

## 详细组件分析

### 职位Schema定义组件

#### 核心字段组

职位Schema定义包含九个主要字段组，每个组都针对特定的业务场景：

```mermaid
classDiagram
class JobSchema {
+groups : SchemaGroup[]
+core : JobFieldDefinition[]
+location : JobFieldDefinition[]
+compensation : JobFieldDefinition[]
+requirements : JobFieldDefinition[]
+responsibilities : JobFieldDefinition[]
+business : JobFieldDefinition[]
+company : JobFieldDefinition[]
+process : JobFieldDefinition[]
+preference : JobFieldDefinition[]
}
class JobFieldDefinition {
+key : string
+label : string
+type : FieldType
+required? : boolean
+description? : string
+options? : string[]
+displayMode? : DisplayMode
+fields? : JobFieldDefinition[]
}
class SchemaGroup {
+key : string
+label : string
+description? : string
}
JobSchema --> JobFieldDefinition : 包含
JobFieldDefinition --> SchemaGroup : 属于
```

**图表来源**
- [jobSchema.ts:17-28](file://src/lib/ai/extraction/schemas/jobSchema.ts#L17-L28)
- [jobSchema.ts:6-15](file://src/lib/ai/extraction/schemas/jobSchema.ts#L6-L15)
- [jobSchema.ts:31-41](file://src/lib/ai/extraction/schemas/jobSchema.ts#L31-L41)

#### 核心信息组 (Core Fields)

核心信息组包含职位描述中最关键的基础信息：

| 字段键名 | 标签 | 类型 | 必填 | 描述 |
|---------|------|------|------|------|
| position | 职位名称 | text | 是 | 岗位名称，如"高级前端工程师" |
| company | 公司名称 | text | 是 | 公司全称 |
| department | 所属部门 | text | 否 | 如"基础架构部"、"用户增长部" |
| level | 职级 | text | 否 | 如"P6"、"T3"、"高级工程师" |
| headcount | 招聘人数 | text | 否 | 招聘数量 |
| reportTo | 汇报对象 | text | 否 | 如"技术总监"、"前端负责人" |
| subordinates | 下属人数 | text | 否 | 直属下属数量 |

#### 地点与时间组 (Location Fields)

地点与时间组关注工作地点和工作安排相关信息：

| 字段键名 | 标签 | 类型 | 选项 | 描述 |
|---------|------|------|------|------|
| location | 工作地点 | text | - | 城市，如"北京"、"上海"、"杭州" |
| workMode | 工作模式 | enum | 全职、兼职、远程、混合 | 工作形式 |
| workHours | 工作时间 | text | - | 如"弹性工作"、"996"、"965" |
| remotePolicy | 远程政策 | text | - | 远程工作政策说明 |
| startDate | 入职时间 | text | - | 如"尽快到岗"、"年后入职" |

#### 薪酬福利组 (Compensation Fields)

薪酬福利组涵盖薪资待遇和福利保障：

| 字段键名 | 标签 | 类型 | 描述 |
|---------|------|------|------|
| salaryRange | 薪资范围 | text | 如"30-50K"、"年薪40-60万" |
| salaryStructure | 薪资结构 | text | 如"14薪"、"16薪"、"base+bonus" |
| bonus | 奖金/期权 | text | 年终奖、股票期权等 |
| benefits | 福利待遇 | array | 如["五险一金", "餐补", "交通补"] |
| stockOption | 期权/股权 | text | 股权激励计划 |

#### 任职要求组 (Requirements Fields)

任职要求组详细描述职位的硬性要求和软性条件：

| 字段键名 | 标签 | 类型 | 显示模式 | 描述 |
|---------|------|------|----------|------|
| experienceRequirement | 经验要求 | text | - | 如"3-5年"、"5年以上" |
| degreeRequirement | 学历要求 | text | - | 如"本科及以上"、"硕士优先" |
| schoolLevel | 学校要求 | text | - | 如"985/211优先"、"海外名校" |
| requiredSkills | 技能要求 | array | chips | 核心技能标签 |
| hardRequirements | 硬性要求 | array | collapsible | 必须满足的条件 |
| softRequirements | 软性要求 | array | list | 希望满足的条件 |

#### 岗位职责组 (Responsibilities Fields)

岗位职责组描述日常工作的主要内容：

| 字段键名 | 标签 | 类型 | 显示模式 | 描述 |
|---------|------|------|----------|------|
| mainResponsibilities | 主要职责 | array | collapsible | 日常工作内容和责任 |
| dailyTasks | 日常工作 | array | list | 日常工作任务 |
| projectScope | 项目范围 | text | - | 负责的项目范围 |
| teamCollaboration | 协作范围 | text | - | 团队协作范围 |

#### 业务领域组 (Business Fields)

业务领域组关注公司的业务方向和技术栈：

| 字段键名 | 标签 | 类型 | 描述 |
|---------|------|------|------|
| businessDomain | 业务领域 | text | 如"电商"、"短视频"、"AI" |
| productType | 产品类型 | text | 如"ToB"、"ToC"、"SaaS" |
| techStack | 技术栈 | array | 技术栈标签 |
| architecture | 架构方向 | text | 系统架构方向 |
| challenges | 技术挑战 | array | 技术挑战列表 |

#### 公司信息组 (Company Fields)

公司信息组提供公司背景和规模信息：

| 字段键名 | 标签 | 类型 | 选项 | 描述 |
|---------|------|------|------|------|
| companySize | 公司规模 | text | - | 如"10000+"、"500-1000人" |
| companyStage | 公司阶段 | enum | 初创、成长期、成熟期、上市公司、国企、外企 | 公司发展阶段 |
| companyIndustry | 行业领域 | text | - | 所属行业 |
| companyCulture | 公司文化 | text | - | 公司文化理念 |
| fundingInfo | 融资情况 | text | - | 融资轮次和金额 |
| companyWebsite | 公司官网 | text | - | 公司官方网站 |

#### 面试流程组 (Process Fields)

面试流程组记录面试安排和流程：

| 字段键名 | 标签 | 类型 | 描述 |
|---------|------|------|------|
| interviewProcess | 面试流程 | array | 如["HR电话面", "技术面", "总监面"] |
| interviewRounds | 面试轮次 | text | 面试轮数 |
| interviewTime | 面试时长 | text | 面试持续时间 |
| decisionTimeline | 反馈周期 | text | 如"3个工作日内"、"一周左右" |

#### 优先条件组 (Preference Fields)

优先条件组包含加分项和优先考虑的条件：

| 字段键名 | 标签 | 类型 | 显示模式 | 描述 |
|---------|------|------|----------|------|
| preferredBackground | 优先背景 | array | list | 优先考虑的背景 |
| niceToHave | 加分项 | array | chips | 有则更好的条件 |
| preferredTraits | 期望特质 | array | list | 希望具备的特质 |
| urgencyLevel | 紧急程度 | enum | 急招、正常、储备 | 招聘紧急程度 |

**章节来源**
- [jobSchema.ts:44-86](file://src/lib/ai/extraction/schemas/jobSchema.ts#L44-L86)
- [jobSchema.ts:89-119](file://src/lib/ai/extraction/schemas/jobSchema.ts#L89-L119)
- [jobSchema.ts:122-152](file://src/lib/ai/extraction/schemas/jobSchema.ts#L122-L152)
- [jobSchema.ts:155-195](file://src/lib/ai/extraction/schemas/jobSchema.ts#L155-L195)
- [jobSchema.ts:198-222](file://src/lib/ai/extraction/schemas/jobSchema.ts#L198-L222)
- [jobSchema.ts:225-255](file://src/lib/ai/extraction/schemas/jobSchema.ts#L225-L255)
- [jobSchema.ts:258-291](file://src/lib/ai/extraction/schemas/jobSchema.ts#L258-L291)
- [jobSchema.ts:294-318](file://src/lib/ai/extraction/schemas/jobSchema.ts#L294-L318)
- [jobSchema.ts:321-347](file://src/lib/ai/extraction/schemas/jobSchema.ts#L321-L347)

### 字段映射适配器组件

字段映射适配器负责将AI返回的原始字段映射到标准化的Schema字段：

```mermaid
flowchart TD
A[原始AI响应] --> B[字段规范化]
B --> C[字段键名映射]
C --> D[值修剪处理]
D --> E[数组合并]
E --> F[重复值去重]
F --> G[最终Schema数据]
H[字段映射表] --> C
I[数组合并字段] --> E
J[去重字段列表] --> F
```

**图表来源**
- [jobAdapter.ts:201-227](file://src/lib/ai/extraction/adapters/jobAdapter.ts#L201-L227)
- [jobAdapter.ts:9-119](file://src/lib/ai/extraction/adapters/jobAdapter.ts#L9-L119)

#### 字段映射规则

适配器支持从多种旧版本字段名到新版本字段名的映射：

| 旧字段名 | 新字段名 | 映射类别 |
|---------|---------|----------|
| title, jobTitle, role | position | 核心信息 |
| companyName, employer | company | 核心信息 |
| dept, team | department | 核心信息 |
| jobLevel, grade | level | 核心信息 |
| workLocation, city | location | 地点信息 |
| workType, employmentType | workMode | 地点信息 |
| salary, pay, compensation | salaryRange | 薪酬福利 |
| skills, requiredSkills, techStack | requiredSkills | 任职要求 |

#### 数据处理流程

适配器包含多层数据处理逻辑：

1. **字段规范化**：将所有字段名转换为小写并去除空白字符
2. **值修剪处理**：去除字符串首尾空白字符
3. **数组合并**：对相同字段的多个值进行合并
4. **重复值去重**：移除重复的数组元素

**章节来源**
- [jobAdapter.ts:10-119](file://src/lib/ai/extraction/adapters/jobAdapter.ts#L10-L119)
- [jobAdapter.ts:144-196](file://src/lib/ai/extraction/adapters/jobAdapter.ts#L144-L196)

### UI展示组件

职位信息卡片组件负责将结构化的职位信息以友好的方式展示给用户：

```mermaid
classDiagram
class JobInfoCard {
+data : ExtractedJobInfo
+compact : boolean
+formatUnknownLabel(key) : string
+getFieldLabel(key) : string
+isChipsField(key, fieldDef) : boolean
}
class ExtractedJobInfo {
<<interface>>
+[key : string] : string | string[]
}
class JobFieldDefinition {
+key : string
+label : string
+type : FieldType
+displayMode? : DisplayMode
}
JobInfoCard --> ExtractedJobInfo : 使用
JobInfoCard --> JobFieldDefinition : 查询
```

**图表来源**
- [JobInfoCard.tsx:42-46](file://src/renderer/features/interview/ui/interviewContext/JobInfoCard.tsx#L42-L46)
- [types.ts:14](file://src/shared/interview-context/types.ts#L14)

#### 显示模式选择

UI组件根据字段特性和内容长度智能选择最佳的显示模式：

| 显示模式 | 适用场景 | 字段示例 |
|---------|----------|----------|
| chips | 短标签列表 | 技能标签、关键词 |
| list | 中等长度文本 | 工作经历、项目列表 |
| collapsible | 长文本列表 | 职责描述、要求说明 |
| paragraph | 单段长文本 | 个人简介、描述说明 |

**章节来源**
- [JobInfoCard.tsx:22-36](file://src/renderer/features/interview/ui/interviewContext/JobInfoCard.tsx#L22-L36)
- [interviewContextStructuredInfo.ts:42-95](file://src/renderer/features/interview/hooks/interviewContextStructuredInfo.ts#L42-L95)

## 依赖关系分析

职位Schema系统各组件之间的依赖关系如下：

```mermaid
graph TB
subgraph "外部依赖"
A[TypeScript]
B[React]
C[Vitest]
end
subgraph "内部模块"
D[jobSchema.ts]
E[jobAdapter.ts]
F[types.ts]
G[JobInfoCard.tsx]
H[jobSchema.test.ts]
I[schemaAdapter.test.ts]
end
A --> D
A --> E
A --> F
A --> G
A --> H
A --> I
D --> E
F --> E
F --> G
D --> G
B --> G
C --> H
C --> I
E -.-> H
G -.-> I
```

**图表来源**
- [jobSchema.ts:1-422](file://src/lib/ai/extraction/schemas/jobSchema.ts#L1-L422)
- [jobAdapter.ts:1-362](file://src/lib/ai/extraction/adapters/jobAdapter.ts#L1-L362)
- [types.ts:1-66](file://src/shared/interview-context/types.ts#L1-L66)
- [JobInfoCard.tsx:1-127](file://src/renderer/features/interview/ui/interviewContext/JobInfoCard.tsx#L1-L127)

### 关键依赖关系

1. **Schema到适配器**：适配器依赖Schema定义来获取字段元数据
2. **适配器到类型**：适配器使用共享类型定义确保数据结构一致性
3. **适配器到UI**：适配器输出的数据被UI组件直接使用
4. **测试到实现**：测试文件依赖实际的实现代码进行验证

**章节来源**
- [jobAdapter.ts:4-7](file://src/lib/ai/extraction/adapters/jobAdapter.ts#L4-L7)
- [JobInfoCard.tsx:3-6](file://src/renderer/features/interview/ui/interviewContext/JobInfoCard.tsx#L3-L6)

## 性能考虑

### 内存使用优化

1. **字段定义缓存**：Schema定义采用静态常量，避免重复创建
2. **映射表优化**：字段映射使用对象查找，时间复杂度为O(1)
3. **数组处理优化**：去重操作使用Set数据结构，提高查找效率

### 计算复杂度分析

| 操作 | 时间复杂度 | 空间复杂度 | 说明 |
|------|------------|------------|------|
| 字段映射 | O(n) | O(1) | n为字段数量 |
| 值修剪 | O(m) | O(1) | m为字符串长度 |
| 数组合并 | O(k) | O(k) | k为数组元素数量 |
| 去重处理 | O(p) | O(p) | p为重复元素数量 |

### 缓存策略

1. **字段定义缓存**：Schema定义在模块级别缓存
2. **映射结果缓存**：对于相同的输入，映射结果可以复用
3. **UI渲染缓存**：React组件使用memoization避免不必要的重新渲染

## 故障排除指南

### 常见问题及解决方案

#### 字段映射失败

**问题症状**：某些字段没有正确映射到目标字段

**可能原因**：
1. 字段名不在映射表中
2. 字段值为空或无效
3. 字段类型不匹配

**解决步骤**：
1. 检查字段名是否符合映射规则
2. 验证字段值的有效性
3. 确认字段类型与预期一致

#### UI显示异常

**问题症状**：职位信息卡片显示格式不正确

**可能原因**：
1. 字段定义缺失
2. 显示模式选择错误
3. 数据格式不正确

**解决步骤**：
1. 检查字段定义是否完整
2. 验证显示模式选择逻辑
3. 确认数据格式符合预期

#### 性能问题

**问题症状**：处理大量职位数据时性能下降

**优化建议**：
1. 实现字段映射结果缓存
2. 优化数组去重算法
3. 减少不必要的DOM操作

**章节来源**
- [jobAdapter.ts:144-196](file://src/lib/ai/extraction/adapters/jobAdapter.ts#L144-L196)
- [JobInfoCard.tsx:48-71](file://src/renderer/features/interview/ui/interviewContext/JobInfoCard.tsx#L48-L71)

## 结论

职位Schema定义系统通过标准化的设计和模块化的架构，成功实现了从非结构化职位描述到结构化数据的转换。该系统具有以下优势：

1. **标准化程度高**：采用Scheme C设计，确保字段定义的一致性
2. **扩展性强**：支持动态字段添加和向后兼容
3. **用户体验好**：智能的显示模式选择和友好的界面展示
4. **维护成本低**：清晰的模块划分和完善的测试覆盖

该系统为AI面试平台提供了坚实的数据基础，支持更准确的职位匹配和更智能的面试体验。通过持续的优化和改进，该系统将继续为用户提供更好的服务。